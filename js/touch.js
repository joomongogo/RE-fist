import { getBindings } from "./input.js";

const isTouch = window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;

function press(code) {
  window.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true }));
}

function release(code) {
  window.dispatchEvent(new KeyboardEvent("keyup", { code, bubbles: true }));
}

function setupJoystick(root) {
  const base = document.createElement("div");
  base.id = "joy-base";
  const knob = document.createElement("div");
  knob.id = "joy-knob";
  base.append(knob);
  root.append(base);

  const held = new Set();
  let pointerId = null;

  function apply(dx, dy) {
    const b = getBindings();
    const want = new Set();
    const dead = 0.35;
    if (dy < -dead) want.add(b.up);
    if (dy > dead) want.add(b.down);
    if (dx < -dead) want.add(b.left);
    if (dx > dead) want.add(b.right);
    for (const code of [...held]) {
      if (!want.has(code)) {
        release(code);
        held.delete(code);
      }
    }
    for (const code of want) {
      if (!held.has(code)) {
        press(code);
        held.add(code);
      }
    }
  }

  function move(event) {
    const rect = base.getBoundingClientRect();
    const r = rect.width / 2;
    let dx = (event.clientX - (rect.left + r)) / r;
    let dy = (event.clientY - (rect.top + r)) / r;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    knob.style.transform = `translate(${dx * r * 0.6}px, ${dy * r * 0.6}px)`;
    apply(dx, dy);
  }

  function end(event) {
    if (event.pointerId !== pointerId) return;
    pointerId = null;
    knob.style.transform = "";
    apply(0, 0);
  }

  base.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    pointerId = event.pointerId;
    base.setPointerCapture(pointerId);
    move(event);
  });
  base.addEventListener("pointermove", (event) => {
    if (event.pointerId === pointerId) move(event);
  });
  base.addEventListener("pointerup", end);
  base.addEventListener("pointercancel", end);
}

const BUTTONS = [
  ["attack", "공격", "big"],
  ["heavy", "강공", ""],
  ["dash", "회피", ""],
  ["interact", "줍기", ""],
  ["skill1", "1", "skill"],
  ["skill2", "2", "skill"],
  ["skill3", "3", "skill"],
  ["skill4", "4", "skill"],
  ["inventory", "가방", "small"]
];

function setupButtons(root) {
  const pad = document.createElement("div");
  pad.id = "touch-buttons";
  for (const [action, label, kind] of BUTTONS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `touch-btn ${kind}`;
    button.textContent = label;
    let code = null;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      code = getBindings()[action];
      button.classList.add("down");
      press(code);
    });
    const up = () => {
      if (!code) return;
      release(code);
      code = null;
      button.classList.remove("down");
    };
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", up);
    button.addEventListener("pointerleave", up);
    pad.append(button);
  }
  root.append(pad);
}

if (isTouch) {
  document.body.classList.add("touch");
  const root = document.createElement("div");
  root.id = "touch-controls";
  document.body.append(root);
  setupJoystick(root);
  setupButtons(root);
}