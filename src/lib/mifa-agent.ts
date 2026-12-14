import { GoogleGenAI } from "@google/genai";
import { searchManual } from "./manual-search";
import { searchTelegramKb } from "./telegram-search";
import type {
  AnswerResult,
  ManualCitation,
  TelegramCitation,
  WebSource,
} from "./types";

export const TELEGRAM_DISCLAIMER =
  "This answer was not found in the Maxus Mifa 7 Owner's Manual. It is sourced from the SG Maxus Owners Telegram Group Knowledge Base (owner community reports, Jun 2024 – Dec 2026) — please verify with an authorized SAIC Maxus Service Dealer.";

export const INTERNET_DISCLAIMER =
  "This answer was not found in the Maxus Mifa 7 Owner's Manual or the Telegram Owner Discussion knowledge base. It was retrieved from the internet — please verify with an authorized SAIC Maxus Service Dealer.";

interface ManualStageResponse {
  foundInManual: boolean;
  answer: string;
  citations: ManualCitation[];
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

/**
 * Stage 1: Strictly answer using ONLY the retrieved Maxus Mifa 7 Owner's Manual excerpts.
 */
async function answerFromManualOnly(
  ai: GoogleGenAI,
  question: string
): Promise<ManualStageResponse> {
  const retrieved = searchManual(question, 10);
  if (retrieved.length === 0) {
    return { foundInManual: false, answer: "", citations: [] };
  }

  const contextBlock = retrieved
    .map(
      (item, idx) =>
        `[Excerpt ${idx + 1} | Page ${item.chunk.pageStart} | Section: ${item.chunk.section}]\n${item.chunk.text}`
    )
    .join("\n\n");

  const prompt = `You are the official SAIC Maxus Mifa 7 Technical Assistant.
Answer the user's question STRICTLY and EXCLUSIVELY based on the provided Owner's Manual excerpts below.

RULES:
1. Respond ONLY in clear, helpful English.
2. Do NOT use any outside knowledge, assumptions, or information not explicitly stated in the excerpts.
3. If the excerpts do NOT contain enough information to directly answer the user's question, set "foundInManual" to false and "answer" to "".
4. If found in the excerpts, set "foundInManual" to true, give a clear, practical, accurate answer (include safety warnings or step-by-step instructions when present in the manual), and list the exact "citations" ({ "section", "page" }) from the excerpts you used.
5. Return ONLY valid JSON with this exact schema:
{
  "foundInManual": boolean,
  "answer": string,
  "citations": [{ "section": string, "page": number }]
}

USER QUESTION:
${question}

MANUAL EXCERPTS:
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
  const parsed = parseJsonSafely<ManualStageResponse>(text);

  if (!parsed || typeof parsed.foundInManual !== "boolean") {
    return { foundInManual: false, answer: "", citations: [] };
  }

  if (!parsed.foundInManual || !parsed.answer?.trim()) {
    return { foundInManual: false, answer: "", citations: [] };
  }

  // Deduplicate and sanitize citations
  const seen = new Set<string>();
  const validPages = new Set(retrieved.map((r) => r.chunk.pageStart));
  const citations: ManualCitation[] = [];

  for (const c of parsed.citations ?? []) {
    const page = Number(c.page);
    if (!Number.isFinite(page) || !validPages.has(page)) continue;
    const key = `${page}`;
    if (seen.has(key)) continue;
    seen.add(key);
    citations.push({
      section: String(c.section || "Owner's Manual").slice(0, 120),
      page,
    });
  }

  // Ensure at least the top matched manual page is cited if Gemini omitted citations
  if (citations.length === 0 && retrieved.length > 0) {
    citations.push({
      section: retrieved[0].chunk.section,
      page: retrieved[0].chunk.pageStart,
    });
  }

  return {
    foundInManual: true,
    answer: parsed.answer.trim(),
    citations,
  };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractRealUrl(rawHref: string): string | null {
  const cleaned = rawHref.replace(/&amp;/g, "&").trim();
  try {
    if (cleaned.includes("uddg=")) {
      const full = cleaned.startsWith("//")
        ? `https:${cleaned}`
        : cleaned.startsWith("/")
        ? `https://duckduckgo.com${cleaned}`
        : cleaned;
      const parsed = new URL(full);
      const target = parsed.searchParams.get("uddg");
      if (target && /^https?:\/\//i.test(target)) return target;
    }
    if (/^https?:\/\//i.test(cleaned)) return cleaned;
  } catch {
    // ignore malformed URLs
  }
  return null;
}

async function fetchTavilySnippets(
  question: string
): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) return [];

  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query: `SAIC Maxus Mifa 7 ${question}`,
      search_depth: "basic",
      max_results: 5,
    }),
    signal: AbortSignal.timeout(9000),
  });

  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };

  return (data.results ?? [])
    .filter((r) => r.url && r.content)
    .slice(0, 5)
    .map((r) => ({
      title: (r.title || new URL(r.url!).hostname).trim(),
      url: r.url!.trim(),
      snippet: r.content!.trim().slice(0, 600),
    }));
}

