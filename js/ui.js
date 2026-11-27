import { GRADE_LABELS, ITEMS, MONSTERS, RECIPES, REGIONS, SKILLS, SLOT_LABELS } from "./data.js";
import { dropView, revealTier } from "./bestiary.js";
import { canCraft, missingMaterials } from "./crafting.js";
import { KEY_ACTIONS, actionLabel, formatCode, getBindings, keyLabel } from "./input.js";
import { itemCount } from "./inventory.js";
import { compareStats } from "./equipment.js";
import { formatPercent } from "./drops.js";

const screens = ["title", "pause", "slots", "inventory", "craft", "bestiary", "map", "settings"];

export function mountUI(api) {
  const root = document.createElement("div");
  root.id = "ui-root";
  document.body.append(root);
  const flag = document.createElement("div");
  flag.id = "save-flag";
  flag.className = "hidden";
  flag.textContent = "저장";
  document.body.append(flag);

  let openScreen = "title";
  let slotMode = "load";
  let focusables = [];
  let focusIndex = 0;
  let captureAction = null;
  let strengthPick = 0;

  function isOpen() {
    return openScreen !== "play";
  }

  function setSaving(on) {
    flag.classList.toggle("hidden", !on);
  }

  function closeAll() {
    openScreen = "play";
    captureAction = null;
    paint();
  }

  function open(screen, extra) {
    openScreen = screen;
    if (extra) {
      slotMode = extra;
    }
    paint();
  }

  function paint() {
    root.replaceChildren();
    if (openScreen === "play") {
      return;
    }
    const screen = document.createElement("section");
    screen.className = "screen";
    screen.dataset.screen = openScreen;
    if (openScreen === "title") {
      paintTitle(screen);
    } else if (openScreen === "pause") {
      paintPause(screen);
    } else if (openScreen === "slots") {
      paintSlots(screen);
    } else if (openScreen === "inventory") {
      paintInventory(screen);
    } else if (openScreen === "craft") {
      paintCraft(screen);
    } else if (openScreen === "bestiary") {
      paintBestiary(screen);
    } else if (openScreen === "map") {
      paintMap(screen);
    } else if (openScreen === "settings") {
      paintSettings(screen);
    }
    root.append(screen);
    focusables = [...screen.querySelectorAll("button, input, select")].filter((node) => !node.disabled);
    focusIndex = 0;
    applyFocus();
  }

  function applyFocus() {
    focusables.forEach((node, index) => node.classList.toggle("is-focus", index === focusIndex));
    const node = focusables[focusIndex];
    if (node && document.activeElement?.tagName !== "INPUT") {
      node.focus();
    }
  }

  function onKey(event) {
    if (captureAction) {
      event.preventDefault();
      if (event.code === "Escape") {
        captureAction = null;
        paint();
        return true;
      }
      const result = api.setBinding(captureAction, event.code);
      captureAction = null;
      if (!result.ok) {
        api.toast(`${formatCode(event.code)} 는 ${actionLabel(result.conflict)} 에 쓰이는 중이다`);
      }
      paint();
      return true;
    }
    if (!isOpen()) {
      return false;
    }
    const typing = document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "SELECT";
    if (event.code === "Escape" || event.code === getBindings().cancel) {
      event.preventDefault();
      if (openScreen === "title") {
        return true;
      }
      if (openScreen === "pause") {
        closeAll();
      } else if (openScreen === "slots" && slotMode === "pause") {
        open("pause");
      } else {
        closeAll();
      }
      return true;
    }
    if (typing && event.code !== "Enter") {
      return true;
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyS", "KeyA", "KeyD"].includes(event.code)) {
      event.preventDefault();
      const delta = event.code === "ArrowUp" || event.code === "KeyW" || event.code === "ArrowLeft" || event.code === "KeyA" ? -1 : 1;
      if (focusables.length) {
        focusIndex = (focusIndex + delta + focusables.length) % focusables.length;
        applyFocus();
      }
      return true;
    }
    if (event.code === "Enter" || event.code === "Space" || event.code === getBindings().confirm) {
      event.preventDefault();
      focusables[focusIndex]?.click();
      return true;
    }
    return true;
  }

  function button(label, onClick, attrs = {}) {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = label;
    if (attrs.disabled) {
      node.disabled = true;
    }
    node.addEventListener("click", onClick);
    return node;
  }

  function heading(text) {
    const node = document.createElement("h2");
    node.textContent = text;
    return node;
  }

  function paintTitle(screen) {
    screen.append(heading("수련장"));
    screen.append(button("새 게임", () => open("slots", "new")));
    screen.append(button("불러오기", () => open("slots", "load")));
    screen.append(button("키 설정", () => open("settings")));
    const note = document.createElement("p");
    note.className = "muted";
    note.textContent = `이동 ${keyLabel("up")}${keyLabel("left")}${keyLabel("down")}${keyLabel("right")} · 공격 ${keyLabel("attack")} · 강공격 ${keyLabel("heavy")} · 회피 ${keyLabel("dash")}`;
    screen.append(note);
  }

  function paintPause(screen) {
    screen.append(heading("일시정지"));
    screen.append(button("계속", closeAll));
    screen.append(button("저장", () => open("slots", "save")));
    screen.append(button("불러오기", () => open("slots", "load")));
    screen.append(button("인벤토리", () => open("inventory")));
    screen.append(button("제작", () => open("craft")));
    screen.append(button("도감", () => open("bestiary")));
    screen.append(button("지도", () => open("map")));
    screen.append(button("키 설정", () => open("settings")));
    screen.append(button("새 게임", () => open("slots", "new")));
    screen.append(button("저장 데이터 초기화", () => {
      api.resetSaves();
      api.toast("저장 슬롯을 지웠다");
      paint();
    }));
  }

  function paintSlots(screen) {
    const title = slotMode === "new" ? "새 게임 슬롯" : slotMode === "save" ? "저장" : "불러오기";
    screen.append(heading(title));
    for (const slot of api.listSlots()) {
      const when = slot.empty ? "빈 슬롯" : new Date(slot.savedAt).toLocaleString();
      const minutes = Math.floor((slot.playTime || 0) / 60);
      const label = `${slot.slot}번 · Lv ${slot.level} · ${slot.regionName} · ${minutes}분 · ${when}`;
      screen.append(button(label, () => {
        if (slotMode === "load") {
          if (slot.empty) {
            api.toast("빈 슬롯이다");
            return;
          }
          const result = api.loadSlot(slot.slot);
          if (!result.ok) {
            api.toast("저장이 손상되어 불러오지 못했다");
            return;
          }
          closeAll();
        } else if (slotMode === "save") {
          api.saveSlot(slot.slot);
          api.toast(`${slot.slot}번에 저장했다`);
          closeAll();
        } else {
          api.newGame(slot.slot);
          closeAll();
        }
      }));
    }
    screen.append(button("뒤로", () => open(slotMode === "pause" || slotMode === "save" ? "pause" : "title")));
  }

  function paintInventory(screen) {
    const head = document.createElement("div");
    head.className = "panel-head";
    head.append(heading("인벤토리"));
    head.append(button("닫기", closeAll));
    screen.append(head);
    const progress = api.getProgress();
    const stats = api.getStats();
    const summary = document.createElement("p");
    summary.textContent = `Lv ${progress.level} · 금화 ${progress.coins} · 공격 ${stats.attack.toFixed(1)} · 방어 ${stats.defense} · 체력 ${stats.maxHp}`;
    screen.append(summary);
    const gear = document.createElement("div");
    gear.className = "gear-grid";
    for (const [slot, itemId] of Object.entries(api.getInventory().equipment)) {
      const item = ITEMS[itemId];
      gear.append(button(`${SLOT_LABELS[slot] || slot}: ${item ? item.name : "비어 있음"}`, () => {
        if (itemId) {
          api.unequip(slot);
          paint();
        }
      }));
    }
    screen.append(gear);
    const deck = document.createElement("div");
    deck.className = "deck-row";
    api.getInventory().deck.forEach((skillId, index) => {
      const skill = SKILLS[skillId];
      deck.append(button(`${index + 1} ${skill ? skill.name : "빈 칸"}`, () => {
        api.setDeck(index, null);
        paint();
      }));
    });
    screen.append(deck);
    const learned = Object.keys(api.getInventory().skills);
    for (const skillId of learned) {
      const skill = SKILLS[skillId];
      const row = document.createElement("div");
      row.className = "entry";
      const name = document.createElement("strong");
      name.textContent = skill?.name || skillId;
      row.append(name);
      for (let index = 0; index < 4; index += 1) {
        row.append(button(`${index + 1}`, () => {
          api.setDeck(index, skillId);
          paint();
        }));
      }
      screen.append(row);
    }
    const counts = api.getInventory().counts;
    const ids = Object.keys(counts).filter((id) => counts[id] > 0 && ITEMS[id]);
    if (!ids.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "아직 전리품이 없다.";
      screen.append(empty);
    }
    for (const itemId of ids) {
      const item = ITEMS[itemId];
      const block = document.createElement("article");
      block.className = "entry";
      const title = document.createElement("h3");
      title.textContent = `${item.name} × ${counts[itemId]}`;
      block.append(title);
      const text = document.createElement("p");
      text.className = "muted";
      text.textContent = item.description || "";
      block.append(text);
      if (item.kind === "equipment") {
        const equipped = Object.values(api.getInventory().equipment).includes(itemId);
        block.append(button(equipped ? "해제" : "장착", () => {
          if (equipped) {
            const slot = Object.entries(api.getInventory().equipment).find(([, id]) => id === itemId)?.[0];
            if (slot) {
              api.unequip(slot);
            }
          } else {
            api.equip(itemId);
          }
          paint();
        }));
        const currentId = item.slot === "ring" ? api.getInventory().equipment.ring1 : api.getInventory().equipment[item.slot];
        const rows = compareStats(ITEMS[currentId]?.stats, item.stats);
        if (rows.length) {
          const diff = document.createElement("p");
          diff.append(...rows.map((row) => {
            const span = document.createElement("span");
            const up = row.delta > 0;
            span.className = up ? "up" : "down";
            span.textContent = `${up ? "▲" : "▼"} ${row.key} ${formatStat(row.delta)}  `;
            return span;
          }));
          block.append(diff);
        }
      }
      if (item.kind === "consumable") {
        block.append(button("사용", () => {
          api.useItem(itemId);
          paint();
        }));
      }
      screen.append(block);
    }
  }

  function paintCraft(screen) {
    const progress = api.getProgress();
    const head = document.createElement("div");
    head.className = "panel-head";
    head.append(heading(`제작 ${RECIPES.length}`));
    head.append(button("닫기", closeAll));
    screen.append(head);
    const filters = document.createElement("div");
    filters.className = "filters";
    const search = document.createElement("input");
    search.placeholder = "검색";
    search.value = progress.ui.query || "";
    search.addEventListener("input", () => {
      progress.ui.query = search.value;
      paint();
      root.querySelector("input")?.focus();
    });
    filters.append(search);
    filters.append(select(SLOT_LABELS, progress.ui.slot, (value) => {
      progress.ui.slot = value;
      paint();
    }));
    const gradeSelect = document.createElement("select");
    gradeSelect.append(option("all", "모든 등급"));
    GRADE_LABELS.forEach((label, index) => {
      if (label) {
        gradeSelect.append(option(String(index), label));
      }
    });
    gradeSelect.value = progress.ui.grade;
    gradeSelect.addEventListener("change", () => {
      progress.ui.grade = gradeSelect.value;
      paint();
    });
    filters.append(gradeSelect);
    filters.append(button(progress.ui.craftable ? "제작 가능만 ✓" : "제작 가능만", () => {
      progress.ui.craftable = !progress.ui.craftable;
      paint();
    }));
    screen.append(filters);
    const inventory = api.getInventory();
    const query = (progress.ui.query || "").trim();
    const shown = RECIPES.filter((recipe) => {
      if (progress.ui.slot !== "all" && recipe.slot !== progress.ui.slot && !(progress.ui.slot === "ring" && recipe.slot === "ring")) {
        return false;
      }
      if (progress.ui.grade !== "all" && String(recipe.grade) !== progress.ui.grade) {
        return false;
      }
      if (progress.ui.craftable && !canCraft(inventory, recipe)) {
        return false;
      }
      if (query && !`${recipe.name} ${recipe.effectText}`.includes(query)) {
        return false;
      }
      return true;
    });
    const count = document.createElement("p");
    count.className = "muted";
    count.textContent = `${shown.length} / ${RECIPES.length}`;
    screen.append(count);
    if (inventory.tracked) {
      const tracked = RECIPES.find((recipe) => recipe.id === inventory.tracked);
      if (tracked) {
        const line = document.createElement("p");
        line.textContent = `추적 중: ${tracked.name}`;
        screen.append(line);
      }
    }
    const recent = document.createElement("p");
    recent.className = "muted";
    recent.textContent = inventory.recent.length ? `최근: ${inventory.recent.map((id) => RECIPES.find((recipe) => recipe.id === id)?.name || id).join(", ")}` : "최근 제작 없음";
    screen.append(recent);
    const list = document.createElement("div");
    list.className = "scroll-list";
    for (const recipe of shown) {
      const unlocked = inventory.unlockedRecipes[recipe.id];
      const block = document.createElement("article");
      block.className = `recipe${inventory.favorites[recipe.id] ? " favorite" : ""}`;
      const title = document.createElement("h3");
      title.textContent = `${recipe.name} · ${GRADE_LABELS[recipe.grade] || ""}`;
      block.append(title);
      const effect = document.createElement("p");
      effect.textContent = unlocked ? recipe.effectText : "아직 해금하지 못했다";
      block.append(effect);
      const materials = document.createElement("ul");
      for (const material of recipe.materials) {
        const item = ITEMS[material.itemId];
        const owned = itemCount(inventory, material.itemId);
        const row = document.createElement("li");
        row.className = owned >= material.count ? "ok" : "short";
        const source = (item?.sources || []).map((id) => MONSTERS[id]?.name).filter(Boolean).join(", ");
        row.textContent = `${item?.name || material.itemId} ${owned} / ${material.count}${owned < material.count && source ? ` · ${source}` : ""}`;
        materials.append(row);
      }
      block.append(materials);
      const missing = missingMaterials(inventory, recipe);
      if (missing.length && unlocked) {
        const hint = document.createElement("p");
        hint.className = "muted";
        hint.textContent = `부족: ${missing.map((row) => ITEMS[row.itemId]?.name || row.itemId).join(", ")}`;
        block.append(hint);
      }
      const row = document.createElement("div");
      row.className = "row-actions";
      row.append(button(inventory.favorites[recipe.id] ? "즐겨찾기 해제" : "즐겨찾기", () => {
        inventory.favorites[recipe.id] = !inventory.favorites[recipe.id];
        paint();
      }));
      row.append(button(inventory.tracked === recipe.id ? "추적 해제" : "추적", () => {
        inventory.tracked = inventory.tracked === recipe.id ? null : recipe.id;
        paint();
      }));
      const craftButton = button(unlocked ? (canCraft(inventory, recipe) ? "제작" : "재료 부족") : "잠김", () => {
        if (api.craft(recipe.id)) {
          paint();
        }
      }, { disabled: !canCraft(inventory, recipe) });
      row.append(craftButton);
      block.append(row);
      list.append(block);
    }
    screen.append(list);
  }

  function paintBestiary(screen) {
    const head = document.createElement("div");
    head.className = "panel-head";
    head.append(heading("도감"));
    head.append(button("닫기", closeAll));
    screen.append(head);
    const sliderLabel = document.createElement("label");
    sliderLabel.textContent = `강화 수치 ${strengthPick}`;
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = "100";
    slider.value = String(strengthPick);
    slider.addEventListener("input", () => {
      strengthPick = Number(slider.value);
      sliderLabel.textContent = `강화 수치 ${strengthPick}`;
      const list = screen.querySelector(".scroll-list");
      if (list) {
        const next = document.createElement("div");
        next.className = "scroll-list";
        fillBestiary(next);
        list.replaceWith(next);
      }
    });
    screen.append(sliderLabel);
    screen.append(slider);
    const list = document.createElement("div");
    list.className = "scroll-list";
    fillBestiary(list);
    screen.append(list);
  }

  function fillBestiary(list) {
    const progress = api.getProgress();
    const stats = api.getStats();
    for (const monster of Object.values(MONSTERS)) {
      const record = progress.bestiary[monster.id];
      const tier = revealTier(record);
      const block = document.createElement("article");
      block.className = "entry";
      const title = document.createElement("h3");
      if (tier === "unknown") {
        title.textContent = "???";
        block.append(title);
        list.append(block);
        continue;
      }
      title.textContent = `${monster.name} · ${monster.rankName}`;
      block.append(title);
      const meta = document.createElement("p");
      meta.className = "muted";
      const region = REGIONS[monster.regionId]?.name || "";
      meta.textContent = `${region} · 처치 ${record?.kills || 0} · 최고 강화 ${record?.maxStrength || 0}`;
      block.append(meta);
      if (tier !== "seen") {
        const body = document.createElement("p");
        body.textContent = `체력 ${monster.hp} · 공격 ${monster.attack} · 방어 ${monster.defense || 0}`;
        block.append(body);
      } else {
        const body = document.createElement("p");
        body.textContent = monster.description;
        block.append(body);
      }
      for (const entry of monster.drops) {
        const view = dropView(monster, entry, strengthPick, { loot: stats.loot, region: REGIONS[monster.regionId]?.lootBonus || 0 }, record);
        const row = document.createElement("p");
        if (view.hidden) {
          row.textContent = `${view.name}: ${view.text}`;
        } else if (view.chance == null) {
          row.textContent = `${view.name}: ${view.text}`;
        } else {
          const delta = view.delta || 0;
          const mark = delta > 0.0001 ? ` ▲ ${formatPercent(delta)}` : "";
          row.textContent = `${view.name}: ${view.text} (강화 0 ${formatPercent(view.base)})${mark} · 획득 ${view.gained}`;
          if (view.pity) {
            row.textContent += ` · 천장 ${view.pity.streak}/${view.pity.guarantee}`;
          }
        }
        block.append(row);
      }
      if (tier === "full") {
        const pattern = document.createElement("p");
        pattern.textContent = `${monster.description} 약점 ${Object.keys(monster.weak || {}).join(", ") || "없음"} · 저항 ${Object.keys(monster.resist || {}).join(", ") || "없음"}`;
        block.append(pattern);
      }
      list.append(block);
    }
  }

  function paintMap(screen) {
    screen.append(heading("지도"));
    const progress = api.getProgress();
    for (const region of Object.values(REGIONS)) {
      const known = progress.unlockedRegions.includes(region.id);
      screen.append(button(known ? `${region.name}${progress.regionId === region.id ? " · 현재" : ""}` : "???", () => {
        if (!known) {
          api.toast("아직 길이 열리지 않았다");
          return;
        }
        api.travel(region.id);
        closeAll();
      }, { disabled: !known }));
    }
    screen.append(button("닫기", closeAll));
  }

  function paintSettings(screen) {
    screen.append(heading("키 설정"));
    const note = document.createElement("p");
    note.className = "muted";
    note.textContent = "버튼을 누른 뒤 새 키를 누른다. 방향키는 이동과 메뉴에서 항상 동작한다. 타깃은 Q, 인벤토리는 Tab이다.";
    screen.append(note);
    for (const [action, label] of KEY_ACTIONS) {
      screen.append(button(`${label}: ${keyLabel(action)}`, () => {
        captureAction = action;
        api.toast(`${label} 키를 누르시오`);
      }));
    }
    screen.append(button("닫기", () => open(api.isPlaying() ? "pause" : "title")));
  }

  function refresh() {
    if (isOpen() && openScreen !== "title") {
      paint();
    }
  }

  paint();
  return { isOpen, open, close: closeAll, onKey, refresh, setSaving, screens };
}

function select(labels, value, onChange) {
  const node = document.createElement("select");
  node.append(option("all", "모든 부위"));
  for (const [id, label] of Object.entries(labels)) {
    if (id === "ring1" || id === "ring2") {
      continue;
    }
    node.append(option(id, label));
  }
  node.value = value || "all";
  node.addEventListener("change", () => onChange(node.value));
  return node;
}

function option(value, label) {
  const node = document.createElement("option");
  node.value = value;
  node.textContent = label;
  return node;
}

function formatStat(value) {
  if (Math.abs(value) < 1) {
    return `${value > 0 ? "+" : ""}${Math.round(value * 100)}%`;
  }
  return `${value > 0 ? "+" : ""}${Math.round(value)}`;
}
