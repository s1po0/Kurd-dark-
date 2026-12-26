# KurdCastle: Banners of Zagros — Game Design Document

**Version:** 0.3 (M8 complete) · **Stack:** TypeScript + Three.js (WebGL) · **Platform:** Browser (mobile-first, S23 Ultra target) → GitHub Pages → Android (TWA)
**Repo:** `s1po0/Kurd-dark-` · **Agent:** Kurd Game Forge

> A Mount & Blade: Bannerlord-style medieval strategy/action game set in the Zagros mountains and Mesopotamian plains, inspired by the real Kurdish dynasties of the 10th–12th centuries: **Shaddadids, Marwanids, Hasanwayhids, Annazids**, and the **Ayyubid** expansion. You start as a minor lord with a small warband and rise to rule a kingdom through battle, trade, and diplomacy.

---

## 1. Vision & Core Loop

**Fantasy:** from a lone rider with 8 recruits to a king commanding thousands. Every system feeds the loop:

```
Earn gold & renown → recruit/upgrade troops → win battles → take settlements
      ↑                                                          │
      └────────── taxes, recruits & trade from holdings ←──────────┘
```

**Vertical slice (first playable):** one region (Zagros frontier), player lord, 5 factions, bandits, recruitment at villages, real-time 3D battles, settlement economy, save/load.

**Session shape:** campaign map (real-time with pause/speed) ⇄ tactical battle (real-time, player commands + direct control).

---

## 2. World & Campaign Map

### 2.1 Geography
- World size: **240 × 240 world units**, heightmap grid **129 × 129** (2-unit cells).
- Procedural terrain from **seeded fractal value noise** (5 octaves, persistence 0.5, lacunarity 2.0), domain-warped for ridges (Zagros feel). Seed fixed per new game (stored in save).
- Biomes by (height h, moisture m):

| Biome | Condition | Move cost | Battle terrain |
|---|---|---|---|
| Water (river/lake) | h < 0.18 | impassable | — |
| Plains | h < 0.45, m < 0.5 | 1.0 | open field |
| Farmland | h < 0.45, m ≥ 0.5 | 1.0 | fields, hedges |
| Forest | 0.45 ≤ h < 0.62, m ≥ 0.45 | 1.6 | woods (ambush bonus) |
| Hills | 0.45 ≤ h < 0.70, m < 0.45 | 1.4 | slopes |
| Mountains | h ≥ 0.70 | 2.2 | rocky passes |
| Snow peaks | h ≥ 0.88 | 2.6 | — |

- Rivers: 2 carved channels from noise minima to map edge; fords at fixed crossings (movement allowed at fords only).
- **Roads** connect settlements: move cost 0.75 on road cells (Bresenham corridors between linked settlements).

### 2.2 Time
- Game clock: **1 real second = 1 game minute at 1×**. Speeds: pause / 1× / 2× / 4×.
- Day = 24 h; month = 30 days; year = 12 months. Start: **1 Spring, Year 1071** (post-Manzikert era).
- Seasons affect: food output (winter −50%), movement (snow +0.4 cost), battle weather (rain: −20% ranged accuracy).
- Simulation tick: **fixed 10 Hz** (100 ms sim steps); campaign logic runs on game-minute boundaries; rendering interpolates.

### 2.3 Parties
- A party = leader + troop stacks + prisoners + inventory + gold (AI) + behavior state.
- **Speed formula (world units / game-hour):**
  `speed = (3.2 + 0.06·cavalryCount/size·10) · terrainFactor · sizeFactor · roadBonus · moraleFactor`
  - `terrainFactor = 1 / moveCost(currentCell)`
  - `sizeFactor = 1 / (1 + size/120)`
  - `roadBonus = 1.35` on roads
  - `moraleFactor = 0.7 + 0.3·(morale/100)`
- **Vision:** `6 + scouting·0.8` units (fog of war: enemy parties visible only in vision; settlements always visible).
- **Encounter:** contact radius 1.2 units → dialogue: Fight / Auto-resolve / Flee / Parley (AI lords) / Recruit (villages).
- **Flee:** speed contest; escape if `speed_player > speed_enemy·1.15`, else forced battle with −10 morale.

