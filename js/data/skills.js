const strike = (damage, range, extra = {}) => ({ type: "strike", damage, range, cost: extra.cost ?? 12, ...extra });

export const SKILL_LIST = [
  { id: "flash_cut", name: "일섬", tags: ["Slash"], color: "#d64545", description: "전방을 짧게 강하게 벤다.", effect: strike(2.4, 112, { minDot: 0.2, cost: 16 }) },
  { id: "gale_step", name: "질풍보", tags: ["Dash"], color: "#3d8b6e", description: "짧게 이동하며 피격을 무시한다.", effect: { type: "dash", distance: 148, time: 0.16, iframe: 0.16, cost: 14 } },
  { id: "iron_arm", name: "철완", tags: ["Combo", "Blunt"], color: "#c47a3a", description: "잠시 공격력이 오른다.", effect: { type: "buff", stat: "attack", amount: 0.4, duration: 4, cost: 18 } },
  { id: "palm_strike", name: "장타", tags: ["Blunt"], color: "#c47a3a", description: "가까운 적을 밀어내는 장타.", effect: strike(1.8, 58, { blunt: true, cost: 10 }) },
  { id: "venom_cut", name: "독인", tags: ["Poison", "Slash"], color: "#5f8f3c", description: "베인 자리에 독을 남긴다.", effect: strike(1.25, 68, { poison: 5, cost: 14 }) },
  { id: "flame_arc", name: "화호", tags: ["Fire", "Slash"], color: "#e36a3a", description: "호를 그리며 불길을 남긴다.", effect: strike(1.55, 78, { fire: 4, cost: 16 }) },
  { id: "frost_fan", name: "빙선", tags: ["Frost"], color: "#8fd4e8", description: "전방을 얼려 움직임을 늦춘다.", effect: strike(1.15, 84, { frost: 1.4, cost: 14 }) },
  { id: "shadow_step", name: "잠영", tags: ["Dash", "Critical"], color: "#2c2a33", description: "적 뒤로 파고든다.", effect: { type: "dash", distance: 168, time: 0.14, iframe: 0.14, behind: true, cost: 16 } },
  { id: "guard_stance", name: "수세", tags: ["Guard"], color: "#8a919b", description: "잠시 받는 피해가 크게 줄어든다.", effect: { type: "guard", duration: 1.35, cost: 12 } },
  { id: "counter_slash", name: "반베기", tags: ["Counter", "Slash"], color: "#d24b4b", description: "받아낸 직후 더 깊게 벤다.", effect: strike(1.3, 74, { counter: 2.2, cost: 14 }) },
  { id: "clone_tap", name: "잔영", tags: ["Summon", "Spirit"], color: "#b9a6ff", description: "짧은 분신이 함께 친다.", effect: { type: "summon", duration: 5, damage: 8, cost: 20 } },
  { id: "blood_howl", name: "혈성", tags: ["LowHealth"], color: "#8c2f39", description: "체력이 낮을수록 다음 공격이 거칠어진다.", effect: { type: "buff", stat: "lowHealth", amount: 0.35, duration: 5, cost: 12 } },
  { id: "spirit_bolt", name: "기탄", tags: ["Spirit"], color: "#d7c6ff", description: "기탄을 전방으로 날린다.", effect: { type: "bolt", damage: 1.7, speed: 280, cost: 15 } },
  { id: "chain_slash", name: "연참", tags: ["Combo", "Slash"], color: "#f0e6d0", description: "같은 방향으로 두 번 벤다.", effect: strike(0.85, 70, { hits: 2, cost: 14 }) },
  { id: "guard_break", name: "파갑", tags: ["Blunt"], color: "#9aa3ad", description: "가드를 부수고 들어간다.", effect: strike(1.65, 62, { breakGuard: true, cost: 16 }) },
  { id: "toxin_mist", name: "독무", tags: ["Poison"], color: "#6ea15a", description: "좁은 범위에 독무를 깐다.", effect: strike(0.7, 76, { poison: 8, minDot: 0.1, cost: 18 }) },
  { id: "mirage", name: "환영보", tags: ["Spirit", "Dash"], color: "#9b8cff", description: "이동하며 잔상을 남긴다.", effect: { type: "dash", distance: 130, time: 0.15, iframe: 0.12, summon: true, cost: 18 } },
  { id: "snipe", name: "관일", tags: ["Thrust"], color: "#d7c07a", description: "멀찍이 한 점을 찌른다.", effect: strike(2.15, 150, { minDot: 0.55, cost: 16 }) },
  { id: "breath", name: "조식", tags: ["Spirit"], color: "#6ec8d4", description: "숨을 고르며 체력을 되돌린다.", effect: { type: "heal", amount: 28, cost: 8 } },
  { id: "straight_thrust", name: "정창", tags: ["Thrust"], color: "#d24b4b", description: "정면의 먼 거리를 찌른다.", effect: strike(1.45, 104, { minDot: 0.45, cost: 12 }) },
  { id: "frost_step", name: "설보", tags: ["Frost", "Dash"], color: "#d5f3fb", description: "미끄러지듯 이동하며 바닥을 얼린다.", effect: { type: "dash", distance: 120, time: 0.16, iframe: 0.1, frost: 1.2, cost: 14 } },
  { id: "listening_parry", name: "청경", tags: ["Counter", "Guard"], color: "#f4efe4", description: "짧은 순간 공격을 흘리고 반격 태세를 만든다.", effect: { type: "guard", duration: 0.45, counter: true, cost: 10 } },
  {
    id: "void_requiem",
    name: "보이드 레퀴엠",
    tags: ["Slash", "Spirit"],
    color: "#7c4dff",
    rarity: "mythic",
    theme: "void",
    cooldown: 8,
    description: "공간이 검보다 먼저 열린다. 시전 자체가 하나의 세계다.",
    effect: { type: "spectacle", id: "void_requiem", damage: 4.8, range: 320, cost: 28 }
  }
];
