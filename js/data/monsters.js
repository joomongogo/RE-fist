const drop = (itemId, chance, group, extra = {}) => ({ kind: "item", itemId, chance, group, qty: extra.qty || [1, 1], pity: extra.pity || null });
const skill = (skillId, chance, extra = {}) => ({ kind: "skill", skillId, chance, group: "skill", pity: extra.pity || null, qty: [1, 1] });

export const RANK_LABELS = { normal: "일반", hardened: "강화", elite: "정예", boss: "보스" };

export const REGION_LIST = [
  { id: "yard", name: "수련장", x: 1200, y: 800, radius: 430, lootBonus: 0, unlock: "start" },
  { id: "trail", name: "산길", x: 1900, y: 820, radius: 380, lootBonus: 0.03, unlock: { monsterId: "dummy", kills: 3 } },
  { id: "grove", name: "대나무 숲", x: 1200, y: 300, radius: 360, lootBonus: 0.04, unlock: { monsterId: "bandit", kills: 5 } },
  { id: "dojo", name: "폐도장", x: 430, y: 860, radius: 370, lootBonus: 0.06, unlock: { monsterId: "spear", kills: 4 } },
  { id: "gate", name: "영문", x: 1200, y: 1320, radius: 340, lootBonus: 0.08, unlock: { monsterId: "elite", kills: 2 } }
];

const rarePity = { start: 30, guarantee: 50 };
const bossPity = { start: 20, guarantee: 40 };

