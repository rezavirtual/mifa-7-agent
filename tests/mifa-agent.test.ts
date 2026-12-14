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
