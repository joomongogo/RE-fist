# 저장 형식

저장은 브라우저 `localStorage`에 JSON으로 둔다. 파일 시스템이 아니라 이 오리진의 로컬 저장소다.

## 키

- `reform.save.v1.slot.1`
- `reform.save.v1.slot.2`
- `reform.save.v1.slot.3`
- `reform.settings.v1` : 키 배치. 슬롯을 불러오면 그 슬롯의 배치로 덮인다.

게임 코드는 `js/save.js`의 SaveManager만 이 키를 읽고 쓴다.

## 최상위 구조

```json
{
  "version": 1,
  "savedAt": "2026-11-13T00:00:00.000Z",
  "playTime": 120,
  "player": {
    "x": 1200,
    "y": 800,
    "facingX": 1,
    "facingY": 0,
    "hp": 80,
    "energy": 100,
    "level": 1,
    "exp": 0,
    "regionId": "yard",
    "regionName": "수련장"
  },
  "coins": 0,
  "inventory": {
    "counts": { "old_cloth": 3 },
    "equipment": { "weapon": null, "ring1": "inner_ring" },
    "skills": { "flash_cut": true },
    "deck": ["flash_cut", null, null, null],
    "unlockedRecipes": { "heal_small": true },
    "favorites": {},
    "recent": [],
    "tracked": null,
    "quickItem": "heal_small"
  },
  "progress": {
    "bestiary": {},
    "foundItems": {},
    "crafted": {},
    "unlockedRegions": ["yard"],
    "ui": { "query": "", "slot": "all", "grade": "all", "craftable": false, "sort": "name" },
    "playTime": 120
  },
  "settings": { "bindings": { "attack": "KeyJ" } }
}
```

아이템은 정의 전체가 아니라 ID와 수량만 저장한다. 불러올 때 카탈로그에 없는 ID는 건너뛴다.

`version`이 1이 아니거나 `player`/`inventory`가 없으면 그 슬롯은 손상된 저장으로 보고 게임을 끝내지는 않는다.
