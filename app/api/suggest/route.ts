import { NextRequest, NextResponse } from "next/server";
import { getMeili, MEILI_INDEX } from "@/lib/meili";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const r = await getMeili().index(MEILI_INDEX).search(q, {
    limit: 8,
    attributesToRetrieve: ["path", "title", "type", "domain"],
  });
  return NextResponse.json({
    hits: r.hits.map((h) => ({
      path: h.path,
      title: h.title,
      type: h.type,
      domain: h.domain,
    })),
  });
}
