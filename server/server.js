const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, "..");
const REAL_ROOT = fs.realpathSync.native(ROOT);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png" };
const BLOCKED_NAMES = new Set(["server", "node_modules", "package.json", "package-lock.json"]);

const WORLD_W = 2400;
const WORLD_H = 1600;
const MAX_PAYLOAD = 1024;
const RATE_WINDOW_MS = 1000;
const RATE_MAX_MESSAGES = 60;
const RATE_KICK_MESSAGES = 400;
const HEARTBEAT_MS = 15000;
const MAX_BUFFERED = 64 * 1024;

function sendStatus(req, res, status, headers = {}) {
  const body = http.STATUS_CODES[status] || "Error";
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "X-Content-Type-Options": "nosniff",
    ...headers
  });
  res.end(req.method === "HEAD" ? undefined : body);
}

function decodeUrlPath(url) {
  try {
    return decodeURIComponent((url || "/").split("?")[0]);
  } catch {
    return null;
  }
}

function isInside(root, target) {
  const relative = path.relative(root, target);
  return !path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`);
}

function isBlocked(root, target) {
  return path.relative(root, target).split(path.sep).some((segment) => {
    // Windows는 이름 끝의 점/공백을 무시하고 ":" 뒤를 대체 데이터 스트림으로 읽는다.
    const name = segment.toLowerCase().replace(/[. ]+$/, "");
    return segment.startsWith(".") || segment.includes(":") || BLOCKED_NAMES.has(name);
  });
}

async function serveStatic(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendStatus(req, res, 405, { Allow: "GET, HEAD" });
    return;
  }
  const urlPath = decodeUrlPath(req.url);
  if (urlPath === null || urlPath.includes("\0")) {
    sendStatus(req, res, 400);
    return;
  }
  const filePath = path.resolve(ROOT, urlPath.replace(/^[/\\]+/, "") || "index.html");
  if (!isInside(ROOT, filePath) || isBlocked(ROOT, filePath)) {
    sendStatus(req, res, 403);
    return;
  }
  let realPath;
  let stats;
  try {
    realPath = await fs.promises.realpath(filePath);
    stats = await fs.promises.stat(realPath);
  } catch (err) {
    sendStatus(req, res, err.code === "EACCES" || err.code === "EPERM" ? 403 : 404);
    return;
  }
  if (!isInside(REAL_ROOT, realPath) || isBlocked(REAL_ROOT, realPath)) {
    sendStatus(req, res, 403);
    return;
  }
  const type = TYPES[path.extname(realPath).toLowerCase()];
  if (!stats.isFile() || !type) {
    sendStatus(req, res, 404);
    return;
  }
  const data = await fs.promises.readFile(realPath);
  res.writeHead(200, { "Content-Type": type, "Content-Length": data.length, "X-Content-Type-Options": "nosniff" });
  res.end(req.method === "HEAD" ? undefined : data);
}

const server = http.createServer((req, res) => {
  serveStatic(req, res).catch((err) => {
    console.error(`static file error: ${err.code || err.message}`);
    if (res.headersSent) {
      res.destroy();
    } else {
      sendStatus(req, res, 500);
    }
  });
});

const wss = new WebSocketServer({ server, path: "/ws", maxPayload: MAX_PAYLOAD });
const players = new Map();
let nextId = 1;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function readState(msg) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.type !== "state") {
    return null;
  }
  const { x, y, facingX, facingY } = msg;
  if (![x, y, facingX, facingY].every((value) => Number.isFinite(value))) {
    return null;
  }
  return {
    x: clamp(x, 0, WORLD_W),
    y: clamp(y, 0, WORLD_H),
    facingX: clamp(facingX, -1, 1),
    facingY: clamp(facingY, -1, 1),
    moving: msg.moving === true
  };
}

function allowMessage(socket) {
  const now = Date.now();
  if (now - socket.rateWindowStart >= RATE_WINDOW_MS) {
    socket.rateWindowStart = now;
    socket.rateCount = 0;
  }
  socket.rateCount += 1;
  if (socket.rateCount > RATE_KICK_MESSAGES) {
    socket.terminate();
    return false;
  }
  return socket.rateCount <= RATE_MAX_MESSAGES;
}

wss.on("connection", (socket) => {
  const id = nextId++;
  players.set(id, { id, x: 1200, y: 800, facingX: 1, facingY: 0, moving: false });
  socket.playerId = id;
  socket.isAlive = true;
  socket.rateWindowStart = Date.now();
  socket.rateCount = 0;
  socket.send(JSON.stringify({ type: "welcome", id }));
  console.log(`player ${id} joined (${players.size} online)`);

  socket.on("message", (raw, isBinary) => {
    try {
      if (!allowMessage(socket) || isBinary) return;
      const state = readState(JSON.parse(raw.toString("utf8")));
      const p = players.get(id);
      if (state && p) Object.assign(p, state);
    } catch {
      return;
    }
  });

  socket.on("pong", () => {
    socket.isAlive = true;
  });

  socket.on("error", (err) => {
    console.warn(`player ${id} socket error: ${err.code || err.message}`);
  });

  socket.on("close", () => {
    players.delete(id);
    console.log(`player ${id} left (${players.size} online)`);
  });
});

setInterval(() => {
  for (const client of wss.clients) {
    if (!client.isAlive) {
      client.terminate();
      continue;
    }
    client.isAlive = false;
    client.ping();
  }
}, HEARTBEAT_MS);

setInterval(() => {
  const payload = JSON.stringify({ type: "players", players: [...players.values()] });
  for (const client of wss.clients) {
    if (client.readyState === 1 && client.bufferedAmount < MAX_BUFFERED) client.send(payload);
  }
}, 50);

server.listen(PORT, () => {
  console.log(`RE:FIST server running: http://localhost:${server.address().port}`);
});
