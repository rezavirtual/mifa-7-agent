import fs from "node:fs";
import path from "node:path";
import { tokenize } from "./manual-search";
import type {
  OfficialSgKb,
  OfficialSgSection,
  VehicleModel,
  VideoGuide,
} from "./types";

let cachedOfficialKb: OfficialSgKb | null = null;
let cachedVideos: VideoGuide[] | null = null;

export function loadOfficialSgKb(): OfficialSgKb {
  if (cachedOfficialKb) return cachedOfficialKb;
  const kbPath = path.join(process.cwd(), "data", "sg-official-kb.json");
  cachedOfficialKb = JSON.parse(fs.readFileSync(kbPath, "utf-8")) as OfficialSgKb;
  return cachedOfficialKb;
}

export function getAllVideoGuides(): VideoGuide[] {
  if (cachedVideos) return cachedVideos;
  const vPath = path.join(process.cwd(), "data", "video-guides.json");
  cachedVideos = JSON.parse(fs.readFileSync(vPath, "utf-8")) as VideoGuide[];
  return cachedVideos;
}

export function detectModelFromQuery(
  query: string,
  explicitModel: VehicleModel = "both"
): VehicleModel {
  if (explicitModel === "mifa7" || explicitModel === "mifa9") {
    return explicitModel;
  }
  const lower = query.toLowerCase();
  const mentions7 = /\bmifa\s*7\b/.test(lower);
  const mentions9 = /\bmifa\s*9\b/.test(lower);
  if (mentions9 && !mentions7) return "mifa9";
  if (mentions7 && !mentions9) return "mifa7";
  return "both";
}

/**
 * Searches the Official Cycle & Carriage Singapore / SAIC Maxus KB for MIFA 7 & MIFA 9.
 */
export function searchOfficialSgKb(
  query: string,
  model: VehicleModel = "both",
  topK = 4
): Array<{ section: OfficialSgSection; score: number }> {
  const kb = loadOfficialSgKb();
  const tokens = tokenize(query);
  const lowerQuery = query.toLowerCase();

  const scored: Array<{ section: OfficialSgSection; score: number }> = [];

  for (const sec of kb.sections) {
    // Filter strictly when a specific model is targeted
    if (model === "mifa7" && sec.model === "mifa9") continue;
    if (model === "mifa9" && sec.model === "mifa7") continue;

    const hay = `${sec.section} ${sec.category} ${sec.text}`.toLowerCase();
    let score = 0;

    for (const tok of tokens) {
      if (hay.includes(tok)) {
        score += sec.section.toLowerCase().includes(tok) ? 2.5 : 1.0;
      }
    }

    if (
      (model === "mifa9" && sec.model === "mifa9") ||
      (model === "mifa7" && sec.model === "mifa7")
    ) {
      score += 1.2;
    }

    if (
      (lowerQuery.includes("compare") || lowerQuery.includes("vs")) &&
      sec.id === "sg-mifa7-vs-mifa9"
    ) {
      score += 4.0;
    }

    if (
      (lowerQuery.includes("service") ||
        lowerQuery.includes("servicing") ||
        lowerQuery.includes("maintenance") ||
        lowerQuery.includes("coolant")) &&
      sec.id === "sg-servicing-pricing"
    ) {
      score += 3.5;
    }

    if (score > 0) {
      scored.push({ section: sec, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

/**
 * Finds the most relevant verified YouTube Video Guides for a question & model.
 */
export function matchRelevantVideos(
  query: string,
  model: VehicleModel = "both",
  limit = 2
): VideoGuide[] {
  const videos = getAllVideoGuides();
  const tokens = tokenize(query);
  const lower = query.toLowerCase();

  const scored: Array<{ video: VideoGuide; score: number }> = [];

  for (const v of videos) {
    if (model === "mifa7" && v.model !== "mifa7") continue;
    if (model === "mifa9" && v.model !== "mifa9") continue;

    const hay = `${v.title} ${v.category} ${v.summary} ${v.tags.join(" ")}`.toLowerCase();
    let score = 0;

    for (const tok of tokens) {
      if (hay.includes(tok)) {
        score += v.tags.some((t) => t.includes(tok)) ? 2.2 : 1.0;
      }
    }

    // Topic boosts
    if (/charg|battery|kwh|11\s*kw|dc|ac/.test(lower) && v.category === "Charging & Battery") {
      score += 3.0;
    }
    if (/seat|interior|cabin|3rd|third|boot|controls|screen|infotainment/.test(lower) && v.category === "Interior & Features") {
      score += 2.5;
    }
    if (/elite|cat\s*a|review|singapore|price|compare|vs/.test(lower) && v.category === "Review & Walkthrough") {
      score += 1.5;
    }

    if (score >= 1.5) {
      scored.push({ video: v, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length > 0) {
    return scored.slice(0, limit).map((s) => s.video);
  }

  // If no strong keyword match, return 1 top overview video for the selected model
  if (model === "mifa9") {
    return videos.filter((v) => v.model === "mifa9").slice(0, 1);
  }
  if (model === "mifa7") {
    return videos.filter((v) => v.model === "mifa7").slice(0, 1);
  }
  return [];
}
