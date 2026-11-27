export const BUILD_LIST = [
  { id: "combo", name: "연환", tags: ["Slash", "Combo"], monster: "bandit", focus: "attackSpeed" },
  { id: "heavy", name: "중격", tags: ["Blunt"], monster: "shield", focus: "attack" },
  { id: "assassin", name: "암살", tags: ["Critical", "Poison"], monster: "assassin", focus: "crit" },
  { id: "poison", name: "독공", tags: ["Poison"], monster: "vermin", focus: "poison" },
  { id: "fire", name: "화염", tags: ["Fire", "Slash"], monster: "spirit", focus: "fire" },
  { id: "frost", name: "냉기", tags: ["Frost"], monster: "spirit", focus: "frost" },
  { id: "dash", name: "신법", tags: ["Dash"], monster: "archer", focus: "move" },
  { id: "counter", name: "반격", tags: ["Counter", "Slash"], monster: "master", focus: "counter" },
  { id: "guard", name: "수비", tags: ["Guard"], monster: "shield", focus: "defense" },
  { id: "summon", name: "분신", tags: ["Summon", "Spirit"], monster: "spirit", focus: "summon" },
  { id: "berserk", name: "광전", tags: ["LowHealth", "Blunt"], monster: "elite", focus: "low" },
  { id: "farm", name: "수집", tags: ["Combo"], monster: "wolf", focus: "loot" },
  { id: "spirit", name: "영기", tags: ["Spirit"], monster: "spirit", focus: "skill" },
  { id: "basic", name: "정공", tags: ["Slash"], monster: "dummy", focus: "attack" },
  { id: "link", name: "연계", tags: ["Poison", "Frost", "Fire"], monster: "spear", focus: "status" }
];

export const SLOT_LABELS = {
  weapon: "주무기",
  offhand: "보조무기",
  head: "머리",
  chest: "상의",
  legs: "하의",
  boots: "신발",
  gloves: "장갑",
  belt: "허리",
  necklace: "목걸이",
  ring: "반지",
  charm: "부적",
  manual: "비전서",
  consumable: "소비"
};

export const GRADE_LABELS = ["", "일반", "고급", "희귀", "영웅", "전설", "신화"];
