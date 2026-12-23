import { NextRequest, NextResponse } from "next/server";
import { askMifaAgent } from "@/lib/mifa-agent";
import { checkRateLimit, logQuestion } from "@/lib/storage";

export const maxDuration = 30;

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as {
      question?: unknown;
      model?: unknown;
    } | null;

    const rawQuestion =
      typeof body?.question === "string" ? body.question.trim() : "";
    const model =
      body?.model === "mifa7" || body?.model === "mifa9"
        ? body.model
        : "both";

    if (rawQuestion.length < 3) {
      return NextResponse.json(
        { error: "Please enter a question (at least 3 characters)." },
        { status: 400 }
      );
    }

    if (rawQuestion.length > 500) {
      return NextResponse.json(
        { error: "Question is too long (maximum 500 characters)." },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const rateLimit = await checkRateLimit(ip);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error:
            "You have reached the question rate limit. Please wait a few minutes before asking again.",
          rateLimit,
        },
        {
          status: 429,
          headers: {
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": rateLimit.resetAt,
          },
        }
      );
    }

    const result = await askMifaAgent(rawQuestion, model);

    // Log question asynchronously (best-effort) for the weekly Top 20 FAQ job
    await logQuestion(rawQuestion, result.sourceType).catch(() => {});

    return NextResponse.json(
      {
        ...result,
        rateLimit,
      },
      {
        status: 200,
        headers: {
          "X-RateLimit-Remaining": String(rateLimit.remaining),
          "X-RateLimit-Reset": rateLimit.resetAt,
        },
      }
    );
  } catch (err) {
    console.error("[/api/ask] Error:", err);
    const rawMessage =
      err instanceof Error ? err.message : "An unexpected error occurred.";
    const isConfigError = rawMessage.includes("GEMINI_API_KEY");

    const isBusy =
      rawMessage.includes("503") ||
      rawMessage.includes("UNAVAILABLE") ||
      rawMessage.includes("high demand");

    if (isBusy) {
      return NextResponse.json(
        {
          error:
            "The AI service is temporarily experiencing high demand. Please click Ask again in a few seconds.",
        },
        { status: 503 }
      );
    }

    const isQuota =
      rawMessage.includes("429") ||
      rawMessage.includes("RESOURCE_EXHAUSTED") ||
      rawMessage.includes("quota");

    if (isQuota) {
      return NextResponse.json(
        {
          error:
            "The free-tier AI quota is temporarily reached. Please wait a minute and try again.",
        },
        { status: 429 }
      );
    }

    // Surface safe, actionable API error hints without exposing secrets
    const sanitized = rawMessage
      .replace(/AIza[0-9A-Za-z_-]+/g, "[REDACTED]")
      .replace(/AQ\.[0-9A-Za-z._-]+/g, "[REDACTED]")
      .replace(/sb_secret_[0-9A-Za-z_-]+/g, "[REDACTED]")
      .slice(0, 260);

    return NextResponse.json(
      {
        error: isConfigError
          ? rawMessage
          : `Unable to process your question right now (${sanitized})`,
      },
      { status: isConfigError ? 503 : 500 }
    );
  }
}
