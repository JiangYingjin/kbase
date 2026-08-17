import { NextRequest, NextResponse } from "next/server";
import { getDocContent, safeRelPath, stripFirstH1 } from "@/lib/doc";
import { isIncluded } from "@/lib/paths";

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("path") ?? "";
  const relPath = safeRelPath(raw.split("/").filter(Boolean));
  if (!relPath || !isIncluded(relPath)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const doc = await getDocContent(relPath);
  if (!doc) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json({
    path: relPath,
    title: doc.parsed.title,
    description: doc.parsed.description,
    html: stripFirstH1(doc.parsed.html),
    toc: doc.parsed.toc,
    links: doc.parsed.links,
  });
}
