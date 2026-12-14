export type AnswerSourceType = "manual" | "telegram" | "internet" | "unknown";

export interface ManualChunk {
  id: string;
  pageStart: number;
  pageEnd: number;
  chapter: string;
  section: string;
  text: string;
}

export interface ManualIndex {
  manualTitle: string;
  totalPdfPages: number;
  indexedPages: number;
  totalChunks: number;
  chapters: string[];
  chunks: ManualChunk[];
}

export interface TelegramChunk {
  id: string;
  chapter: string;
  section: string;
  text: string;
}

export interface TelegramIndex {
  title: string;
  source: string;
  market: string;
  compiled: string;
  totalSections: number;
  chunks: TelegramChunk[];
}

export interface ManualCitation {
  section: string;
  page: number;
}

export interface TelegramCitation {
  id: string;
  section: string;
}

export interface WebSource {
  title: string;
  url: string;
}

export interface AnswerResult {
  question: string;
  answer: string;
  sourceType: AnswerSourceType;
  disclaimer?: string;
  citations: ManualCitation[];
  telegramCitations: TelegramCitation[];
  sources: WebSource[];
}

export interface FaqItem {
  rank: number;
  category: string;
  question: string;
  answer: string;
  sourceType: "manual" | "telegram" | "internet";
  citations: ManualCitation[];
  telegramCitations?: TelegramCitation[];
  sources: WebSource[];
  askCount: number;
  isSeeded: boolean;
}

export interface FaqPayload {
  faqs: FaqItem[];
  lastUpdatedAt: string;
  totalQuestionsProcessed: number;
  storageMode: "supabase" | "local";
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: string;
}
