import { stepMonster } from "./ai.js";
import { craft as craftRecipe } from "./crafting.js";
import { ITEMS, MONSTERS, RECIPES, REGIONS, SKILLS } from "./data.js";
import { DEBUG_MODE, logLootRoll, strengthLabel } from "./debug.js";
import { rollLoot, rollQuantity } from "./drops.js";
import { drawAura, drawStrengthOutline, updateAura } from "./effects.js";
import { equip, unequip } from "./equipment.js";
import { addItem, createInventory, hasSkill, learnSkill, setDeckSlot } from "./inventory.js";
import { getBindings, keyLabel, loadBindings, matches, replaceBindings, setBinding as bindKey } from "./input.js";
import { createProgress, gainExp, markDrop, markKill, markSeen, noteFound, refreshUnlocks } from "./progress.js";
import { clearAllSlots, listSlots, readSlot, writeSlot } from "./save.js";
import { computeStats, mitigate } from "./stats.js";
import { applyStrength, resolveStrength } from "./strength.js";
import { drawSpectacle, spectacleFraming, spectacleTimeScale, startSpectacle, updateSpectacle, SPECTACLES } from "./spectacle.js";
import { mountUI } from "./ui.js";
import { validateCatalog } from "./validate.js";
import { connectMultiplayer, drawOtherPlayers, getOtherPlayers, updateMultiplayer } from "./multiplayer.js";

const WORLD_W = 2400;
const WORLD_H = 1600;
const BASIC_RANGE = 62;
const BASIC_DOT = 0.4;
const BASIC_COOLDOWN = 0.45;
const PICKUP_RANGE = 42;
const DROP_LIFE = 22;
const INK = "#1c140f";

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const hudHpFill = document.querySelector("#hp-fill");
const hudHpText = document.querySelector("#hp-text");
const statLine = document.querySelector("#stat-line");
const gearLine = document.querySelector("#gear-line");
const skillRow = document.querySelector("#skill-row");
const inventoryEl = document.querySelector("#inventory");
const craftEl = document.querySelector("#craft");
const toastWrap = document.querySelector("#toast-wrap");
const debugBar = document.querySelector("#debug-bar");

const keys = new Set();
const inventory = createInventory();
const progress = createProgress();
const projectiles = [];
const summons = [];
let mode = "title";
let currentSlot = null;
let saveTimer = 0;
let savingFlash = 0;
let ui = null;
const decor = createDecor();
const dust = [];
const floaters = [];
const toasts = [];

let monsters = [];
let fieldDrops = [];
let viewW = window.innerWidth;
let viewH = window.innerHeight;
let dpr = 1;
let time = 0;
let lastStamp = 0;
let respawnIn = 8;
let pointerAim = false;
let uiDirty = true;
let lastRolls = [];
let nextId = 1;

const player = {
  id: 0,
  x: WORLD_W / 2,
  y: WORLD_H / 2,
  facingX: 1,
  facingY: 0,
  radius: 18,
  baseMaxHp: 100,
  baseAttack: 20,
  baseDefense: 0,
  baseSpeed: 165,
  hp: 100,
  energy: 100,
  maxEnergy: 100,
  poisonTime: 0,
  poisonDps: 0,
  guardTime: 0,
  counterReady: 0,
  buffs: {},
  targetId: null,
  regionId: "yard",
  moving: false,
  attackCd: 0,
  swing: 0,
  swingKind: "basic",
  swingHit: new Set(),
  iframe: 0,
  hurt: 0,
  ironArm: 0,
  dashTime: 0,
  dashX: 0,
  dashY: 0,
  skillCd: {}
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function createDecor() {
  const rng = mulberry32(19);
  const pieces = [];
  for (let index = 0; index < 48; index += 1) {
    pieces.push({
      x: 80 + rng() * (WORLD_W - 160),
      y: 80 + rng() * (WORLD_H - 160),
      kind: rng() < 0.62 ? "grass" : "stone",
      scale: 0.7 + rng() * 0.7,
      tilt: rng() * Math.PI
    });
  }
  return pieces;
}

function activeBuffs() {
  const flat = {};
  for (const [stat, buff] of Object.entries(player.buffs)) {
    if (buff.time > 0) {
      flat[stat] = (flat[stat] || 0) + buff.amount;
    }
  }
  if (player.ironArm > 0) {
    flat.attack = (flat.attack || 0) + 0.4;
  }
  return flat;
}

function playerStats() {
  return computeStats(inventory, { ...player, level: progress.level }, activeBuffs());
}

function syncHp(previousMax) {
  const maxHp = playerStats().maxHp;
  if (previousMax > 0) {
    player.hp = Math.min(maxHp, player.hp * (maxHp / previousMax));
  }
  if (player.hp <= 0) {
    player.hp = 1;
  }
}

function spawnPointAwayFromPlayer() {
  const angle = Math.random() * Math.PI * 2;
  const distance = 280 + Math.random() * 220;
  return {
    x: clamp(player.x + Math.cos(angle) * distance, 80, WORLD_W - 80),
    y: clamp(player.y + Math.sin(angle) * distance, 80, WORLD_H - 80)
  };
}

function createMonster(typeId, options = {}) {
  const base = MONSTERS[typeId];
  if (!base) {
    console.warn(`unknown monster: ${typeId}`);
    return null;
  }
  const strengthRoll = resolveStrength(options);
  const stats = applyStrength(base, strengthRoll);
  const point = options.x == null || options.y == null ? spawnPointAwayFromPlayer() : options;
  const monster = {
    id: nextId,
    typeId,
    name: base.name,
    body: base.body,
    x: clamp(point.x, base.radius, WORLD_W - base.radius),
    y: clamp(point.y, base.radius, WORLD_H - base.radius),
    facingX: 1,
    facingY: 0,
    radius: base.radius,
    strengthRoll,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    attackDamage: stats.attackDamage,
    defense: stats.defense,
    speed: stats.speed,
    behavior: base.behavior || "chase",
    reach: base.reach || 30,
    resist: base.resist || {},
    weak: base.weak || {},
    guardRate: base.guard || 0,
    poisonOnHit: base.poison || 0,
    rank: base.rank || "normal",
    attackInterval: base.attackInterval,
    attackCd: Math.random() * base.attackInterval,
    hitFlash: 0,
    moving: false,
    dead: false,
    motes: []
  };
  nextId += 1;
  updateAura(monster, 0, time);
  return monster;
}

function spawnMonster(typeId, options = {}) {
  const monster = createMonster(typeId, options);
  if (monster) {
    monsters.push(monster);
  }
  return monster;
}

function toast(text) {
  toasts.push({ text, life: 2.1 });
  if (toasts.length > 3) {
    toasts.shift();
  }
}

function panelsOpen() {
  return mode !== "play" || Boolean(ui?.isOpen());
}

function inArc(origin, target, range, minDot) {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist > range + target.radius) {
    return false;
  }
  if (dist < 1) {
    return true;
  }
  return (dx / dist) * origin.facingX + (dy / dist) * origin.facingY >= minDot;
}

function spawnFloater(x, y, amount, color = INK) {
  const text = Number.isInteger(amount) ? String(amount) : amount.toFixed(1);
  floaters.push({ x, y, text, life: 0.7, color });
}

function facingTarget() {
  const target = monsters.find((monster) => monster.id === player.targetId && !monster.dead);
  if (!target) {
    player.targetId = null;
    return;
  }
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const dist = Math.hypot(dx, dy) || 1;
  player.facingX = dx / dist;
  player.facingY = dy / dist;
}

function cycleTarget() {
  const living = monsters.filter((monster) => !monster.dead).sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
  if (!living.length) {
    player.targetId = null;
    return;
  }
  const index = living.findIndex((monster) => monster.id === player.targetId);
  player.targetId = living[(index + 1) % living.length].id;
  facingTarget();
}

