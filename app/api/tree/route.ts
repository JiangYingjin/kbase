import { NextRequest, NextResponse } from "next/server";
import fsp from "node:fs/promises";
import path from "node:path";
import { loadSources } from "@/lib/sources";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const source = sp.get("source") ?? "cursor";
  const dir = sp.get("dir") ?? "";
  const src = loadSources().find((s) => s.name === source);
  if (!src) {
    return NextResponse.json({ error: "unknown source" }, { status: 400 });
  }
  if (dir) {
    const top = dir.split("/")[0];
    if (!src.include.includes(top) && !src.include.includes("*")) {
      return NextResponse.json({ error: "invalid dir" }, { status: 400 });
    }
  }
  const abs = path.join(src.root, dir);
  const entries = await fsp.readdir(abs, { withFileTypes: true }).catch(() => []);
  const dirs: string[] = [];
  const files: string[] = [];
  for (const e of entries) {
    if (e.name.startsWith(".")) continue;
    if (e.isDirectory()) dirs.push(e.name);
    else if (e.isFile()) files.push(e.name);
  }
  dirs.sort((a, b) => a.localeCompare(b, "zh"));
  files.sort((a, b) => a.localeCompare(b, "zh"));
  return NextResponse.json({ source, dir, dirs, files });
}
