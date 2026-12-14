import { NextRequest, NextResponse } from "next/server";
import { askMifaAgent, clusterAndRankQuestions } from "@/lib/mifa-agent";
import {
  getRecentQuestions,
  getSeedFaqs,
  normalizeQuestion,
  saveTopFaqs,
} from "@/lib/storage";
import type { FaqItem } from "@/lib/types";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    // Allow local/dev execution when CRON_SECRET is not set
    return process.env.NODE_ENV !== "production";
  }
  const authHeader = req.headers.get("authorization");
  return authHeader === `Bearer ${secret}`;
}

async function runFaqRefresh(): Promise<{
  updatedCount: number;
  fromUserQuestions: number;
  backfilledFromSeed: number;
  totalQuestionsProcessed: number;
}> {
  const recentQuestions = await getRecentQuestions(500);
  const seedFaqs = getSeedFaqs();

  if (recentQuestions.length === 0) {
    await saveTopFaqs(seedFaqs, 0);
    return {
      updatedCount: seedFaqs.length,
      fromUserQuestions: 0,
      backfilledFromSeed: seedFaqs.length,
      totalQuestionsProcessed: 0,
    };
  }

  const clustered = await clusterAndRankQuestions(recentQuestions, 20);
  const nextFaqs: FaqItem[] = [];
  const seenNormalized = new Set<string>();

  for (const topic of clustered) {
    if (nextFaqs.length >= 20) break;
    const norm = normalizeQuestion(topic.canonicalQuestion);
    if (!norm || seenNormalized.has(norm)) continue;
    seenNormalized.add(norm);

    const answered = await askMifaAgent(topic.canonicalQuestion);
    nextFaqs.push({
      rank: nextFaqs.length + 1,
      category: topic.category,
      question: topic.canonicalQuestion,
      answer: answered.answer,
      sourceType:
        answered.sourceType === "telegram"
          ? "telegram"
          : answered.sourceType === "internet"
          ? "internet"
          : "manual",
      citations: answered.citations,
      telegramCitations: answered.telegramCitations,
      sources: answered.sources,
      askCount: topic.count,
      isSeeded: false,
    });
  }

  const fromUserQuestions = nextFaqs.length;

  // Backfill up to 20 items from the official manual seed FAQs
  for (const seed of seedFaqs) {
    if (nextFaqs.length >= 20) break;
    const norm = normalizeQuestion(seed.question);
    if (seenNormalized.has(norm)) continue;
    seenNormalized.add(norm);
    nextFaqs.push({
      ...seed,
      rank: nextFaqs.length + 1,
      isSeeded: true,
    });
  }

  await saveTopFaqs(nextFaqs, recentQuestions.length);

  return {
    updatedCount: nextFaqs.length,
    fromUserQuestions,
    backfilledFromSeed: nextFaqs.length - fromUserQuestions,
    totalQuestionsProcessed: recentQuestions.length,
  };
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runFaqRefresh();
    return NextResponse.json({ ok: true, ...summary }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "FAQ refresh failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
