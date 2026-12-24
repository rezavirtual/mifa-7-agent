import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AnswerSourceType,
  FaqItem,
  FaqPayload,
  LatestUpdateItem,
  LatestUpdatesPayload,
  PublicCharger,
  PublicChargersPayload,
  RateLimitResult,
} from "./types";

interface LocalQuestionRow {
  question: string;
  normalizedQuestion: string;
  sourceType: AnswerSourceType;
  askedAt: string;
}

interface LocalStoreData {
  questions: LocalQuestionRow[];
  faqs: FaqItem[];
  lastUpdatedAt: string;
  totalQuestionsProcessed: number;
  rateLimits: Record<string, { count: number; expiresAt: number }>;
}

const LOCAL_STORE_PATH = path.join(process.cwd(), "data", "local-store.json");
const SEED_FAQ_PATH = path.join(process.cwd(), "data", "seed-faq.json");

let supabaseClient: SupabaseClient | null | undefined;
let memoryStore: LocalStoreData | null = null;

function getSupabase(): SupabaseClient | null {
  if (supabaseClient !== undefined) return supabaseClient;

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    supabaseClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } else {
    supabaseClient = null;
  }
  return supabaseClient;
}

export function getSeedFaqs(): FaqItem[] {
  const raw = fs.readFileSync(SEED_FAQ_PATH, "utf-8");
  return JSON.parse(raw) as FaqItem[];
}

export function normalizeQuestion(q: string): string {
  return q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readLocalStore(): LocalStoreData {
  if (memoryStore) return memoryStore;

  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(LOCAL_STORE_PATH, "utf-8")
      ) as LocalStoreData;
      memoryStore = parsed;
      return parsed;
    }
  } catch {
    // Fall through to default store
  }

  memoryStore = {
    questions: [],
    faqs: getSeedFaqs(),
    lastUpdatedAt: new Date().toISOString(),
    totalQuestionsProcessed: 0,
    rateLimits: {},
  };
  return memoryStore;
}

function writeLocalStore(data: LocalStoreData): void {
  memoryStore = data;
  try {
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch {
    // Read-only filesystem (e.g. serverless without Supabase configured) — keep in memory
  }
}

export async function checkRateLimit(ip: string): Promise<RateLimitResult> {
  const limit = Number(process.env.RATE_LIMIT_MAX || 15);
  const windowSeconds = Number(process.env.RATE_LIMIT_WINDOW_SECONDS || 600);
  const hashedKey = crypto
    .createHash("sha256")
    .update(`mifa7-rl:${ip}`)
    .digest("hex")
    .slice(0, 32);

  const supabase = getSupabase();
  if (supabase) {
    try {
      const { data, error } = await supabase.rpc("check_rate_limit", {
        p_key: hashedKey,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      });

      if (!error && Array.isArray(data) && data.length > 0) {
        const row = data[0] as {
          allowed: boolean;
          remaining: number;
          reset_at: string;
        };
        return {
          allowed: row.allowed,
          remaining: row.remaining,
          resetAt: row.reset_at,
        };
      }
    } catch {
      // Fall back to local limiter if RPC fails
    }
  }

  const store = readLocalStore();
  const now = Date.now();
  const existing = store.rateLimits[hashedKey];

  if (!existing || existing.expiresAt <= now) {
    const expiresAt = now + windowSeconds * 1000;
    store.rateLimits[hashedKey] = { count: 1, expiresAt };
    writeLocalStore(store);
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      resetAt: new Date(expiresAt).toISOString(),
    };
  }

  existing.count += 1;
  writeLocalStore(store);
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: new Date(existing.expiresAt).toISOString(),
  };
}

export async function logQuestion(
  question: string,
  sourceType: AnswerSourceType
): Promise<void> {
  const normalized = normalizeQuestion(question);
  if (!normalized) return;

  const supabase = getSupabase();
  if (supabase) {
    const { error } = await supabase.from("questions").insert({
      question: question.trim(),
      normalized_question: normalized,
      source_type: sourceType,
    });
    if (!error) return;
    // Graceful fallback if existing Supabase check constraint predates 'telegram'
    if (sourceType === "telegram") {
      const retry = await supabase.from("questions").insert({
        question: question.trim(),
        normalized_question: normalized,
        source_type: "internet",
      });
      if (!retry.error) return;
    }
  }

  const store = readLocalStore();
  store.questions.unshift({
    question: question.trim(),
    normalizedQuestion: normalized,
    sourceType,
    askedAt: new Date().toISOString(),
  });
  // Keep latest 5,000 entries in local dev store
  if (store.questions.length > 5000) {
    store.questions = store.questions.slice(0, 5000);
  }
  writeLocalStore(store);
}

export async function getRecentQuestions(limit = 500): Promise<string[]> {
  const supabase = getSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("questions")
      .select("question")
      .order("asked_at", { ascending: false })
      .limit(limit);

    if (!error && data) {
      return data.map((row) => String(row.question));
    }
  }

  const store = readLocalStore();
  return store.questions.slice(0, limit).map((q) => q.question);
}

