import "dotenv/config";
import http from "node:http";
import path from "node:path";
import chokidar from "chokidar";
import { loadSources } from "../lib/sources";
import { diffAndIndex } from "../lib/index";
import { ensureCacheDir } from "../lib/cache";

const MANAGE_PORT = Number(process.env.INDEXER_PORT ?? 8042);
const SCAN_INTERVAL_MS = Number(process.env.SCAN_INTERVAL_MS ?? 30 * 60 * 1000);
const DEBOUNCE_MS = 300;

async function publishIndexUpdate(result: { reason: string; finishedAt: string; upserted: number; removed: number }): Promise<void> {
  if (result.upserted === 0 && result.removed === 0) return;
  const token = process.env.KBASE_EVENT_TOKEN;
  if (!token) {
    console.error("[indexer] KBASE_EVENT_TOKEN is missing; WebSocket clients will not be notified");
    return;
  }
  try {
    const response = await fetch("http://127.0.0.1:8041/__internal/index-updated", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "index-updated", ...result }),
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) throw new Error(`web server returned ${response.status}`);
  } catch (e) {
    console.error("[indexer] WebSocket notification failed:", (e as Error).message);
  }
}

let running = false;
let pendingRescan = false;

async function runDiff(reason: string): Promise<void> {
  if (running) {
    pendingRescan = true;
    console.log(`[indexer] skip (busy): ${reason}`);
    return;
  }
  running = true;
  const start = Date.now();
  try {
    const r = await diffAndIndex();
    await publishIndexUpdate({ reason, finishedAt: new Date().toISOString(), upserted: r.upserted, removed: r.removed });
    console.log(
      `[indexer] ${reason}: upserted=${r.upserted} removed=${r.removed} freshRender=${r.freshRendered} in ${Date.now() - start}ms`
    );
  } catch (e) {
    console.error(`[indexer] ${reason} failed:`, e);
  } finally {
    running = false;
    if (pendingRescan) {
      pendingRescan = false;
      setTimeout(() => void runDiff("rescan"), 100);
    }
  }
}

function startWatcher(): void {
  const watchPaths: string[] = [];
  for (const src of loadSources()) {
    if (src.include.includes("*")) {
      watchPaths.push(src.root);
    } else {
      watchPaths.push(...src.include.map((d) => path.join(src.root, d)));
    }
    if (src.includeRootMd) watchPaths.push(path.join(src.root, "*.md"));
  }
  let timer: NodeJS.Timeout | null = null;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void runDiff("watch");
    }, DEBOUNCE_MS);
  };

  const watcher = chokidar.watch(watchPaths, {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 },
  });
  watcher.on("add", schedule);
  watcher.on("change", schedule);
  watcher.on("unlink", schedule);
  watcher.on("addDir", schedule);
  watcher.on("unlinkDir", schedule);
  watcher.on("error", (e) => console.error("[indexer] watcher error:", e));
  console.log(`[indexer] watching ${loadSources().map((s) => s.name).join(",")} (debounce ${DEBOUNCE_MS}ms)`);
}

function startManageServer(): void {
  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url === "/sync") {
      void runDiff("manual").then(() => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end('{"ok":true}');
      });
      return;
    }
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, busy: running }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  server.listen(MANAGE_PORT, "127.0.0.1", () => {
    console.log(`[indexer] manage server on 127.0.0.1:${MANAGE_PORT}`);
  });
}

async function main(): Promise<void> {
  await ensureCacheDir();
  await runDiff("initial");
  startWatcher();
  startManageServer();
  setInterval(() => void runDiff("scheduled"), SCAN_INTERVAL_MS);
  console.log(`[indexer] scheduled scan every ${SCAN_INTERVAL_MS / 60000}min`);
}

void main();
