import { NextRequest, NextResponse } from "next/server";
import { getTelegramMeta, getTelegramSection } from "@/lib/telegram-search";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim() || "";
  if (!id || id.length > 100) {
    return NextResponse.json(
      { error: "Invalid Telegram Knowledge Base section ID." },
      { status: 400 }
    );
  }

  const section = getTelegramSection(id);
  if (!section) {
    return NextResponse.json(
      { error: "Telegram Discussion section not found." },
      { status: 404 }
    );
  }

  const meta = getTelegramMeta();
  return NextResponse.json(
    {
      ...section,
      source: meta.source,
      compiled: meta.compiled,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    }
  );
}
