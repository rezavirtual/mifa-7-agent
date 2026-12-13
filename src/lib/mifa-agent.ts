import { GoogleGenAI } from "@google/genai";
import { searchManual } from "./manual-search";
import type { AnswerResult, ManualCitation, WebSource } from "./types";

export const INTERNET_DISCLAIMER =
  "This answer was not found in the Maxus Mifa 7 Owner's Manual. It was retrieved from the internet — please verify with an authorized SAIC Maxus Service Dealer.";

interface ManualStageResponse {
  foundInManual: boolean;
  answer: string;
  citations: ManualCitation[];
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

/**
 * Stage 2: Internet fallback using Gemini Google Search grounding with source extraction.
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
    sources,
  };
}

/**
 * Full two-stage Mifa Agent pipeline:
 * 1) Strictly check the official Maxus Mifa 7 Owner's Manual first.
 * 2) If not found in the manual, search the internet and clearly inform the user with sources.
 */
export async function askMifaAgent(question: string): Promise<AnswerResult> {
  const trimmed = question.trim();
  const ai = getGenAI();

  const manualStage = await answerFromManualOnly(ai, trimmed);
  if (manualStage.foundInManual) {
    return {
      question: trimmed,
      answer: manualStage.answer,
      sourceType: "manual",
      citations: manualStage.citations,
      sources: [],
    };
  }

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
