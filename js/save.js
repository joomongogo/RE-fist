export const SAVE_VERSION = 1;
export const SLOT_COUNT = 3;
const PREFIX = "reform.save.v1.slot.";

function key(slot) {
  return `${PREFIX}${slot}`;
}

export function emptySummary(slot) {
  return {
    slot,
    empty: true,
    savedAt: null,
    playTime: 0,
    level: 1,
    regionName: "없음"
  };
}

export function summarize(slot, state) {
  if (!state) {
    return emptySummary(slot);
  }
  return {
    slot,
    empty: false,
    savedAt: state.savedAt,
    playTime: state.playTime || 0,
    level: state.player?.level || 1,
    regionId: state.player?.regionId || "yard",
    regionName: state.player?.regionName || "수련장"
  };
}

export function listSlots() {
  const slots = [];
  for (let slot = 1; slot <= SLOT_COUNT; slot += 1) {
    const loaded = readSlot(slot);
    slots.push(loaded.ok ? summarize(slot, loaded.state) : emptySummary(slot));
  }
  return slots;
}

export function readSlot(slot) {
  try {
    const raw = localStorage.getItem(key(slot));
    if (!raw) {
      return { ok: true, state: null };
    }
    const state = JSON.parse(raw);
    if (!state || state.version !== SAVE_VERSION || !state.player || !state.inventory) {
      return { ok: false, reason: "damaged", state: null };
    }
    return { ok: true, state };
  } catch {
    return { ok: false, reason: "damaged", state: null };
  }
}

export function writeSlot(slot, state) {
  const payload = {
    ...state,
    version: SAVE_VERSION,
    savedAt: new Date().toISOString()
  };
  localStorage.setItem(key(slot), JSON.stringify(payload));
  return payload;
}

export function clearSlot(slot) {
  localStorage.removeItem(key(slot));
}

export function clearAllSlots() {
  for (let slot = 1; slot <= SLOT_COUNT; slot += 1) {
    clearSlot(slot);
  }
}
