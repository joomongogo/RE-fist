import { ITEMS, MONSTERS, SKILLS } from "./data.js";
import { effectiveDropChance, formatPercent, pityState } from "./drops.js";

export function revealTier(record) {
  if (!record?.seen && !(record?.kills > 0)) {
    return "unknown";
  }
  if (!record.kills) {
    return "seen";
  }
  if (record.kills < 5) {
    return "killed";
  }
  if (record.kills < 10) {
    return "rates";
  }
  if (record.kills < 20) {
    return "rareExists";
  }
  if (record.kills < 50) {
    return "rareRates";
  }
  return "full";
}

function isRare(entry) {
  return entry.chance < 0.15 || entry.group === "unique" || entry.group === "skill";
}

export function dropVisibility(entry, record) {
  const tier = revealTier(record);
  if (tier === "unknown" || tier === "seen") {
    return "hidden";
  }
  const rare = isRare(entry);
  if (!rare) {
    if (tier === "killed") {
      return "name";
    }
    return "exact";
  }
  if (tier === "killed" || tier === "rates") {
    return "hidden";
  }
  if (tier === "rareExists") {
    return "exists";
  }
  return "exact";
}

export function dropView(monster, entry, strengthRoll, bonuses, record) {
  const visibility = dropVisibility(entry, record);
  const pity = pityState(entry, record?.pity?.[entry.itemId || entry.skillId] || 0);
  const chance = effectiveDropChance(entry.chance, strengthRoll, {
    ...bonuses,
    pityMultiplier: pity.multiplier,
    guaranteed: pity.guaranteed
  });
  const base = effectiveDropChance(entry.chance, 0, bonuses);
  const item = entry.kind === "skill" ? SKILLS[entry.skillId] : ITEMS[entry.itemId];
  if (visibility === "hidden") {
    return { name: "???", text: "???", hidden: true, chance: null };
  }
  if (visibility === "exists") {
    return { name: "숨겨진 아이템", text: "있음", hidden: true, chance: null };
  }
  const gained = record?.drops?.[entry.itemId || entry.skillId];
  return {
    name: item?.name || entry.itemId || entry.skillId,
    text: visibility === "name" ? "발견" : formatPercent(chance),
    chance,
    base,
    delta: chance - base,
    hidden: false,
    pity: entry.pity ? { streak: pity.streak, guarantee: entry.pity.guarantee, guaranteed: pity.guaranteed } : null,
    gained: gained?.count || 0,
    lastAt: gained?.lastAt || null
  };
}

export function monsterViews(progress, strengthRoll, lootBonus) {
  return Object.values(MONSTERS).map((monster) => {
    const record = progress.bestiary[monster.id] || null;
    const tier = revealTier(record);
    const regionBonus = 0;
    const views = monster.drops.map((entry) => dropView(monster, entry, strengthRoll, { loot: lootBonus, region: regionBonus }, record));
    return { monster, record, tier, views };
  });
}
