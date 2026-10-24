import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import "dotenv/config";
import next from "next";
import { WebSocket, WebSocketServer } from "ws";

const hostname = "0.0.0.0";
const port = Number(process.env.PORT ?? 8041);
const eventToken = process.env.KBASE_EVENT_TOKEN ?? "";
const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
const alive = new WeakMap<WebSocket, boolean>();

function authorized(req: IncomingMessage): boolean {
  const authorization = req.headers.authorization ?? "";
  const supplied = Buffer.from(authorization.replace(/^Bearer\s+/i, ""));
  const expected = Buffer.from(eventToken);
  return expected.length > 0 && supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += data.length;
    if (size > 4096) throw new Error("request body too large");
    chunks.push(data);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function broadcast(payload: unknown): void {
  const message = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(message);
  }
}

async function handleInternalEvent(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!authorized(req)) {
    res.writeHead(401).end();
    return;
  }
  try {
    const payload = await readJson(req);
    if (!payload || typeof payload !== "object" || (payload as { type?: unknown }).type !== "index-updated") {
      res.writeHead(400).end();
      return;
    }
    broadcast(payload);
    res.writeHead(202, { "Content-Type": "application/json" }).end('{"ok":true}');
  } catch {
    res.writeHead(400).end();
  }
}

await app.prepare();

const server = createServer((req, res) => {
  const pathname = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`).pathname;
  if (req.method === "POST" && pathname === "/__internal/index-updated") {
    void handleInternalEvent(req, res);
    return;
  }
  void handle(req, res);
});

server.on("upgrade", (request, socket, head) => {
  const pathname = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`).pathname;
  if (pathname !== "/ws/index-events") {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(request, socket, head, (client) => {
    alive.set(client, true);
    wss.emit("connection", client, request);
  });
});

wss.on("connection", (client) => {
  client.on("pong", () => alive.set(client, true));
});

const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    if (!alive.get(client)) {
      client.terminate();
      continue;
    }
    alive.set(client, false);
    client.ping();
  }
}, 25_000);
heartbeat.unref();

server.listen(port, hostname, () => {
  console.log(`[kbase] web server with index event WebSocket listening on ${hostname}:${port}`);
});

function shutdown(): void {
  clearInterval(heartbeat);
  for (const client of wss.clients) client.close(1001, "server shutting down");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
