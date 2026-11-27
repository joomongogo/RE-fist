import { ITEMS, MONSTERS, RECIPES, SKILLS } from "./data.js";

const SLOT_COUNTS = {
  weapon: 25,
  offhand: 12,
  armor: 40,
  accessory: 30,
  charm: 15,
  manual: 15,
  consumable: 15,
  material: 40,
  recipe: 150,
  skill: 20,
  monster: 10
};

export function validateCatalog() {
  const errors = [];
  const ids = new Set();
  const claim = (id, where) => {
    if (!id) {
      errors.push(`${where}: 빈 ID`);
      return;
    }
    const key = `${where.split(" ")[0]}:${id}`;
    if (ids.has(key)) {
      errors.push(`${where}: 중복 ID ${id}`);
    }
    ids.add(key);
  };

  for (const item of Object.values(ITEMS)) {
    claim(item.id, `item ${item.id}`);
    if (item.kind === "equipment" && !item.slot) {
      errors.push(`item ${item.id}: 부위가 없다`);
    }
  }
  for (const skill of Object.values(SKILLS)) {
    claim(skill.id, `skill ${skill.id}`);
    if (!skill.effect?.type) {
      errors.push(`skill ${skill.id}: effect.type 이 없다`);
    }
  }
  const recipeIds = new Set();
  const used = new Set();
  for (const recipe of RECIPES) {
    if (recipeIds.has(recipe.id)) {
      errors.push(`recipe ${recipe.id}: 중복 레시피`);
    }
    recipeIds.add(recipe.id);
    if (!ITEMS[recipe.result]) {
      errors.push(`recipe ${recipe.id}: 없는 결과 ${recipe.result}`);
    }
    for (const material of recipe.materials) {
      if (!ITEMS[material.itemId]) {
        errors.push(`recipe ${recipe.id}: 없는 재료 ${material.itemId}`);
      } else {
        used.add(material.itemId);
      }
      if (!Number.isFinite(material.count) || material.count <= 0) {
        errors.push(`recipe ${recipe.id}: 수량 오류 ${material.itemId}`);
      }
    }
  }
  for (const item of Object.values(ITEMS)) {
    if (item.kind === "material" && !used.has(item.id)) {
      errors.push(`material ${item.id}: 어떤 레시피에도 쓰이지 않는다`);
    }
  }
  for (const monster of Object.values(MONSTERS)) {
    claim(monster.id, `monster ${monster.id}`);
    if (!monster.behavior) {
      errors.push(`monster ${monster.id}: 행동이 없다`);
    }
    if ((monster.drops || []).length < 4) {
      errors.push(`monster ${monster.id}: 드롭이 4개 미만`);
    }
    const uniques = (monster.drops || []).filter((entry) => entry.group === "unique");
    if (!uniques.length) {
      errors.push(`monster ${monster.id}: 고유 재료가 없다`);
    }
    for (const entry of monster.drops || []) {
      if (entry.kind === "item" && !ITEMS[entry.itemId]) {
        errors.push(`monster ${monster.id}: 없는 드롭 ${entry.itemId}`);
      }
      if (entry.kind === "skill" && !SKILLS[entry.skillId]) {
        errors.push(`monster ${monster.id}: 없는 스킬 ${entry.skillId}`);
      }
    }
    if (["elite", "boss"].includes(monster.rank)) {
      const special = (monster.drops || []).some((entry) => entry.group === "skill" || entry.group === "gear");
      if (!special) {
        errors.push(`monster ${monster.id}: 정예 보상 드롭이 없다`);
      }
    }
  }

  const count = (kind, slot) => Object.values(ITEMS).filter((item) => (slot ? item.slot === slot : item.kind === kind)).length;
  const armor = ["head", "chest", "legs", "boots", "gloves", "belt"].reduce((sum, slot) => sum + count("equipment", slot), 0);
  const accessory = count("equipment", "necklace") + count("equipment", "ring");
  const checks = [
    ["weapon", count("equipment", "weapon"), SLOT_COUNTS.weapon],
    ["offhand", count("equipment", "offhand"), SLOT_COUNTS.offhand],
    ["armor", armor, SLOT_COUNTS.armor],
    ["accessory", accessory, SLOT_COUNTS.accessory],
    ["charm", count("equipment", "charm"), SLOT_COUNTS.charm],
    ["manual", count("equipment", "manual"), SLOT_COUNTS.manual],
    ["consumable", count("consumable"), SLOT_COUNTS.consumable],
    ["material", count("material"), SLOT_COUNTS.material],
    ["recipe", RECIPES.length, SLOT_COUNTS.recipe],
    ["skill", Object.keys(SKILLS).length, SLOT_COUNTS.skill],
    ["monster", Object.keys(MONSTERS).length, SLOT_COUNTS.monster]
  ];
  for (const [label, value, need] of checks) {
    if (value < need) {
      errors.push(`${label}: ${value}개, 최소 ${need}개 필요`);
    }
  }
  return errors;
}
