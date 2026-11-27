export const DEFAULT_BINDINGS = {
  up: "KeyW",
  down: "KeyS",
  left: "KeyA",
  right: "KeyD",
  attack: "KeyJ",
  heavy: "KeyK",
  dash: "Space",
  interact: "KeyF",
  skill1: "KeyU",
  skill1Alt: "Digit1",
  skill2: "KeyI",
  skill2Alt: "Digit2",
  skill3: "KeyO",
  skill3Alt: "Digit3",
  skill4: "KeyP",
  skill4Alt: "Digit4",
  heal: "KeyH",
  inventory: "Tab",
  craft: "KeyC",
  bestiary: "KeyB",
  map: "KeyM",
  pause: "Escape",
  target: "KeyQ",
  confirm: "Enter",
  cancel: "Backspace"
};

export const KEY_ACTIONS = [
  ["up", "위"],
  ["down", "아래"],
  ["left", "왼쪽"],
  ["right", "오른쪽"],
  ["attack", "기본 공격"],
  ["heavy", "강공격"],
  ["dash", "회피"],
  ["interact", "줍기"],
  ["skill1", "스킬 1"],
  ["skill2", "스킬 2"],
  ["skill3", "스킬 3"],
  ["skill4", "스킬 4"],
  ["skill1Alt", "스킬 1 숫자"],
  ["skill2Alt", "스킬 2 숫자"],
  ["skill3Alt", "스킬 3 숫자"],
  ["skill4Alt", "스킬 4 숫자"],
  ["heal", "회복"],
  ["inventory", "인벤토리"],
  ["craft", "제작"],
  ["bestiary", "도감"],
  ["map", "지도"],
  ["pause", "일시정지"],
  ["target", "타깃"],
  ["confirm", "선택"],
  ["cancel", "취소"]
];

const SETTINGS_KEY = "reform.settings.v1";
let bindings = { ...DEFAULT_BINDINGS };
const listeners = new Set();

export function formatCode(code) {
  if (!code) {
    return "?";
  }
  if (code.startsWith("Key")) {
    return code.slice(3);
  }
  if (code.startsWith("Digit")) {
    return code.slice(5);
  }
  if (code === "Space") {
    return "Space";
  }
  if (code === "Escape") {
    return "Esc";
  }
  if (code === "Backspace") {
    return "Backspace";
  }
  return code;
}

export function actionLabel(action) {
  return KEY_ACTIONS.find(([id]) => id === action)?.[1] || action;
}

export function getBindings() {
  return { ...bindings };
}

export function keyLabel(action) {
  return formatCode(bindings[action]);
}

export function matches(action, code) {
  return bindings[action] === code;
}

export function matchingAction(code) {
  return Object.keys(bindings).find((action) => bindings[action] === code) || null;
}

function emit() {
  for (const listener of listeners) {
    listener(getBindings());
  }
}

export function onBindingsChanged(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setBinding(action, code) {
  if (!DEFAULT_BINDINGS[action]) {
    return { ok: false, reason: "unknown" };
  }
  const conflict = Object.entries(bindings).find(([other, value]) => other !== action && value === code);
  if (conflict) {
    return { ok: false, reason: "duplicate", conflict: conflict[0] };
  }
  bindings[action] = code;
  saveBindings();
  emit();
  return { ok: true };
}

export function replaceBindings(next) {
  bindings = { ...DEFAULT_BINDINGS, ...(next || {}) };
  for (const action of Object.keys(DEFAULT_BINDINGS)) {
    if (!bindings[action]) {
      bindings[action] = DEFAULT_BINDINGS[action];
    }
  }
  emit();
}

export function saveBindings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, bindings }));
  } catch {
    // 저장소가 막혀 있어도 이번 실행의 키 배정은 유지한다.
  }
}

export function loadBindings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw);
    replaceBindings(parsed.bindings);
  } catch {
    bindings = { ...DEFAULT_BINDINGS };
  }
}
