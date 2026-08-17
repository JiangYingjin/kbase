import { NextRequest, NextResponse } from "next/server";
import { indexStats } from "@/lib/meili";
import { listIndexNodes } from "@/lib/portal";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get("portal") === "1") {
    const items = await listIndexNodes();
    return NextResponse.json({ items });
  }
  const stats = await indexStats();
  return NextResponse.json({
    numberOfDocuments: stats.numberOfDocuments,
    isIndexing: stats.isIndexing,
  });
}