### 2.4 AI party behaviors (state machine)
`patrol → recruit (if size < target) → hunt bandits (if strong) → raid enemy village (if at war & aggressive) → besiege (if army ≥ 2× garrison) → trade (if merchant) → flee (if losing badly)`
Re-evaluated every game-hour with seeded RNG + personality weights.

---

## 3. Settlements

| Type | Count (slice) | Produces | Recruits | Garrison cap |
|---|---|---|---|---|
| Village | 6 | grain/horses/iron/wool (1 good each) | tier 1–2, 2–4/day refresh | militia 20 |
| Castle | 2 | taxes from bound villages | tier 2–3 | 150 + walls |
| Town | 3 | workshops (tools, ale, cloth), market | tier 1–3 citizens | 300 + walls |

- Each village bound to nearest castle/town (owner chain). Towns own 2 villages, castles 1.
- **Prosperity P ∈ [0, 1000]**, start: village 300, castle 400, town 600.
  - Daily: `ΔP = +2·(foodSurplus>0) + 1·(atPeace) − 4·(raidedRecently) − 3·(foodShortage) − 2·(siege)`
- **Food stock F:** produced `+P/50·seasonFactor` daily; consumed `population/100` (population = P·2). F < 0 → starvation (P −5/day, garrison −2%/day).
- **Taxes:** owner receives `P·0.12` gold/day from towns, `P·0.08` castles, `P·0.05` villages.
- **Raid:** enemy party at village for 6 game-hours → village P −150, loot `P·0.4` gold to raider, owner relations −20.
- **Siege (M5+):** attacker builds camp (2 days), then assault battle with walls; defender advantage ×1.5 ranged; gate HP 500, ladder units.

### 3.1 Market & prices
- Goods: grain(8), horses(60), iron(35), tools(55), wool(18), cloth(45), ale(30), leather(25), salt(20), fish(12). Base prices in parentheses.
- Local price: `price = base · (1 + 0.6·(demand−supply)/(demand+supply+1))`, clamped [0.4×, 2.5×].
- Supply/demand drift daily toward production/consumption; player trade shifts them (buying raises price).
- Caravans (AI merchant parties) arbitrage: buy where price < 0.85·base, sell where > 1.15·base.

---

## 4. Troops

### 4.1 Categories & damage matrix
`infantry, spearman, archer, cavalry, horseArcher`

| attacker ↓ / defender → | infantry | spearman | archer | cavalry | horseArcher |
|---|---|---|---|---|---|
| infantry | 1.0 | 1.0 | **1.3** | 0.8 | 1.0 |
| spearman | 1.0 | 1.0 | 1.1 | **1.6** | 1.2 |
| archer | **1.2** | 0.9 | 1.0 | 0.7 | 0.8 |
| cavalry | **1.4** | 0.7 | **1.5** | 1.0 | 1.1 |
| horseArcher | 1.1 | 0.9 | 1.0 | 0.9 | 1.0 |

### 4.2 Troop trees (slice: 2 cultures × 3 lines)

**Kurdish mountain line (Hasanwayhid/Annazid flavor):**
```
Tribal Recruit (T1) ─→ Mountain Spearman (T2) ─→ Zagros Guard (T3) ─→ Highland Champion (T4)
                   └─→ Javelin Skirmisher (T2) ─→ Mountain Archer (T3) ─→ Eagle Bow (T4)
                   └─→ Steppe Rider (T2) ─→ Light Cavalry (T3) ─→ Cataphract (T4, branch: lance or mace)
```
**Mesopotamian line (Shaddadid/Marwanid/Ayyubid flavor):**
```
City Levy (T1) ─→ Spear Levy (T2) ─→ Sergeant (T3) ─→ Palace Guard (T4)
             └─→ Bowman (T2) ─→ Crossbowman (T3) ─→ Siege Arbalest (T4)
             └─→ Ghulam Rider (T2) ─→ Mamluk Cavalry (T3) ─→ Royal Mamluk (T4)
Bandit line: Looters (T1) → Brigand (T2) → Raider (T3) → Bandit Chief (T4)
```

### 4.3 Unit stats (per tier, concrete)

