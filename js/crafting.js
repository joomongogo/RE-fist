import { ITEMS, RECIPES } from "./data.js";
import { addItem, itemCount, learnSkill, rememberCraft } from "./inventory.js";

const recipeById = Object.fromEntries(RECIPES.map((recipe) => [recipe.id, recipe]));

export function getRecipe(recipeId) {
  return recipeById[recipeId] || null;
}

export function isUnlocked(inventory, recipe) {
  return Boolean(recipe && inventory.unlockedRecipes[recipe.id]);
}

export function unlockRecipe(inventory, recipeId) {
  if (!recipeById[recipeId] || inventory.unlockedRecipes[recipeId]) {
    return false;
  }
  inventory.unlockedRecipes[recipeId] = true;
  return true;
}

export function canCraft(inventory, recipe) {
  if (!recipe || !isUnlocked(inventory, recipe)) {
    return false;
  }
  if (!recipe.repeatable && itemCount(inventory, recipe.result) > 0) {
    return false;
  }
  return recipe.materials.every((material) => itemCount(inventory, material.itemId) >= material.count);
}

export function craft(inventory, recipe) {
  if (!canCraft(inventory, recipe)) {
    return false;
  }
  for (const material of recipe.materials) {
    addItem(inventory, material.itemId, -material.count);
  }
  addItem(inventory, recipe.result, 1);
  if (recipe.teachSkill) {
    learnSkill(inventory, recipe.teachSkill);
  }
  const taught = ITEMS[recipe.result]?.teachSkill;
  if (taught) {
    learnSkill(inventory, taught);
  }
  rememberCraft(inventory, recipe.id);
  return true;
}

export function ownsAccessory(inventory, recipeId) {
  const recipe = recipeById[recipeId];
  return Boolean(recipe && itemCount(inventory, recipe.result) > 0);
}

export function missingMaterials(inventory, recipe) {
  return recipe.materials
    .map((material) => ({
      itemId: material.itemId,
      need: material.count,
      owned: itemCount(inventory, material.itemId)
    }))
    .filter((row) => row.owned < row.need);
}

export function recipesUsing(itemId) {
  return RECIPES.filter((recipe) => recipe.materials.some((material) => material.itemId === itemId));
}
