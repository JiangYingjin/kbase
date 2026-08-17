import fsp from "node:fs/promises";
import path from "node:path";
import { sha1 } from "./hash";
import { readCache, writeCache } from "./cache";
import { renderMarkdown } from "./renderer";
import { CURSOR_ROOT, MAX_FILE_SIZE } from "./paths";
import type { ParsedDoc } from "./types";

export interface DocResult {
  parsed: ParsedDoc;
  contentHash: string;
}

export async function getDocContent(
  relPath: string,
  root: string = CURSOR_ROOT
): Promise<DocResult | null> {
  const abs = path.join(root, relPath);
  const stat = await fsp.stat(abs).catch(() => null);
  if (!stat || !stat.isFile() || stat.size > MAX_FILE_SIZE) return null;
  const buf = await fsp.readFile(abs).catch(() => null);
  if (!buf) return null;
  const contentHash = sha1(buf);

  const cached = await readCache(relPath, contentHash);
  if (cached) {
    return { parsed: JSON.parse(cached.parsedJson) as ParsedDoc, contentHash };
  }

  const parsed = await renderMarkdown(buf.toString("utf8"), relPath);
  await writeCache(relPath, contentHash, {
    html: parsed.html,
    parsedJson: JSON.stringify(parsed),
  });
  return { parsed, contentHash };
}

export function safeRelPath(parts: string[]): string | null {
  if (parts.length === 0) return null;
  const rel = path.posix.join(...parts);
  const normalized = path.normalize(rel);
  if (
    normalized.startsWith("..") ||
    path.isAbsolute(normalized) ||
    normalized !== rel
  ) {
    return null;
  }
  return rel;
}

export function stripFirstH1(html: string): string {
  return html.replace(/<h1[^>]*>[\s\S]*?<\/h1>/, "");
}
