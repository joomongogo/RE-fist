const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");
const WebSocket = require("ws");

const ROOT = path.join(__dirname, "..");
let child;
let port;

before(async () => {
  child = spawn(process.execPath, [path.join(__dirname, "server.js")], {
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stderr.resume();
  port = await new Promise((resolve, reject) => {
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk;
      const match = output.match(/localhost:(\d+)/);
      if (match) resolve(Number(match[1]));
    });
    child.on("exit", (code) => reject(new Error(`server exited early (${code})`)));
  });
});

after(() => {
  child.kill();
});

function request(urlPath, method = "GET") {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: urlPath, method }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        body += chunk;
      });
      res.on("end", () => resolve({ status: res.statusCode, type: res.headers["content-type"] || "", body }));
    });
    req.on("error", reject);
    req.end();
  });
}

function connect() {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    socket.on("error", reject);
    socket.once("message", (data) => resolve({ socket, id: JSON.parse(data).id }));
  });
}

function closed(socket) {
  return new Promise((resolve) => socket.once("close", (code) => resolve(code)));
}

function settle(ms = 150) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function selfState(socket, id) {
  await settle();
  return new Promise((resolve) => {
    const onMessage = (data) => {
      const msg = JSON.parse(data);
      if (msg.type !== "players") return;
      socket.off("message", onMessage);
      resolve(msg.players.find((entry) => entry.id === id));
    };
    socket.on("message", onMessage);
  });
}

test("serves game files", async () => {
  const files = [
    ["/", "text/html"],
    ["/index.html", "text/html"],
    ["/style.css", "text/css"],
    ["/js/main.js", "text/javascript"],
    ["/js/data/catalog.js", "text/javascript"]
  ];
  for (const [urlPath, type] of files) {
    const res = await request(urlPath);
    assert.equal(res.status, 200, urlPath);
    assert.ok(res.type.startsWith(type), `${urlPath} ${res.type}`);
  }
  const head = await request("/", "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.body, "");
});

test("blocks private files and path traversal", async () => {
  const blocked = [
    "/.git/config",
    "/.gitignore",
    "/server/server.js",
    "/SERVER/server.js",
    "/server./server.js",
    "/node_modules/ws/package.json",
    "/package.json",
    "/package-lock.json",
    "/js/../server/server.js",
    "/../../etc/passwd",
    "/..%2f..%2fetc%2fpasswd",
    "/%2e%2e/%2e%2e/etc/passwd",
    "/..%5c..%5cWindows%5cwin.ini"
  ];
  for (const urlPath of blocked) {
    const res = await request(urlPath);
    assert.equal(res.status, 403, urlPath);
    assert.equal(res.body, "Forbidden", urlPath);
  }
});

test("rejects malformed and unsupported requests without leaking paths", async () => {
  const cases = [
    ["/%E0%A4%A", "GET", 400],
    ["/%00", "GET", 400],
    ["/", "POST", 405],
    ["/js/", "GET", 404],
    ["/missing.js", "GET", 404],
    ["/README.md", "GET", 404]
  ];
  for (const [urlPath, method, status] of cases) {
    const res = await request(urlPath, method);
    assert.equal(res.status, status, `${method} ${urlPath}`);
    assert.equal(res.body, http.STATUS_CODES[status], `${method} ${urlPath}`);
    assert.ok(!res.body.includes(ROOT));
  }
});

test("accepts valid state and ignores invalid messages", async () => {
  const { socket, id } = await connect();
  const valid = { type: "state", x: 300, y: 400, facingX: 0, facingY: 1, moving: true };
  socket.send(JSON.stringify(valid));
  assert.deepEqual(await selfState(socket, id), { id, x: 300, y: 400, facingX: 0, facingY: 1, moving: true });

  const invalid = [
    "not json",
    "null",
    "[]",
    "\"state\"",
    "42",
    "{\"type\":\"state\",\"x\":1e400,\"y\":1,\"facingX\":1,\"facingY\":0}",
    JSON.stringify({ type: "state", x: "500", y: 1, facingX: 1, facingY: 0 }),
    JSON.stringify({ type: "state", x: null, y: 1, facingX: 1, facingY: 0 }),
    JSON.stringify({ type: "state", x: [1], y: 1, facingX: 1, facingY: 0 }),
    JSON.stringify({ type: "state", x: 1, y: 1 }),
    JSON.stringify({ type: "other", x: 1, y: 1, facingX: 1, facingY: 0 }),
    JSON.stringify({ x: 1, y: 1, facingX: 1, facingY: 0 })
  ];
  for (const message of invalid) {
    socket.send(message);
  }
  socket.send(Buffer.from([1, 2, 3]));
  assert.deepEqual(await selfState(socket, id), { id, x: 300, y: 400, facingX: 0, facingY: 1, moving: true });

  socket.send(JSON.stringify({ type: "state", x: 99999, y: -50, facingX: 5, facingY: -5, moving: "yes" }));
  assert.deepEqual(await selfState(socket, id), { id, x: 2400, y: 0, facingX: 1, facingY: -1, moving: false });
  socket.close();
});

test("oversized message closes only that connection", async () => {
  const { socket } = await connect();
  const done = closed(socket);
  socket.send(JSON.stringify({ type: "state", pad: "x".repeat(4096) }));
  assert.equal(await done, 1009);
  const again = await connect();
  assert.ok(again.id > 0);
  again.socket.close();
});

test("rate limit drops excess messages and disconnects floods", async () => {
  const { socket, id } = await connect();
  for (let index = 0; index < 100; index += 1) {
    socket.send(JSON.stringify({ type: "state", x: index < 60 ? 100 : 900, y: 100, facingX: 1, facingY: 0, moving: false }));
  }
  assert.equal((await selfState(socket, id)).x, 100);

  const flood = await connect();
  const done = closed(flood.socket);
  for (let index = 0; index < 500; index += 1) {
    flood.socket.send("{}");
  }
  assert.equal(await done, 1006);
  socket.close();
});

test("server process survives all of the above", async () => {
  assert.equal(child.exitCode, null);
  assert.equal((await request("/")).status, 200);
});
