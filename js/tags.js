const TAG_EFFECT = {
  Slash: "basicDamage",
  Thrust: "basicDamage",
  Blunt: "heavyDamage",
  Fire: "fire",
  Frost: "frost",
  Poison: "poison",
  Critical: "critChance",
  Dash: "moveSpeed",
  Counter: "counterDamage",
  Guard: "defensePct",
  Combo: "attackSpeed",
  LowHealth: "lowHealth",
  Spirit: "skillDamage",
  Summon: "summonDamage"
};

export function countTags(tags) {
  const counts = Object.create(null);
  for (const tag of tags) {
    if (!tag) {
      continue;
    }
    counts[tag] = (counts[tag] || 0) + 1;
  }
  return counts;
}

export function synergyFromCounts(counts) {
  const bonus = {
    basicDamage: 0,
    heavyDamage: 0,
    skillDamage: 0,
    critChance: 0,
    moveSpeed: 0,
    defensePct: 0,
    attackSpeed: 0,
    lowHealth: 0,
    summonDamage: 0,
    counterDamage: 0,
    fire: 0,
    frost: 0,
    poison: 0
  };
  for (const [tag, count] of Object.entries(counts)) {
    const steps = Math.floor(count / 2);
    const stat = TAG_EFFECT[tag];
    if (steps > 0 && stat) {
      bonus[stat] += steps * 0.04;
    }
  }
  return bonus;
}

export function synergyText(counts) {
  const lines = [];
  for (const [tag, count] of Object.entries(counts)) {
    const steps = Math.floor(count / 2);
    if (steps > 0) {
      lines.push(`${tag} ${count}개 · +${steps * 4}%`);
    }
  }
  return lines;
}
