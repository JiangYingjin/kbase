import fsp from "node:fs/promises";
import path from "node:path";
import { sha1 } from "./hash";
import { readCache, writeCache } from "./cache";
import { renderMarkdown } from "./renderer";
import { loadSources, parseDocPath, MAX_FILE_SIZE } from "./sources";
import type { ParsedDoc } from "./types";

export interface DocResult {
  source: string;
  relPath: string;
  parsed: ParsedDoc;
  contentHash: string;
}

export async function getDocContent(
  docPath: string
): Promise<DocResult | null> {
  const { source, relPath } = parseDocPath(docPath);
  const src = loadSources().find((s) => s.name === source);
  if (!src) return null;
  const abs = path.join(src.root, relPath);
  const stat = await fsp.stat(abs).catch(() => null);
  if (!stat || !stat.isFile() || stat.size > MAX_FILE_SIZE) return null;
  const buf = await fsp.readFile(abs).catch(() => null);
  if (!buf) return null;
  const contentHash = sha1(buf);

  const cached = await readCache(source, relPath, contentHash);
  if (cached) {
    return {
      source,
      relPath,
      parsed: JSON.parse(cached.parsedJson) as ParsedDoc,
      contentHash,
    };
  }

  const parsed = await renderMarkdown(buf.toString("utf8"), relPath, source);
  await writeCache(source, relPath, contentHash, {
    html: parsed.html,
    parsedJson: JSON.stringify(parsed),
  });
  return { source, relPath, parsed, contentHash };
}

export function safeRelPath(parts: string[]): string | null {
  if (parts.length === 0) return null;
  const raw = path.posix.join(...parts);
  const normalized = path.normalize(raw);
  if (
    normalized.startsWith("..") ||
    path.isAbsolute(normalized) ||
    normalized !== raw
  ) {
    return null;
  }
  return raw;
}

export function stripFirstH1(html: string): string {
  return html.replace(/<h1[^>]*>[\s\S]*?<\/h1>/, "");
}
