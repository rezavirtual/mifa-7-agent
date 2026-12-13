import { NextRequest, NextResponse } from "next/server";
import { getManualPage } from "@/lib/manual-search";

export async function GET(req: NextRequest) {
  const pageParam = req.nextUrl.searchParams.get("page");
  const page = Number(pageParam);

  if (!pageParam || !Number.isInteger(page) || page < 1 || page > 260) {
    return NextResponse.json(
      { error: "Invalid manual page number." },
      { status: 400 }
    );
  }

  const detail = getManualPage(page);
  if (!detail) {
    return NextResponse.json(
      { error: `Manual page ${page} was not found.` },
      { status: 404 }
    );
  }

  return NextResponse.json(detail, {
    status: 200,
    headers: {
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
