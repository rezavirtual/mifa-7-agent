import fs from "node:fs";
import path from "node:path";
import type { ManualChunk, ManualIndex } from "./types";

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "can",
  "could", "do", "does", "for", "from", "has", "have", "he", "her", "hers",
  "him", "his", "how", "i", "if", "in", "into", "is", "it", "its", "may",
  "me", "might", "must", "my", "no", "not", "of", "on", "or", "our", "shall",
  "should", "so", "such", "than", "that", "the", "their", "them", "then",
  "there", "these", "they", "this", "to", "under", "up", "was", "we", "were",
  "what", "when", "where", "which", "who", "why", "will", "with", "would",
  "you", "your", "mifa", "maxus", "car", "vehicle",
]);

// Helpful domain synonyms so natural owner questions match official manual terms
const SYNONYM_MAP: Record<string, string[]> = {
  trunk: ["tailgate", "luggage"],
  boot: ["tailgate", "luggage"],
  bonnet: ["hood", "front", "compartment"],
  hood: ["bonnet", "front", "compartment"],
  tyre: ["tire"],
  tyres: ["tire", "tires"],
  tires: ["tire"],
  tpms: ["tire", "pressure", "monitoring", "tmps"],
  fob: ["remote", "key", "peps"],
  keyless: ["peps", "remote", "key"],
  ac: ["air", "conditioning", "slow", "charging"],
  aircon: ["air", "conditioning"],
  regen: ["energy", "recovery", "recycling", "deceleration"],
  regenerative: ["energy", "recovery", "recycling", "deceleration"],
  v2l: ["exterior", "discharge", "discharging"],
  handbrake: ["epb", "parking", "brake"],
  parkingbrake: ["epb", "parking", "brake"],
  flat: ["tire", "repair", "kit", "puncture"],
  puncture: ["tire", "repair", "kit", "flat"],
  jumpstart: ["jump", "start", "battery", "12v"],
  fusebox: ["fuse", "replacement", "box"],
  fuses: ["fuse", "replacement"],
  wiper: ["wiper", "blade", "windshield"],
  wipers: ["wiper", "blade", "windshield"],
  lights: ["lamp", "headlamp", "indicator", "warning"],
  light: ["lamp", "indicator", "warning"],
  warning: ["warning", "light", "lamp", "indicator", "fault"],
  range: ["driving", "range", "wltp", "battery"],
  charge: ["charging", "charger", "inlet", "connector"],
  charger: ["charging", "inlet", "connector"],
  specs: ["parameters", "dimension", "motor", "weight"],
  dimensions: ["dimension", "length", "width", "height", "wheelbase"],
  tow: ["towing", "trailer"],
};

export interface ScoredChunk {
  chunk: ManualChunk;
  score: number;
}

interface IndexedDoc {
  chunk: ManualChunk;
  tf: Map<string, number>;
  sectionTokens: Set<string>;
  length: number;
}

let cachedIndex: {
  meta: ManualIndex;
  docs: IndexedDoc[];
  df: Map<string, number>;
  avgDocLen: number;
} | null = null;

export function tokenize(text: string): string[] {
  const raw = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return raw.filter((tok) => tok.length > 1 && !STOPWORDS.has(tok));
}

function expandQueryTokens(tokens: string[]): string[] {
  const expanded = [...tokens];
  for (const tok of tokens) {
    const syns = SYNONYM_MAP[tok];
    if (syns) {
      for (const s of syns) {
        if (!expanded.includes(s)) {
          expanded.push(s);
        }
      }
    }
  }
  return expanded;
}

function loadIndex() {
  if (cachedIndex) return cachedIndex;

  const indexPath = path.join(process.cwd(), "data", "manual-index.json");
  const raw = fs.readFileSync(indexPath, "utf-8");
  const meta = JSON.parse(raw) as ManualIndex;

  const df = new Map<string, number>();
  const docs: IndexedDoc[] = [];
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

  cachedIndex = {
    meta,
    docs,
    df,
    avgDocLen: docs.length > 0 ? totalLen / docs.length : 1,
  };
  return cachedIndex;
}

export function getManualMeta(): Pick<
  ManualIndex,
  "manualTitle" | "totalPdfPages" | "indexedPages" | "totalChunks" | "chapters"
> {
  const { meta } = loadIndex();
  return {
    manualTitle: meta.manualTitle,
    totalPdfPages: meta.totalPdfPages,
    indexedPages: meta.indexedPages,
    totalChunks: meta.totalChunks,
    chapters: meta.chapters,
  };
}

export interface ManualPageDetail {
  page: number;
  pdfPage: number;
  chapter: string;
  section: string;
  text: string;
}

export function getManualPage(page: number): ManualPageDetail | null {
  if (!Number.isInteger(page) || page < 1 || page > 260) return null;
  const { meta } = loadIndex();
  const matching = meta.chunks.filter(
    (c) => c.pageStart <= page && c.pageEnd >= page
  );
  if (matching.length === 0) return null;

  const first = matching[0];
  const combinedText = matching.map((c) => c.text).join("\n\n");

  return {
    page,
    // Manual page 1 corresponds to PDF page 9 (8 front-matter/TOC pages)
    pdfPage: page + 8,
    chapter: first.chapter,
    section: first.section,
    text: combinedText,
  };
}

/**
 * Hybrid BM25 + section-title + phrase search over the indexed Mifa 7 manual.
 */
export function searchManual(query: string, topK = 8): ScoredChunk[] {
  const { docs, df, avgDocLen } = loadIndex();
  const baseTokens = tokenize(query);
  if (baseTokens.length === 0) return [];

  const queryTokens = expandQueryTokens(baseTokens);
  const baseSet = new Set(baseTokens);
  const lowerQuery = query.toLowerCase();

  const N = docs.length;
  const k1 = 1.5;
  const b = 0.75;

  const scored: ScoredChunk[] = [];

  for (const doc of docs) {
    let score = 0;
    let matchedBaseTerms = 0;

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
        matchedBaseTerms += 1;
        if (doc.sectionTokens.has(term)) {
          score += 1.4;
        }
      }
    }

    if (score > 0) {
      // Bonus for matching multiple distinct query terms in the same page
      if (baseSet.size > 1 && matchedBaseTerms > 1) {
        score *= 1 + 0.12 * (matchedBaseTerms - 1);
      }

      // Exact short-phrase bonus for technical acronyms or multi-word phrases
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
