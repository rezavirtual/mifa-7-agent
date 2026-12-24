import { GoogleGenAI } from "@google/genai";
import { searchManual } from "./manual-search";
import {
  isReliableSourceUrl,
  RELIABLE_SG_DOMAINS,
} from "./reliable-sources";
import {
  detectModelFromQuery,
  matchRelevantVideos,
  searchOfficialSgKb,
} from "./sg-official-search";
import { searchTelegramKb } from "./telegram-search";
import type {
  AnswerResult,
  LatestUpdateItem,
  ManualCitation,
  OfficialSgCitation,
  PublicCharger,
  TelegramCitation,
  VehicleModel,
  WebSource,
} from "./types";

export const TELEGRAM_DISCLAIMER =
  "This answer was not found in the official Owner's Manual or published specification sheets. It is sourced from the SG Maxus Owners Telegram Group Knowledge Base (community reports, Jun 2024 – Dec 2026) — please verify with an authorised service centre.";

export const INTERNET_DISCLAIMER =
  "This answer was not found in the official Owner's Manual or Telegram Owner Discussion knowledge base. It was retrieved strictly from verified reliable Singapore & public automotive sources — please confirm with an authorised service centre.";

interface OfficialStageResponse {
  foundInOfficial: boolean;
  answer: string;
  citations: ManualCitation[];
  officialIds: string[];
}

interface TelegramStageResponse {
  foundInTelegram: boolean;
  answer: string;
  sectionIds: string[];
}

export interface ClusteredTopic {
  canonicalQuestion: string;
  category: string;
  count: number;
}

function getGenAI(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to your environment variables to enable the Mifa Agent."
    );
  }
  const useVertex = process.env.GOOGLE_GENAI_USE_VERTEXAI === "true";

  return useVertex
    ? new GoogleGenAI({ vertexai: true, apiKey })
    : new GoogleGenAI({ apiKey });
}

function getModelName(): string {
  return process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("high demand") ||
    msg.includes("overloaded") ||
    msg.includes("DEADLINE_EXCEEDED")
  );
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI["models"]["generateContent"]>[0],
  maxAttempts = 3
) {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastErr = err;
      if (!isTransientError(err) || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = attempt * 900;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

function parseJsonSafely<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    const match = raw.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as T;
    } catch {
      return null;
    }
  }
}

function modelDisplayName(model: VehicleModel): string {
  if (model === "mifa7") return "Maxus MIFA 7";
  if (model === "mifa9") return "Maxus MIFA 9";
  return "Maxus MIFA 7 / MIFA 9";
}

/**
 * Tier 1: Strictly answer using ONLY official sources:
 * - Official 259-page SAIC Maxus MIFA 7 Owner's Manual (for MIFA 7 / Both)
 * - Official Cycle & Carriage Singapore & SAIC Maxus Reference KB (MIFA 7 & MIFA 9)
 */
