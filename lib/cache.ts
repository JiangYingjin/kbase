import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { sha1Path } from "./hash";

export const CACHE_DIR = process.env.CURSOR_CACHE_DIR ?? "/var/cache/cursor-search";

export interface CachedDoc {
  html: string;
  parsedJson: string;
}

function cacheFileFor(relPath: string, contentHash: string): string {
  return path.join(CACHE_DIR, `${sha1Path(relPath)}-${contentHash}.json`);
}

export async function readCache(relPath: string, contentHash: string): Promise<CachedDoc | null> {
  try {
    const raw = await fsp.readFile(cacheFileFor(relPath, contentHash), "utf8");
    const data = JSON.parse(raw) as CachedDoc;
    if (typeof data.html !== "string" || typeof data.parsedJson !== "string") return null;
    return data;
  } catch {
    return null;
  }
}

export async function writeCache(
  relPath: string,
  contentHash: string,
  doc: CachedDoc
): Promise<void> {
  await fsp.mkdir(CACHE_DIR, { recursive: true });
  const target = cacheFileFor(relPath, contentHash);
  await fsp.writeFile(target, JSON.stringify(doc), "utf8");
  await removeStale(relPath, contentHash);
}

async function removeStale(relPath: string, keepHash: string): Promise<void> {
  const prefix = `${sha1Path(relPath)}-`;
  try {
    const entries = await fsp.readdir(CACHE_DIR);
    await Promise.all(
      entries
        .filter((e) => e.startsWith(prefix) && !e.includes(keepHash))
        .map((e) => fsp.unlink(path.join(CACHE_DIR, e)).catch(() => {}))
    );
  } catch {
    /* cache dir missing */
  }
}

export async function ensureCacheDir(): Promise<void> {
  await fsp.mkdir(CACHE_DIR, { recursive: true });
}

export function cacheDirExists(): boolean {
  return fs.existsSync(CACHE_DIR);
}