function attackProfile(kind) {
  const stats = playerStats();
  if (kind === "heavy") {
    return { tags: ["Blunt"], multiplier: 1.7 * stats.heavyDamage, range: 68, minDot: 0.2, breakGuard: true, cooldown: 0.72 };
  }
  if (kind === "skill") {
    return {
      tags: player.swingTags || [],
      multiplier: player.swingMultiplier || 1,
      range: player.swingRange || 74,
      minDot: player.swingDot ?? 0.3,
      breakGuard: player.swingBreak,
      cooldown: 0
    };
  }
  return { tags: ["Slash"], multiplier: stats.basicDamage, range: BASIC_RANGE, minDot: BASIC_DOT, breakGuard: false, cooldown: BASIC_COOLDOWN / (1 + stats.attackSpeed) };
}

function dealMonsterDamage(monster, profile) {
  if (monster.dead) {
    return;
  }
  if (monster.parry > 0 && !profile.breakGuard) {
    monster.parry = 0;
    hurtPlayer(monster.attackDamage * 0.8, monster);
    toast("흘려냈다");
    return;
  }
  const stats = playerStats();
  let amount = stats.attack * profile.multiplier * (1 + stats.skillDamage * (profile.tags.includes("Spirit") ? 1 : 0));
  if (player.counterReady > 0 && profile.tags.includes("Counter")) {
    amount *= 1 + stats.counterDamage + 0.5;
  }
  if (Math.random() < stats.critChance || profile.tags.includes("Critical") && Math.random() < stats.critChance + 0.1) {
    amount *= 1 + stats.critDamage;
  }
  for (const tag of profile.tags) {
    if (monster.weak?.[tag]) {
      amount *= 1 + monster.weak[tag];
    }
    if (monster.resist?.[tag]) {
      amount *= Math.max(0.2, 1 - monster.resist[tag]);
    }
  }
  amount = mitigate(amount, monster.defense || 0);
  const front = monster.facingX * player.facingX + monster.facingY * player.facingY < -0.2;
  if (monster.guarding && front && !profile.breakGuard) {
    amount *= Math.max(0.2, 1 - (monster.guardRate || 0.5));
  }
  amount = Math.round((amount + stats.fire + stats.poison) * 10) / 10;
  monster.hp -= amount;
  monster.hitFlash = 0.12;
  if (stats.frost > 0 || profile.frost) {
    monster.frost = Math.max(monster.frost || 0, stats.frost || profile.frost || 0);
  }
  const dx = monster.x - player.x;
  const dy = monster.y - player.y;
  const dist = Math.hypot(dx, dy) || 1;
  monster.x = clamp(monster.x + (dx / dist) * 8, monster.radius, WORLD_W - monster.radius);
  monster.y = clamp(monster.y + (dy / dist) * 8, monster.radius, WORLD_H - monster.radius);
  spawnFloater(monster.x, monster.y - 40, amount);
  if (monster.behavior === "bandit") {
    monster.combo = (monster.combo || 0) + 1;
    if (monster.combo >= 3) {
      monster.combo = 0;
      monster.tired = 1.4;
    }
  }
  if (monster.hp <= 0) {
    monster.hp = 0;
    defeatMonster(monster);
  }
}

function hurtPlayer(raw, monster) {
  if (player.iframe > 0 || player.dashTime > 0 || player.hp <= 0) {
    return;
  }
  const stats = playerStats();
  let amount = mitigate(raw, stats.defense);
  if (player.guardTime > 0) {
    amount *= Math.max(0.15, 1 - 0.65 - stats.guard);
    player.counterReady = 1.5;
  }
  amount = Math.round(amount * 10) / 10;
  player.hp -= amount;
  player.hurt = 0.16;
  player.iframe = Math.max(player.iframe, 0.32);
  if (monster?.poisonOnHit) {
    player.poisonTime = 4;
    player.poisonDps = monster.poisonOnHit;
  }
  spawnFloater(player.x, player.y - 36, amount, "#a12622");
  if (player.hp <= 0) {
    downPlayer();
  }
}

function hurtMonster(monster, damage) {
  dealMonsterDamage(monster, { tags: ["Slash"], multiplier: damage / Math.max(1, playerStats().attack), range: BASIC_RANGE, minDot: 0, breakGuard: true });
}

function defeatMonster(monster) {
  if (monster.dead) {
    return;
  }
  monster.dead = true;
  const base = MONSTERS[monster.typeId];
  const record = markKill(progress, monster);
  const stats = playerStats();
  const streaks = {};
  const rolls = rollLoot(base.drops, monster.strengthRoll, Math.random, (entry) => {
    const key = entry.itemId || entry.skillId;
    streaks[key] = (record.pity[key] || 0) + 1;
    return {
      loot: stats.loot,
      region: REGIONS[base.regionId]?.lootBonus || 0,
      pityStreak: streaks[key]
    };
  });
  for (const roll of rolls) {
    const key = roll.itemId || roll.skillId;
    if (roll.pity) {
      record.pity[key] = roll.hit ? 0 : streaks[key];
    }
    if (roll.kind === "skill" && roll.hit && hasSkill(inventory, roll.skillId)) {
      roll.skipped = "already-learned";
    }
  }
  if (record.kills === 1) {
    for (const itemId of base.firstKill || []) {
      fieldDrops.push(makeDrop("item", itemId, null, monster, 0));
      markDrop(progress, monster.typeId, itemId, 1);
      noteFound(progress, itemId);
    }
  }
  logLootRoll(monster, rolls);
  lastRolls = rolls;
  let placed = 1;
  for (const roll of rolls) {
    if (!roll.hit || roll.skipped) {
      continue;
    }
    const amount = rollQuantity(roll.qty);
    const key = roll.itemId || roll.skillId;
    fieldDrops.push(makeDrop(roll.kind, roll.itemId, roll.skillId, monster, placed, amount));
    placed += 1;
    markDrop(progress, monster.typeId, key, amount);
    if (roll.itemId) {
      noteFound(progress, roll.itemId);
    }
  }
  const rankBonus = { normal: 2, hardened: 4, elite: 8, boss: 16 }[monster.rank] || 2;
  progress.coins += rankBonus + Math.floor(monster.strengthRoll / 25);
  const levels = gainExp(progress, 8 + rankBonus + Math.floor(monster.strengthRoll / 10));
  if (levels > 0) {
    player.hp = playerStats().maxHp;
    toast(`레벨 ${progress.level}`);
  }
  const opened = refreshUnlocks(inventory, progress);
  if (opened.length) {
    toast(`제작법 ${opened.length}개`);
  }
  toast(`${monster.name} 처치`);
  uiDirty = true;
  queueSave();
}

function makeDrop(kind, itemId, skillId, monster, index, count = 1) {
  const angle = index * 0.9 - 0.4;
  return {
    kind,
    itemId: itemId || null,
    skillId: skillId || null,
    count,
    x: clamp(monster.x + Math.cos(angle) * 28, 36, WORLD_W - 36),
    y: clamp(monster.y + Math.sin(angle) * 18, 36, WORLD_H - 36),
    life: DROP_LIFE
  };
}

function downPlayer() {
  const stats = playerStats();
  player.hp = stats.maxHp;
  player.x = WORLD_W / 2;
  player.y = WORLD_H / 2;
  player.iframe = 1.6;
  player.dashTime = 0;
  player.swing = 0;
  toast("쓰러졌다. 호흡을 고친다.");
}

function startSwing(kind, duration) {
  if (player.swing > 0 || (player.dashTime > 0 && kind === "basic")) {
    return false;
  }
  if ((kind === "basic" || kind === "heavy") && player.attackCd > 0) {
    return false;
  }
  player.swing = duration;
  player.swingKind = kind;
  player.swingHit = new Set();
  if (kind === "basic" || kind === "heavy") {
    player.attackCd = attackProfile(kind).cooldown;
  }
  return true;
}

function beginDash() {
  if (player.dashTime > 0) {
    return;
  }
  player.dashTime = 0.16;
  player.dashX = player.facingX * (130 / 0.16);
  player.dashY = player.facingY * (130 / 0.16);
  player.iframe = Math.max(player.iframe, 0.16);
  spawnDashDust();
}

