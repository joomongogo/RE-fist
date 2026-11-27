export const SPECTACLES = {
  void_requiem: {
    id: "void_requiem",
    rarity: "mythic",
    theme: "void",
    unit: 36,
    palette: {
      void: "#07060c",
      ink: "#050308",
      violet: "#7c4dff",
      violetDeep: "#2a1460",
      edge: "#f4ecff",
      dust: "#1a1028"
    },
    signature: { kind: "black-hole", scale: 16 },
    marks: {
      presence: 0.08,
      manifest: 0.38,
      open: 0.78,
      charge: 1.06,
      still: 1.11,
      release: 1.4,
      second: 1.58,
      aftermath: 2.16,
      snap: 2.24
    }
  }
};

let active = null;

export function spectacleActive() {
  return Boolean(active);
}

export function spectacleTimeScale() {
  if (!active) {
    return 1;
  }
  if (active.hitstop > 0) {
    return 0;
  }
  if (active.time < active.spec.marks.presence) {
    return 0.015;
  }
  if (active.time >= active.spec.marks.snap) {
    return 1;
  }
  return 0.03;
}

export function startSpectacle(spec, hooks = {}) {
  if (!spec || active) {
    return false;
  }
  const debris = [];
  for (let index = 0; index < 26; index += 1) {
    const angle = (index / 26) * Math.PI * 2 + index * 0.17;
    const ring = 4.5 + (index % 5) * 1.35;
    debris.push({
      angle,
      ring,
      y: 0.15 + (index % 4) * 0.22,
      spin: (index % 2 === 0 ? 1 : -1) * (0.4 + (index % 3) * 0.2),
      size: 0.12 + (index % 4) * 0.05
    });
  }
  active = {
    spec,
    hooks,
    time: 0,
    hitstop: 0,
    impacted: false,
    secondShown: false,
    debris,
    spin: 0
  };
  return true;
}

export function updateSpectacle(dt) {
  if (!active) {
    return;
  }
  if (active.hitstop > 0) {
    active.hitstop = Math.max(0, active.hitstop - dt);
    return;
  }
  active.time += dt;
  active.spin += dt;
  const release = active.spec.marks.release;
  if (!active.impacted && active.time >= release) {
    active.impacted = true;
    active.hitstop = 0.09;
    active.hooks.onImpact?.();
  }
  if (active.time >= active.spec.marks.snap + 0.02) {
    active = null;
  }
}

export function spectacleFraming() {
  if (!active || active.time >= active.spec.marks.aftermath) {
    return null;
  }
  const opened = Math.max(0, Math.min(1, (active.time - active.spec.marks.presence) / 0.55));
  return { anchorX: 0.5, anchorY: 0.56 + opened * 0.1 };
}

export function drawSpectacle(ctx, viewW, viewH, dpr = 1) {
  if (!active) {
    return;
  }
  if (active.spec.theme === "void") {
    paintVoid(ctx, viewW, viewH, dpr, active);
  }
}

