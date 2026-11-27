function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

export function strengthDropFactor(baseChance, strengthRoll) {
  const t = Math.max(0, Math.min(100, Number(strengthRoll) || 0)) / 100;
  const damp = baseChance >= 0.2 ? 1 : baseChance >= 0.05 ? 0.7 : 0.42;
  return 1 + t * damp;
}

export function dropChanceCap(baseChance) {
  if (baseChance >= 0.2) {
    return 1;
  }
  if (baseChance >= 0.05) {
    return 0.35;
  }
  if (baseChance >= 0.02) {
    return 0.15;
  }
  return 0.08;
}

export function effectiveDropChance(baseChance, strengthRoll, bonuses = {}) {
  if (!Number.isFinite(baseChance) || baseChance <= 0) {
    return 0;
  }
  if (bonuses.guaranteed) {
    return 1;
  }
  const loot = 1 + Math.max(0, bonuses.loot || 0);
  const region = 1 + Math.max(0, bonuses.region || 0);
  const pity = bonuses.pityMultiplier || 1;
  const scaled = baseChance * strengthDropFactor(baseChance, strengthRoll) * loot * region * pity;
  const cap = Number.isFinite(bonuses.cap) ? bonuses.cap : dropChanceCap(baseChance);
  return clamp01(Math.min(cap, scaled));
}

export function pityState(entry, streak) {
  const pity = entry?.pity;
  if (!pity) {
    return { multiplier: 1, guaranteed: false, streak: streak || 0 };
  }
  const count = streak || 0;
  if (count >= pity.guarantee) {
    return { multiplier: 1, guaranteed: true, streak: count };
  }
  if (count < (pity.start || 30)) {
    return { multiplier: 1, guaranteed: false, streak: count };
  }
  const span = Math.max(1, pity.guarantee - pity.start);
  const t = (count - pity.start) / span;
  return { multiplier: 1 + t * 2, guaranteed: false, streak: count };
}

export function formatPercent(chance) {
  const percent = chance * 100;
  if (percent < 1) {
    return `${percent.toFixed(2)}%`;
  }
  if (percent < 10) {
    return `${percent.toFixed(1)}%`;
  }
  return `${Math.round(percent)}%`;
}

export function rollLoot(entries, strengthRoll, rng = Math.random, bonusFor = () => ({})) {
  return entries.map((entry) => {
    const bonuses = bonusFor(entry) || {};
    const pity = pityState(entry, bonuses.pityStreak || 0);
    const chance = effectiveDropChance(entry.chance, strengthRoll, {
      ...bonuses,
      pityMultiplier: pity.multiplier,
      guaranteed: pity.guaranteed || bonuses.guaranteed
    });
    return {
      kind: entry.kind,
      itemId: entry.itemId,
      skillId: entry.skillId,
      group: entry.group || "each",
      pity: entry.pity || null,
      qty: entry.qty || [1, 1],
      baseChance: entry.chance,
      chance,
      guaranteed: Boolean(pity.guaranteed || bonuses.guaranteed),
      hit: rng() < chance
    };
  });
}

export function rollQuantity(qty, rng = Math.random) {
  const min = Math.max(1, qty?.[0] || 1);
  const max = Math.max(min, qty?.[1] || min);
  return min + Math.floor(rng() * (max - min + 1));
}