function useSkill(skillId) {
  if (panelsOpen()) {
    return;
  }
  const skill = SKILLS[skillId];
  if (!skill || !hasSkill(inventory, skillId)) {
    toast("아직 익히지 못했다");
    return;
  }
  if ((player.skillCd[skillId] || 0) > 0) {
    return;
  }
  const effect = skill.effect || { type: "strike", damage: 1 };
  if (player.energy < (effect.cost || 0)) {
    toast("기력이 부족하다");
    return;
  }
  facingTarget();
  const spent = castEffect(skill, effect);
  if (!spent) {
    return;
  }
  player.energy = Math.max(0, player.energy - (effect.cost || 0));
  player.skillCd[skillId] = skill.cooldown || (effect.cost ? 1.1 + effect.cost / 20 : 1.2);
}

function castEffect(skill, effect) {
  if (effect.type === "spectacle") {
    const spec = SPECTACLES[effect.id];
    if (!spec) {
      return false;
    }
    player.iframe = Math.max(player.iframe, 2.3);
    return startSpectacle(spec, { onImpact: () => resolveSpectacleHit(effect) });
  }
  if (effect.type === "strike") {
    player.swingTags = skill.tags || [];
    player.swingMultiplier = (effect.damage || 1) * (effect.hits || 1);
    player.swingRange = effect.range || 74;
    player.swingDot = effect.minDot ?? 0.25;
    player.swingBreak = Boolean(effect.breakGuard);
    player.swingPoison = effect.poison || 0;
    return startSwing("skill", 0.16);
  }
  if (effect.type === "dash") {
    let dx = player.facingX;
    let dy = player.facingY;
    if (effect.behind && player.targetId) {
      const target = monsters.find((monster) => monster.id === player.targetId);
      if (target) {
        dx = target.x - player.x;
        dy = target.y - player.y;
        const dist = Math.hypot(dx, dy) || 1;
        dx /= dist;
        dy /= dist;
      }
    }
    player.dashTime = effect.time || 0.16;
    player.dashX = dx * ((effect.distance || 120) / player.dashTime);
    player.dashY = dy * ((effect.distance || 120) / player.dashTime);
    player.iframe = Math.max(player.iframe, effect.iframe || 0.12);
    spawnDashDust();
    if (effect.summon) {
      summons.push({ x: player.x, y: player.y, life: 3, damage: 6 });
    }
    return true;
  }
  if (effect.type === "buff") {
    player.buffs[effect.stat] = { amount: effect.amount, time: effect.duration || 4 };
    if (effect.stat === "attack") {
      player.ironArm = effect.duration || 4;
    }
    toast(skill.name);
    return true;
  }
  if (effect.type === "guard") {
    player.guardTime = effect.duration || 1;
    if (effect.counter) {
      player.counterReady = 1.6;
    }
    return true;
  }
  if (effect.type === "summon") {
    summons.push({ x: player.x, y: player.y, life: effect.duration || 5, damage: effect.damage || 8 });
    return true;
  }
  if (effect.type === "heal") {
    player.hp = Math.min(playerStats().maxHp, player.hp + effect.amount);
    return true;
  }
  if (effect.type === "bolt") {
    projectiles.push({
      x: player.x,
      y: player.y,
      vx: player.facingX * (effect.speed || 260),
      vy: player.facingY * (effect.speed || 260),
      damage: playerStats().attack * (effect.damage || 1),
      life: 1.2,
      friendly: true,
      radius: 6
    });
    return true;
  }
  return false;
}

function spawnDashDust() {
  for (let index = 0; index < 6; index += 1) {
    dust.push({
      x: player.x,
      y: player.y + 10,
      vx: -player.facingX * 50 + (Math.random() - 0.5) * 40,
      vy: -player.facingY * 50 + (Math.random() - 0.5) * 40,
      life: 0.32
    });
  }
}

function updatePlayer(dt) {
  const stats = playerStats();
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.swing = Math.max(0, player.swing - dt);
  player.iframe = Math.max(0, player.iframe - dt);
  player.hurt = Math.max(0, player.hurt - dt);
  player.ironArm = Math.max(0, player.ironArm - dt);
  player.energy = Math.min(player.maxEnergy, player.energy + 8 * dt);
  player.guardTime = Math.max(0, player.guardTime - dt);
  player.counterReady = Math.max(0, player.counterReady - dt);
  player.poisonTime = Math.max(0, player.poisonTime - dt);
  if (player.poisonTime > 0) {
    player.hp -= player.poisonDps * dt;
    if (player.hp <= 0) {
      downPlayer();
    }
  }
  for (const buff of Object.values(player.buffs)) {
    buff.time -= dt;
  }
  for (const skillId of Object.keys(player.skillCd)) {
    player.skillCd[skillId] = Math.max(0, player.skillCd[skillId] - dt);
  }

  if (player.dashTime > 0) {
    player.dashTime -= dt;
    player.x += player.dashX * dt;
    player.y += player.dashY * dt;
    player.moving = true;
  } else {
    let moveX = 0;
    let moveY = 0;
    if (keys.has(getBindings().up) || keys.has("ArrowUp")) moveY -= 1;
    if (keys.has(getBindings().down) || keys.has("ArrowDown")) moveY += 1;
    if (keys.has(getBindings().left) || keys.has("ArrowLeft")) moveX -= 1;
    if (keys.has(getBindings().right) || keys.has("ArrowRight")) moveX += 1;
    const magnitude = Math.hypot(moveX, moveY);
    if (magnitude > 0) {
      moveX /= magnitude;
      moveY /= magnitude;
      if (!player.targetId) {
        player.facingX = moveX;
        player.facingY = moveY;
      }
      player.x += moveX * stats.speed * dt;
      player.y += moveY * stats.speed * dt;
      player.moving = true;
    } else {
      player.moving = false;
    }
  }
  facingTarget();

  player.x = clamp(player.x, player.radius, WORLD_W - player.radius);
  player.y = clamp(player.y, player.radius, WORLD_H - player.radius);

  if (player.swing > 0) {
    const profile = attackProfile(player.swingKind);
    for (const monster of monsters) {
      if (monster.dead || player.swingHit.has(monster.id)) {
        continue;
      }
      if (!inArc(player, monster, profile.range, profile.minDot)) {
        continue;
      }
      player.swingHit.add(monster.id);
      dealMonsterDamage(monster, profile);
    }
  }
}

function separateMonsters() {
  for (let i = 0; i < monsters.length; i += 1) {
    for (let j = i + 1; j < monsters.length; j += 1) {
      const a = monsters[i];
      const b = monsters[j];
      if (a.dead || b.dead) {
        continue;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const minDist = a.radius + b.radius + 6;
      if (dist >= minDist) {
        continue;
      }
      const push = (minDist - dist) / 2;
      const nx = dx / dist;
      const ny = dy / dist;
      a.x = clamp(a.x - nx * push, a.radius, WORLD_W - a.radius);
      a.y = clamp(a.y - ny * push, a.radius, WORLD_H - a.radius);
      b.x = clamp(b.x + nx * push, b.radius, WORLD_W - b.radius);
      b.y = clamp(b.y + ny * push, b.radius, WORLD_H - b.radius);
    }
  }
}

function updateMonsters(dt) {
  for (const monster of monsters) {
    if (monster.dead) {
      continue;
    }
    monster.hitFlash = Math.max(0, monster.hitFlash - dt);
    monster.frost = Math.max(0, (monster.frost || 0) - dt);
    if (monster.frost > 0) {
      monster.speedScale = 0.65;
    } else {
      monster.speedScale = 1;
    }
    const baseSpeed = monster.speed;
    monster.speed *= monster.speedScale;
    updateAura(monster, dt, time);
    const step = stepMonster(monster, player, dt);
    monster.speed = baseSpeed;
    monster.x = clamp(monster.x, monster.radius, WORLD_W - monster.radius);
    monster.y = clamp(monster.y, monster.radius, WORLD_H - monster.radius);
    if (step.dist < 260) {
      markSeen(progress, monster.typeId);
    }
    if (step.projectile && monster.attackCd <= 0) {
      monster.attackCd = monster.attackInterval;
      projectiles.push({
        x: monster.x,
        y: monster.y,
        vx: monster.facingX * step.projectile.speed,
        vy: monster.facingY * step.projectile.speed,
        damage: step.projectile.damage,
        life: 1.6,
        friendly: false,
        radius: 5
      });
    } else if (step.attack && monster.attackCd <= 0 && player.hp > 0) {
      monster.attackCd = monster.attackInterval;
      hurtPlayer(monster.attackDamage, monster);
    }
  }
  separateMonsters();
  monsters = monsters.filter((monster) => !monster.dead);
}

function collectDrop(drop) {
  const amount = drop.count || 1;
  if (drop.kind === "item") {
    if (!ITEMS[drop.itemId]) {
      return;
    }
    addItem(inventory, drop.itemId, amount);
    noteFound(progress, drop.itemId);
    toast(`${ITEMS[drop.itemId].name} 획득`);
  } else if (learnSkill(inventory, drop.skillId)) {
    toast(`${SKILLS[drop.skillId].name} 습득`);
  } else if (SKILLS[drop.skillId]) {
    toast(`이미 익힌 기술: ${SKILLS[drop.skillId].name}`);
  }
  refreshUnlocks(inventory, progress);
  uiDirty = true;
  queueSave();
}

function nearestDrop() {
  let best = null;
  let bestDist = PICKUP_RANGE + player.radius + 24;
  for (const drop of fieldDrops) {
    const dist = Math.hypot(player.x - drop.x, player.y - drop.y);
    if (dist < bestDist) {
      best = drop;
      bestDist = dist;
    }
  }
  return best;
}

function updateDrops(dt) {
  const reach = PICKUP_RANGE + player.radius + 24;
  for (let index = fieldDrops.length - 1; index >= 0; index -= 1) {
    const drop = fieldDrops[index];
    drop.life -= dt;
    if (drop.life <= 0) {
      fieldDrops.splice(index, 1);
      continue;
    }
    const dx = player.x - drop.x;
    const dy = player.y - drop.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < 110) {
      drop.x += (dx / dist) * 120 * dt;
      drop.y += (dy / dist) * 120 * dt;
    }
    if (dist < reach) {
      fieldDrops.splice(index, 1);
      collectDrop(drop);
    }
  }
}

