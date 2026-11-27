const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png" };

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split("?")[0]);
  const filePath = path.join(ROOT, urlPath === "/" ? "index.html" : urlPath);
  if (!filePath.startsWith(ROOT) || filePath.includes("node_modules") || filePath.includes(path.sep + "server" + path.sep)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(filePath)] || "application/octet-stream" });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: "/ws" });
const players = new Map();
let nextId = 1;

function num(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

wss.on("connection", (socket) => {
  const id = nextId++;
  players.set(id, { id, x: 1200, y: 800, facingX: 1, facingY: 0, moving: false });
  socket.playerId = id;
  socket.send(JSON.stringify({ type: "welcome", id }));
  console.log(`player ${id} joined (${players.size} online)`);

  socket.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type !== "state") return;
    const p = players.get(id);
    if (!p) return;
    p.x = Math.max(0, Math.min(2400, num(msg.x, p.x)));
    p.y = Math.max(0, Math.min(1600, num(msg.y, p.y)));
    p.facingX = num(msg.facingX, p.facingX);
    p.facingY = num(msg.facingY, p.facingY);
    p.moving = Boolean(msg.moving);
  });

  socket.on("close", () => {
    players.delete(id);
    console.log(`player ${id} left (${players.size} online)`);
  });
});

setInterval(() => {
  const payload = JSON.stringify({ type: "players", players: [...players.values()] });
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(payload);
  }
}, 50);

server.listen(PORT, () => {
  console.log(`RE:FIST server running: http://localhost:${PORT}`);
});