async function fetchWikipediaSnippets(
  question: string
): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const query = `Maxus Mifa 7 ${question}`.slice(0, 120);
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&srlimit=3&format=json&origin=*`;

  const res = await fetch(url, {
    headers: { "User-Agent": "Mifa7TechnicalAssistant/1.0" },
    signal: AbortSignal.timeout(6000),
  });

  if (!res.ok) return [];
  const data = (await res.json()) as {
    query?: { search?: Array<{ title?: string; snippet?: string }> };
  };

  return (data.query?.search ?? [])
    .filter((item) => item.title && /mifa|maxus/i.test(`${item.title} ${item.snippet || ""}`))
    .map((item) => ({
      title: `${item.title} — Wikipedia`,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(
        item.title!.replace(/\s+/g, "_")
      )}`,
      snippet: decodeHtmlEntities(item.snippet || ""),
    }));
}

async function fetchWebSnippets(
  question: string
): Promise<Array<{ title: string; url: string; snippet: string }>> {
  // 1. Prefer Tavily Search API when configured (free 1,000 searches/month, never blocked on Vercel)
  const tavilyResults = await fetchTavilySnippets(question).catch(() => []);
  if (tavilyResults.length > 0) return tavilyResults;

  // 2. Fallback: DuckDuckGo HTML
  const query = `Maxus Mifa 7 ${question}`;
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (res.ok) {
      const html = await res.text();
      const results: Array<{ title: string; url: string; snippet: string }> =
        [];
      const seen = new Set<string>();

      const linkRegex =
        /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      const snippetRegex =
        /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/div>/gi;

      const links: Array<{ href: string; title: string }> = [];
      let m: RegExpExecArray | null;
      while ((m = linkRegex.exec(html)) !== null && links.length < 8) {
        links.push({ href: m[1], title: decodeHtmlEntities(m[2]) });
      }

      const snippets: string[] = [];
      while ((m = snippetRegex.exec(html)) !== null && snippets.length < 8) {
        snippets.push(decodeHtmlEntities(m[1] || m[2] || ""));
      }

      for (let i = 0; i < links.length && results.length < 5; i++) {
        const realUrl = extractRealUrl(links[i].href);
        if (!realUrl || seen.has(realUrl)) continue;
        seen.add(realUrl);
        results.push({
          title: links[i].title || new URL(realUrl).hostname,
          url: realUrl,
          snippet: snippets[i] || "",
        });
      }

      if (results.length > 0) return results;
    }
  } catch {
    // Fall through to Wikipedia
  }

  // 3. Last-resort no-key fallback: Wikipedia API
  return fetchWikipediaSnippets(question).catch(() => []);
}

/**
 * Stage 2: Internet fallback using Gemini Google Search grounding, with
 * automatic fallback to live DuckDuckGo web snippets + standard Gemini synthesis
 * if Google Search grounding hits free-tier quota limits (429).
 */
async function answerFromInternet(
  ai: GoogleGenAI,
  question: string
): Promise<AnswerResult> {
  const prompt = `You are a helpful automotive technical assistant for the SAIC Maxus Mifa 7 (electric MPV).
The user's question could not be found in the official Maxus Mifa 7 Owner's Manual.
Use Google Search to find accurate, up-to-date information specifically about the Maxus Mifa 7 to answer the question.

RULES:
1. Answer ONLY in clear, concise English.
2. Focus specifically on the SAIC Maxus Mifa 7 (do not confuse it with Mifa 9 unless clearly noted).
3. Do NOT fabricate facts. If reliable information cannot be found online either, clearly state that and recommend contacting an authorized SAIC Maxus Service Dealer.
4. Keep the answer practical and easy to read.

USER QUESTION:
${question}`;

  try {
    const response = await generateWithRetry(ai, {
      model: getModelName(),
      contents: prompt,
      config: {
        temperature: 0.2,
        tools: [{ googleSearch: {} }],
      },
    });

    const answer =
      response.text?.trim() ||
      "I could not find a reliable answer in either the Maxus Mifa 7 Owner's Manual or online sources. Please contact an authorized SAIC Maxus Service Dealer for assistance.";

    // Extract grounding sources from Gemini response metadata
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
      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      sources.push({
        title: chunk.web?.title?.trim() || new URL(url).hostname,
        url,
      });
    }

    return {
      question,
      answer,
      sourceType: "internet",
      disclaimer: INTERNET_DISCLAIMER,
      citations: [],
      telegramCitations: [],
      sources,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isQuotaOrToolError =
      msg.includes("429") ||
      msg.includes("quota") ||
      msg.includes("RESOURCE_EXHAUSTED") ||
      msg.includes("googleSearch") ||
      msg.includes("Search Grounding");

    if (!isQuotaOrToolError) {
      throw err;
    }

    // Free-tier fallback: fetch live web snippets and summarize with standard Gemini
    const webResults = await fetchWebSnippets(question).catch(() => []);
    if (webResults.length === 0) {
      return {
        question,
        answer:
          "This information was not found in the Maxus Mifa 7 Owner's Manual or the Telegram Owner Discussion knowledge base, and live web search is temporarily unavailable. Please check an authorized SAIC Maxus dealer or website for the latest details.",
        sourceType: "internet",
        disclaimer: INTERNET_DISCLAIMER,
        citations: [],
        telegramCitations: [],
        sources: [],
      };
    }

    const webContext = webResults
      .map(
        (r, i) =>
          `[Web Source ${i + 1}] ${r.title}\nURL: ${r.url}\nSnippet: ${r.snippet}`
      )
      .join("\n\n");

    const synthesisPrompt = `You are a helpful automotive assistant for the SAIC Maxus Mifa 7.
The user's question was NOT found in the official Owner's Manual or the Telegram Owner Discussion knowledge base. Answer the question in clear, concise English using ONLY the live web search snippets below.
Do NOT invent numbers or facts that are not in the snippets. If the snippets only give partial details, state what is known and advise checking an authorized SAIC Maxus dealer for confirmation.

USER QUESTION:
${question}

WEB SEARCH RESULTS:
${webContext}`;

    const synthResponse = await generateWithRetry(ai, {
      model: getModelName(),
      contents: synthesisPrompt,
      config: { temperature: 0.2 },
    });

    return {
      question,
      answer:
        synthResponse.text?.trim() ||
        "Please check the web sources below for the latest information on the Maxus Mifa 7.",
      sourceType: "internet",
      disclaimer: INTERNET_DISCLAIMER,
      citations: [],
      telegramCitations: [],
      sources: webResults.map((r) => ({ title: r.title, url: r.url })),
    };
  }
}

