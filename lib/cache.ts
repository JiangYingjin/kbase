import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { sha1Path } from "./hash";

export const CACHE_DIR = process.env.KBASE_CACHE_DIR ?? "/var/cache/kbase";

export interface CachedDoc {
  html: string;
  parsedJson: string;
}

function cacheFileFor(source: string, relPath: string, contentHash: string): string {
  return path.join(CACHE_DIR, `${sha1Path(`${source}:${relPath}`)}-${contentHash}.json`);
}

export async function readCache(
  source: string,
  relPath: string,
  contentHash: string
): Promise<CachedDoc | null> {
  try {
    const raw = await fsp.readFile(cacheFileFor(source, relPath, contentHash), "utf8");
    const data = JSON.parse(raw) as CachedDoc;
    if (typeof data.html !== "string" || typeof data.parsedJson !== "string") return null;
    return data;
  } catch {
    return null;
  }
}

export async function writeCache(
  source: string,
  relPath: string,
  contentHash: string,
  doc: CachedDoc
): Promise<void> {
  await fsp.mkdir(CACHE_DIR, { recursive: true });
  const target = cacheFileFor(source, relPath, contentHash);
  await fsp.writeFile(target, JSON.stringify(doc), "utf8");
  await removeStale(source, relPath, contentHash);
}

async function removeStale(source: string, relPath: string, keepHash: string): Promise<void> {
  const prefix = `${sha1Path(`${source}:${relPath}`)}-`;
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
