import { NextRequest, NextResponse } from "next/server";
import { fetchLatestSgUpdates } from "@/lib/mifa-agent";
import { saveLatestUpdates } from "@/lib/storage";

export const maxDuration = 45;
export const dynamic = "force-dynamic";

function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return process.env.NODE_ENV !== "production";
  }
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const items = await fetchLatestSgUpdates();
    if (items.length > 0) {
      await saveLatestUpdates(items);
    }
    return NextResponse.json(
      { ok: true, updatedCount: items.length, updatedAt: new Date().toISOString() },
      { status: 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to refresh SG updates.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
