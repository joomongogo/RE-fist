import { ITEMS, SLOT_ORDER } from "./data.js";
import { itemCount } from "./inventory.js";

export function canUseSlot(item, slot) {
  if (!item || item.kind !== "equipment") {
    return false;
  }
  if (item.slot === "ring") {
    return slot === "ring1" || slot === "ring2";
  }
  return item.slot === slot;
}

export function equip(inventory, itemId, preferredSlot) {
  const item = ITEMS[itemId];
  if (!item || itemCount(inventory, itemId) <= 0 || item.kind !== "equipment") {
    return null;
  }
  let slot = preferredSlot;
  if (!canUseSlot(item, slot)) {
    slot = item.slot === "ring" ? (inventory.equipment.ring1 ? "ring2" : "ring1") : item.slot;
  }
  if (!SLOT_ORDER.includes(slot) || !canUseSlot(item, slot)) {
    return null;
  }
  for (const [equippedSlot, equippedId] of Object.entries(inventory.equipment)) {
    if (equippedId === itemId) {
      inventory.equipment[equippedSlot] = null;
    }
  }
  inventory.equipment[slot] = itemId;
  return slot;
}

export function unequip(inventory, slot) {
  if (!inventory.equipment[slot]) {
    return false;
  }
  inventory.equipment[slot] = null;
  return true;
}

export function compareStats(current, next) {
  const keys = new Set([...Object.keys(current || {}), ...Object.keys(next || {})]);
  const rows = [];
  for (const key of keys) {
    const before = current?.[key] || 0;
    const after = next?.[key] || 0;
    if (before === after) {
      continue;
    }
    rows.push({ key, before, after, delta: after - before });
  }
  return rows;
}
