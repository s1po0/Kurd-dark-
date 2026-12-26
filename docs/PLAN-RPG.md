# RPG Mode Plan (Bannerlord-style) — M16

Owner request: entering a castle or a battle should feel like an RPG (third-person,
walkable interiors, NPC dialogue, equipment), like Mount & Blade: Bannerlord.
The opening (intro + tutorial) shipped in M15; performance governor in M14.

## M16a — Walkable settlement scenes + third-person controller
- New `scene` mode in `main.ts` beside campaign/battle; settlement panel gains
  "Enter castle/town" (ku/en).
- `src/view/sceneWalk.ts`: human-scale layout reusing settlementView parts
  (gatehouse, curtains, towers) plus interiors: great hall (throne, table,
  hearth), dungeon (cells + prisoner), tavern (tables + keeper), market stalls.
  Static colliders via three-mesh-bvh (capsule shapecast) on merged geometry.
- `src/view/rpgController.ts`: capsule movement + gravity + ground snap,
  walk/run speeds, smoothed turning; over-shoulder spring-arm camera with
  wall-collision raycast; touch: left stick move, right drag look, buttons
  attack/block/interact; desktop WASD + mouse.
- Player hero: existing `HeroFigure` with the created appearance; run pose +
  locomotion blend in `poseRig`; sword at hip.
- Exit trigger at the gate returns to campaign at the same map position.
- Verify: build + smoke + visual (hall/gate screenshots), push, CI, live.

## M16b — NPCs, dialogue, quests
- NPC spawns per settlement kind: lord in hall, guard at gate, merchant in
  market, tavern keeper, prisoner in dungeon, smith.
- Proximity < 2.2m shows "E / tap: talk"; dialogue panel reuses i18n; node data
  in `data/dialogues.ts` (ku/en). Actions hook existing systems: TradePanel,
  recruitment, lord missions, prisoner ransom, tavern rumors (reveal bandit
  camps on the campaign map).
- `src/campaign/quests.ts`: deliver-item / kill-bandit / raid-target /
  escort-caravan quests wired to existing events (encounter resolved,
  dayPassed); rewards gold/renown/relation; journal in menu; save schema v3
  with v2→v3 migration.
- NPC day/night schedules from the game clock (hall by day, tavern by night).

## M16c — Equipment & inventory
- `data/items.ts`: helm/armor/boots/gloves/weapon/shield/horse with
  armor/weight/damage/speed stats and tier prices; loot tables from aftermath.
- Equip slots + inventory UI; equipping changes hero visuals (helm types,
  plate vs cloth) and weapon meshes parented to hand bones; horse mounting in
  scenes and battles (speed + charge bonus).
- Battle sim reads player equipment for armor/damage modifiers.

## M16d — Combat feel
- Weapon switch 1/2/3 (sword/spear/bow), timed parry window, kick, companion
  order wheel, optional first-person toggle. The 10Hz sim stays deterministic;
  only the input/presentation layer changes.

## Asset policy (Bannerlord GLBs)
- TaleWorlds game assets are copyrighted; rips and Nexus/ModDB OSP packs are
  licensed for Bannerlord modding only — NOT shippable in this browser game.
- Realistic legal sources: Sketchfab CC-BY/CC0 photogrammetry scans (medieval
  armor, helms, weapons) imported through the existing pinned
  `scripts/assets-manifest.json` pipeline (draco/webp + sha256), combined with
  the MakeHuman CC0 body. Toy-style kits remain rejected per owner bar.