function smooth(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function span(time, start, end) {
  if (end <= start) {
    return time >= end ? 1 : 0;
  }
  return smooth((time - start) / (end - start));
}

function paintVoid(ctx, viewW, viewH, dpr, state) {
  const spec = state.spec;
  const marks = spec.marks;
  const time = state.time;
  const palette = spec.palette;
  const unit = spec.unit;
  const manifest = span(time, marks.presence, marks.manifest);
  const opened = span(time, marks.manifest, marks.open);
  const charge = span(time, marks.open * 0.85, marks.charge);
  const still = time >= marks.charge && time < marks.still;
  const release = span(time, marks.still, marks.release);
  const after = span(time, marks.second, marks.aftermath);
  const snapping = time >= marks.aftermath;
  const yaw = (still ? opened : opened) * 0.4 + release * 0.16;
  const pitch = 0.08 + opened * 0.24;
  const dist = 9.2 - opened * 1.1 - release * 0.45;
  const originX = viewW * 0.5;
  const originY = viewH * (0.58 + opened * 0.08);
  const holeGrow = manifest * (1 - after * 0.92);
  const holeRadius = (0.08 + holeGrow * 3.4 * (1 - after) + after * 0.05) * (spec.signature.scale / 16);

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const veil = snapping ? 0 : 0.18 + manifest * 0.62;
  ctx.fillStyle = `rgba(8, 7, 12, ${veil})`;
  ctx.fillRect(0, 0, viewW, viewH);

  if (snapping) {
    ctx.fillStyle = "rgba(244, 236, 255, 0.85)";
    ctx.globalAlpha = Math.max(0, 1 - (time - marks.aftermath) / 0.08);
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
    return;
  }

  const shake = state.hitstop > 0 ? (state.hitstop / 0.09) * 14 : 0;
  ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

  const project = (x, y, z) => {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const px = x - sy * dist;
    const py = y - 1.1;
    const pz = z - cy * dist;
    const x1 = px * cy + pz * sy;
    const z1 = -px * sy + pz * cy;
    const y1 = py * cp - z1 * sp;
    const z2 = py * sp + z1 * cp;
    const depth = 6.4 - z2;
    const focal = 7.2 / Math.max(0.45, depth);
    return {
      x: originX + x1 * focal * unit,
      y: originY - y1 * focal * unit,
      s: focal,
      depth
    };
  };

  drawRing(ctx, project, 12.5, 1.15, state.spin * 0.35, "rgba(124, 77, 255, 0.28)", 10, opened);
  drawRing(ctx, project, 9.4, 0.55, -state.spin * 0.5, "rgba(186, 156, 255, 0.45)", 6, opened);
  drawRing(ctx, project, 7.2, 1.7, state.spin * 0.7, "rgba(244, 236, 255, 0.35)", 3, opened * charge);
  drawBrokenHalo(ctx, project, 15.5, state.spin * 0.15, opened * (1 - after));

  const hole = project(0, 2.4, -2.2);
  const holePx = Math.max(2, holeRadius * hole.s * unit);
  const gradient = ctx.createRadialGradient(hole.x, hole.y, holePx * 0.15, hole.x, hole.y, holePx);
  gradient.addColorStop(0, "rgba(0, 0, 0, 1)");
  gradient.addColorStop(0.62, "rgba(8, 4, 16, 0.98)");
  gradient.addColorStop(0.82, "rgba(90, 40, 180, 0.9)");
  gradient.addColorStop(1, "rgba(244, 236, 255, 0)");
  ctx.beginPath();
  ctx.fillStyle = gradient;
  ctx.arc(hole.x, hole.y, holePx, 0, Math.PI * 2);
  ctx.fill();

  drawGlyph(ctx, project, 5.2, state.spin * 1.4, charge);
  drawDebris(ctx, project, state, charge, after, palette);
  drawLines(ctx, project, charge * (1 - release));

  if (time >= marks.still) {
    drawSlash(ctx, project, release, after, palette);
  }
  if (state.hitstop > 0 || (state.impacted && time < marks.second)) {
    const flash = state.hitstop > 0 ? state.hitstop / 0.09 : 0.15;
    ctx.fillStyle = `rgba(244, 236, 255, ${flash * 0.75})`;
    ctx.fillRect(0, 0, viewW, viewH);
    const wave = project(3.2, 0.2, 0.4);
    ctx.beginPath();
    ctx.strokeStyle = `rgba(124, 77, 255, ${0.3 + flash})`;
    ctx.lineWidth = 18 * (1.4 - flash);
    ctx.arc(wave.x, wave.y, unit * (2 + (1 - flash) * 6), 0, Math.PI * 2);
    ctx.stroke();
  }
  if (time >= marks.second && time < marks.aftermath) {
    const crack = project(4.6, 0.4, -0.6);
    ctx.save();
    ctx.translate(crack.x, crack.y);
    ctx.rotate(-0.4);
    ctx.fillStyle = "rgba(5, 3, 8, 0.92)";
    ctx.fillRect(-unit * 1.4, -6, unit * 2.8, 12);
    ctx.strokeStyle = palette.violet;
    ctx.lineWidth = 3;
    ctx.strokeRect(-unit * 1.4, -6, unit * 2.8, 12);
    ctx.restore();
  }

  const foot = project(0, 0, 0);
  ctx.save();
  ctx.translate(foot.x, foot.y);
  ctx.scale(0.9, 0.9);
  ctx.fillStyle = "#244e86";
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -28, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-12, -18, 24, 20);
  ctx.strokeRect(-12, -18, 24, 20);
  ctx.strokeStyle = still || release > 0 ? palette.edge : "#d7dde4";
  ctx.lineWidth = release > 0 ? 5 : 3;
  ctx.beginPath();
  ctx.moveTo(8, -8);
  ctx.lineTo(26, -20);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawRing(ctx, project, radius, tilt, spin, color, width, alpha) {
  if (alpha <= 0.02) {
    return;
  }
  ctx.beginPath();
  const steps = 72;
  for (let index = 0; index <= steps; index += 1) {
    const angle = (index / steps) * Math.PI * 2 + spin;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * Math.cos(tilt);
    const y = Math.sin(angle) * radius * Math.sin(tilt) + 2.2;
    const point = project(x, y, z - 1.6);
    if (index === 0) {
      ctx.moveTo(point.x, point.y);
    } else {
      ctx.lineTo(point.x, point.y);
    }
  }
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawBrokenHalo(ctx, project, radius, spin, alpha) {
  if (alpha <= 0.02) {
    return;
  }
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "rgba(186, 156, 255, 0.7)";
  ctx.lineWidth = 16;
  for (const [start, end] of [[0.2, 2.2], [2.8, 4.4], [5.0, 6.0]]) {
    ctx.beginPath();
    const steps = 28;
    for (let index = 0; index <= steps; index += 1) {
      const angle = start + ((end - start) * index) / steps + spin;
      const point = project(Math.cos(angle) * radius, 2.6 + Math.sin(angle) * 1.2, Math.sin(angle) * radius * 0.35 - 2);
      if (index === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawGlyph(ctx, project, radius, spin, alpha) {
  if (alpha <= 0.02) {
    return;
  }
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "rgba(244, 236, 255, 0.8)";
  ctx.lineWidth = 2;
  for (let index = 0; index < 12; index += 1) {
    const angle = spin + (index / 12) * Math.PI * 2;
    const inner = project(Math.cos(angle) * radius, 0.4, Math.sin(angle) * radius);
    const outer = project(Math.cos(angle) * (radius + 0.7), 0.4, Math.sin(angle) * (radius + 0.7));
    ctx.beginPath();
    ctx.moveTo(inner.x, inner.y);
    ctx.lineTo(outer.x, outer.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawDebris(ctx, project, state, charge, after, palette) {
  for (const shard of state.debris) {
    const pull = charge * (1 - after);
    const ring = shard.ring * (1 - pull * 0.72);
    const angle = shard.angle + state.spin * shard.spin;
    const point = project(Math.cos(angle) * ring, shard.y + charge * 1.4, Math.sin(angle) * ring * 0.8);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(angle);
    ctx.fillStyle = palette.dust;
    ctx.globalAlpha = 0.35 + charge * 0.5;
    ctx.fillRect(-6, -2, 14 * shard.size * 8, 4);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawLines(ctx, project, alpha) {
  if (alpha <= 0.02) {
    return;
  }
  const sword = project(0.7, 0.8, 0.2);
  const hole = project(0, 2.4, -2.2);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "rgba(244, 236, 255, 0.75)";
  ctx.lineWidth = 2;
  for (let index = -2; index <= 2; index += 1) {
    ctx.beginPath();
    ctx.moveTo(sword.x + index * 10, sword.y);
    ctx.quadraticCurveTo((sword.x + hole.x) / 2, (sword.y + hole.y) / 2 + index * 16, hole.x, hole.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawSlash(ctx, project, release, after, palette) {
  const travel = Math.max(release, 0.001);
  ctx.lineCap = "round";
  ctx.strokeStyle = travel < 1 ? palette.edge : "rgba(90, 40, 180, 0.45)";
  ctx.lineWidth = 22 * (1 - after * 0.7);
  ctx.globalAlpha = 1 - after * 0.55;
  ctx.beginPath();
  const steps = 18;
  for (let index = 0; index <= steps; index += 1) {
    const along = (index / steps) * 7 * travel;
    const arc = Math.sin((index / steps) * Math.PI) * 1.6;
    const point = project(along, arc * 0.35, arc);
    if (index === 0) {
      ctx.moveTo(point.x, point.y);
    } else {
      ctx.lineTo(point.x, point.y);
    }
  }
  ctx.stroke();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 8 * (1 - after);
  ctx.stroke();
  ctx.globalAlpha = 1;
}
