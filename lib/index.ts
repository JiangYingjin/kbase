import fsp from "node:fs/promises";
import path from "node:path";
import { sha1 } from "./hash";
import { readCache, writeCache } from "./cache";
import { renderMarkdown } from "./renderer";
import {
  CURSOR_ROOT,
  INCLUDE_DIRS,
  isIncluded,
  inferType,
  inferDomain,
  isIndexDoc,
  MAX_FILE_SIZE,
} from "./paths";
import type { DocRecord, ParsedDoc } from "./types";
import {
  ensureIndexSettings,
  upsertDocs,
  removeDocs,
  getIndexedDocs,
} from "./meili";

export interface FileEntry {
  relPath: string;
  absPath: string;
}

export async function listFiles(root: string = CURSOR_ROOT): Promise<FileEntry[]> {
  const out: FileEntry[] = [];
  const topDirs = [...INCLUDE_DIRS];
  for (const dir of topDirs) {
    const abs = path.join(root, dir);
    try {
      const entries = await fsp.readdir(abs, { recursive: true, withFileTypes: true });
      for (const e of entries) {
        if (!e.isFile()) continue;
        const absPath = e.parentPath
          ? path.join(e.parentPath, e.name)
          : path.join(abs, e.name);
        const rel = path.relative(root, absPath);
        if (isIncluded(rel)) out.push({ relPath: rel, absPath });
      }
    } catch {
      /* dir missing */
    }
  }
  const rootEntries = await fsp.readdir(root, { withFileTypes: true }).catch(() => []);
  for (const e of rootEntries) {
    if (!e.isFile()) continue;
    const rel = e.name;
    if (isIncluded(rel)) out.push({ relPath: rel, absPath: path.join(root, e.name) });
  }
  return out;
}

export interface BuildResult {
  record: DocRecord;
  fresh: boolean;
}

export async function buildRecord(
  relPath: string,
  root: string = CURSOR_ROOT
): Promise<BuildResult> {
  const absPath = path.join(root, relPath);
  const stat = await fsp.stat(absPath);
  if (stat.size > MAX_FILE_SIZE) {
    throw new Error(`file too large: ${relPath} (${stat.size})`);
  }
  const buf = await fsp.readFile(absPath);
  const contentHash = sha1(buf);

  const cached = await readCache(relPath, contentHash);
  let parsed: ParsedDoc;
  let fresh = false;
  if (cached) {
    parsed = JSON.parse(cached.parsedJson) as ParsedDoc;
  } else {
    parsed = await renderMarkdown(buf.toString("utf8"), relPath);
    await writeCache(relPath, contentHash, {
      html: parsed.html,
      parsedJson: JSON.stringify(parsed),
    });
    fresh = true;
  }

  const record: DocRecord = {
    id: sha1(relPath),
    path: relPath,
    title: parsed.title,
    description: parsed.description,
    content: parsed.text,
    type: inferType(relPath),
    domain: inferDomain(relPath),
    isIndex: isIndexDoc(relPath),
    mtime: stat.mtimeMs,
    size: stat.size,
    contentHash,
    links: parsed.links,
  };
  return { record, fresh };
}

export interface DiffResult {
  upserted: number;
  removed: number;
  freshRendered: number;
}

export async function diffAndIndex(
  root: string = CURSOR_ROOT
): Promise<DiffResult> {
  await ensureIndexSettings();
  const files = await listFiles(root);
  const fileMap = new Map(files.map((f) => [f.relPath, f]));
  const indexed = await getIndexedDocs();

  const toUpsert: DocRecord[] = [];
  let freshRendered = 0;
  for (const f of files) {
    try {
      const { record, fresh } = await buildRecord(f.relPath, root);
      if (fresh) freshRendered += 1;
      if (fresh || indexed.get(record.path) !== record.contentHash) {
        toUpsert.push(record);
      }
    } catch (e) {
      console.error(`[index] skip ${f.relPath}:`, (e as Error).message);
    }
  }

  const toRemove = [...indexed.keys()]
    .filter((id) => !fileMap.has(id))
    .map((p) => sha1(p));

  await ensureIndexSettings();
  await upsertDocs(toUpsert);
  await removeDocs(toRemove);

  return { upserted: toUpsert.length, removed: toRemove.length, freshRendered };
}