export const MONSTER_LIST = [
  {
    id: "dummy", name: "수련 인형", rank: "normal", behavior: "dummy", regionId: "yard",
    description: "느리고 단순한 근접 공격만 하는 초학용 인형.",
    hp: 55, attack: 6, defense: 0, speed: 42, radius: 18, attackInterval: 1.6, reach: 28, body: "dummy",
    resist: {}, weak: { Blunt: 0.25 },
    firstKill: ["dummy_core"],
    drops: [drop("old_cloth", 0.62, "common", { qty: [1, 2] }), drop("wood", 0.48, "common"), drop("herb", 0.28, "common"), drop("dummy_core", 0.22, "unique"), skill("breath", 0.012)]
  },
  {
    id: "bandit", name: "산적", rank: "normal", behavior: "bandit", regionId: "trail",
    description: "달려들어 연속으로 휘두른 뒤 잠시 숨을 고른다.",
    hp: 100, attack: 12, defense: 2, speed: 92, radius: 20, attackInterval: 0.42, reach: 30, body: "bandit",
    resist: {}, weak: { Thrust: 0.15 },
    firstKill: ["bandit_sash"],
    drops: [drop("old_cloth", 0.55, "common"), drop("rusty_iron", 0.3, "common"), drop("warrior_token", 0.05, "gear"), drop("bandit_sash", 0.12, "unique"), skill("iron_arm", 0.004, { pity: rarePity })]
  },
  {
    id: "spear", name: "창 무사", rank: "hardened", behavior: "spear", regionId: "grove",
    description: "거리를 유지하며 긴 찌르기를 넣는다.",
    hp: 120, attack: 14, defense: 3, speed: 70, radius: 21, attackInterval: 1.25, reach: 78, body: "spear",
    resist: { Slash: 0.15 }, weak: { Dash: 0.2 },
    firstKill: ["spear_tassel"],
    drops: [drop("bamboo", 0.5, "common"), drop("wood", 0.34, "common"), drop("manual_scrap", 0.14, "gear"), drop("spear_tassel", 0.11, "unique"), skill("straight_thrust", 0.008)]
  },
  {
    id: "assassin", name: "암살자", rank: "hardened", behavior: "assassin", regionId: "grove",
    description: "짧게 모습을 감추고 등 뒤로 파고든다.",
    hp: 90, attack: 16, defense: 1, speed: 118, radius: 18, attackInterval: 0.9, reach: 32, body: "assassin",
    resist: { Poison: 0.4 }, weak: { Guard: 0.1, Blunt: 0.2 },
    firstKill: ["assassin_venom"],
    drops: [drop("poison_sac", 0.42, "common"), drop("thread", 0.32, "common"), drop("charcoal", 0.24, "common"), drop("assassin_venom", 0.09, "unique", { pity: rarePity }), skill("shadow_step", 0.006, { pity: rarePity })]
  },
  {
    id: "shield", name: "방패병", rank: "hardened", behavior: "shield", regionId: "trail",
    description: "정면 공격을 막지만 뒤와 가드 파괴에 약하다.",
    hp: 160, attack: 11, defense: 10, speed: 58, radius: 24, attackInterval: 1.3, reach: 30, guard: 0.62, body: "shield",
    resist: { Slash: 0.25, Thrust: 0.2 }, weak: { Blunt: 0.3 },
    firstKill: ["shield_boss"],
    drops: [drop("rusty_iron", 0.4, "common"), drop("ore", 0.34, "common"), drop("leather", 0.28, "common"), drop("shield_boss", 0.1, "unique"), skill("guard_stance", 0.008)]
  },
  {
    id: "archer", name: "궁수", rank: "normal", behavior: "archer", regionId: "grove",
    description: "거리를 두고 쏘며, 가까워지면 뒤로 빠진다.",
    hp: 80, attack: 13, defense: 1, speed: 76, radius: 18, attackInterval: 1.35, reach: 220, body: "archer",
    resist: {}, weak: { Dash: 0.25 },
    firstKill: ["fletching"],
    drops: [drop("thread", 0.4, "common"), drop("leather", 0.36, "common"), drop("resin", 0.26, "common"), drop("fletching", 0.14, "unique"), skill("snipe", 0.007)]
  },
  {
    id: "vermin", name: "독충", rank: "normal", behavior: "vermin", regionId: "dojo",
    description: "체력은 낮지만 독을 바르고 무리를 이룬다.",
    hp: 42, attack: 8, defense: 0, speed: 100, radius: 14, attackInterval: 0.85, reach: 24, poison: 4, swarm: 3, body: "vermin",
    resist: { Poison: 0.8 }, weak: { Fire: 0.35 },
    firstKill: ["insect_wing"],
    drops: [drop("poison_sac", 0.5, "common"), drop("bone", 0.3, "common"), drop("herb", 0.24, "common"), drop("insect_wing", 0.16, "unique"), skill("toxin_mist", 0.01)]
  },
  {
    id: "elite", name: "정예 무인", rank: "elite", behavior: "elite", regionId: "dojo",
    description: "연속기와 찌르기를 바꾸며, 체력이 줄면 더 거칠어진다.",
    hp: 220, attack: 18, defense: 6, speed: 80, radius: 22, attackInterval: 0.7, reach: 40, body: "elite",
    resist: { Blunt: 0.15 }, weak: { Counter: 0.2 },
    firstKill: ["elite_seal"],
    drops: [drop("tempered_iron", 0.36, "common"), drop("silk", 0.28, "gear"), drop("manual_scrap", 0.22, "gear"), drop("elite_seal", 0.08, "unique", { pity: rarePity }), skill("chain_slash", 0.01, { pity: rarePity })]
  },
  {
    id: "master", name: "타락한 사부", rank: "boss", behavior: "master", regionId: "dojo",
    description: "반복되는 공격을 흘리고 연속으로 되친다.",
    hp: 420, attack: 22, defense: 8, speed: 74, radius: 24, attackInterval: 0.85, reach: 46, body: "master",
    resist: { Slash: 0.2, Combo: 0.15 }, weak: { Spirit: 0.2, Blunt: 0.15 },
    firstKill: ["master_bead"],
    drops: [drop("black_iron", 0.34, "common"), drop("soul_ash", 0.26, "gear"), drop("cinnabar", 0.18, "gear"), drop("master_bead", 0.06, "unique", { pity: bossPity }), skill("listening_parry", 0.012, { pity: bossPity })]
  },
  {
    id: "spirit", name: "영물", rank: "elite", behavior: "spirit", regionId: "gate",
    description: "자리를 옮기고 잔상과 기탄을 남긴다.",
    hp: 180, attack: 16, defense: 4, speed: 84, radius: 20, attackInterval: 1.4, reach: 180, body: "spirit",
    resist: { Poison: 0.3, Frost: 0.2 }, weak: { Fire: 0.15, Spirit: 0.1 },
    firstKill: ["spirit_core"],
    drops: [drop("spirit_dust", 0.42, "common"), drop("fire_crystal", 0.16, "gear"), drop("frost_crystal", 0.16, "gear"), drop("spirit_core", 0.07, "unique", { pity: rarePity }), skill("mirage", 0.008, { pity: rarePity })]
  },
  {
    id: "wolf", name: "무림 늑대", rank: "normal", behavior: "chase", regionId: "trail",
    description: "빠르게 달라붙어 문다.",
    hp: 75, attack: 15, defense: 1, speed: 102, radius: 18, attackInterval: 0.95, reach: 28, body: "wolf",
    resist: {}, weak: { Fire: 0.15 },
    firstKill: ["beast_aura"],
    drops: [drop("wolf_fang", 0.6, "common"), drop("beast_hide", 0.35, "common"), drop("bone", 0.22, "common"), drop("beast_aura", 0.04, "unique"), skill("gale_step", 0.0035, { pity: rarePity })]
  },
  {
    id: "swordsman", name: "떠돌이 검객", rank: "hardened", behavior: "chase", regionId: "yard",
    description: "정면에서 검을 맞춘다.",
    hp: 140, attack: 18, defense: 4, speed: 64, radius: 22, attackInterval: 1.35, reach: 36, body: "swordsman",
    resist: { Slash: 0.1 }, weak: { Blunt: 0.15 },
    firstKill: ["inner_crystal"],
    drops: [drop("broken_blade", 0.45, "common"), drop("warrior_token", 0.12, "gear"), drop("paper", 0.24, "common"), drop("inner_crystal", 0.02, "unique", { pity: rarePity }), skill("flash_cut", 0.005, { pity: rarePity })]
  }
];
