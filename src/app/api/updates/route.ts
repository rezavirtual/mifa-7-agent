import { NextResponse } from "next/server";
import { getLatestUpdates } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const payload = await getLatestUpdates();
    return NextResponse.json(payload, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Failed to load latest Singapore updates." },
      { status: 500 }
    );
  }
}
