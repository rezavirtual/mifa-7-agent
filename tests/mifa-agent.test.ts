import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getManualMeta,
  getManualPage,
  searchManual,
} from "../src/lib/manual-search";
import {
  checkRateLimit,
  getSeedFaqs,
  getTopFaqs,
  logQuestion,
  normalizeQuestion,
} from "../src/lib/storage";

describe("Manual Index & BM25 Retrieval", () => {
  it("loads all indexed pages from the Maxus Mifa 7 Owner's Manual", () => {
    const meta = getManualMeta();
    assert.equal(meta.totalPdfPages, 259);
    assert.ok(meta.indexedPages >= 245, "Expected at least 245 indexed pages");
    assert.ok(meta.totalChunks >= 245, "Expected at least 245 indexed chunks");
  });

  it("returns full verbatim page content and PDF page number via getManualPage()", () => {
    const page138 = getManualPage(138);
    assert.ok(page138, "Expected page 138 to exist");
    assert.equal(page138.page, 138);
    assert.equal(page138.pdfPage, 146);
    assert.match(page138.text, /9\.5 hours/i);
    assert.equal(getManualPage(999), null);
  });

  const testCases: Array<{ query: string; expectedPages: number[] }> = [
    { query: "Where is the VIN number located?", expectedPages: [3, 4] },
    { query: "How long does slow charging take?", expectedPages: [138, 134] },
    { query: "How do I engage and release EPB parking brake?", expectedPages: [147, 148] },
    { query: "Yellow TPMS tire pressure warning light", expectedPages: [71, 72] },
    { query: "How to disconnect 12V battery for jump start", expectedPages: [212, 213] },
    { query: "Where are the fuse boxes located?", expectedPages: [214, 215, 216] },
    { query: "Trailer towing warranty and weight limits", expectedPages: [194, 195] },
    { query: "What are the exterior dimensions length width wheelbase?", expectedPages: [244] },
  ];

  for (const tc of testCases) {
    it(`retrieves relevant manual pages for: "${tc.query}"`, () => {
      const results = searchManual(tc.query, 8);
      assert.ok(results.length > 0, "Expected at least one matching chunk");
      const returnedPages = results.map((r) => r.chunk.pageStart);
      const hit = tc.expectedPages.some((p) => returnedPages.includes(p));
      assert.ok(
        hit,
        `Expected one of [${tc.expectedPages.join(", ")}] in top 8 pages [${returnedPages.join(", ")}]`
      );
    });
  }
});

import {
  getTelegramMeta,
  getTelegramSection,
  searchTelegramKb,
} from "../src/lib/telegram-search";

describe("Telegram Discussion Knowledge Base & Retrieval", () => {
  it("loads all indexed sections from the SG Maxus Owners Telegram Knowledge Base", () => {
    const meta = getTelegramMeta();
    assert.ok(meta.totalSections >= 35, "Expected at least 35 Telegram KB sections");
  });

  it("retrieves battery chemistry (NCM vs LFP) section accurately", () => {
    const results = searchTelegramKb("Is the Mifa 7 battery NCM or LFP?", 5);
    assert.ok(results.length > 0);
    const hit = results.some((r) => /ncm|chemistry/i.test(r.chunk.section));
    assert.ok(hit, "Expected battery chemistry section in top 5 results");
  });

  it("retrieves HiMaxus app / Malaysia charging / AEB false trigger sections", () => {
    const hiMaxus = searchTelegramKb("Does Luxury variant have HiMaxus app?", 5);
    assert.ok(hiMaxus.some((r) => /himaxus|variant/i.test(r.chunk.section)));

    const aeb = searchTelegramKb("AEB false emergency braking triggers", 5);
    assert.ok(aeb.some((r) => /aeb/i.test(r.chunk.section)));

    const section = getTelegramSection(hiMaxus[0].chunk.id);
    assert.ok(section && section.text.length > 30);
  });
});

describe("Seeded Top 20 FAQ & Local Storage Fallback", () => {
  it("has exactly 20 valid seeded FAQs with citations", () => {
    const seeds = getSeedFaqs();
    assert.equal(seeds.length, 20);
    for (let i = 0; i < seeds.length; i++) {
      assert.equal(seeds[i].rank, i + 1);
      assert.equal(seeds[i].sourceType, "manual");
      assert.ok(seeds[i].citations.length > 0);
      assert.ok(seeds[i].question.length > 10);
      assert.ok(seeds[i].answer.length > 20);
    }
  });

  it("normalizes questions consistently", () => {
    assert.equal(
      normalizeQuestion("  How do I reset TPMS?! "),
      "how do i reset tpms"
    );
  });

  it("loads Top 20 FAQs and logs questions in local fallback mode", async () => {
    const payload = await getTopFaqs();
    assert.equal(payload.faqs.length, 20);
    await logQuestion("Test question about Mifa 7 charging", "manual");
  });

  it("enforces per-IP rate limiting", async () => {
    process.env.RATE_LIMIT_MAX = "2";
    process.env.RATE_LIMIT_WINDOW_SECONDS = "60";
    const testIp = `test-ip-${Date.now()}`;

    const r1 = await checkRateLimit(testIp);
    const r2 = await checkRateLimit(testIp);
    const r3 = await checkRateLimit(testIp);

    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, false);
    assert.equal(r3.remaining, 0);
  });
});