| Tier | HP | Melee dmg | Ranged dmg | Armor | Speed (battle m/s) | Wage/day | Upgrade XP |
|---|---|---|---|---|---|---|---|
| T1 | 60 | 12 | 8 | 2 | 3.4 | 2 | 120 |
| T2 | 85 | 18 | 14 | 6 | 3.5 | 5 | 300 |
| T3 | 115 | 26 | 22 | 12 | 3.6 | 11 | 700 |
| T4 | 150 | 36 | 32 | 20 | 3.7 | 22 | — |
| Cavalry ×1.6 speed, +20% HP, +30% wage | | | | | | | |

### 4.4 XP, upgrades, party limits
- Battle XP per unit: `kills·15 + survived·10 + victory·20` (per-stack kills tracked by battle sim; auto-resolve uses survived+victory); leader gets `ΣkillXP·0.2 + victory bonus`. Stack `xp` stores the per-unit average.
- Upgrade: requires `stack.xp >= upgradeXp` + flat gold cost `tier·25` → choose branch when tree forks; stack xp resets.
- **Party cap** = `20 + leadership·5 + renown/50` (prisoners and wounded count 0.5). Over cap: −1 morale/day per excess.
- **Wages** paid daily at dawn; unpaid → morale −8/day, desertion 5%/night below morale 30.
- **Wounded:** 30% of player battle deaths become wounded; recover 20%/day (+2%/medicine level) back into troops.
- **Morale** (0–100, start 50): `+6 food (grain/fish/ale consumed 1 per 10 troops/day), +4 recent victory (7 days), +leadership·0.5, −8 unpaid, −8 no food, −1/excess over cap`. Desertion check nightly if < 30.

---

## 5. Battles (real-time 3D tactics)

### 5.1 Setup
- Battlefield **120 × 120 m** sampled from campaign biome at encounter point; deployment zones 15 m deep on opposite edges; terrain height affects LOS & ranged.
- Forces: all party troops (cap 240 units rendered per side in slice; instanced meshes).
- **Tactics skill** → deployment advantage: higher tactics picks side & gets +5 morale.

### 5.2 Simulation (deterministic, 10 Hz)
Per unit per tick:
1. **Target select:** nearest enemy in aggro range (melee 1.5 m, ranged 35 m); re-target every 1 s or on target death.
2. **Move:** steering toward target/formation slot; separation force from neighbors (spatial hash, cell 2 m); speed × terrain.
3. **Attack roll (every weapon cooldown):**
   `hitChance = clamp(0.55 + (atkSkill − defSkill)·0.02 + weaponBonus − shieldBonus − rangePenalty, 0.15, 0.95)`
   `damage = baseDmg · matrixMult · (1 − armor/(armor+40)) · rand(0.85, 1.15)`
   - Melee cooldown 1.2 s; bow 2.0 s (accuracy −0.004/m beyond 15 m); crossbow 3.0 s, +0.1 hit.
4. **Morale tick:** side morale = mean(unit morale); unit morale drops on nearby deaths (−2 per death within 5 m), rises on kills (+1). **Rout at < 25**: unit flees toward map edge; battle ends when one side has 0 non-routed units or >70% routed. Army-collapse pressure: side losing >40% of its force drains morale 1.5/s.

### 5.3 Player control
- **Direct control:** WASD move, mouse aim, LMB attack, RMB block (−40% damage taken, −50% speed), Space dodge (0.5 s i-frames, 3 s cooldown). Player unit = leader with ×1.5 stats.
- **Orders (F-keys / touch buttons):** F1 follow me · F2 charge · F3 hold position · F4 advance 10 m · F5 retreat · F6 formation cycle (line / shield wall / loose / circle).
- **Groups:** infantry / archers / cavalry selectable (1/2/3 keys or tabs); orders apply to selected group.
- **Camera:** tactical orbit (drag), pinch zoom, edge pan; battle speed 1×/2×; pause allowed (orders while paused).

### 5.4 Aftermath
- Loot: `Σ(enemy wage·3)·rand(0.8,1.3)` gold + goods rolls; prisoners: 25% chance per routed enemy (sell at town: `tier·18` gold, or recruit bandits at −5 morale).
- Renown: `10 + enemySize/2` (win), `−5` (loss). Relations: +3 with allied lords observing.
- Wounded: 30% of "killed" player troops become wounded (recover 20%/day with medicine skill bonus); enemy dead stay dead.

### 5.5 Auto-resolve (campaign option)
`power = Σ(tier² · count · (1 + leaderTactics·0.03))`; win prob = `pA/(pA+pB)`; losses sampled 10–35% winner, 40–80% loser; deterministic from seed.