async function answerFromOfficialSources(
  ai: GoogleGenAI,
  question: string,
  model: VehicleModel
): Promise<{
  foundInOfficial: boolean;
  answer: string;
  citations: ManualCitation[];
  officialCitations: OfficialSgCitation[];
}> {
  const manualRetrieved =
    model === "mifa9" ? [] : searchManual(question, 8);
  const sgOfficialRetrieved = searchOfficialSgKb(question, model, 4);

  if (manualRetrieved.length === 0 && sgOfficialRetrieved.length === 0) {
    return {
      foundInOfficial: false,
      answer: "",
      citations: [],
      officialCitations: [],
    };
  }

  const manualBlock =
    manualRetrieved.length > 0
      ? manualRetrieved
          .map(
            (item, idx) =>
              `[MIFA 7 Manual Excerpt ${idx + 1} | Page ${item.chunk.pageStart} | Section: ${item.chunk.section}]\n${item.chunk.text}`
          )
          .join("\n\n")
      : "(None — user is asking specifically about MIFA 9)";

  const officialBlock =
    sgOfficialRetrieved.length > 0
      ? sgOfficialRetrieved
          .map(
            (item, idx) =>
              `[Official SG Ref ${idx + 1} | ID: ${item.section.id} | Model: ${item.section.model.toUpperCase()} | Source: ${item.section.sourceName}]\n${item.section.text}`
          )
          .join("\n\n")
      : "(None)";

  const prompt = `You are an independent Singapore Technical Assistant for Maxus MIFA 7 and MIFA 9 owners (Right-Hand Drive).
Target model for this question: ${modelDisplayName(model)}.

Answer the user's question STRICTLY and EXCLUSIVELY based on the reference excerpts below.

RULES:
1. Respond ONLY in clear, helpful English tailored to Singapore drivers (RHD, S$, Cat A/Cat B COE, Type 2 / CCS2).
2. NEVER mix up MIFA 7 and MIFA 9 specifications. Do NOT use MIFA 7 Owner's Manual pages to answer MIFA 9-specific technical questions.
3. Do NOT use any outside knowledge or assumptions. If the excerpts below do NOT clearly and directly answer the user's question, set "foundInOfficial" to false and "answer" to "".
4. If found, set "foundInOfficial" to true, give a clear, practical answer (include safety notes/steps when present), and cite:
   - "citations": [{ "section", "page" }] for any MIFA 7 Owner's Manual excerpts used
   - "officialIds": [string] for any Official SG Ref IDs used
5. Return ONLY valid JSON with this exact schema:
{
  "foundInOfficial": boolean,
  "answer": string,
  "citations": [{ "section": string, "page": number }],
  "officialIds": string[]
}

USER QUESTION:
${question}

OFFICIAL MIFA 7 OWNER'S MANUAL EXCERPTS:
${manualBlock}

PUBLISHED SINGAPORE SPECIFICATION REFERENCES:
${officialBlock}`;

  const response = await generateWithRetry(ai, {
    model: getModelName(),
    contents: prompt,
    config: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
  });

  const text = response.text?.trim() || "";
  const parsed = parseJsonSafely<OfficialStageResponse>(text);

  if (!parsed || !parsed.foundInOfficial || !parsed.answer?.trim()) {
    return {
      foundInOfficial: false,
      answer: "",
      citations: [],
      officialCitations: [],
    };
  }

  // Sanitize manual citations
  const validPages = new Set(manualRetrieved.map((r) => r.chunk.pageStart));
  const seenPages = new Set<number>();
  const citations: ManualCitation[] = [];

  for (const c of parsed.citations ?? []) {
    const page = Number(c.page);
    if (!Number.isFinite(page) || !validPages.has(page) || seenPages.has(page))
      continue;
    seenPages.add(page);
    citations.push({
      section: String(c.section || "Owner's Manual").slice(0, 120),
      page,
    });
  }

  // Sanitize official SG reference citations
  const officialById = new Map(
    sgOfficialRetrieved.map((r) => [r.section.id, r.section])
  );
  const seenOfficial = new Set<string>();
  const officialCitations: OfficialSgCitation[] = [];

  for (const id of parsed.officialIds ?? []) {
    const sec = officialById.get(String(id).trim());
    if (!sec || seenOfficial.has(sec.id)) continue;
    seenOfficial.add(sec.id);
    officialCitations.push({
      id: sec.id,
      section: sec.section,
      sourceName: sec.sourceName,
      sourceUrl: sec.sourceUrl,
    });
  }

  // Ensure at least one verified citation is always attached
  if (citations.length === 0 && officialCitations.length === 0) {
    if (sgOfficialRetrieved.length > 0 && model === "mifa9") {
      const top = sgOfficialRetrieved[0].section;
      officialCitations.push({
        id: top.id,
        section: top.section,
        sourceName: top.sourceName,
        sourceUrl: top.sourceUrl,
      });
    } else if (manualRetrieved.length > 0) {
      citations.push({
        section: manualRetrieved[0].chunk.section,
        page: manualRetrieved[0].chunk.pageStart,
      });
    } else if (sgOfficialRetrieved.length > 0) {
      const top = sgOfficialRetrieved[0].section;
      officialCitations.push({
        id: top.id,
        section: top.section,
        sourceName: top.sourceName,
        sourceUrl: top.sourceUrl,
      });
    }
  }

  return {
    foundInOfficial: true,
    answer: parsed.answer.trim(),
    citations,
    officialCitations,
  };
}

/**
 * Tier 2: Strictly answer using ONLY the retrieved SG Maxus Owners Telegram Group
 * Knowledge Base sections (covering both MIFA 7 and MIFA 9 in Singapore).
 */