import { isReliableSourceUrl } from "../src/lib/reliable-sources";
import {
  detectModelFromQuery,
  getAllVideoGuides,
  matchRelevantVideos,
  searchOfficialSgKb,
} from "../src/lib/sg-official-search";
import { getSeedUpdates } from "../src/lib/storage";

describe("Singapore Reliable Sources, MIFA 9 Official KB & YouTube Guides", () => {
  it("allows only verified reliable Singapore & official domains", () => {
    assert.equal(
      isReliableSourceUrl("https://www.cyclecarriage.com/sg/maxus/mifa9"),
      true
    );
    assert.equal(
      isReliableSourceUrl("https://www.sgcarmart.com/new-cars/info/21733/maxus-mifa-9-electric"),
      true
    );
    assert.equal(
      isReliableSourceUrl("https://www.straitstimes.com/life/motoring/maxus"),
      true
    );
    assert.equal(
      isReliableSourceUrl("https://random-unverified-car-blog.xyz/mifa9"),
      false
    );
  });

  it("auto-detects MIFA 7 vs MIFA 9 from user questions", () => {
    assert.equal(detectModelFromQuery("What is the MIFA 9 height?"), "mifa9");
    assert.equal(detectModelFromQuery("Mifa 7 charging time"), "mifa7");
    assert.equal(detectModelFromQuery("Compare MIFA 7 vs MIFA 9"), "both");
    assert.equal(detectModelFromQuery("Charging time", "mifa9"), "mifa9");
  });

  it("retrieves MIFA 9 official Singapore specs and C&C servicing menu", () => {
    const mifa9Specs = searchOfficialSgKb(
      "MIFA 9 height dimensions battery range",
      "mifa9"
    );
    assert.ok(mifa9Specs.length > 0);
    assert.equal(mifa9Specs[0].section.id, "mifa9-sg-specs-2026");

    const servicing = searchOfficialSgKb(
      "Cycle and Carriage servicing price coolant",
      "both"
    );
    assert.ok(servicing.some((s) => s.section.id === "sg-servicing-pricing"));
  });

  it("matches relevant verified YouTube Video Guides for MIFA 7 & MIFA 9", () => {
    const all = getAllVideoGuides();
    assert.ok(all.length >= 10);
    for (const v of all) {
      assert.match(v.url, /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]+$/);
    }

    const mifa9Charging = matchRelevantVideos("MIFA 9 DC fast charging", "mifa9", 2);
    assert.ok(mifa9Charging.length > 0);
    assert.ok(mifa9Charging.every((v) => v.model === "mifa9"));

    const mifa7Elite = matchRelevantVideos("MIFA 7 Elite review Singapore", "mifa7", 2);
    assert.ok(mifa7Elite.length > 0);
    assert.ok(mifa7Elite.every((v) => v.model === "mifa7"));
  });

  it("loads verified Latest Singapore Updates seed data", () => {
    const updates = getSeedUpdates();
    assert.ok(updates.items.length >= 4);
    for (const item of updates.items) {
      assert.equal(isReliableSourceUrl(item.sourceUrl), true);
    }
  });

  it("loads compiled Singapore Public Carparks directory covering all 5 regions", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const raw = fs.readFileSync(
      path.join(process.cwd(), "public", "data", "sg-carparks.json"),
      "utf-8"
    );
    const carparks = JSON.parse(raw) as Array<{
      id: string;
      name: string;
      address: string;
      region: string;
      category: string;
      parkingRate: string;
      heightLimit: string;
      evAvailability: string;
      sourceUrl: string;
      sourceName: string;
    }>;
    assert.ok(carparks.length >= 2500, `Expected >=2500 carparks, got ${carparks.length}`);
    const regions = new Set(carparks.map((c) => c.region));
    for (const r of ["Central", "East", "West", "North", "Northeast"]) {
      assert.ok(regions.has(r), `Expected region ${r} in carparks directory`);
    }
    const categories = new Set(carparks.map((c) => c.category));
    assert.ok(categories.has("HDB"), "Expected HDB carparks");
    assert.ok(categories.has("Mall"), "Expected Mall carparks");
    for (const c of carparks.slice(0, 100)) {
      assert.ok(c.name.trim().length > 0);
      assert.ok(c.parkingRate.trim().length > 0);
      assert.ok(c.heightLimit.trim().length > 0);
      assert.ok(c.evAvailability.trim().length > 0);
      assert.match(c.sourceUrl, /^https:\/\//);
    }
  });
});