---

## 6. Factions, Lords & Diplomacy

### 6.1 Starting factions (year 1071)

| Faction | Culture | Capital | Color | Personality |
|---|---|---|---|---|
| **Shaddadids** | Mesopotamian | Dvin (town) | crimson | expansionist, rich |
| **Marwanids** | Mesopotamian | Amed (town) | green | trader, defensive |
| **Hasanwayhids** | Kurdish | Shahrazur (castle) | gold | mountain warriors |
| **Annazids** | Kurdish | Hulwan (town) | blue | cautious, loyal vassals |
| **Ayyubid Vanguard** | Mesopotamian | Tikrit (castle) | black | aggressive newcomers |
| (neutral) Bandit clans | — | — | grey | raid everyone |

Relations at start: Shaddadid↔Ayyubid war; Marwanid↔Hasanwayhid truce; others peace. Player independent, relations 0 with all.

### 6.2 Lords
- 3–4 lords per faction (12–16 total), each: personality (aggression 0–1, honor 0–1, greed 0–1), party 30–120 troops, relations with player (−100..100).
- Lord AI: hourly decision scoring `targetValue = settlementP·0.01 + lootEstimate·0.002 − distance·0.05 − risk·(1−aggression)`; pick best action.
- Honor affects: prisoner treatment, truce keeping, vassal loyalty.

### 6.3 Diplomacy states & transitions
`peace ⇄ war` (declare: relations −40), `truce` (30 days, then peace or war), `alliance` (requires relations ≥ 60 + same enemy).
- Kingdom AI: war weariness = months at war + lost settlements; > threshold → sue for truce.
- **Player progression:** independent → mercenary contract (gold/day from faction) → vassal (fief granted at renown ≥ 200 & relations ≥ 30) → **found kingdom** (renown ≥ 500, own castle, declare independence: former liege war).
- Fief management: assign garrison, set tax rate (low 0.8× / normal / high 1.3× P effect), build improvements (M5+: granary +food, walls +defense, market +trade).

---

## 7. Player Character

- **Attributes:** Vigor (HP +5/pt), Control (ranged dmg +3%/pt), Riding (cav speed +2%/pt), Charm (relations gain +5%/pt). Start 5 each, +1 pt per level.
- **Skills (learn by doing, level = floor(sqrt(xp/100))):**
  - Leadership: party cap, morale · Scouting: vision, map speed · Trade: price margin 1%/lvl · Tactics: deploy advantage, auto-resolve · Medicine: wounded recovery +2%/lvl · Riding: cav speed · Athletics: personal speed.
- **Level:** `xpToLevel = 1000·level^1.5`; XP from battles, quests, trade profit.
- **Equipment slots (slice):** weapon (sword/spear/bow), shield, armor, horse. Stats modify personal combat; inventory grid 20 slots.
- **Quests (M5+):** village elder (bandit camp clear, deliver goods), lord (escort, raid, capture spy) — reward gold + relations + renown.

---

## 8. Persistence & UI

### 8.1 Save format
- Single JSON: `{ schemaVersion, seed, clock, player, parties[], settlements[], factions[], relations[][], market{}, rngState }`.
- 3 slots + autosave each game-day (localStorage; export/import file for cross-device).
- Migrations: `migrate(save)` chain per schemaVersion bump. Deterministic RNG state saved → replays identical.

### 8.2 UI (mobile-first)
- **Campaign:** top bar (date, season, gold, party size, morale, speed buttons), bottom-left joystick/drag pan, tap = select/move, long-press = info panel; settlement/party panels as bottom sheets.
- **Battle:** top (side morale bars, unit counts, speed/pause), bottom (group tabs, order buttons, direct-control stick on touch), floating damage numbers optional.
- **Menus:** main menu (new/continue/load/settings), settings (graphics quality low/med/high, shadows, unit cap, language ku/en).
- **Language:** Kurdish Sorani + English (i18n JSON; RTL support for ku).
- **Graphics quality presets:** low (no shadows, 60 units/side, pixelRatio 1), medium (soft shadows, 120/side), high (shadows, 240/side, pixelRatio ≤ 2). S23 Ultra default: high.

---

## 9. Technical Architecture

