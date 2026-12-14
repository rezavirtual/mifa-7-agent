import fs from "node:fs";
import path from "node:path";
import { tokenize } from "./manual-search";
import type { TelegramChunk, TelegramIndex } from "./types";

const TELEGRAM_SYNONYMS: Record<string, string[]> = {
  battery: ["ncm", "nmc", "lfp", "kwh", "degradation", "soh", "warranty"],
  lfp: ["ncm", "nmc", "chemistry", "battery"],
  ncm: ["nmc", "lfp", "chemistry", "battery"],
  jb: ["malaysia", "border", "johor", "charging", "trip"],
  malaysia: ["jb", "border", "charge", "trip", "jomcharge", "gentari"],
  carplay: ["apple", "android", "phone", "infotainment", "dongle"],
  android: ["auto", "carplay", "phone", "infotainment"],
  himaxus: ["app", "remote", "elite", "premium"],
  app: ["himaxus", "remote", "charging", "operators"],
  cc: ["cycle", "carriage", "dealer", "servicing", "workshop"],
  dealer: ["cycle", "carriage", "servicing", "warranty"],
  aeb: ["emergency", "braking", "false", "adas"],
  acc: ["cruise", "ica", "icc", "lane", "adas"],
  speakers: ["jbl", "audio", "subwoofer", "sound"],
  audio: ["jbl", "speakers", "sound", "upgrade"],
  tyre: ["tyres", "tire", "tires", "continental", "chaoyang", "tpms"],
  tire: ["tyre", "tyres", "tires", "continental", "chaoyang", "tpms"],
  tires: ["tyre", "tyres", "tire", "tpms"],
  fridge: ["premium", "variants", "china"],
  frunk: ["variants", "front", "boot"],
  reset: ["reboot", "infotainment", "screen", "bug", "fault"],
  fault: ["faults", "bug", "issue", "fix", "error"],
  consumption: ["range", "kwh", "efficiency", "post-service"],
};

export interface ScoredTelegramChunk {
  chunk: TelegramChunk;
  score: number;
}

interface IndexedTelegramDoc {
  chunk: TelegramChunk;
  tf: Map<string, number>;
  sectionTokens: Set<string>;
  length: number;
}

let cachedTelegram: {
  meta: TelegramIndex;
  docs: IndexedTelegramDoc[];
  df: Map<string, number>;
  avgDocLen: number;
} | null = null;

function expandTokens(tokens: string[]): string[] {
  const out = [...tokens];
  for (const tok of tokens) {
    const syns = TELEGRAM_SYNONYMS[tok];
    if (syns) {
      for (const s of syns) {
        if (!out.includes(s)) out.push(s);
      }
    }
  }
  return out;
}

function loadTelegramIndex() {
  if (cachedTelegram) return cachedTelegram;

  const indexPath = path.join(process.cwd(), "data", "telegram-index.json");
  const raw = fs.readFileSync(indexPath, "utf-8");
  const meta = JSON.parse(raw) as TelegramIndex;

  const df = new Map<string, number>();
  const docs: IndexedTelegramDoc[] = [];
  let totalLen = 0;

  for (const chunk of meta.chunks) {
    const bodyTokens = tokenize(chunk.text);
    const sectionTokens = new Set(tokenize(chunk.section));
    const tf = new Map<string, number>();

    for (const tok of bodyTokens) {
      tf.set(tok, (tf.get(tok) ?? 0) + 1);
    }
    for (const tok of sectionTokens) {
      tf.set(tok, (tf.get(tok) ?? 0) + 2);
    }

    for (const uniqueTok of tf.keys()) {
      df.set(uniqueTok, (df.get(uniqueTok) ?? 0) + 1);
    }

    const length = bodyTokens.length + sectionTokens.size * 2;
    totalLen += length;
    docs.push({ chunk, tf, sectionTokens, length });
  }

  cachedTelegram = {
    meta,
    docs,
    df,
    avgDocLen: docs.length > 0 ? totalLen / docs.length : 1,
  };
  return cachedTelegram;
}

export function getTelegramMeta(): Pick<
  TelegramIndex,
  "title" | "source" | "market" | "compiled" | "totalSections"
> {
  const { meta } = loadTelegramIndex();
  return {
    title: meta.title,
    source: meta.source,
    market: meta.market,
    compiled: meta.compiled,
    totalSections: meta.totalSections,
  };
}

export function getTelegramSection(id: string): TelegramChunk | null {
  if (!id || id.length > 100) return null;
  const { meta } = loadTelegramIndex();
  return meta.chunks.find((c) => c.id === id) ?? null;
}

/**
 * BM25 + section-boosted search over the SG Maxus Owners Telegram Group Knowledge Base.
 */
export function searchTelegramKb(
  query: string,
  topK = 6
): ScoredTelegramChunk[] {
  const { docs, df, avgDocLen } = loadTelegramIndex();
  const baseTokens = tokenize(query);
  if (baseTokens.length === 0) return [];

  const queryTokens = expandTokens(baseTokens);
  const baseSet = new Set(baseTokens);
  const lowerQuery = query.toLowerCase();

  const N = docs.length;
  const k1 = 1.5;
  const b = 0.75;

  const scored: ScoredTelegramChunk[] = [];

  for (const doc of docs) {
    let score = 0;
    let matchedBase = 0;

    for (const term of queryTokens) {
      const freq = doc.tf.get(term) ?? 0;
      if (freq === 0) continue;

      const docFreq = df.get(term) ?? 1;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const tfNorm =
        (freq * (k1 + 1)) /
        (freq + k1 * (1 - b + b * (doc.length / avgDocLen)));

      const weight = baseSet.has(term) ? 1.0 : 0.45;
      score += idf * tfNorm * weight;

      if (baseSet.has(term)) {
        matchedBase += 1;
        if (doc.sectionTokens.has(term)) {
          score += 1.6;
        }
      }
    }

    if (score > 0) {
      if (baseSet.size > 1 && matchedBase > 1) {
        score *= 1 + 0.14 * (matchedBase - 1);
      }
      if (
        lowerQuery.length >= 4 &&
        lowerQuery.length <= 40 &&
        doc.chunk.text.toLowerCase().includes(lowerQuery)
      ) {
        score += 3.0;
      }
      scored.push({ chunk: doc.chunk, score });
    }
  }

  scored.sort((a, bItem) => bItem.score - a.score);
  return scored.slice(0, topK);
}
