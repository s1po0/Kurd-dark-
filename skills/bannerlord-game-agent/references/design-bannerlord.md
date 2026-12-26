# Bannerlord-Style Game — Design Reference

Design guide for a Mount & Blade: Bannerlord-inspired medieval strategy/action game. Adapt depth to the chosen tech stack; start with the vertical slice and grow.

## Core Fantasy

The player is a lord/lady rising from a small warband to a kingdom ruler through: recruiting troops, winning battles, taking settlements, managing vassals, and playing faction diplomacy. Every system must feed this loop:

```
Earn money/renown → recruit & upgrade troops → win battles → capture settlements
      ↑                                                              │
      └──────────── income & recruits from owned settlements ←───────┘
```

## 1. Campaign Map

- A region map (grid or node-based) with terrain: plains, hills, forest, mountains, rivers. Terrain affects movement speed and battle advantage.
- **Parties**: player and AI warbands move in real time; speed = base − terrain penalty − size penalty (large armies move slower) + cavalry bonus.
- **Time**: continuous game clock with speed controls (pause, 1x, 2x, 4x). 1 real second ≈ 1 game minute at 1x.
- **Encounters**: party-to-party contact → battle or dialogue (fight / flee / recruit / trade).
- Fog of war: only see parties within scout range (scout skill extends it).

## 2. Settlements

| Type | Function | Key stats |
|---|---|---|
| Village | Produces food & recruits; bound to a castle/town | population, prosperity, daily output |
| Castle | Military holding; garrison; controls nearby villages | walls level, garrison, food stock |
| Town | Trade hub; workshops; recruitment of citizens | prosperity, market prices, workshops |

- **Prosperity** 0–1000: rises with food surplus and peace, falls with raids and starvation. Affects income and recruit quality.
- **Food**: settlement consumes `population/100` per day; shortage → prosperity decay.
- **Garrison wages** drain owner's gold daily.

## 3. Economy & Trade

- Each settlement has prices for goods (grain, horses, iron, tools, leather, ale...) driven by supply/demand: `price = base * (1 + shortage_factor)`.
- Player profit loop: buy low in producing settlement, sell high in consuming one. Caravan AI does the same.
- **Gold sources for player**: battle loot (sell prisoners, captured gear), trade, settlement taxes (`prosperity * tax_rate` daily), quests.
- Wages: `daily_wage = Σ(troop.tier_wage * count)`; keep pressure to fight and trade.

## 4. Troops

- **Troop trees**: each unit line branches at level thresholds. Example (infantry line):
  `Recruit(L1) → Man-at-Arms(L6) → Swordsman(L11) → Knight or Sergeant(L16)` (branch choice at upgrade).
- **Stats per troop**: HP, melee damage, ranged damage, armor, speed, morale contribution, wage, upgrade XP requirement.
- **XP**: gained per battle from kills and survival; auto-upgrade when party has gold + gear.
- **Party size limit** = `20 + leadership*5 + renown/50`; prisoners count at 0.5.
- **Morale**: base 50; + food quality, + recent victories, + leadership skill; − wages unpaid, − losses, − no food. Low morale → desertion at night.
- Troop categories: infantry, archers, cavalry, horse-archers. Rock-paper-scissors damage matrix (e.g. spearmen > cavalry, cavalry > archers, archers > infantry).

## 5. Battles (real-time tactics)

- Battle field generated from campaign terrain; attacker/defender deployment zones.
- **Player control**: direct control of one unit + command orders for others: follow, charge, hold, advance, retreat, formation (line, shield wall, circle).
- **Combat model**: tick-based simulation (e.g. 10 Hz): each unit picks target in range, attack roll = `skill + weapon_bonus + d100 vs armor + shield`, damage applied to HP pool; unit routs when `morale_current < 25`.
- **Battle end**: one side routed or destroyed → loot calculation, XP distribution, prisoners captured (chance per routed unit).
- Siege (later milestone): walls, ladders, gate HP, defender advantage multiplier.

## 6. Lords, Factions & Diplomacy

- **AI lords**: personality traits (aggressive, cautious, greedy) drive decisions: patrol, besiege, recruit, trade. Each has honor/relations with player.
- **Factions/kingdoms**: 3–5 factions at start; states between any two: `war | truce | peace | alliance`.
- **Player progression**: independent lord → vassal of a king (granted fiefs) → rebel and found own kingdom (requires renown ≥ threshold).
- **Relations**: actions (win battles for them, complete quests, gifts) shift relations; low relation with own king → fief revoked; declare independence.
- Simple decision AI: each kingdom scores targets = `value(settlement) * weakness(enemy) * proximity` and assigns parties.

## 7. Character & Skills

Player skills that grow by doing (Bannerlord-like):
- **Leadership** (party size, morale), **Scouting** (vision, map speed), **Trade** (price margin), **Tactics** (battle init advantage), **Medicine** (wounded recovery), **Smithing/Engineering** (later).
- Skill XP: gained when used (e.g. scouting XP per game-day on campaign map). Level = `floor(sqrt(xp/100))`.
- Attribute points on level-up: Vigor (HP), Control (ranged), Riding (cavalry speed), Charm (relations).

## 8. Save System

- Full game state = one serializable object: clock, parties, settlements, factions, player, inventories, prices.
- Save format: JSON (web) or serialized scene (Unity). 3 save slots + autosave every game-day.
- Versioned saves: `save.schemaVersion` + migration function per version bump.

## Suggested Module Layout (web/TypeScript)

```
src/
  core/        # game clock, event bus, RNG (seeded), save/load
  campaign/    # map, terrain, parties, movement, encounters
  settlement/  # villages/castles/towns, prosperity, food, prices
  battle/      # battlefield gen, unit AI, combat sim, morale, orders
  troops/      # troop trees, XP, upgrades, party management
  diplomacy/   # factions, lords AI, relations, war/peace
  economy/     # goods, trade, wages, loot
  ui/          # HUD, menus, map view, battle view
data/          # troop trees, goods, names — plain JSON/TS data files
```

Keep simulation deterministic with a seeded RNG so battles can be replayed and tests are stable. Keep UI thin; the sim runs headless (this also makes automated tests and CI easy).

## Balance Starting Points

- Starting gold: 100; starting troops: 8 recruits; starting renown: 0.
- Recruit wage ~2/day, knight ~25/day. Village income ~50–150/day, town ~200–600/day at full prosperity.
- First winnable enemy party: 10–15 bandits (tier 1–2). Battle should take 3–8 minutes real-time.
- Renown per victory: `10 + enemy_size/2`. Fief grant requires renown ≥ 200 + good relations.