```
src/
  core/      clock.ts · rng.ts (mulberry32, seeded) · events.ts · types.ts · save.ts
  campaign/  terrain.ts (noise gen) · world.ts (sim root) · party.ts · movement.ts · encounters.ts · ai.ts
  settlement/settlement.ts · market.ts · production.ts
  battle/    battleSim.ts (deterministic) · units.ts · orders.ts · morale.ts · autoResolve.ts
  troops/    troops.ts (data) · tree.ts · xp.ts · party.ts
  diplomacy/ factions.ts · lords.ts · relations.ts · kingdom.ts
  economy/   goods.ts · trade.ts · loot.ts
  view/      scene.ts · terrainMesh.ts · partyView.ts (instanced) · settlementView.ts · battleView.ts · camera.ts
  ui/        hud.ts · panels.ts · battleHud.ts · i18n.ts
data/        troops.ts · goods.ts · factions.ts · names.ts
scripts/     smoke.ts (headless: boot sim, N game-days, auto-battle, save/load roundtrip)
```

**Hard rules:** sim layer (`core/campaign/settlement/battle/troops/diplomacy/economy`) has **zero Three.js/DOM imports** — runs headless in Node for tests. View subscribes to sim events; UI dispatches commands. All randomness via seeded RNG. Fixed timestep 10 Hz sim; render interpolation.

**Performance (S23 Ultra target 60 fps):** InstancedMesh for troops/trees/rocks; terrain single BufferGeometry with vertex colors; frustum culling; LOD terrain chunks beyond 80 units; no per-frame allocations in hot loops; spatial hash for battle neighbor queries.

---

## 10. Milestones & Acceptance Criteria

| M | Deliverable | Acceptance |
|---|---|---|
| M0 | Scaffold: Vite+TS+Three, module boundaries, smoke script | `npm run build` + `npm run smoke` green; blank scene renders |
| M1 | Campaign: terrain gen, 11 settlements, player+AI parties, movement, clock, camera, fog | smoke: 30 game-days sim stable; party reaches clicked point; encounters fire |
| M2 | Battle: 3D field, unit AI, orders, direct control, morale/rout, aftermath | smoke: auto-battle resolves deterministically; player battle playable |
| M3 | Economy: production, food, prosperity, market prices, trade UI | smoke: prices drift; player trade profits; starvation decays P |
| M4 | Troops: trees, XP/upgrades, wages, morale, recruitment, prisoners | smoke: upgrades apply; desertion at low morale; cap enforced |
| M5 | Diplomacy: lord AI, faction war/peace, vassalage, raids/sieges (basic) | smoke: AI lords act; war declared; raid damages village |
| M6 | Save/load, menus, settings, i18n ku/en, mobile polish | save roundtrip identical sim state; touch playable on S23 |
| M7 | Balance & perf pass | 60 fps on target device; 1-hour session stable |
| M8 | GitHub Pages deploy + TWA Android wrapper | live URL playable; APK installable |

### M7 balance & performance decisions (implemented)
- Skirmishes (≤30 units/side) resolve in ~1–2 min real time at 1×; larger battles scale up. Battle speed 2× available.
- Bandit packs respawn weekly (max 4 packs), size scales with player renown (8–12 + renown/50, cap 30) so the world never empties.
- Towns/castles refresh tier-2 recruit pools (1–2/day, max 8); villages tier-1 (2–4/day, max 12).
- Graphics quality presets cap rendered units: low 60/side & 12/party, medium 120 & 18, high 240 & 24; shadow map 2048 (high) / 1024 (medium) / off (low); pixelRatio 1 / 1.5 / ≤2.
- 180-day headless session verified stable: parties bounded, prosperity clamped, gold finite.

---

## 11. Balance Anchors (slice)

- Start: 100 gold, 8 Tribal Recruits, renown 0, day 1 Spring 1071.
- First bandit party: 10–14 Looters (T1) — winnable with 8 recruits + player skill.
- Village recruit pool: 2–4/day, max 12 stored. Recruit cost: `tier·12` gold.
- Daily wage at start: 16 gold → pressure to fight/trade within ~6 days.
- Battle loot (12 bandits): ~70–110 gold + 2–4 prisoners (~40 gold) → sustainable loop.
- Renown to first fief: 200 ≈ 12–18 victories. Kingdom: 500 ≈ 30–40 victories + castle capture.
