import { RECIPES, REGIONS } from "./data.js";

export function createProgress() {
  return {
    level: 1,
    exp: 0,
    coins: 0,
    playTime: 0,
    regionId: "yard",
    unlockedRegions: ["yard"],
    bestiary: {},
    foundItems: {},
    crafted: {},
    ui: { query: "", slot: "all", grade: "all", craftable: false, sort: "name" }
  };
}

export function ensureBestiary(progress, monsterId) {
  if (!progress.bestiary[monsterId]) {
    progress.bestiary[monsterId] = { seen: false, kills: 0, maxStrength: 0, drops: {}, pity: {} };
  }
  return progress.bestiary[monsterId];
}

export function markSeen(progress, monsterId) {
  const entry = ensureBestiary(progress, monsterId);
  entry.seen = true;
  return entry;
}

export function markKill(progress, monster) {
  const entry = ensureBestiary(progress, monster.typeId);
  entry.seen = true;
  entry.kills += 1;
  entry.maxStrength = Math.max(entry.maxStrength || 0, monster.strengthRoll || 0);
  return entry;
}

export function markDrop(progress, monsterId, dropId, amount) {
  const entry = ensureBestiary(progress, monsterId);
  if (!entry.drops[dropId]) {
    entry.drops[dropId] = { count: 0, lastAt: null };
  }
  entry.drops[dropId].count += amount;
  entry.drops[dropId].lastAt = new Date().toISOString();
}

export function noteFound(progress, itemId) {
  if (itemId) {
    progress.foundItems[itemId] = (progress.foundItems[itemId] || 0) + 1;
  }
}

function unlockMet(unlock, progress) {
  if (!unlock || unlock.type === "start") {
    return true;
  }
  if (!unlock.type && unlock.monsterId) {
    return (progress.bestiary[unlock.monsterId]?.kills || 0) >= (unlock.kills || 1);
  }
  if (unlock.type === "kill" || unlock.type === "boss") {
    const kills = progress.bestiary[unlock.monsterId]?.kills || 0;
    return kills >= (unlock.type === "boss" ? 1 : unlock.count);
  }
  if (unlock.type === "item") {
    return Boolean(progress.foundItems[unlock.itemId]);
  }
  if (unlock.type === "craft") {
    return Boolean(progress.crafted[unlock.recipeId]);
  }
  if (unlock.type === "region") {
    return progress.unlockedRegions.includes(unlock.regionId);
  }
  return false;
}

export function refreshUnlocks(inventory, progress) {
  const opened = [];
  for (const recipe of RECIPES) {
    if (inventory.unlockedRecipes[recipe.id]) {
      continue;
    }
    if (unlockMet(recipe.unlock, progress)) {
      inventory.unlockedRecipes[recipe.id] = true;
      opened.push(recipe);
    }
  }
  for (const region of Object.values(REGIONS)) {
    if (progress.unlockedRegions.includes(region.id)) {
      continue;
    }
    if (region.unlock === "start" || unlockMet(region.unlock, progress)) {
      progress.unlockedRegions.push(region.id);
    }
  }
  return opened;
}

export function expForLevel(level) {
  return 40 + (level - 1) * 25;
}

export function gainExp(progress, amount) {
  progress.exp += amount;
  let leveled = 0;
  while (progress.exp >= expForLevel(progress.level)) {
    progress.exp -= expForLevel(progress.level);
    progress.level += 1;
    leveled += 1;
  }
  return leveled;
}