/**
 * Stage 2: Strictly answer using ONLY the retrieved SG Maxus Owners Telegram Group
 * Knowledge Base sections (secondary source after the Official Owner's Manual).
 */
async function answerFromTelegramOnly(
  ai: GoogleGenAI,
  question: string
): Promise<{ foundInTelegram: boolean; answer: string; telegramCitations: TelegramCitation[] }> {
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

  const prompt = `You are the SAIC Maxus Mifa 7 Technical Assistant.
The user's question was NOT found in the official Owner's Manual. Now check whether the retrieved excerpts from the **SG Maxus Owners Telegram Group Knowledge Base** directly answer the question.

RULES:
1. Respond ONLY in clear, helpful English using EXCLUSIVELY the Telegram Knowledge Base excerpts below.
2. Do NOT guess or use outside knowledge. If the excerpts do NOT directly answer the user's question, set "foundInTelegram" to false and "answer" to "".
3. Preserve reliability tags when present ([C&C-CONFIRMED], [CONSENSUS], [SINGLE REPORT], [DISPUTED], [AI-RELAYED]). For [DISPUTED] topics, mention the differing views fairly rather than stating one side as settled fact.
4. Mention relevant dates, vehicle variant (Luxury/Premium/Elite/Premium 2026), and member/message attributions (e.g. [Name, YYYY-MM-DD, #msgID]) when helpful.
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
 * Full three-tier Mifa Agent pipeline:
 * 1) Official Maxus Mifa 7 Owner's Manual FIRST.
 * 2) SG Maxus Owners Telegram Discussion Knowledge Base SECOND.
 * 3) Live Internet Search THIRD (with disclaimer and source links).
 */
export async function askMifaAgent(question: string): Promise<AnswerResult> {
  const trimmed = question.trim();
  const ai = getGenAI();

  // Tier 1: Official Owner's Manual
  const manualStage = await answerFromManualOnly(ai, trimmed);
  if (manualStage.foundInManual) {
    return {
      question: trimmed,
      answer: manualStage.answer,
      sourceType: "manual",
      citations: manualStage.citations,
      telegramCitations: [],
      sources: [],
    };
  }

  // Tier 2: Telegram Owner Discussion Knowledge Base
  const telegramStage = await answerFromTelegramOnly(ai, trimmed);
  if (telegramStage.foundInTelegram) {
    return {
      question: trimmed,
      answer: telegramStage.answer,
      sourceType: "telegram",
      disclaimer: TELEGRAM_DISCLAIMER,
      citations: [],
      telegramCitations: telegramStage.telegramCitations,
      sources: [],
    };
  }

  // Tier 3: Live Internet Search
  return answerFromInternet(ai, trimmed);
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
  const prompt = `You are analyzing user questions submitted to the Maxus Mifa 7 Technical Assistant.
Group semantically identical or very similar questions together into clean, canonical English FAQ questions, assign a short category (e.g., "Charging & Battery", "Driving & Controls", "Safety & ADAS", "Doors, Keys & Access", "Emergency & Troubleshooting", "Maintenance & Service", "Specifications", "Infotainment & Connectivity"), and count how many user questions belong to each group.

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

  const parsed = parseJsonSafely<ClusteredTopic[]>(response.text?.trim() || "[]");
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
