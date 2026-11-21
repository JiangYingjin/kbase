import fsp from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { sha1 } from "./hash";
import { readCache, writeCache } from "./cache";
import { renderMarkdown } from "./renderer";
import {
  loadSources,
  isIncluded,
  inferType,
  inferDomain,
  isIndexDoc,
  MAX_FILE_SIZE,
  formatDocPath,
  type SourceConfig,
} from "./sources";
import type { DocRecord, ParsedDoc } from "./types";
import {
  ensureIndexSettings,
  upsertDocs,
  removeDocs,
  getIndexedDocs,
} from "./meili";

const execFileAsync = promisify(execFile);

/** 一次 git log 解析出每个文件的最后提交时间（ms）；未跟踪文件不在 map 中 */
async function gitMtimes(
  root: string,
  paths: string[]
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  try {
    const { stdout } = await execFileAsync(
      "git",
      ["-C", root, "log", "--pretty=format:%ct", "--name-only", ...paths],
      { maxBuffer: 16 * 1024 * 1024 }
    );
    let cur = 0;
    for (const line of stdout.split("\n")) {
      if (/^\d+$/.test(line)) {
        cur = Number(line) * 1000;
      } else if (line.trim() && !out.has(line)) {
        out.set(line, cur);
      }
    }
  } catch {
    /* 非 git 目录：回退 stat.mtime */
  }
  return out;
}

export interface FileEntry {
  source: string;
  relPath: string;
  absPath: string;
}

export async function listFiles(): Promise<FileEntry[]> {
  const out: FileEntry[] = [];
  for (const src of loadSources()) {
    const targets = src.include.includes("*")
      ? (await fsp.readdir(src.root, { withFileTypes: true }).catch(() => [])
          .then((es) => es.filter((e) => e.isDirectory() && !e.name.startsWith(".")).map((e) => e.name)))
      : src.include;
    for (const dir of targets) {
      const abs = path.join(src.root, dir);
      try {
        const entries = await fsp.readdir(abs, { recursive: true, withFileTypes: true });
        for (const e of entries) {
          if (!e.isFile()) continue;
          const absPath = e.parentPath
            ? path.join(e.parentPath, e.name)
            : path.join(abs, e.name);
          const rel = path.relative(src.root, absPath);
          if (isIncluded(rel, src)) out.push({ source: src.name, relPath: rel, absPath });
        }
      } catch {
        /* dir missing */
      }
    }
    if (src.includeRootMd) {
      const rootEntries = await fsp.readdir(src.root, { withFileTypes: true }).catch(() => []);
      for (const e of rootEntries) {
        if (!e.isFile()) continue;
        const rel = e.name;
        if (isIncluded(rel, src)) out.push({ source: src.name, relPath: rel, absPath: path.join(src.root, e.name) });
      }
    }
  }
  return out;
}

export interface BuildResult {
  record: DocRecord;
  fresh: boolean;
}

/**
 * 「最近更新」时间口径。`min` 取 git 提交时间与文件 mtime 的较早者：
 * 批量 checkout / 整库路径改写会把其中一方刷成当日，取较早值可保住真实编辑时间，
 * 同时让未提交改动不虚报为最新。
 */
function pickMtime(
  gitMs: number | undefined,
  statMs: number,
  mode: SourceConfig["mtimeSource"] = "git"
): number {
  if (gitMs === undefined) return statMs;
  if (mode === "stat") return statMs;
  if (mode === "min") return Math.min(gitMs, statMs);
  return gitMs;
}

export async function buildRecord(
  source: string,
  relPath: string,
  gitTime?: Map<string, number>
): Promise<BuildResult> {
  const src = loadSources().find((s) => s.name === source);
  if (!src) throw new Error(`unknown source: ${source}`);
  const absPath = path.join(src.root, relPath);
  const stat = await fsp.stat(absPath);
  if (stat.size > MAX_FILE_SIZE) {
    throw new Error(`file too large: ${source}:${relPath} (${stat.size})`);
  }
  const buf = await fsp.readFile(absPath);
  if (buf.includes(0)) {
    throw new Error(`binary content (NUL byte): ${source}:${relPath}`);
  }
  const contentHash = sha1(buf);

  const cached = await readCache(source, relPath, contentHash);
  let parsed: ParsedDoc;
  let fresh = false;
  if (cached) {
    parsed = JSON.parse(cached.parsedJson) as ParsedDoc;
  } else {
    parsed = await renderMarkdown(buf.toString("utf8"), relPath, source);
    await writeCache(source, relPath, contentHash, {
      html: parsed.html,
      parsedJson: JSON.stringify(parsed),
    });
    fresh = true;
  }

  const record: DocRecord = {
    id: sha1(`${source}:${relPath}`),
    source,
    path: formatDocPath(source, relPath),
    title: parsed.title,
    description: parsed.description,
    content: parsed.text,
    type: inferType(relPath, src),
    domain: inferDomain(relPath, src),
    isIndex: isIndexDoc(relPath, src),
    mtime: pickMtime(gitTime?.get(relPath), stat.mtimeMs, src.mtimeSource),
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

export async function diffAndIndex(): Promise<DiffResult> {
  await ensureIndexSettings();
  const files = await listFiles();
  const gitTimeMaps = new Map<string, Map<string, number>>();
  for (const src of loadSources()) {
    gitTimeMaps.set(
      src.name,
      await gitMtimes(src.root, src.include.includes("*") ? ["."] : src.include)
    );
  }
  const fileMap = new Map(files.map((f) => [formatDocPath(f.source, f.relPath), f]));
  const indexed = await getIndexedDocs();

  const toUpsert: DocRecord[] = [];
  let freshRendered = 0;
  for (const f of files) {
    try {
      const { record, fresh } = await buildRecord(f.source, f.relPath, gitTimeMaps.get(f.source));
      if (fresh) freshRendered += 1;
      const indexedRecord = indexed.get(record.path);
      if (
        fresh ||
        !indexedRecord ||
        indexedRecord.contentHash !== record.contentHash ||
        indexedRecord.mtime !== record.mtime
      ) {
        toUpsert.push(record);
      }
    } catch (e) {
      console.error(`[index] skip ${f.source}:${f.relPath}:`, (e as Error).message);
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

export function sourceOf(src: SourceConfig): SourceConfig {
  return src;
}
