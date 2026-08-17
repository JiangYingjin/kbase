import { NextRequest, NextResponse } from "next/server";
import fsp from "node:fs/promises";
import path from "node:path";
import { CURSOR_ROOT, INCLUDE_DIRS } from "@/lib/paths";

const ALLOWED_TOP = new Set([...INCLUDE_DIRS, ""]);

export async function GET(req: NextRequest) {
  const dir = req.nextUrl.searchParams.get("dir") ?? "";
  const top = dir.split("/")[0];
  if (!ALLOWED_TOP.has(top)) {
    return NextResponse.json({ error: "invalid dir" }, { status: 400 });
  }
  const abs = path.join(CURSOR_ROOT, dir);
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
  return NextResponse.json({ dir: dir, dirs, files });
}
