const others = new Map();
let socket = null;
let myId = null;
let sendTimer = 0;

export function connectMultiplayer() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  socket = new WebSocket(`${proto}://${location.host}/ws`);
  socket.addEventListener("message", (event) => {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (msg.type === "welcome") {
      myId = msg.id;
    } else if (msg.type === "players") {
      const seen = new Set();
      for (const p of msg.players) {
        if (p.id === myId) continue;
        seen.add(p.id);
        const o = others.get(p.id);
        if (o) {
          o.tx = p.x;
          o.ty = p.y;
          o.facingX = p.facingX;
          o.facingY = p.facingY;
          o.moving = p.moving;
        } else {
          others.set(p.id, { ...p, tx: p.x, ty: p.y });
        }
      }
      for (const id of [...others.keys()]) {
        if (!seen.has(id)) others.delete(id);
      }
    }
  });
  socket.addEventListener("close", () => {
    others.clear();
    setTimeout(connectMultiplayer, 3000);
  });
}

export function updateMultiplayer(dt, player) {
  const k = Math.min(1, dt * 12);
  for (const o of others.values()) {
    o.x += (o.tx - o.x) * k;
    o.y += (o.ty - o.y) * k;
  }
  sendTimer -= dt;
  if (sendTimer <= 0 && socket && socket.readyState === 1) {
    sendTimer = 0.05;
    socket.send(JSON.stringify({ type: "state", x: player.x, y: player.y, facingX: player.facingX, facingY: player.facingY, moving: player.moving }));
  }
}

export function drawOtherPlayers(ctx) {
  for (const o of others.values()) {
    ctx.save();
    ctx.fillStyle = "#3a6ea5";
    ctx.beginPath();
    ctx.arc(o.x, o.y, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1c140f";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`P${o.id}`, o.x, o.y - 26);
    ctx.restore();
  }
}