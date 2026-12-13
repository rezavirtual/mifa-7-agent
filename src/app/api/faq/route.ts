import { NextResponse } from "next/server";
import { getTopFaqs } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const payload = await getTopFaqs();
    return NextResponse.json(payload, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Failed to load Top 20 FAQs." },
      { status: 500 }
    );
  }
}