function livingMonsters() {
  return monsters.filter((monster) => !monster.dead);
}

function ensureRegionPopulation(regionId) {
  const alive = livingMonsters();
  if (alive.length >= 8) {
    return;
  }
  const locals = alive.filter((monster) => MONSTERS[monster.typeId]?.regionId === regionId);
  if (locals.length >= 3) {
    return;
  }
  const types = Object.values(MONSTERS).filter((monster) => monster.regionId === regionId);
  if (!types.length) {
    return;
  }
  const counts = {};
  for (const monster of locals) {
    counts[monster.typeId] = (counts[monster.typeId] || 0) + 1;
  }
  const room = Math.min(3 - locals.length, 8 - alive.length);
  const ordered = [...types].sort((a, b) => (counts[a.id] || 0) - (counts[b.id] || 0));
  let spawned = 0;
  for (const type of ordered) {
    if (spawned >= room) {
      break;
    }
    const limit = type.rank === "boss" ? 1 : type.id === "vermin" ? 2 : 1;
    if ((counts[type.id] || 0) >= limit) {
      continue;
    }
    const region = REGIONS[regionId];
    const angle = Math.random() * Math.PI * 2;
    const dist = 100 + Math.random() * 70;
    spawnMonster(type.id, {
      x: region.x + Math.cos(angle) * dist,
      y: region.y + Math.sin(angle) * dist
    });
    counts[type.id] = (counts[type.id] || 0) + 1;
    spawned += 1;
  }
}

function updateRespawn(dt) {
  respawnIn -= dt;
  if (respawnIn > 0) {
    return;
  }
  respawnIn = 14;
  ensureRegionPopulation(player.regionId || "yard");
}

function updateDust(dt) {
  for (const speck of dust) {
    speck.life -= dt;
    speck.x += speck.vx * dt;
    speck.y += speck.vy * dt;
  }
  for (let index = dust.length - 1; index >= 0; index -= 1) {
    if (dust[index].life <= 0) {
      dust.splice(index, 1);
    }
  }
  for (const floater of floaters) {
    floater.life -= dt;
    floater.y -= 24 * dt;
  }
  for (let index = floaters.length - 1; index >= 0; index -= 1) {
    if (floaters[index].life <= 0) {
      floaters.splice(index, 1);
    }
  }
}

function resolveSpectacleHit(effect) {
  const range = effect.range || 300;
  for (const monster of monsters) {
    if (monster.dead) {
      continue;
    }
    const dx = monster.x - player.x;
    const dy = monster.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > range + monster.radius) {
      continue;
    }
    const dot = dist < 8 ? 1 : (dx / dist) * player.facingX + (dy / dist) * player.facingY;
    if (dot < 0.05) {
      continue;
    }
    dealMonsterDamage(monster, {
      tags: ["Slash", "Spirit"],
      multiplier: effect.damage || 4.8,
      breakGuard: true
    });
  }
}

function camera() {
  return {
    x: clamp(player.x - viewW / 2, 0, Math.max(0, WORLD_W - viewW)),
    y: clamp(player.y - viewH / 2, 0, Math.max(0, WORLD_H - viewH))
  };
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
}

function pathRoundRect(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function paint(fill, width = 3) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.fill();
  ctx.stroke();
}

