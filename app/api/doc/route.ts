import { NextRequest, NextResponse } from "next/server";
import { getDocContent, stripFirstH1 } from "@/lib/doc";
import { parseDocPath, isIncluded, loadSources } from "@/lib/sources";

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("path") ?? "";
  const { source, relPath } = parseDocPath(raw);
  const src = loadSources().find((s) => s.name === source);
  if (!src || !isIncluded(relPath, src)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const doc = await getDocContent(raw);
  if (!doc) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json({
    path: `${doc.source}:${doc.relPath}`,
    title: doc.parsed.title,
    description: doc.parsed.description,
    html: stripFirstH1(doc.parsed.html),
    toc: doc.parsed.toc,
    links: doc.parsed.links,
  });
}
