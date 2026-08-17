import { NextRequest, NextResponse } from "next/server";
import { getMeili, MEILI_INDEX } from "@/lib/meili";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q") ?? "";
  const type = sp.get("type") ?? "";
  const domain = sp.get("domain") ?? "";
  const source = sp.get("source") ?? "";
  const page = Math.max(1, Number(sp.get("page") ?? "1"));

  const filters: string[] = [];
  if (type) filters.push(`type = "${type}"`);
  if (domain) filters.push(`domain = "${domain}"`);
  if (source) filters.push(`source = "${source}"`);

  const r = await getMeili().index(MEILI_INDEX).search(q, {
    limit: 30,
    offset: (page - 1) * 20,
    filter: filters.length > 0 ? filters.join(" AND ") : undefined,
    attributesToHighlight: ["title", "description"],
    highlightPreTag: "<mark>",
    highlightPostTag: "</mark>",
  });

  return NextResponse.json({
    hits: r.hits,
    total: r.estimatedTotalHits,
    timeMs: r.processingTimeMs,
  });
}
