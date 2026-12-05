import { MeiliSearch } from "meilisearch";
import type { DocRecord } from "./types";

export const MEILI_HOST = process.env.MEILI_HOST ?? "http://127.0.0.1:8040";
/** 索引名可用 MEILI_INDEX 覆盖；demo 使用独立索引（如 kbase_demo）避免污染生产索引 */
export const MEILI_INDEX = process.env.MEILI_INDEX ?? "kbase";

let client: MeiliSearch | null = null;

export function getMeili(): MeiliSearch {
  if (!client) {
    const key = process.env.MEILI_MASTER_KEY;
    client = new MeiliSearch({
      host: MEILI_HOST,
      ...(key ? { apiKey: key } : {}),
    });
  }
  return client;
}

export async function ensureIndexSettings(): Promise<void> {
  const client = getMeili();
  const index = client.index(MEILI_INDEX);
  try {
    await index.getRawInfo();
  } catch {
    await client.createIndex(MEILI_INDEX, { primaryKey: "id" });
  }
  await index.updateSettings({
    searchableAttributes: ["description", "title", "content", "path"],
    filterableAttributes: ["type", "domain", "isIndex", "source"],
    sortableAttributes: ["mtime"],
    pagination: { maxTotalHits: 10000 },
    synonyms: {
      会话: ["绘画"],
      绘画: ["会话"],
    },
  });
}

export async function upsertDocs(docs: DocRecord[]): Promise<void> {
  if (docs.length === 0) return;
  const index = getMeili().index(MEILI_INDEX);
  const BATCH = 200;
  for (let i = 0; i < docs.length; i += BATCH) {
    const task = await index.addDocuments(docs.slice(i, i + BATCH), {
      primaryKey: "id",
    });
    await index.waitForTask(task.taskUid, { timeOutMs: 60000 });
  }
}

export async function removeDocs(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const index = getMeili().index(MEILI_INDEX);
  const BATCH = 500;
  for (let i = 0; i < ids.length; i += BATCH) {
    const task = await index.deleteDocuments(ids.slice(i, i + BATCH));
    await index.waitForTask(task.taskUid, { timeOutMs: 60000 });
  }
}

export interface IndexedDocState {
  contentHash: string;
  mtime: number;
}

export async function getIndexedDocs(): Promise<Map<string, IndexedDocState>> {
  const index = getMeili().index(MEILI_INDEX);
  const out = new Map<string, IndexedDocState>();
  let offset = 0;
  const LIMIT = 1000;
  for (;;) {
    const res = await index.getDocuments({
      fields: ["path", "contentHash", "mtime"],
      limit: LIMIT,
      offset,
    });
    const docs = res.results as { path?: string; contentHash?: string; mtime?: number }[];
    for (const d of docs) {
      if (d.path) out.set(d.path, { contentHash: d.contentHash ?? "", mtime: d.mtime ?? 0 });
    }
    if (docs.length < LIMIT) break;
    offset += LIMIT;
  }
  return out;
}

export async function indexStats(): Promise<Record<string, unknown>> {
  return getMeili().index(MEILI_INDEX).getStats();
}
