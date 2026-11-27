import { SLOT_ORDER } from "./data.js";

export function createInventory() {
  return {
    counts: Object.create(null),
    equipment: Object.fromEntries(SLOT_ORDER.map((slot) => [slot, null])),
    skills: Object.create(null),
    deck: [null, null, null, null],
    unlockedRecipes: Object.create(null),
    favorites: Object.create(null),
    recent: [],
    tracked: null,
    quickItem: null
  };
}

export function itemCount(inventory, itemId) {
  return inventory?.counts?.[itemId] || 0;
}

export function addItem(inventory, itemId, amount = 1) {
  if (!itemId || !Number.isFinite(amount) || amount === 0) {
    return itemCount(inventory, itemId);
  }
  inventory.counts[itemId] = Math.max(0, itemCount(inventory, itemId) + amount);
  if (inventory.counts[itemId] === 0) {
    delete inventory.counts[itemId];
  }
  return itemCount(inventory, itemId);
}

export function hasSkill(inventory, skillId) {
  return Boolean(inventory.skills[skillId]);
}

export function learnSkill(inventory, skillId) {
  if (!skillId || inventory.skills[skillId]) {
    return false;
  }
  inventory.skills[skillId] = true;
  const empty = inventory.deck.findIndex((id) => !id);
  if (empty >= 0) {
    inventory.deck[empty] = skillId;
  }
  return true;
}

export function setDeckSlot(inventory, index, skillId) {
  if (index < 0 || index > 3) {
    return false;
  }
  if (skillId && !inventory.skills[skillId]) {
    return false;
  }
  inventory.deck[index] = skillId || null;
  return true;
}

export function equipItem(inventory, itemId, preferredSlot) {
  return { inventory, itemId, preferredSlot };
}

export function rememberCraft(inventory, recipeId) {
  inventory.recent = [recipeId, ...inventory.recent.filter((id) => id !== recipeId)].slice(0, 8);
}
