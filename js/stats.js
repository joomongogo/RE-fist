import { ITEMS, SKILLS } from "./data.js";
import { countTags, synergyFromCounts } from "./tags.js";

function addStats(target, stats, scale = 1) {
  for (const [key, value] of Object.entries(stats || {})) {
    target[key] = (target[key] || 0) + value * scale;
  }
}

export function equippedItems(inventory) {
  return Object.values(inventory.equipment || {}).map((itemId) => ITEMS[itemId]).filter(Boolean);
}

export function collectTags(inventory) {
  const tags = [];
  for (const item of equippedItems(inventory)) {
    tags.push(...(item.tags || []));
  }
  for (const skillId of inventory.deck || []) {
    if (skillId && SKILLS[skillId]) {
      tags.push(...(SKILLS[skillId].tags || []));
    }
  }
  return tags;
}

export function computeStats(inventory, player, buffs = {}) {
  const gear = {
    attack: 0,
    defense: 0,
    maxHp: 0,
    critChance: 0,
    critDamage: 0.5,
    attackSpeed: 0,
    moveSpeed: 0,
    skillDamage: 0,
    loot: 0,
    poison: 0,
    fire: 0,
    frost: 0,
    guard: 0,
    lowHealth: 0,
    summonDamage: 0,
    counterDamage: 0
  };
  for (const item of equippedItems(inventory)) {
    addStats(gear, item.stats);
  }
  addStats(gear, buffs);
  const tags = collectTags(inventory);
  const synergy = synergyFromCounts(countTags(tags));
  const level = player?.level || 1;
  const attack = (player?.baseAttack || 20) + gear.attack + (level - 1);
  const attackBuff = buffs.attack || 0;
  const lowBonus = player && player.hp > 0 && player.hp / Math.max(1, (player.baseMaxHp || 100) + gear.maxHp + (level - 1) * 4) < 0.4
    ? (gear.lowHealth + synergy.lowHealth + (buffs.lowHealth || 0))
    : 0;
  return {
    maxHp: Math.round((player?.baseMaxHp || 100) + gear.maxHp + (level - 1) * 4),
    attack: Math.round(attack * (1 + attackBuff) * (1 + lowBonus) * 10) / 10,
    defense: Math.max(0, Math.round(((player?.baseDefense || 0) + gear.defense + (buffs.defense || 0)) * (1 + synergy.defensePct))),
    speed: (player?.baseSpeed || 165) * (1 + gear.moveSpeed + synergy.moveSpeed + (buffs.moveSpeed || 0)),
    critChance: Math.min(0.75, gear.critChance + synergy.critChance + (buffs.critChance || 0)),
    critDamage: gear.critDamage,
    attackSpeed: gear.attackSpeed + synergy.attackSpeed,
    skillDamage: gear.skillDamage + synergy.skillDamage,
    loot: gear.loot + (buffs.loot || 0),
    poison: gear.poison,
    fire: gear.fire + (buffs.fire || 0),
    frost: gear.frost + (buffs.frost || 0),
    guard: gear.guard,
    lowHealth: gear.lowHealth + synergy.lowHealth,
    summonDamage: 1 + gear.summonDamage + synergy.summonDamage,
    counterDamage: gear.counterDamage + synergy.counterDamage,
    basicDamage: 1 + synergy.basicDamage,
    heavyDamage: 1 + synergy.heavyDamage,
    synergy,
    tags
  };
}

export function mitigate(amount, defense) {
  return amount * (50 / (50 + Math.max(0, defense)));
}