async function answerFromTelegramOnly(
  ai: GoogleGenAI,
  question: string,
  model: VehicleModel
): Promise<{
  foundInTelegram: boolean;
  answer: string;
  telegramCitations: TelegramCitation[];
}> {
  const retrieved = searchTelegramKb(question, 6);
  if (retrieved.length === 0) {
    return { foundInTelegram: false, answer: "", telegramCitations: [] };
  }

  const contextBlock = retrieved
    .map(
      (item, idx) =>
        `[Section ${idx + 1} | ID: ${item.chunk.id} | Title: ${item.chunk.section}]\n${item.chunk.text}`
    )
    .join("\n\n");

  const prompt = `You are the Singapore Technical Assistant for SAIC Maxus MIFA 7 and MIFA 9.
Target model: ${modelDisplayName(model)}.
The user's question was NOT found in the official Owner's Manual or Cycle & Carriage spec sheets. Check whether the retrieved excerpts from the **SG Maxus Owners Telegram Group Knowledge Base** directly answer the question.

RULES:
1. Respond ONLY in clear, helpful English using EXCLUSIVELY the Telegram Knowledge Base excerpts below.
2. Do NOT guess or use outside knowledge. If the excerpts do NOT directly answer the user's question (or only cover MIFA 7 when the user specifically asked about MIFA 9, unless explicitly noted), set "foundInTelegram" to false and "answer" to "".
3. Preserve reliability tags when present ([C&C-CONFIRMED], [CONSENSUS], [SINGLE REPORT], [DISPUTED], [AI-RELAYED]). For [DISPUTED] topics, present both views fairly.
4. Mention relevant dates, variant (Luxury/Premium/Elite/Premium 2026 or MIFA 9), and member/message attributions (e.g. [Name, YYYY-MM-DD, #msgID]) when helpful.
5. In "sectionIds", list the exact ID string(s) from the [Section ... | ID: ...] headers you used.
6. Return ONLY valid JSON with this exact schema:
{
  "foundInTelegram": boolean,
  "answer": string,
  "sectionIds": string[]
}

USER QUESTION:
${question}

TELEGRAM KNOWLEDGE BASE EXCERPTS:
${contextBlock}`;

  const response = await generateWithRetry(ai, {
    model: getModelName(),
    contents: prompt,
    config: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
  });

  const text = response.text?.trim() || "";
  const parsed = parseJsonSafely<TelegramStageResponse>(text);

  if (!parsed || !parsed.foundInTelegram || !parsed.answer?.trim()) {
    return { foundInTelegram: false, answer: "", telegramCitations: [] };
  }

  const chunkById = new Map(retrieved.map((r) => [r.chunk.id, r.chunk]));
  const seen = new Set<string>();
  const telegramCitations: TelegramCitation[] = [];

  for (const id of parsed.sectionIds ?? []) {
    const chunk = chunkById.get(String(id).trim());
    if (!chunk || seen.has(chunk.id)) continue;
    seen.add(chunk.id);
    telegramCitations.push({ id: chunk.id, section: chunk.section });
  }

  if (telegramCitations.length === 0 && retrieved.length > 0) {
    telegramCitations.push({
      id: retrieved[0].chunk.id,
      section: retrieved[0].chunk.section,
    });
  }

  return {
    foundInTelegram: true,
    answer: parsed.answer.trim(),
    telegramCitations,
  };
}

/**
 * Fetches live web snippets STRICTLY from RELIABLE_SG_DOMAINS via Tavily Search API.
 */
async function fetchReliableTavilySnippets(
  query: string,
  maxResults = 5
): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) return [];

  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: "basic",
      max_results: maxResults,
      include_domains: RELIABLE_SG_DOMAINS,
    }),
    signal: AbortSignal.timeout(9000),
  });

  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };

  return (data.results ?? [])
    .filter((r) => r.url && r.content && isReliableSourceUrl(r.url))
    .slice(0, maxResults)
    .map((r) => ({
      title: (r.title || new URL(r.url!).hostname).trim(),
      url: r.url!.trim(),
      snippet: r.content!.trim().slice(0, 650),
    }));
}

/**
 * Tier 3: Strictly Reliable-Sources-Only Live Internet Fallback (Singapore context).
 * Prefers Tavily Search restricted to RELIABLE_SG_DOMAINS, and filters any Gemini
 * Google Search grounding results against RELIABLE_SG_DOMAINS.
 */
