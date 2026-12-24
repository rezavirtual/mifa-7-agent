export type VehicleModel = "both" | "mifa7" | "mifa9";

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

export interface OfficialSgSection {
  id: string;
  model: VehicleModel;
  category: string;
  section: string;
  sourceName: string;
  sourceUrl: string;
  text: string;
}

export interface OfficialSgKb {
  title: string;
  updatedAt: string;
  market: string;
  sections: OfficialSgSection[];
}

export interface ManualCitation {
  section: string;
  page: number;
}

export interface OfficialSgCitation {
  id: string;
  section: string;
  sourceName: string;
  sourceUrl: string;
}

export interface TelegramCitation {
  id: string;
  section: string;
}

export interface WebSource {
  title: string;
  url: string;
}

export interface VideoGuide {
  id: string;
  model: "mifa7" | "mifa9";
  category: string;
  title: string;
  channel: string;
  youtubeId: string;
  url: string;
  published: string;
  summary: string;
  tags: string[];
}

export interface LatestUpdateItem {
  id: string;
  model: VehicleModel;
  date: string;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
}

export interface LatestUpdatesPayload {
  lastUpdatedAt: string;
  items: LatestUpdateItem[];
}

export interface AnswerResult {
  question: string;
  model: VehicleModel;
  answer: string;
  sourceType: AnswerSourceType;
  disclaimer?: string;
  citations: ManualCitation[];
  officialCitations: OfficialSgCitation[];
  telegramCitations: TelegramCitation[];
  sources: WebSource[];
  videos: VideoGuide[];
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

export interface PublicCharger {
  id: string;
  name: string;
  address: string;
  region: "Central" | "East" | "West" | "North" | "Northeast";
  operator: string;
  speedType: "DC Fast" | "AC Standard";
  powerKw: string;
  connectors: string[];
  appName: string;
  typicalRate: string;
  mifaNote: string;
}

export interface PublicChargersPayload {
  lastRefreshedAt: string;
  chargers: PublicCharger[];
}

export interface PublicCarpark {
  id: string;
  name: string;
  address: string;
  region: "Central" | "East" | "West" | "North" | "Northeast";
  category: string;
  parkingRate: string;
  heightLimit: string;
  evAvailability: string;
  sourceUrl: string;
  sourceName: string;
  notes: string;
}

