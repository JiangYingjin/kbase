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
let watcherReady = false;
let watcherEvents = 0;
let lastWatcherEventAt: string | null = null;
let lastWatcherEvent: { type: string; path: string } | null = null;
let lastRun: { reason: string; finishedAt: string; upserted: number; removed: number; freshRendered: number; durationMs: number } | null = null;

function log(message: string): void {
  console.log(`[indexer] ${new Date().toISOString()} ${message}`);
}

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
    const durationMs = Date.now() - start;
    lastRun = {
      reason,
      finishedAt: new Date().toISOString(),
      upserted: r.upserted,
      removed: r.removed,
      freshRendered: r.freshRendered,
      durationMs,
    };
    log(`${reason}: upserted=${r.upserted} removed=${r.removed} freshRender=${r.freshRendered} in ${durationMs}ms`);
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
  const schedule = (type: string, changedPath: string) => {
    watcherEvents += 1;
    lastWatcherEventAt = new Date().toISOString();
    lastWatcherEvent = { type, path: changedPath };
    log(`watch event=${type} path=${changedPath}`);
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
  watcher.on("add", (changedPath) => schedule("add", changedPath));
  watcher.on("change", (changedPath) => schedule("change", changedPath));
  watcher.on("unlink", (changedPath) => schedule("unlink", changedPath));
  watcher.on("addDir", (changedPath) => schedule("addDir", changedPath));
  watcher.on("unlinkDir", (changedPath) => schedule("unlinkDir", changedPath));
  watcher.on("ready", () => {
    watcherReady = true;
    log(`watcher ready paths=${JSON.stringify(watchPaths)}`);
  });
  watcher.on("error", (e) => log(`watcher error=${e instanceof Error ? e.message : String(e)}`));
  log(`watching sources=${loadSources().map((s) => s.name).join(",")} debounce=${DEBOUNCE_MS}ms paths=${JSON.stringify(watchPaths)}`);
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
      res.end(JSON.stringify({
        ok: true,
        busy: running,
        watcher: {
          ready: watcherReady,
          events: watcherEvents,
          lastEventAt: lastWatcherEventAt,
          lastEvent: lastWatcherEvent,
        },
        lastRun,
      }));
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