function drawShadow(x, y, rx, ry) {
  ctx.save();
  ctx.fillStyle = "rgba(48, 32, 16, 0.18)";
  ctx.beginPath();
  ctx.ellipse(x, y + 16, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGrass(piece) {
  ctx.save();
  ctx.translate(piece.x, piece.y);
  ctx.rotate(piece.tilt);
  ctx.strokeStyle = "#5f8a45";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-4 * piece.scale, -10 * piece.scale);
  ctx.moveTo(0, 0);
  ctx.lineTo(1 * piece.scale, -12 * piece.scale);
  ctx.moveTo(0, 0);
  ctx.lineTo(6 * piece.scale, -9 * piece.scale);
  ctx.stroke();
  ctx.restore();
}

function drawStone(piece) {
  ctx.save();
  ctx.translate(piece.x, piece.y);
  ctx.beginPath();
  ctx.ellipse(0, 0, 8 * piece.scale, 5 * piece.scale, piece.tilt, 0, Math.PI * 2);
  paint("#cbb89a", 2);
  ctx.restore();
}

function drawWorld() {
  ctx.fillStyle = "#e4d0aa";
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.strokeStyle = "#8a5a32";
  ctx.lineWidth = 12;
  ctx.strokeRect(28, 28, WORLD_W - 56, WORLD_H - 56);
  ctx.beginPath();
  ctx.arc(WORLD_W / 2, WORLD_H / 2, 210, 0, Math.PI * 2);
  ctx.fillStyle = "#d7bc8c";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.font = "700 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(28, 20, 15, 0.55)";
  for (const region of Object.values(REGIONS)) {
    ctx.fillText(region.name, region.x, region.y - region.radius + 28);
  }
  for (const piece of decor) {
    if (piece.kind === "grass") {
      drawGrass(piece);
    } else {
      drawStone(piece);
    }
  }
}

function drawPerson(actor, look) {
  const bob = Math.sin(time * (actor.moving ? 10 : 2.4) + actor.id) * (actor.moving ? 2 : 0.8);
  const fx = actor.facingX;
  const fy = actor.facingY;
  ctx.save();
  ctx.translate(actor.x, actor.y + bob);
  pathRoundRect(-7, 0, 6, 12, 2);
  paint(look.pants);
  pathRoundRect(1, 0, 6, 12, 2);
  paint(look.pants);
  pathRoundRect(-13, -20, 26, 22, 8);
  paint(look.robe);
  if (look.trim) {
    ctx.fillStyle = look.trim;
    ctx.fillRect(-3, -18, 6, 20);
  }
  ctx.beginPath();
  ctx.arc(0, -30, 10, 0, Math.PI * 2);
  paint(look.skin);
  ctx.beginPath();
  ctx.arc(-1, -36, 9, Math.PI, Math.PI * 2);
  ctx.fillStyle = look.hair;
  ctx.fill();
  if (look.headband) {
    ctx.fillStyle = look.headband;
    ctx.fillRect(-10, -32, 20, 4);
  }
  if (look.mask) {
    ctx.fillStyle = look.mask;
    pathRoundRect(-10, -28, 20, 7, 2);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.fillRect(-5 + fx * 2, -32 + fy * 2, 3, 3);
  ctx.fillRect(2 + fx * 2, -32 + fy * 2, 3, 3);
  if (look.blade || look.club) {
    ctx.strokeStyle = look.club ? "#6b442c" : "#d7dde4";
    ctx.lineWidth = look.club ? 4 : 3;
    ctx.beginPath();
    ctx.moveTo(8, -8);
    ctx.lineTo(8 + fx * 20, -8 + fy * 16);
    ctx.stroke();
    if (look.club) {
      ctx.beginPath();
      ctx.arc(8 + fx * 22, -8 + fy * 18, 5, 0, Math.PI * 2);
      paint("#6b442c", 2);
    }
  }
  if (look.iron) {
    ctx.strokeStyle = "rgba(226, 120, 48, 0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-12, -6, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(12, -6, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWolf(monster) {
  const bob = Math.sin(time * (monster.moving ? 12 : 2) + monster.id) * (monster.moving ? 2 : 0.7);
  const fx = monster.facingX;
  const fy = monster.facingY;
  ctx.save();
  ctx.translate(monster.x, monster.y + bob);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.fillStyle = "#5e6b78";
  for (const [lx, ly] of [[-10, 2], [8, 2], [-8, -12], [6, -12]]) {
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + fx * 3, ly + 8);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(-fx * 4, -4, 16, 9, Math.atan2(fy, fx), 0, Math.PI * 2);
  paint("#7f8d9b");
  ctx.beginPath();
  ctx.moveTo(-fx * 18, -6);
  ctx.quadraticCurveTo(-fx * 30, -18 - fy * 8, -fx * 16, -2);
  ctx.strokeStyle = "#7f8d9b";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(fx * 14, -8 + fy * 4, 8, 7, 0, 0, Math.PI * 2);
  paint("#d5dde4");
  ctx.beginPath();
  ctx.moveTo(fx * 18, -8 + fy * 4);
  ctx.lineTo(fx * 28, -4 + fy * 10);
  ctx.lineTo(fx * 16, -2 + fy * 8);
  ctx.closePath();
  paint("#2a2118", 2);
  ctx.beginPath();
  ctx.moveTo(fx * 8, -14);
  ctx.lineTo(fx * 12, -26);
  ctx.lineTo(fx * 16, -12);
  ctx.closePath();
  paint("#7f8d9b", 2);
  ctx.beginPath();
  ctx.moveTo(fx * 14, -13);
  ctx.lineTo(fx * 20, -24);
  ctx.lineTo(fx * 22, -11);
  ctx.closePath();
  paint("#7f8d9b", 2);
  ctx.fillStyle = INK;
  ctx.fillRect(fx * 16 - 1, -10 + fy * 3, 2, 2);
  ctx.restore();
}

function drawActor(actor) {
  if (actor.body === "wolf") {
    drawShadow(actor.x, actor.y, 18, 7);
    drawWolf(actor);
  } else if (actor.body === "vermin") {
    drawShadow(actor.x, actor.y, 12, 5);
    ctx.save();
    ctx.translate(actor.x, actor.y);
    ctx.beginPath();
    ctx.ellipse(0, -6, 12, 7, 0, 0, Math.PI * 2);
    paint("#7da86a");
    ctx.beginPath();
    ctx.arc(8, -10, 4, 0, Math.PI * 2);
    paint("#355c3a", 2);
    ctx.restore();
  } else {
  const looks = {
    bandit: { robe: "#9a6244", pants: "#3e342c", hair: "#2a2118", skin: "#f0c9a6", mask: "#c23b3b", club: true },
    dummy: { robe: "#e6c98a", pants: "#c4a574", hair: "#8d6b43", skin: "#f0d7a8", club: true },
    spear: { robe: "#d24b4b", pants: "#3e342c", hair: "#1c140f", skin: "#f3c7a1", blade: true },
    assassin: { robe: "#2c2a33", pants: "#1b1a1f", hair: "#111", skin: "#e7c2a8", blade: true },
    shield: { robe: "#8a919b", pants: "#3e4650", hair: "#2a2118", skin: "#f0c9a6", club: true },
    archer: { robe: "#6e8f5a", pants: "#3e342c", hair: "#2a2118", skin: "#f3c7a1", blade: true },
    elite: { robe: "#f7f3ea", pants: "#7a1f2b", hair: "#1c140f", skin: "#f3c7a1", trim: "#d4a24a", blade: true },
    master: { robe: "#2a2118", pants: "#111", hair: "#f4efe4", skin: "#e7c2a8", trim: "#d24b4b", blade: true },
    spirit: { robe: "#d7c6ff", pants: "#8d7cc4", hair: "#f4efe4", skin: "#f7f4ff", blade: true },
    swordsman: { robe: "#f7f3ea", pants: "#243044", hair: "#1c140f", skin: "#f3c7a1", trim: "#1f3d6e", blade: true },
    ally: { robe: "#3f7a4f", pants: "#1e2a3a", hair: "#1c140f", skin: "#f3c7a1", trim: "#d4a24a", headband: "#f4f4f4", blade: true },
    player: {
      robe: "#244e86",
      pants: "#1e2a3a",
      hair: "#1c140f",
      skin: "#f3c7a1",
      trim: "#c23b3b",
      headband: "#f4f4f4",
      blade: true,
      iron: player.ironArm > 0
    }
  };
  const look = looks[actor.body || "player"] || looks.bandit;
  drawShadow(actor.x, actor.y, actor.radius, 7);
  drawPerson(actor, look);
  }
  if (actor.hitFlash > 0 || (actor === player && actor.hurt > 0)) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = actor === player ? "#ffb4a8" : "#fff";
    ctx.beginPath();
    ctx.arc(actor.x, actor.y - 10, actor.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawSwing() {
  if (player.swing <= 0) {
    return;
  }
  const flash = player.swingKind === "flash";
  const range = flash ? SKILLS.flash_cut.range : BASIC_RANGE;
  const spread = flash ? 0.7 : 1.05;
  const angle = Math.atan2(player.facingY, player.facingX);
  ctx.save();
  ctx.translate(player.x, player.y - 8);
  ctx.rotate(angle);
  ctx.globalAlpha = Math.min(1, player.swing * 7);
  ctx.strokeStyle = flash ? "#f4f7fb" : INK;
  ctx.lineWidth = flash ? 8 : 5;
  ctx.beginPath();
  ctx.arc(0, 0, range * 0.72, -spread / 2, spread / 2);
  ctx.stroke();
  if (flash) {
    ctx.strokeStyle = "#d64545";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
}

function drawDrop(drop) {
  const item = drop.kind === "item" ? ITEMS[drop.itemId] : SKILLS[drop.skillId];
  const blink = drop.life < 4 && Math.sin(time * 10) > 0;
  if (blink) {
    return;
  }
  ctx.save();
  ctx.translate(drop.x, drop.y + Math.sin(time * 3 + drop.x) * 2);
  ctx.beginPath();
  if (drop.kind === "skill") {
    pathRoundRect(-8, -12, 16, 18, 2);
  } else {
    ctx.ellipse(0, 0, 9, 7, 0, 0, Math.PI * 2);
  }
  paint(item.color, 2);
  ctx.fillStyle = INK;
  ctx.font = "700 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(item.name, 0, 20);
  ctx.restore();
}

function drawBars() {
  for (const monster of monsters) {
    const y = monster.y - 46;
    ctx.fillStyle = "#2a2118";
    pathRoundRect(monster.x - 24, y, 48, 8, 3);
    ctx.fill();
    ctx.fillStyle = "#d64545";
    const width = 48 * clamp(monster.hp / monster.maxHp, 0, 1);
    if (width > 0) {
      pathRoundRect(monster.x - 24, y, width, 8, 3);
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    pathRoundRect(monster.x - 24, y, 48, 8, 3);
    ctx.stroke();
    ctx.font = "700 10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff8ec";
    ctx.fillText(`${Math.ceil(monster.hp)}/${monster.maxHp}`, monster.x, y + 8);
    const label = strengthLabel(monster);
    ctx.font = "700 13px sans-serif";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#f6efe2";
    ctx.strokeText(label, monster.x, y - 6);
    ctx.fillStyle = INK;
    ctx.fillText(label, monster.x, y - 6);
  }
}

function drawDustAndNumbers() {
  for (const speck of dust) {
    ctx.globalAlpha = Math.max(0, speck.life * 3);
    ctx.fillStyle = "#cbb59a";
    ctx.beginPath();
    ctx.ellipse(speck.x, speck.y, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const floater of floaters) {
    ctx.globalAlpha = Math.max(0, floater.life * 1.6);
    ctx.fillStyle = floater.color;
    ctx.font = "700 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.globalAlpha = 1;
}

function drawBodies() {
  const bodies = monsters.map((monster) => ({ y: monster.y, kind: "monster", actor: monster }));
  bodies.push({ y: player.y, kind: "player", actor: player });
  for (const other of getOtherPlayers()) {
    bodies.push({ y: other.y, kind: "ally", actor: other });
  }
  bodies.sort((a, b) => a.y - b.y);
  const hidePlayer = player.iframe > 0 && Math.sin(time * 36) > 0;
  for (const body of bodies) {
    if (body.kind === "player" && hidePlayer) {
      continue;
    }
    drawActor(body.actor);
  }
}

function renderScene() {
  const framed = spectacleFraming();
  const cam = framed
    ? {
      x: clamp(player.x - viewW * framed.anchorX, 0, Math.max(0, WORLD_W - viewW)),
      y: clamp(player.y - viewH * framed.anchorY, 0, Math.max(0, WORLD_H - viewH))
    }
    : camera();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#cbb892";
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.setTransform(dpr, 0, 0, dpr, -cam.x * dpr, -cam.y * dpr);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  drawWorld();
  for (const drop of fieldDrops) {
    drawDrop(drop);
  }
  for (const monster of monsters) {
    drawAura(ctx, monster, time);
  }
  drawBodies();
  drawOtherPlayers(ctx);
  for (const monster of monsters) {
    drawStrengthOutline(ctx, monster);
  }
  drawSwing();
  for (const shot of projectiles) {
    ctx.beginPath();
    ctx.fillStyle = shot.friendly ? "#d7c6ff" : "#2a2118";
    ctx.arc(shot.x, shot.y, shot.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const summon of summons) {
    ctx.beginPath();
    ctx.strokeStyle = "rgba(185, 166, 255, 0.8)";
    ctx.arc(summon.x, summon.y, 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  const target = monsters.find((monster) => monster.id === player.targetId);
  if (target) {
    ctx.beginPath();
    ctx.strokeStyle = "#a12622";
    ctx.lineWidth = 2;
    ctx.arc(target.x, target.y - 8, target.radius + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawDustAndNumbers();
  drawBars();
  drawSpectacle(ctx, viewW, viewH, dpr);
}

function equippedNames() {
  const names = Object.values(inventory.equipment).map((itemId) => ITEMS[itemId]?.name).filter(Boolean);
  return names.length ? names.join(" · ") : "장비 없음";
}

function updateHud() {
  const stats = playerStats();
  const ratio = stats.maxHp > 0 ? clamp(player.hp / stats.maxHp, 0, 1) : 0;
  hudHpFill.style.width = `${ratio * 100}%`;
  hudHpText.textContent = `HP ${Math.ceil(player.hp)} / ${stats.maxHp}`;
  statLine.textContent = `Lv ${progress.level} · 공격 ${stats.attack.toFixed(1)} · 방어 ${stats.defense} · 이동 ${Math.round(stats.speed)} · 금화 ${progress.coins}`;
  gearLine.textContent = equippedNames();
  const hint = document.querySelector("#hint");
  if (hint) {
    hint.textContent = `이동 ${keyLabel("up")}${keyLabel("left")}${keyLabel("down")}${keyLabel("right")} · 공격 ${keyLabel("attack")} · 강공격 ${keyLabel("heavy")} · 회피 ${keyLabel("dash")} · 줍기 ${keyLabel("interact")} · 인벤 ${keyLabel("inventory")} · 제작 ${keyLabel("craft")} · 도감 ${keyLabel("bestiary")} · 지도 ${keyLabel("map")} · 타깃 ${keyLabel("target")}`;
  }
  for (const slot of skillRow.children) {
    const index = Number(slot.dataset.slot);
    const skillId = inventory.deck[index];
    const skill = SKILLS[skillId];
    const cd = skillId ? player.skillCd[skillId] || 0 : 0;
    slot.className = "skill";
    if (!skill) {
      slot.classList.add("locked");
    } else if (cd <= 0) {
      slot.classList.add("ready");
    }
    slot.querySelector("b").textContent = `${skill ? skill.name : "빈 칸"} ${keyLabel(`skill${index + 1}`)}`;
    slot.querySelector("span").textContent = skill ? (cd > 0 ? cd.toFixed(1) : "준비") : "미장착";
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text != null) {
    node.textContent = text;
  }
  return node;
}

function renderInventory() {
  ui?.refresh();
}


function renderCraft() {
  ui?.refresh();
}


function refreshPanels() {
  if (!inventoryEl.classList.contains("hidden")) {
    renderInventory();
  }
  if (!craftEl.classList.contains("hidden")) {
    renderCraft();
  }
  uiDirty = false;
}

function renderToasts() {
  toastWrap.replaceChildren();
  for (const entry of toasts) {
    const node = element("div", "toast", entry.text);
    node.style.opacity = String(Math.min(1, entry.life));
    toastWrap.append(node);
  }
}

function togglePanel(element) {
  element.classList.toggle("hidden");
  if (!element.classList.contains("hidden")) {
    refreshPanels();
  }
}

function buildSkillRow() {
  skillRow.replaceChildren();
  for (let index = 0; index < 4; index += 1) {
    const slot = element("div", "skill locked");
    slot.dataset.slot = String(index);
    slot.append(element("b", null, "빈 칸"));
    slot.append(element("span", null, "미장착"));
    skillRow.append(slot);
  }
}

function buildDebugBar() {
  if (!DEBUG_MODE) {
    debugBar.classList.add("hidden");
    document.body.classList.remove("debug");
    return;
  }
  document.body.classList.add("debug");
  debugBar.classList.remove("hidden");
  debugBar.replaceChildren(element("strong", null, "DEBUG"));
  const picker = document.createElement("select");
  for (const monster of Object.values(MONSTERS)) {
    const option = document.createElement("option");
    option.value = monster.id;
    option.textContent = monster.name;
    picker.append(option);
  }
  debugBar.append(picker);
  for (const roll of [0, 25, 50, 75, 100]) {
    const button = element("button", null, String(roll));
    button.type = "button";
    button.addEventListener("click", () => {
      spawnMonster(picker.value, {
        strengthRoll: roll,
        x: player.x + player.facingX * 140,
        y: player.y + player.facingY * 110
      });
    });
    debugBar.append(button);
  }
  const check = element("button", null, "검증");
  check.type = "button";
  check.addEventListener("click", () => {
    const errors = validateCatalog();
    console.log(errors.length ? errors : "catalog ok");
    toast(errors.length ? `데이터 오류 ${errors.length}` : "데이터 확인");
  });
  debugBar.append(check);
  const requiem = element("button", null, "레퀴엠");
  requiem.type = "button";
  requiem.addEventListener("click", () => {
    learnSkill(inventory, "void_requiem");
    inventory.deck[0] = "void_requiem";
    player.energy = player.maxEnergy;
    toast("U · 보이드 레퀴엠");
  });
  debugBar.append(requiem);
}

function frame(stamp) {
  if (!lastStamp) {
    lastStamp = stamp;
  }
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  time += dt;
  if (mode === "play") {
    progress.playTime += dt;
  }
  if (savingFlash > 0) {
    savingFlash = Math.max(0, savingFlash - dt);
    if (savingFlash === 0) {
      ui?.setSaving(false);
    }
  }
  if (saveTimer > 0) {
    saveTimer = Math.max(0, saveTimer - dt);
    if (saveTimer === 0 && mode === "play") {
      saveCurrent();
    }
  }
  if (!panelsOpen()) {
    const worldDt = dt * spectacleTimeScale();
    updatePlayer(worldDt);
    updateMonsters(worldDt);
    updateProjectiles(worldDt);
    updateSummons(worldDt);
    updateDrops(worldDt);
    updateRespawn(worldDt);
    updateRegion();
    updateSpectacle(dt);
  } else {
    for (const monster of monsters) {
      updateAura(monster, dt, time);
    }
  }
  updateDust(dt);
  updateMultiplayer(dt, player);
  for (const entry of toasts) {
    entry.life -= dt;
  }
  for (let index = toasts.length - 1; index >= 0; index -= 1) {
    if (toasts[index].life <= 0) {
      toasts.splice(index, 1);
    }
  }
  renderScene();
  updateHud();
  renderToasts();
  if (uiDirty) {
    refreshPanels();
  }
  requestAnimationFrame(frame);
}

window.addEventListener("keydown", (event) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(event.code)) {
    event.preventDefault();
  }
  if (ui?.onKey(event)) {
    return;
  }
  keys.add(event.code);
  if (event.repeat || mode !== "play") {
    return;
  }
  if (matches("attack", event.code)) {
    facingTarget();
    startSwing("basic", 0.16);
  } else if (matches("heavy", event.code)) {
    facingTarget();
    startSwing("heavy", 0.22);
  } else if (matches("dash", event.code)) {
    beginDash();
  } else if (matches("interact", event.code)) {
    const drop = nearestDrop();
    if (drop) {
      drop.life = -1;
      collectDrop(drop);
      fieldDrops = fieldDrops.filter((entry) => entry.life > 0);
    }
  } else if (matches("skill1", event.code) || matches("skill1Alt", event.code)) {
    useSkill(inventory.deck[0]);
  } else if (matches("skill2", event.code) || matches("skill2Alt", event.code)) {
    useSkill(inventory.deck[1]);
  } else if (matches("skill3", event.code) || matches("skill3Alt", event.code)) {
    useSkill(inventory.deck[2]);
  } else if (matches("skill4", event.code) || matches("skill4Alt", event.code)) {
    useSkill(inventory.deck[3]);
  } else if (matches("heal", event.code)) {
    useQuickItem();
  } else if (matches("inventory", event.code)) {
    ui?.open("inventory");
  } else if (matches("craft", event.code)) {
    ui?.open("craft");
  } else if (matches("bestiary", event.code)) {
    ui?.open("bestiary");
  } else if (matches("map", event.code)) {
    ui?.open("map");
  } else if (matches("pause", event.code)) {
    ui?.open("pause");
  } else if (matches("target", event.code)) {
    cycleTarget();
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

window.addEventListener("blur", () => {
  keys.clear();
});

window.addEventListener("resize", resize);

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || panelsOpen()) {
    return;
  }
  startSwing("basic", 0.16);
});

canvas.addEventListener("contextmenu", (event) => event.preventDefault());

document.querySelector("#inv-button").addEventListener("click", () => ui?.open("inventory"));
document.querySelector("#craft-button").addEventListener("click", () => ui?.open("craft"));

function queueSave() {
  if (!currentSlot || mode !== "play") {
    return;
  }
  saveTimer = 0.35;
  savingFlash = 0.8;
  ui?.setSaving(true);
}

function captureState() {
  const region = REGIONS[player.regionId] || REGIONS.yard;
  return {
    playTime: progress.playTime,
    player: {
      x: player.x,
      y: player.y,
      facingX: player.facingX,
      facingY: player.facingY,
      hp: player.hp,
      energy: player.energy,
      level: progress.level,
      exp: progress.exp,
      regionId: player.regionId,
      regionName: region.name
    },
    coins: progress.coins,
    inventory: {
      counts: inventory.counts,
      equipment: inventory.equipment,
      skills: inventory.skills,
      deck: inventory.deck,
      unlockedRecipes: inventory.unlockedRecipes,
      favorites: inventory.favorites,
      recent: inventory.recent,
      tracked: inventory.tracked,
      quickItem: inventory.quickItem
    },
    progress: {
      level: progress.level,
      exp: progress.exp,
      coins: progress.coins,
      playTime: progress.playTime,
      regionId: progress.regionId,
      unlockedRegions: progress.unlockedRegions,
      bestiary: progress.bestiary,
      foundItems: progress.foundItems,
      crafted: progress.crafted,
      ui: progress.ui
    },
    settings: { bindings: getBindings() }
  };
}

function saveCurrent() {
  if (!currentSlot) {
    return false;
  }
  try {
    writeSlot(currentSlot, captureState());
    savingFlash = 0.8;
    ui?.setSaving(true);
    return true;
  } catch (error) {
    console.warn(error);
    toast("저장에 실패했다");
    return false;
  }
}

function blankSession() {
  const fresh = createInventory();
  const next = createProgress();
  inventory.counts = fresh.counts;
  inventory.equipment = fresh.equipment;
  inventory.skills = fresh.skills;
  inventory.deck = fresh.deck;
  inventory.unlockedRecipes = fresh.unlockedRecipes;
  inventory.favorites = fresh.favorites;
  inventory.recent = fresh.recent;
  inventory.tracked = fresh.tracked;
  inventory.quickItem = fresh.quickItem;
  Object.assign(progress, next);
  progress.bestiary = next.bestiary;
  progress.foundItems = next.foundItems;
  progress.crafted = next.crafted;
  progress.unlockedRegions = next.unlockedRegions;
  progress.ui = next.ui;
  player.x = REGIONS.yard.x;
  player.y = REGIONS.yard.y;
  player.hp = player.baseMaxHp;
  player.energy = player.maxEnergy;
  player.regionId = "yard";
  player.targetId = null;
  player.buffs = {};
  player.poisonTime = 0;
  monsters = [];
  fieldDrops = [];
  projectiles.length = 0;
  summons.length = 0;
  refreshUnlocks(inventory, progress);
  if (DEBUG_MODE) {
    learnSkill(inventory, "void_requiem");
  }
}

function populate() {
  ensureRegionPopulation(player.regionId || "yard");
}

function newGame(slot) {
  blankSession();
  populate();
  currentSlot = slot;
  mode = "play";
  saveCurrent();
}

function applyLoaded(state) {
  blankSession();
  progress.level = state.progress?.level || state.player.level || 1;
  progress.exp = state.progress?.exp || state.player.exp || 0;
  progress.coins = state.coins || state.progress?.coins || 0;
  progress.playTime = state.playTime || 0;
  progress.regionId = state.player.regionId || "yard";
  progress.unlockedRegions = state.progress?.unlockedRegions || ["yard"];
  progress.bestiary = state.progress?.bestiary || {};
  progress.foundItems = state.progress?.foundItems || {};
  progress.crafted = state.progress?.crafted || {};
  progress.ui = { ...progress.ui, ...(state.progress?.ui || {}) };
  const counts = {};
  for (const [itemId, count] of Object.entries(state.inventory.counts || {})) {
    if (ITEMS[itemId] && count > 0) {
      counts[itemId] = count;
    }
  }
  inventory.counts = counts;
  for (const [slot, itemId] of Object.entries(state.inventory.equipment || {})) {
    if (itemId && ITEMS[itemId] && inventory.equipment[slot] !== undefined) {
      inventory.equipment[slot] = itemId;
    }
  }
  for (const skillId of Object.keys(state.inventory.skills || {})) {
    if (SKILLS[skillId]) {
      inventory.skills[skillId] = true;
    }
  }
  inventory.deck = (state.inventory.deck || [null, null, null, null]).map((skillId) => SKILLS[skillId] ? skillId : null);
  inventory.unlockedRecipes = {};
  for (const recipeId of Object.keys(state.inventory.unlockedRecipes || {})) {
    if (RECIPES.some((recipe) => recipe.id === recipeId)) {
      inventory.unlockedRecipes[recipeId] = true;
    }
  }
  inventory.favorites = state.inventory.favorites || {};
  inventory.recent = state.inventory.recent || [];
  inventory.tracked = state.inventory.tracked || null;
  inventory.quickItem = ITEMS[state.inventory.quickItem] ? state.inventory.quickItem : null;
  player.x = state.player.x;
  player.y = state.player.y;
  player.facingX = state.player.facingX || 1;
  player.facingY = state.player.facingY || 0;
  player.hp = state.player.hp;
  player.energy = state.player.energy ?? player.maxEnergy;
  player.regionId = state.player.regionId || "yard";
  if (state.settings?.bindings) {
    replaceBindings(state.settings.bindings);
  }
  refreshUnlocks(inventory, progress);
  populate();
  const maxHp = playerStats().maxHp;
  player.hp = Math.min(maxHp, player.hp);
}

function loadGame(slot) {
  const loaded = readSlot(slot);
  if (!loaded.ok || !loaded.state) {
    return loaded.ok ? { ok: false, reason: "empty" } : loaded;
  }
  try {
    applyLoaded(loaded.state);
    currentSlot = slot;
    mode = "play";
    return { ok: true };
  } catch (error) {
    console.warn(error);
    return { ok: false, reason: "damaged" };
  }
}

function useQuickItem() {
  const preferred = inventory.quickItem;
  const candidates = Object.keys(inventory.counts).filter((itemId) => ITEMS[itemId]?.kind === "consumable" && inventory.counts[itemId] > 0);
  const itemId = candidates.includes(preferred) ? preferred : candidates.find((id) => ITEMS[id].use?.heal) || candidates[0];
  if (!itemId) {
    toast("쓸 수 있는 물건이 없다");
    return;
  }
  useConsumable(itemId);
}

function useConsumable(itemId) {
  const item = ITEMS[itemId];
  if (!item?.use || itemCountSafe(itemId) <= 0) {
    return false;
  }
  const effect = item.use;
  if (effect.heal) {
    player.hp = Math.min(playerStats().maxHp, player.hp + effect.heal);
  }
  if (effect.energy) {
    player.energy = Math.min(player.maxEnergy, player.energy + effect.energy);
  }
  if (effect.cleanse === "poison" || effect.cleanse === "all") {
    player.poisonTime = 0;
  }
  if (effect.buff) {
    player.buffs[effect.buff.stat] = { amount: effect.buff.amount, time: effect.buff.duration };
  }
  addItem(inventory, itemId, -1);
  inventory.quickItem = itemId;
  toast(item.name);
  uiDirty = true;
  queueSave();
  return true;
}

function itemCountSafe(itemId) {
  return inventory.counts[itemId] || 0;
}

function updateProjectiles(dt) {
  for (const shot of projectiles) {
    shot.life -= dt;
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    if (shot.friendly) {
      for (const monster of monsters) {
        if (!monster.dead && Math.hypot(monster.x - shot.x, monster.y - shot.y) < monster.radius + shot.radius) {
          shot.life = 0;
          dealMonsterDamage(monster, { tags: ["Spirit"], multiplier: shot.damage / Math.max(1, playerStats().attack), breakGuard: false });
        }
      }
    } else if (Math.hypot(player.x - shot.x, player.y - shot.y) < player.radius + shot.radius) {
      shot.life = 0;
      hurtPlayer(shot.damage, null);
    }
  }
  for (let index = projectiles.length - 1; index >= 0; index -= 1) {
    if (projectiles[index].life <= 0) {
      projectiles.splice(index, 1);
    }
  }
}

function updateSummons(dt) {
  for (const summon of summons) {
    summon.life -= dt;
    const target = monsters.find((monster) => !monster.dead);
    if (!target) {
      continue;
    }
    const dx = target.x - summon.x;
    const dy = target.y - summon.y;
    const dist = Math.hypot(dx, dy) || 1;
    summon.x += (dx / dist) * 90 * dt;
    summon.y += (dy / dist) * 90 * dt;
    if (dist < 28) {
      dealMonsterDamage(target, { tags: ["Summon"], multiplier: (summon.damage * playerStats().summonDamage) / Math.max(1, playerStats().attack), breakGuard: false });
      summon.life = 0;
    }
  }
  for (let index = summons.length - 1; index >= 0; index -= 1) {
    if (summons[index].life <= 0) {
      summons.splice(index, 1);
    }
  }
}

function updateRegion() {
  let next = player.regionId;
  let best = Infinity;
  for (const region of Object.values(REGIONS)) {
    const dist = Math.hypot(player.x - region.x, player.y - region.y);
    if (dist < region.radius && dist < best) {
      best = dist;
      next = region.id;
    }
  }
  if (!progress.unlockedRegions.includes(next)) {
    const region = REGIONS[next];
    const unlock = region.unlock;
    const kills = unlock?.monsterId ? progress.bestiary[unlock.monsterId]?.kills || 0 : 0;
    if (unlock === "start" || kills >= (unlock?.kills || 1)) {
      progress.unlockedRegions.push(next);
    }
  }
  if (next !== player.regionId && progress.unlockedRegions.includes(next)) {
    player.regionId = next;
    progress.regionId = next;
    toast(REGIONS[next].name);
    ensureRegionPopulation(next);
    queueSave();
  }
}

function travel(regionId) {
  const region = REGIONS[regionId];
  if (!region || !progress.unlockedRegions.includes(regionId)) {
    return;
  }
  player.x = region.x;
  player.y = region.y;
  player.regionId = regionId;
  progress.regionId = regionId;
  ensureRegionPopulation(regionId);
  queueSave();
}

if (DEBUG_MODE) {
  window.spawnMonster = spawnMonster;
}
loadBindings();
const catalogErrors = validateCatalog();
if (catalogErrors.length) {
  console.warn(catalogErrors);
}

ui = mountUI({
  newGame,
  loadSlot: loadGame,
  saveSlot(slot) {
    currentSlot = slot;
    saveCurrent();
  },
  resetSaves() {
    clearAllSlots();
  },
  listSlots,
  getInventory: () => inventory,
  getProgress: () => progress,
  getStats: playerStats,
  craft(recipeId) {
    const recipe = RECIPES.find((entry) => entry.id === recipeId);
    const before = playerStats().maxHp;
    if (!recipe || !craftRecipe(inventory, recipe)) {
      return false;
    }
    progress.crafted[recipe.id] = true;
    refreshUnlocks(inventory, progress);
    syncHp(before);
    toast(`${recipe.name} 제작`);
    uiDirty = true;
    queueSave();
    return true;
  },
  equip(itemId, slot) {
    const before = playerStats().maxHp;
    const equipped = equip(inventory, itemId, slot);
    if (!equipped) {
      return false;
    }
    syncHp(before);
    queueSave();
    return true;
  },
  unequip(slot) {
    const before = playerStats().maxHp;
    unequip(inventory, slot);
    syncHp(before);
    queueSave();
  },
  setDeck(index, skillId) {
    setDeckSlot(inventory, index, skillId);
    queueSave();
  },
  useItem: useConsumable,
  setBinding(action, code) {
    return setBindingSafe(action, code);
  },
  travel,
  isPlaying: () => mode === "play",
  toast
});

function setBindingSafe(action, code) {
  const result = bindKey(action, code);
  return result;
}

if (DEBUG_MODE) {
  window.__game = {
    spawnMonster,
    monsters: () => monsters,
    player: () => player,
    inventory,
    progress,
    validate: validateCatalog,
    addItem: (itemId, amount) => {
      addItem(inventory, itemId, amount);
      noteFound(progress, itemId);
      uiDirty = true;
    },
    learnSkill: (skillId) => learnSkill(inventory, skillId),
    lastRolls: () => lastRolls,
    kill(monster) {
      defeatMonster(monster);
      monsters = monsters.filter((entry) => !entry.dead);
    }
  };
}

window.addEventListener("beforeunload", () => {
  if (mode === "play") {
    saveCurrent();
  }
});

const savedSlots = listSlots().filter((slot) => !slot.empty).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
const autoSlot = savedSlots[0];
if (!autoSlot || !loadGame(autoSlot.slot).ok) {
  newGame(autoSlot ? autoSlot.slot : 1);
}
buildSkillRow();
buildDebugBar();
resize();
connectMultiplayer();
requestAnimationFrame(frame);