async function answerFromReliableInternet(
  ai: GoogleGenAI,
  question: string,
  model: VehicleModel
): Promise<Omit<AnswerResult, "videos">> {
  const modelTag =
    model === "mifa9"
      ? "Maxus MIFA 9 Singapore"
      : model === "mifa7"
      ? "Maxus MIFA 7 Singapore"
      : "Maxus MIFA 7 MIFA 9 Singapore";

  // 1. Prefer Tavily with strict RELIABLE_SG_DOMAINS allowlist when configured
  const reliableSnippets = await fetchReliableTavilySnippets(
    `${modelTag} ${question}`,
    5
  ).catch(() => []);

  if (reliableSnippets.length > 0) {
    const webContext = reliableSnippets
      .map(
        (r, i) =>
          `[Verified Source ${i + 1}] ${r.title}\nURL: ${r.url}\nExcerpt: ${r.snippet}`
      )
      .join("\n\n");

    const synthesisPrompt = `You are the Singapore Technical Assistant for SAIC Maxus MIFA 7 and MIFA 9.
Target model: ${modelDisplayName(model)}.
The user's question was NOT found in the official Owner's Manual or the SG Maxus Owners Telegram Knowledge Base.
Answer the question in clear, concise English tailored to Singapore (S$, Cycle & Carriage Singapore, LTA/COE, Type 2/CCS2) using ONLY the verified reliable source excerpts below.
Do NOT invent numbers or facts that are not in the excerpts. Clearly note the publication date or caveats when relevant.

USER QUESTION:
${question}

VERIFIED RELIABLE SOURCES:
${webContext}`;

    const synthResponse = await generateWithRetry(ai, {
      model: getModelName(),
      contents: synthesisPrompt,
      config: { temperature: 0.2 },
    });

    return {
      question,
      model,
      answer:
        synthResponse.text?.trim() ||
        "Please check the verified Singapore sources below for the latest details.",
      sourceType: "internet",
      disclaimer: INTERNET_DISCLAIMER,
      citations: [],
      officialCitations: [],
      telegramCitations: [],
      sources: reliableSnippets.map((r) => ({ title: r.title, url: r.url })),
    };
  }

  // 2. Fallback: Gemini Google Search grounding filtered strictly to RELIABLE_SG_DOMAINS
  try {
    const prompt = `You are a Singapore automotive technical assistant for the SAIC ${modelDisplayName(model)} electric MPV.
Use Google Search prioritizing official Cycle & Carriage Singapore, SAIC Maxus, LTA, Sgcarmart, OneShift, CarBuyer Singapore, Motorist Singapore, and The Straits Times.
Answer ONLY in clear, concise English for Singapore owners. Do NOT fabricate facts.

USER QUESTION:
${question}`;

    const response = await generateWithRetry(ai, {
      model: getModelName(),
      contents: prompt,
      config: {
        temperature: 0.2,
        tools: [{ googleSearch: {} }],
      },
    });

    const sources: WebSource[] = [];
    const seenUrls = new Set<string>();
    const candidates = (
      response as unknown as {
        candidates?: Array<{
          groundingMetadata?: {
            groundingChunks?: Array<{
              web?: { uri?: string; title?: string };
            }>;
          };
        }>;
      }
    ).candidates;

    const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    for (const chunk of chunks) {
      const url = chunk.web?.uri?.trim();
      if (!url || seenUrls.has(url) || !isReliableSourceUrl(url)) continue;
      seenUrls.add(url);
      sources.push({
        title: chunk.web?.title?.trim() || new URL(url).hostname,
        url,
      });
    }

    return {
      question,
      model,
      answer:
        response.text?.trim() ||
        "I could not find a verified answer from official or reliable Singapore sources. Please consult an authorised service centre for confirmation.",
      sourceType: "internet",
      disclaimer: INTERNET_DISCLAIMER,
      citations: [],
      officialCitations: [],
      telegramCitations: [],
      sources,
    };
  } catch {
    return {
      question,
      model,
      answer:
        "This question was not covered in the official Owner's Manual, published specification sheets, or Telegram Owner Knowledge Base, and no verified reliable online source could be retrieved right now. Please consult an authorised service centre for confirmation.",
      sourceType: "internet",
      disclaimer: INTERNET_DISCLAIMER,
      citations: [],
      officialCitations: [],
      telegramCitations: [],
      sources: [],
    };
  }
}

