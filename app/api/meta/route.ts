import { NextRequest, NextResponse } from "next/server";
import { indexStats } from "@/lib/meili";
import { listIndexNodes } from "@/lib/portal";
import { loadSources } from "@/lib/sources";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get("portal") === "1") {
    const items = await listIndexNodes();
    return NextResponse.json({ items });
  }
  if (sp.get("sources") === "1") {
    const sources = loadSources();
    return NextResponse.json({
      sources: sources.map((s) => s.name),
      labels: Object.fromEntries(sources.map((s) => [s.name, s.label ?? s.name])),
    });
  }
  const stats = await indexStats();
  return NextResponse.json({
    numberOfDocuments: stats.numberOfDocuments,
    isIndexing: stats.isIndexing,
  });
}
