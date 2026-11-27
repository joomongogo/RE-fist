import { BUILD_LIST, GRADE_LABELS, SLOT_LABELS } from "./builds.js";
import { MATERIAL_LIST } from "./materials.js";
import { MONSTER_LIST, RANK_LABELS, REGION_LIST } from "./monsters.js";
import { SKILL_LIST } from "./skills.js";

const GRADE_COLOR = ["#9aa0a6", "#9aa0a6", "#3d7dff", "#c9a227", "#b06cff", "#ff8a3d", "#ff5d73"];

function hash(text) {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function describeStats(stats) {
  const labels = {
    attack: "공격",
    defense: "방어",
    maxHp: "체력",
    critChance: "치명",
    critDamage: "치명피해",
    attackSpeed: "공속",
    moveSpeed: "이속",
    skillDamage: "기술",
    loot: "획득",
    poison: "독",
    fire: "화상",
    frost: "둔화",
    guard: "가드",
    lowHealth: "빈사",
    summonDamage: "분신",
    counterDamage: "반격"
  };
  const percent = new Set(["critChance", "critDamage", "attackSpeed", "moveSpeed", "skillDamage", "loot", "lowHealth", "summonDamage", "guard", "counterDamage"]);
  return Object.entries(stats)
    .filter(([, amount]) => amount)
    .map(([key, amount]) => {
      const text = percent.has(key) ? `${amount > 0 ? "+" : ""}${Math.round(amount * 100)}%` : `${amount > 0 ? "+" : ""}${amount}`;
      return `${labels[key] || key} ${text}`;
    })
    .join(" · ");
}

function profileStats(build, slot, tier) {
  const step = tier;
  const stats = {};
  const add = (key, amount) => {
    if (amount) {
      stats[key] = (stats[key] || 0) + amount;
    }
  };
  if (slot === "weapon" || slot === "offhand") {
    add("attack", build.focus === "attack" || build.focus === "low" ? 5 + step * 3 : 3 + step * 2);
    if (build.focus === "attackSpeed") add("attackSpeed", 0.05 + step * 0.03);
    if (build.focus === "crit") add("critChance", 0.04 + step * 0.03);
    if (build.focus === "poison") add("poison", 1 + step);
    if (build.focus === "fire") add("fire", 1 + step);
    if (build.focus === "frost") add("frost", 0.25 + step * 0.15);
    if (build.focus === "move") add("moveSpeed", 0.04 + step * 0.02);
    if (build.focus === "defense") add("defense", 2 + step);
    if (build.focus === "skill" || build.focus === "summon") add("skillDamage", 0.06 + step * 0.04);
    if (build.focus === "counter") add("counterDamage", 0.08 + step * 0.05);
    if (build.focus === "status") add("poison", step);
    if (tier >= 2) add(build.focus === "defense" ? "moveSpeed" : "defense", build.focus === "defense" ? -0.04 : -1);
  } else if (slot === "manual") {
    add("skillDamage", 0.08 + step * 0.03);
    if (build.focus === "low") add("lowHealth", 0.12);
    if (tier >= 2) add("maxHp", -6);
  } else if (slot === "charm") {
    add(build.focus === "loot" ? "loot" : "critChance", build.focus === "loot" ? 0.08 : 0.03);
    if (build.focus === "defense") add("guard", 0.08);
    if (build.focus === "low") add("lowHealth", 0.15);
    if (tier >= 2) add("attack", -1);
  } else if (slot === "necklace" || slot === "ring") {
    add("maxHp", build.focus === "defense" ? 12 + step * 4 : 4);
    if (build.focus === "loot") add("loot", 0.12);
    if (build.focus === "move") add("moveSpeed", 0.06);
    if (build.focus === "skill") add("skillDamage", 0.08);
    if (build.focus === "summon") add("summonDamage", 0.12);
    if (tier >= 2 && build.focus !== "defense") add("defense", -1);
  } else {
    add("defense", 1 + step + (build.focus === "defense" ? 2 : 0));
    add("maxHp", slot === "chest" ? 8 + step * 3 : 3);
    if (build.focus === "attackSpeed") add("attackSpeed", 0.03);
    if (build.focus === "move" && (slot === "boots" || slot === "belt")) add("moveSpeed", 0.05);
    if (tier >= 2 && slot === "chest") add("moveSpeed", -0.03);
  }
  return stats;
}

const SLOT_NOUN = {
  weapon: "무기",
  offhand: "보조무기",
  head: "관모",
  chest: "도포",
  legs: "바지",
  boots: "신",
  gloves: "장갑",
  belt: "허리띠",
  necklace: "목걸이",
  ring: "반지",
  charm: "부적",
  manual: "비전서"
};

function makeGear(items, recipes, build, slot, tier, unlock) {
  const id = `${build.id}_${slot}_t${tier}`;
  const grade = slot === "manual" && (build.id === "counter" || build.id === "summon") ? 6 : Math.min(5, tier + (slot === "manual" ? 2 : 0));
  const stats = profileStats(build, slot, tier);
  const name = `${build.name} ${SLOT_NOUN[slot]}`;
  const item = {
    id,
    name,
    description: `${build.name} 빌드를 위한 ${SLOT_LABELS[slot]}. ${build.tags.join(", ")} 태그를 가진다.`,
    kind: "equipment",
    slot,
    grade,
    gradeName: GRADE_LABELS[grade],
    tags: build.tags.slice(),
    stats,
    color: GRADE_COLOR[grade],
    buildId: build.id,
    teachSkill: null
  };
  if (slot === "manual") {
    item.teachSkill = manualSkill(build);
  }
  items[id] = item;
  const materials = materialsFor(id, tier, build);
  recipes.push({
    id,
    name,
    description: item.description,
    result: id,
    slot,
    grade,
    tags: item.tags,
    tier,
    buildId: build.id,
    materials,
    effect: stats,
    effectText: describeStats(stats) || "특성 없음",
    unlock,
    repeatable: false,
    teachSkill: item.teachSkill
  });
}

function manualSkill(build) {
  const byFocus = {
    attackSpeed: "chain_slash",
    attack: "palm_strike",
    crit: "shadow_step",
    poison: "venom_cut",
    fire: "flame_arc",
    frost: "frost_fan",
    move: "frost_step",
    counter: "counter_slash",
    defense: "guard_stance",
    summon: "clone_tap",
    low: "blood_howl",
    loot: "breath",
    skill: "spirit_bolt",
    status: "toxin_mist"
  };
  return byFocus[build.focus] || "flash_cut";
}

const COMMON = ["old_cloth", "rusty_iron", "wood", "leather", "bone", "herb", "thread", "ore", "resin", "paper", "bamboo"];
const UNIQUE_OF = {
  dummy: "dummy_core",
  bandit: "bandit_sash",
  spear: "spear_tassel",
  assassin: "assassin_venom",
  shield: "shield_boss",
  archer: "fletching",
  vermin: "insect_wing",
  elite: "elite_seal",
  master: "master_bead",
  spirit: "spirit_core",
  wolf: "beast_aura",
  swordsman: "inner_crystal"
};

function materialsFor(id, tier, build) {
  const count = tier === 1 ? 2 : tier === 2 ? 3 : 4;
  const rows = [];
  let value = hash(id);
  for (let index = 0; index < count; index += 1) {
    value = Math.imul(value ^ 0x9e3779b9, 16777619) >>> 0;
    const itemId = COMMON[value % COMMON.length];
    const found = rows.find((row) => row.itemId === itemId);
    if (found) {
      found.count += 1;
    } else {
      rows.push({ itemId, count: tier >= 3 ? 2 : 1 });
    }
  }
  if (tier >= 2) {
    rows.push({ itemId: UNIQUE_OF[build.monster], count: tier >= 3 ? 2 : 1 });
  }
  if (tier >= 3) {
    rows.push({ itemId: "manual_scrap", count: 1 });
  }
  return rows;
}

function pushConsumable(items, recipes, spec) {
  items[spec.id] = {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    kind: "consumable",
    slot: "consumable",
    grade: spec.grade,
    gradeName: GRADE_LABELS[spec.grade],
    tags: spec.tags || [],
    stats: {},
    color: GRADE_COLOR[spec.grade],
    use: spec.use
  };
  recipes.push({
    id: spec.id,
    name: spec.name,
    description: spec.description,
    result: spec.id,
    slot: "consumable",
    grade: spec.grade,
    tags: spec.tags || [],
    tier: spec.grade,
    buildId: spec.buildId || "basic",
    materials: spec.materials,
    effect: {},
    effectText: spec.effectText,
    unlock: spec.unlock,
    repeatable: true,
    teachSkill: null
  });
}

function buildCatalog() {
  const items = {};
  for (const material of MATERIAL_LIST) {
    items[material.id] = { ...material, sources: [], stats: {}, grade: 1, gradeName: "일반", tags: [] };
  }

  const recipes = [];
  const starter = { type: "start" };
  const kill = (monsterId, count) => ({ type: "kill", monsterId, count });

  makeGear(items, recipes, BUILD_LIST[13], "weapon", 1, starter);
  makeGear(items, recipes, BUILD_LIST[0], "weapon", 1, starter);
  makeGear(items, recipes, BUILD_LIST[8], "weapon", 1, starter);
  for (const build of BUILD_LIST) {
    if (["basic", "combo", "guard"].includes(build.id)) {
      continue;
    }
    makeGear(items, recipes, build, "weapon", 1, kill(build.monster, 1));
  }
  for (const build of BUILD_LIST.slice(0, 10)) {
    makeGear(items, recipes, build, "weapon", 2, kill(build.monster, 8));
  }
  for (const build of BUILD_LIST.slice(0, 12)) {
    makeGear(items, recipes, build, "offhand", 1, build.id === "guard" ? starter : kill(build.monster, 2));
  }
  for (const slot of ["head", "chest", "legs", "boots", "gloves", "belt"]) {
    for (const build of BUILD_LIST.slice(0, 7)) {
      const unlock = ["basic", "combo", "guard"].includes(build.id) && ["head", "chest", "legs"].includes(slot)
        ? starter
        : kill(build.monster, 2);
      makeGear(items, recipes, build, slot, 1, unlock);
    }
  }
  for (const build of BUILD_LIST.slice(0, 10)) {
    makeGear(items, recipes, build, "necklace", 2, kill(build.monster, 4));
    makeGear(items, recipes, build, "ring", 2, kill(build.monster, 4));
    makeGear(items, recipes, build, "ring", 3, kill(build.monster, 10));
  }
  for (const build of BUILD_LIST) {
    makeGear(items, recipes, build, "charm", 2, kill(build.monster, 3));
    const manualUnlock = build.monster === "master" || build.monster === "spirit"
      ? { type: "boss", monsterId: build.monster }
      : kill(build.monster, 5);
    makeGear(items, recipes, build, "manual", 3, manualUnlock);
  }

  const legacy = [
    ["warrior_bracelet", "무인의 팔찌", "charm", "combo", { attack: 1 }, "공격 +1", [{ itemId: "warrior_token", count: 3 }, { itemId: "rusty_iron", count: 5 }]],
    ["beast_necklace", "야수의 목걸이", "necklace", "farm", { moveSpeed: 0.07 }, "이속 +7%", [{ itemId: "wolf_fang", count: 5 }, { itemId: "beast_aura", count: 2 }]],
    ["inner_ring", "내공의 반지", "ring", "spirit", { maxHp: 10 }, "체력 +10", [{ itemId: "inner_crystal", count: 2 }, { itemId: "warrior_token", count: 5 }]]
  ];
  for (const [id, name, slot, buildId, stats, effectText, materials] of legacy) {
    items[id] = {
      id, name, description: effectText, kind: "equipment", slot, grade: 2, gradeName: "고급",
      tags: BUILD_LIST.find((build) => build.id === buildId).tags.slice(), stats, color: GRADE_COLOR[2], buildId, teachSkill: null
    };
    recipes.push({
      id, name, description: effectText, result: id, slot, grade: 2, tags: items[id].tags, tier: 1, buildId,
      materials, effect: stats, effectText, unlock: starter, repeatable: false, teachSkill: null
    });
  }

  const processed = [
    ["salt", [{ itemId: "herb", count: 2 }, { itemId: "bone", count: 1 }], starter],
    ["oil", [{ itemId: "resin", count: 1 }, { itemId: "charcoal", count: 1 }], { type: "item", itemId: "resin" }],
    ["bell", [{ itemId: "ore", count: 1 }, { itemId: "rusty_iron", count: 1 }], kill("shield", 1)],
    ["incense", [{ itemId: "herb", count: 1 }, { itemId: "resin", count: 1 }], { type: "item", itemId: "herb" }]
  ];
  for (const [id, materials, unlock] of processed) {
    recipes.push({
      id: `refine_${id}`, name: `${items[id].name} 정제`, description: items[id].description, result: id,
      slot: "material", grade: 1, tags: [], tier: 1, buildId: "basic", materials, effect: {}, effectText: "재료",
      unlock, repeatable: true, teachSkill: null
    });
  }

  const consumables = [
    ["heal_small", "소환단", 1, "체력을 25 회복한다.", "회복 25", { heal: 25 }, [{ itemId: "herb", count: 1 }, { itemId: "old_cloth", count: 1 }], starter, ["basic"]],
    ["heal_mid", "청심환", 2, "체력을 50 회복한다.", "회복 50", { heal: 50 }, [{ itemId: "herb", count: 2 }, { itemId: "salt", count: 1 }], kill("dummy", 3), ["basic"]],
    ["heal_big", "대환단", 3, "체력을 90 회복한다.", "회복 90", { heal: 90 }, [{ itemId: "herb", count: 2 }, { itemId: "silk", count: 1 }, { itemId: "inner_crystal", count: 1 }], kill("elite", 1), ["spirit"]],
    ["energy_small", "소기환", 1, "기력을 30 회복한다.", "기력 30", { energy: 30 }, [{ itemId: "herb", count: 1 }], starter, ["spirit"]],
    ["energy_mid", "응기환", 3, "기력을 60 회복한다.", "기력 60", { energy: 60 }, [{ itemId: "spirit_dust", count: 1 }, { itemId: "incense", count: 1 }], kill("spirit", 1), ["spirit"]],
    ["might_tonic", "용력탕", 2, "잠시 공격력이 오른다.", "공격 강화", { buff: { stat: "attack", amount: 0.25, duration: 20 } }, [{ itemId: "warrior_token", count: 1 }, { itemId: "rusty_iron", count: 2 }], kill("bandit", 2), ["combo"]],
    ["guard_tonic", "철피탕", 2, "잠시 방어가 오른다.", "방어 강화", { buff: { stat: "defense", amount: 6, duration: 20 } }, [{ itemId: "shield_boss", count: 1 }, { itemId: "ore", count: 1 }], kill("shield", 1), ["guard"]],
    ["antidote", "해독산", 1, "독을 푼다.", "해독", { cleanse: "poison" }, [{ itemId: "herb", count: 1 }, { itemId: "salt", count: 1 }], kill("vermin", 1), ["poison"]],
    ["panacea", "만능산", 3, "상태이상을 모두 푼다.", "상태 해제", { cleanse: "all" }, [{ itemId: "cinnabar", count: 1 }, { itemId: "herb", count: 2 }], kill("master", 1), ["link"]],
    ["swift_tonic", "경신탕", 2, "잠시 이동이 빨라진다.", "이속 강화", { buff: { stat: "moveSpeed", amount: 0.15, duration: 15 } }, [{ itemId: "fletching", count: 1 }, { itemId: "thread", count: 1 }], kill("archer", 1), ["dash"]],
    ["crit_tonic", "혈안탕", 3, "잠시 치명타가 오른다.", "치명 강화", { buff: { stat: "critChance", amount: 0.1, duration: 15 } }, [{ itemId: "assassin_venom", count: 1 }, { itemId: "wolf_fang", count: 1 }], kill("assassin", 2), ["assassin"]],
    ["fire_oil", "화인유", 3, "무기에 불을 먹인다.", "화상 부여", { buff: { stat: "fire", amount: 4, duration: 20 } }, [{ itemId: "fire_crystal", count: 1 }, { itemId: "oil", count: 1 }], kill("spirit", 1), ["fire"]],
    ["frost_oil", "빙인유", 3, "무기에 냉기를 먹인다.", "둔화 부여", { buff: { stat: "frost", amount: 0.8, duration: 20 } }, [{ itemId: "frost_crystal", count: 1 }, { itemId: "oil", count: 1 }], kill("spirit", 1), ["frost"]],
    ["poison_oil", "독인유", 2, "무기에 독을 바른다.", "독 부여", { buff: { stat: "poison", amount: 3, duration: 20 } }, [{ itemId: "poison_sac", count: 1 }, { itemId: "oil", count: 1 }], kill("vermin", 2), ["poison"]],
    ["craft_flux", "제련 보조제", 2, "잠시 전리품이 더 잘 떨어진다.", "획득 +20%", { buff: { stat: "loot", amount: 0.2, duration: 60 } }, [{ itemId: "incense", count: 1 }, { itemId: "paper", count: 1 }], { type: "item", itemId: "paper" }, ["farm"]]
  ];
  for (const [id, name, grade, description, effectText, use, materials, unlock, tags] of consumables) {
    pushConsumable(items, recipes, { id, name, description, grade, effectText, use, materials, unlock, tags, buildId: "basic" });
  }

  const used = new Set();
  for (const recipe of recipes) {
    for (const material of recipe.materials) {
      used.add(material.itemId);
    }
  }
  const unused = MATERIAL_LIST.filter((material) => !used.has(material.id));
  for (const material of unused) {
    const host = recipes.find((recipe) => recipe.unlock?.type !== "start" && recipe.materials.length < 6 && !recipe.materials.some((row) => row.itemId === material.id));
    if (host) {
      host.materials.push({ itemId: material.id, count: 1 });
      used.add(material.id);
    }
  }

  for (const monster of MONSTER_LIST) {
    for (const entry of monster.drops) {
      const item = entry.itemId ? items[entry.itemId] : null;
      if (item) {
        if (!item.sources.includes(monster.id)) {
          item.sources.push(monster.id);
        }
      }
    }
    for (const itemId of monster.firstKill) {
      const item = items[itemId];
      if (item && !item.sources.includes(monster.id)) {
        item.sources.push(monster.id);
      }
    }
  }

  const skills = Object.fromEntries(SKILL_LIST.map((skill) => [skill.id, skill]));
  const monsters = Object.fromEntries(MONSTER_LIST.map((monster) => [monster.id, {
    ...monster,
    rankName: RANK_LABELS[monster.rank]
  }]));
  const regions = Object.fromEntries(REGION_LIST.map((region) => [region.id, region]));
  return { items, recipes, skills, monsters, regions };
}

const catalog = buildCatalog();

export const ITEMS = catalog.items;
export const RECIPES = catalog.recipes;
export const SKILLS = catalog.skills;
export const SKILL_ORDER = Object.freeze(SKILL_LIST.map((skill) => skill.id));
export const MONSTERS = catalog.monsters;
export const REGIONS = catalog.regions;
export const SLOT_ORDER = Object.freeze(["weapon", "offhand", "head", "chest", "legs", "boots", "gloves", "belt", "necklace", "ring1", "ring2", "charm", "manual"]);
export { GRADE_LABELS, SLOT_LABELS };