/**
 * Full three-tier Singapore MIFA 7 & MIFA 9 Agent pipeline:
 * 1) Official Owner's Manual & Cycle & Carriage Singapore Reference FIRST.
 * 2) SG Maxus Owners Telegram Discussion Knowledge Base SECOND.
 * 3) Strictly Reliable Sources Only Live Internet Search THIRD.
 * Always attaches matching verified YouTube Video Guides when relevant.
 */
export async function askMifaAgent(
  question: string,
  explicitModel: VehicleModel = "both"
): Promise<AnswerResult> {
  const trimmed = question.trim();
  const effectiveModel = detectModelFromQuery(trimmed, explicitModel);
  const videos = matchRelevantVideos(trimmed, effectiveModel, 2);
  const ai = getGenAI();

  // Tier 1: Official Owner's Manual & Cycle & Carriage SG Reference
  const officialStage = await answerFromOfficialSources(
    ai,
    trimmed,
    effectiveModel
  );
  if (officialStage.foundInOfficial) {
    return {
      question: trimmed,
      model: effectiveModel,
      answer: officialStage.answer,
      sourceType: "manual",
      citations: officialStage.citations,
      officialCitations: officialStage.officialCitations,
      telegramCitations: [],
      sources: [],
      videos,
    };
  }

  // Tier 2: SG Maxus Owners Telegram Discussion Knowledge Base
  const telegramStage = await answerFromTelegramOnly(
    ai,
    trimmed,
    effectiveModel
  );
  if (telegramStage.foundInTelegram) {
    return {
      question: trimmed,
      model: effectiveModel,
      answer: telegramStage.answer,
      sourceType: "telegram",
      disclaimer: TELEGRAM_DISCLAIMER,
      citations: [],
      officialCitations: [],
      telegramCitations: telegramStage.telegramCitations,
      sources: [],
      videos,
    };
  }

  // Tier 3: Strictly Reliable Sources Only Live Internet Fallback
  const webResult = await answerFromReliableInternet(
    ai,
    trimmed,
    effectiveModel
  );
  return {
    ...webResult,
    videos,
  };
}

/**
 * Fetches & summarizes the latest verified Singapore MIFA 7 & MIFA 9 updates
 * strictly from RELIABLE_SG_DOMAINS for the daily auto-refresh cron job.
 */
export async function fetchLatestSgUpdates(): Promise<LatestUpdateItem[]> {
  const [mifa7Hits, mifa9Hits] = await Promise.all([
    fetchReliableTavilySnippets("Maxus MIFA 7 Singapore 2026 news price specs", 4),
    fetchReliableTavilySnippets("Maxus MIFA 9 Singapore 2026 news price facelift", 4),
  ]);

  const combined = [...mifa7Hits, ...mifa9Hits];
  const uniqueByUrl = new Map<
    string,
    { title: string; url: string; snippet: string }
  >();
  for (const item of combined) {
    if (!uniqueByUrl.has(item.url)) uniqueByUrl.set(item.url, item);
  }

  const sources = Array.from(uniqueByUrl.values()).slice(0, 6);
  if (sources.length === 0) return [];

  const ai = getGenAI();
  const prompt = `Summarize the latest verified Singapore Maxus MIFA 7 and MIFA 9 news, pricing, servicing, or model updates from the reliable source excerpts below.
Return ONLY valid JSON as an array of at most 5 concise items:
[
  {
    "id": string,
    "model": "mifa7" | "mifa9" | "both",
    "date": string,
    "title": string,
    "summary": string,
    "sourceName": string,
    "sourceUrl": string
  }
]
Use ONLY exact sourceUrl values from the list below. Keep each summary to 1–2 factual sentences in Singapore context (S$, Cycle & Carriage).

SOURCES:
${sources
  .map(
    (s, i) =>
      `${i + 1}. Title: ${s.title}\nURL: ${s.url}\nSnippet: ${s.snippet}`
  )
  .join("\n\n")}`;

  const response = await generateWithRetry(ai, {
    model: getModelName(),
    contents: prompt,
    config: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
  });

  const parsed = parseJsonSafely<LatestUpdateItem[]>(
    response.text?.trim() || "[]"
  );
  if (!Array.isArray(parsed)) return [];

  return parsed
    .filter(
      (item) =>
        item &&
        typeof item.title === "string" &&
        typeof item.summary === "string" &&
        typeof item.sourceUrl === "string" &&
        isReliableSourceUrl(item.sourceUrl)
    )
    .slice(0, 5)
    .map((item, idx) => ({
      id: String(item.id || `sg-live-${idx + 1}`).slice(0, 60),
      model:
        item.model === "mifa7" || item.model === "mifa9" ? item.model : "both",
      date: String(item.date || "Latest").slice(0, 24),
      title: item.title.trim().slice(0, 140),
      summary: item.summary.trim().slice(0, 320),
      sourceName: String(
        item.sourceName || new URL(item.sourceUrl).hostname
      ).slice(0, 60),
      sourceUrl: item.sourceUrl.trim(),
    }));
}