export async function getTopFaqs(): Promise<FaqPayload> {
  const supabase = getSupabase();
  if (supabase) {
    const [faqRes, metaRes] = await Promise.all([
      supabase.from("faqs").select("*").order("rank", { ascending: true }),
      supabase.from("faq_metadata").select("*").eq("id", "default").maybeSingle(),
    ]);

    if (!faqRes.error && faqRes.data && faqRes.data.length > 0) {
      const faqs: FaqItem[] = faqRes.data.map((row) => ({
        rank: Number(row.rank),
        category: String(row.category || "General"),
        question: String(row.question),
        answer: String(row.answer),
        sourceType:
          row.source_type === "telegram"
            ? "telegram"
            : row.source_type === "internet"
            ? "internet"
            : "manual",
        citations: Array.isArray(row.citations) ? row.citations : [],
        sources: Array.isArray(row.sources) ? row.sources : [],
        askCount: Number(row.ask_count || 0),
        isSeeded: Boolean(row.is_seeded),
      }));

      return {
        faqs,
        lastUpdatedAt:
          metaRes.data?.last_updated_at || new Date().toISOString(),
        totalQuestionsProcessed: Number(
          metaRes.data?.total_questions_processed || 0
        ),
        storageMode: "supabase",
      };
    }

    // Seed Supabase automatically on first read if table exists and is empty
    if (!faqRes.error && faqRes.data && faqRes.data.length === 0) {
      const seeded = getSeedFaqs();
      await saveTopFaqs(seeded, 0);
      return {
        faqs: seeded,
        lastUpdatedAt: new Date().toISOString(),
        totalQuestionsProcessed: 0,
        storageMode: "supabase",
      };
    }
  }

  const store = readLocalStore();
  const faqs = store.faqs.length > 0 ? store.faqs : getSeedFaqs();
  return {
    faqs,
    lastUpdatedAt: store.lastUpdatedAt,
    totalQuestionsProcessed: store.totalQuestionsProcessed,
    storageMode: "local",
  };
}

export async function saveTopFaqs(
  faqs: FaqItem[],
  totalQuestionsProcessed: number
): Promise<void> {
  const nowIso = new Date().toISOString();
  const trimmed = faqs.slice(0, 20).map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  const supabase = getSupabase();
  if (supabase) {
    const rows = trimmed.map((f) => ({
      rank: f.rank,
      category: f.category,
      question: f.question,
      answer: f.answer,
      source_type: f.sourceType,
      citations: f.citations,
      sources: f.sources,
      ask_count: f.askCount,
      is_seeded: f.isSeeded,
      updated_at: nowIso,
    }));

    const { error } = await supabase.from("faqs").upsert(rows, {
      onConflict: "rank",
    });
    if (!error) {
      await supabase.from("faq_metadata").upsert({
        id: "default",
        last_updated_at: nowIso,
        total_questions_processed: totalQuestionsProcessed,
      });
      return;
    }
  }

  const store = readLocalStore();
  store.faqs = trimmed;
  store.lastUpdatedAt = nowIso;
  store.totalQuestionsProcessed = totalQuestionsProcessed;
  writeLocalStore(store);
}

const SEED_UPDATES_PATH = path.join(
  process.cwd(),
  "data",
  "latest-updates.json"
);

export function getSeedUpdates(): LatestUpdatesPayload {
  const raw = fs.readFileSync(SEED_UPDATES_PATH, "utf-8");
  return JSON.parse(raw) as LatestUpdatesPayload;
}

export async function getLatestUpdates(): Promise<LatestUpdatesPayload> {
  const supabase = getSupabase();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("latest_updates")
        .select("*")
        .eq("id", "default")
        .maybeSingle();

      if (!error && data && Array.isArray(data.items) && data.items.length > 0) {
        return {
          lastUpdatedAt: data.last_updated_at || new Date().toISOString(),
          items: data.items as LatestUpdateItem[],
        };
      }
    } catch {
      // Table may not exist yet; fall back cleanly to seeded JSON
    }
  }

  return getSeedUpdates();
}

export async function saveLatestUpdates(
  items: LatestUpdateItem[]
): Promise<void> {
  if (items.length === 0) return;
  const nowIso = new Date().toISOString();

  const supabase = getSupabase();
  if (supabase) {
    try {
      await supabase.from("latest_updates").upsert({
        id: "default",
        items,
        last_updated_at: nowIso,
      });
    } catch {
      // Ignore if table not created yet
    }
  }
}

const SEED_CHARGERS_PATH = path.join(
  process.cwd(),
  "data",
  "sg-ev-chargers.json"
);
const SEED_CHARGERS_TIMESTAMP = "2026-12-24T05:50:00.000Z";

export function getSeedChargers(): PublicChargersPayload {
  const raw = fs.readFileSync(SEED_CHARGERS_PATH, "utf-8");
  const chargers = JSON.parse(raw) as PublicCharger[];
  return {
    lastRefreshedAt: SEED_CHARGERS_TIMESTAMP,
    chargers,
  };
}

export async function getPublicChargers(): Promise<PublicChargersPayload> {
  const supabase = getSupabase();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("latest_updates")
        .select("*")
        .eq("id", "ev_chargers")
        .maybeSingle();

      if (!error && data && Array.isArray(data.items) && data.items.length > 0) {
        return {
          lastRefreshedAt: data.last_updated_at || SEED_CHARGERS_TIMESTAMP,
          chargers: data.items as PublicCharger[],
        };
      }
    } catch {
      // Fall back cleanly to seeded chargers
    }
  }

  return getSeedChargers();
}

export async function savePublicChargers(
  chargers: PublicCharger[]
): Promise<string> {
  const nowIso = new Date().toISOString();
  if (chargers.length === 0) return nowIso;

  const supabase = getSupabase();
  if (supabase) {
    try {
      await supabase.from("latest_updates").upsert({
        id: "ev_chargers",
        items: chargers,
        last_updated_at: nowIso,
      });
    } catch {
      // Ignore if table not created yet
    }
  }
  return nowIso;
}