/**
 * Daily check of Singapore public EV charger rates & major hubs from reliable SG sources.
 * Updates typical rates / notes on existing verified hubs and keeps the list accurate.
 */
export async function refreshSingaporeChargers(
  existing: PublicCharger[]
): Promise<PublicCharger[]> {
  const hits = await fetchReliableTavilySnippets(
    "Singapore public EV charging rates 2026 SP Mobility Charge+ Shell Recharge CDG Energy Volt",
    5
  ).catch(() => []);

  if (hits.length === 0) {
    return existing;
  }

  try {
    const ai = getGenAI();
    const prompt = `You are maintaining a Singapore Public EV Chargers table for Maxus MIFA 7 & MIFA 9 drivers.
Review the latest verified Singapore EV charging snippets below and return ONLY valid JSON mapping operator names to updated concise "typicalRate" strings ONLY if the snippets clearly show a newer verified rate; otherwise return {}.
Schema: { [operatorName: string]: string }

CURRENT OPERATORS:
${Array.from(new Set(existing.map((c) => c.operator))).join(", ")}

LATEST VERIFIED SNIPPETS:
${hits.map((h, i) => `${i + 1}. ${h.title} (${h.url})\n${h.snippet}`).join("\n\n")}`;

    const response = await generateWithRetry(ai, {
      model: getModelName(),
      contents: prompt,
      config: { temperature: 0.1, responseMimeType: "application/json" },
    });

    const updates = parseJsonSafely<Record<string, string>>(
      response.text?.trim() || "{}"
    );
    if (!updates || typeof updates !== "object") return existing;

    return existing.map((charger) => {
      const nextRate = updates[charger.operator];
      if (
        typeof nextRate === "string" &&
        nextRate.trim().length >= 4 &&
        nextRate.trim().length <= 50
      ) {
        return { ...charger, typicalRate: nextRate.trim() };
      }
      return charger;
    });
  } catch {
    return existing;
  }
}

/**
 * Groups similar user-asked questions into canonical topics ranked by frequency
 * for the weekly Top 20 FAQ update job.
 */
export async function clusterAndRankQuestions(
  questions: string[],
  maxTopics = 20
): Promise<ClusteredTopic[]> {
  if (questions.length === 0) return [];
  const ai = getGenAI();

  const sample = questions.slice(0, 400);
  const prompt = `You are analyzing user questions submitted to the Singapore Maxus MIFA 7 & MIFA 9 Technical Assistant.
Group semantically identical or very similar questions together into clean, canonical English FAQ questions, assign a short category (e.g., "Charging & Battery", "Driving & Controls", "Safety & ADAS", "Doors, Keys & Access", "Emergency & Troubleshooting", "Maintenance & Service", "Specifications", "MIFA 9", "Singapore Ownership"), and count how many user questions belong to each group.

Return ONLY valid JSON as an array sorted by "count" descending (at most ${maxTopics} items):
[
  { "canonicalQuestion": string, "category": string, "count": number }
]

USER QUESTIONS (${sample.length} total):
${sample.map((q, i) => `${i + 1}. ${q}`).join("\n")}`;

  const response = await generateWithRetry(ai, {
    model: getModelName(),
    contents: prompt,
    config: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
  });

  const parsed = parseJsonSafely<ClusteredTopic[]>(
    response.text?.trim() || "[]"
  );
  if (!Array.isArray(parsed)) return [];

  return parsed
    .filter(
      (item) =>
        item &&
        typeof item.canonicalQuestion === "string" &&
        item.canonicalQuestion.trim().length > 4
    )
    .sort((a, b) => Number(b.count || 0) - Number(a.count || 0))
    .slice(0, maxTopics)
    .map((item) => ({
      canonicalQuestion: item.canonicalQuestion.trim(),
      category: String(item.category || "General").trim(),
      count: Math.max(1, Number(item.count || 1)),
    }));
}
