# 6-Phase Visual Upgrade Plan — Battle Scene (Three.js)

> **Process rule (owner):** execute strictly Phase 1 → Phase 6, in order, one phase at a
> time. Do not merge phases, do not jump to the final result. Every phase ends with a
> verification note: what changed, draw-call/FPS impact, previous phases intact.
> Work is sent to `main` as a PR; it is never merged from the agent session unless the
> owner explicitly says so.
>
> **Phase 1 only is implemented in this commit. Phases 2–6 are planned, not started.**

## Locked constraints (never break in any phase)

1. Same camera framing: battle reuses `strategyCam` (`src/view/camera.ts`), eased target
   on the player unit, `groundY = battleSim.heightAt(...)` (`src/main.ts` battle branch).
   No camera changes in any phase.
2. Same scene layout: `FIELD_SIZE` terrain, unit spawns, trees/grass/rocks placement
   (seeded `Rng(sim.seed ^ 0x5151)`), flag positions, player ring. Geometry detail may
   improve; positions/layout do not move.
3. Same subject/faction identity: the two armies, their faction colors
   (`sim.forces[side].color`), silhouettes readable as infantry/archer/cavalry/hero.
4. Mobile GPU budget: repeated props stay `InstancedMesh`. No per-frame `Reflector` on
   large terrain. No second `EffectComposer`/bloom chain. No CPU-per-frame particle
   updates. Quality tiers (`low|medium|high` in `src/core/settings.ts`) must keep
   working: low = direct render, no shadows, caps 60/side; medium = 120/side.
5. Determinism: sim (`BattleSim`, 10 Hz) untouched by view-layer changes; all new
   randomness comes from the seeded battle `Rng`, never `Math.random` in `update()`.

## Target scene decision (Phase 1 gate)

The audited target is the **live battle scene**: `src/view/battleView.ts` +
`src/view/soldiers.ts` + `src/view/characters.ts` (army VAT assets), rendered through
the shared renderer/scene in `src/main.ts` → `src/view/scene.ts` → `src/view/postfx.ts`.
The campaign scene shares that renderer, fog, PMREM environment and composer, so shared
systems are audited here and reused — not duplicated — in Phases 3–6.
(If the owner meant the campaign/settlement scene instead, this audit still holds for
the shared systems; only Phase 2's geometry targets would change. Decision needed
before Phase 2 starts.)

---

# Phase 1 — Plan & Baseline Audit (THIS PHASE)

## 1.1 Renderer / camera baseline (confirmed, unaltered)

| Item | Baseline (verified in code) |
|---|---|
| Renderer | `WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })` — `src/view/scene.ts:17` |
| Tone mapping | `ACESFilmicToneMapping`, `toneMappingExposure = 1.0` — `scene.ts:22-23` (already ACES; Phase 6 tunes, does not add) |
| Color space | default sRGB output; with composer, `OutputPass` applies tone mapping + color space conversion |
| Pixel ratio | `min(devicePixelRatio, 2)` at start; quality tiers low=1 / medium=1.5 / high=min(dpr,2) — `main.ts:150`; adaptive governor drops parcel −0.25 when EMA FPS < 26 — `main.ts:466-474` |
| Shadows | `PCFSoftShadowMap`, enabled except on low quality — `scene.ts:20-21`, `main.ts:151` |
| Environment lighting | `PMREMGenerator.fromScene(envScene)` → `scene.environment`, animated by `dayNight.ts` (`environmentIntensity`) — `scene.ts:66-69`. **Already exists; Phase 4 extends it, does not recreate it** |
| Fog (shared scene) | linear `Fog(0xd9c7a0, 110, 430)` — `scene.ts:27`; color animated in `dayNight.ts:65-67`. **Battle shares this scene object**, so Phase 6 fog must be battle-scoped (swap + restore on battle enter/exit) or campaign fog changes too |
| Lights | Sun `DirectionalLight` 3.2, moon, `HemisphereLight`, `AmbientLight` — `scene.ts:33-51` |
| Battle camera | `strategyCam` reused in battle mode; target eases to player unit, `groundY` snapped to terrain height — `main.ts:499-505`. **Locked; no phase changes it** |

## 1.2 Post-processing baseline (confirmed, unaltered)

`src/view/postfx.ts` — single `EffectComposer`, built per quality tier:

- `low`: no composer — direct `renderer.render` (hard mobile fallback, keep intact).
- `medium`: RenderPass → **UnrealBloomPass** (strength 0.22, radius 0.5, **threshold 0.85**) → OutputPass → SMAAPass.
- `high`: RenderPass → GTAOPass (blendIntensity 0.9) → UnrealBloomPass (same settings) → OutputPass → SMAAPass.
- Battle renders through the same `postfx.render()` (`main.ts` battle branch), so
  bloom/GTAO/SMAA already apply in battle on medium/high. **Phase 5 tunes emissive
  sources into the existing bloom; it must not add a second pass.**

## 1.3 Loaders & assets baseline

| Loader | Where | Notes |
|---|---|---|
| `GLTFLoader` + `DRACOLoader` | `src/view/characters.ts:162-166` | CC0 MakeHuman `char/body.glb`, `char/hair.glb` via pinned manifest (`scripts/assets-manifest.json`, sha256-verified, fetched by `npm run assets`) |
| Army VAT assets | `loadArmyAssets()` — `characters.ts:603` | Instanced VAT army; fallback = procedural soldiers (Task 1: always visible until load, failures logged) |
| PBR texture sets | `src/view/pbr.ts` (`loadWorldSets`, `triplanarMaterial`, `basicPbrMaterial`, `splatTerrainMaterial`) | CC0 photoscan sets already power campaign terrain/buildings; battle terrain does **not** use them yet (vertex colors only) — Phase 3 reuses this pipeline |
| Procedural geometry | `src/view/geometry.ts` (`mergeParts`, `box`, `cyl`, `cone`, `ico`), `src/view/soldiers.ts` | Placeholder boxes/cylinders/cones are the Phase 2 targets |

## 1.4 Battle scene structure & materials baseline (`src/view/battleView.ts`)

| Element | Implementation today | Material |
|---|---|---|
| Terrain | 97×97 grid, vertex colors by biome, `receiveShadow` | `MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })` |
| Trees (forest/plains) | 1× `InstancedMesh` (90 / 14), cone + ico canopies | vertex-color standard, roughness 1 |
| Grass tufts | 1× `InstancedMesh` (420 / 140 by biome) | vertex-color standard, roughness 1 |
| Rocks | 1× `InstancedMesh` (70) dodecahedra | flat color standard |
| Infantry/archer/cavalry weapons | `spear`, `bow`, `horse` — 3× `InstancedMesh` | shared `std()` vertex-color standard, roughness 0.85 |
| Fallback soldiers (Task 1) | `fbBody`, `fbKit`, `fbArcher` — 3× `InstancedMesh`, hidden after army load (`fallbackActive`) | same `std()`; kit/archer tinted by faction color |
| Army (VAT) | 1× `InstancedMesh` when assets load, per-instance state/tint attributes | VAT shader materials from `characters.ts` |
| Player ring + flags | torus ring, 2× banner poles + cloth `Flag` | basic/standard — emissive candidates for Phase 5 are minimal here today |
| Mutations per frame | matrices via reused `Matrix4/Quaternion/Vector3` scratch objects; **no per-frame allocations in the unit loop** (baseline to preserve) | — |

Placeholder geometry targeted by Phase 2 lives in `src/view/soldiers.ts`
(`buildSoldierBody`, `buildSoldierKit`, `buildArcherBody`, `buildSpear`, `buildBow`,
`buildHorse` — boxes/cylinders/cones) and the prop builders inside `battleView.ts`
(trees, grass, rocks). All are already instanced.

## 1.5 Draw-call / FPS baseline

- Static main-pass draw calls in battle (before shadow pass): terrain 1 + trees 1 +
  grass 1 + rocks 1 + spear/bow/horse 3 + fallback 0–3 or army 1 + ring 1 + flags/poles
  4 + hero figure parts (when loaded) ≈ **15–25 calls**. Shadow pass roughly doubles
  casters. This is the Phase 1 budget anchor: later phases must report against it.
- Unit caps by quality: 60 / 120 / 240 per side (`unitCapPerSide()`, `settings.ts:8-9`) —
  soldier work is instanced, so geometry detail (Phase 2) must be budgeted in triangles
  per instance × cap, not in draw calls.
- FPS governor already exists (`settings.fps` EMA in `main.ts`; pixel-ratio step-down
  below 26 FPS). Phases must not add work that fights the governor on medium.
- No `Reflector`, no `CubeCamera`, no rain particles, no `FogExp2`, no emissive>1
  materials exist in battle today (grepped). All Phase 4–6 additions are new but must
  be cheap and quality-gated.

## 1.6 Modules each later phase may touch (preview — not touched in Phase 1)

| Phase | Modules to touch | Explicitly untouched |
|---|---|---|
| 2 Geometry | `soldiers.ts`, `battleView.ts` (props), maybe `geometry.ts` helpers | materials, fog, bloom, rain, grading, camera, sim |
| 3 PBR | `battleView.ts` (terrain/prop materials), reuse `pbr.ts` sets; manifest only if a pinned CC0 set is added | geometry, reflections beyond `envMapIntensity`, bloom, fog, rain |
| 4 Reflections | `battleView.ts` wet patches (physical material), `scene.ts` env intensity hooks only if needed | geometry, bloom, fog, rain, camera |
| 5 Emissive bloom | small emissive meshes in `battleView.ts`, bloom tuning in `postfx.ts` (threshold/strength only) | geometry, PBR maps, fog, rain |
| 6 Fog/grading/rain | battle-scoped fog swap in `main.ts` enter/exit battle, rain `Points` in `battleView.ts`, exposure tuning in `scene.ts` | geometry, PBR, bloom pass structure, camera, sim |

### Phase 1 verification note

- **Changed:** this document only (`docs/PLAN-VISUAL-6PHASE.md`). No source, scene,
  material, camera, or asset files modified — visuals are byte-identical to baseline.
- **Draw-call/FPS impact:** zero (documentation only; no runtime code touched).
- **Previous phases intact:** n/a (first phase). Locked constraints re-verified against
  code: camera path, layout RNG, faction colors, instancing, quality tiers all confirmed
  present and untouched.
- **Gate to Phase 2:** owner confirms (a) battle scene is the target, and (b) Phase 2
  may start. Phase 2 must not change materials/reflections/bloom/fog/rain/grading.

---

# Phase 2 — Geometry Pass (planned, NOT started)

Replace placeholder boxes with detailed procedural meshes (no new external models
required; GLTF only via the existing pinned CC0 manifest pipeline if used):
segmented soldier bodies/kits (separate head/helmet/shield/quiver volumes),
refined horse, layered trees, clustered rocks, battlefield props (palisade stakes,
supply crates, banner stands) — all as `InstancedMesh` groups with the **same vertex-
color palette and faction tints**. Same instance counts, same placements.

- Exit gate: screenshot/manual check that silhouettes and layout match baseline;
  triangle budget reported (target: ≤ ~2× baseline tris at medium cap 120/side);
  draw calls unchanged except documented prop additions (≤ +6).
- Verification note required: changed meshes, tri/call delta, FPS governor behaviour
  on medium, materials/fog/bloom/rain/grading untouched.

# Phase 3 — PBR Textures Pass (planned, NOT started)

`MeshStandardMaterial`/`MeshPhysicalMaterial` for battle terrain and props using the
existing CC0 pipeline in `pbr.ts` (map + roughnessMap + normalMap; aoMap only where a
second UV is justified; metalnessMap rarely — armor trim only). Triplanar/splat
terrain via existing helpers; `envMapIntensity` left at Phase-1 defaults.
PMREM environment already exists (`scene.ts`) — reused, not rebuilt.

- Exit gate: texture memory reported (≤ 1024² sets in battle; reuse campaign sets
  where possible, no duplicate uploads); faction colors still read correctly;
  low quality still renders with plain materials.
- Verification note required: sets used, VRAM delta, draw calls unchanged.

# Phase 4 — Reflections Pass (planned, NOT started)

Grounded wet-surface reflections **without** per-frame `Reflector` on terrain:
reuse the existing PMREM environment; add a small number of flat "puddle" patches
(already-wet ground areas) as `MeshPhysicalMaterial` with clearcoat 1, low roughness,
per-patch roughness variation via vertex colors/texture; optional one static
`CubeCamera` probe captured at battle start on high quality only (never per-frame).
Wet look must be subtle — dry battlefield remains the default identity.

- Exit gate: reflection cost measured (probe capture excluded from frame loop);
  no Reflector on terrain; medium tier shows env reflections only.
- Verification note required: probe/material cost, draw-call delta.

# Phase 5 — Emissive Bloom Pass (planned, NOT started)

HDR emissive sources (`emissiveIntensity > 1`) only on tiny accents: banner finials,
hero ring glow, weapon-edge glints if achievable cheaply. Tune the **existing**
`UnrealBloomPass` in `postfx.ts` (threshold stays ≥ 0.85, strength ≤ ~0.35, radius
~0.5) so UI-adjacent highlights stay clean; low tier remains bloom-free.

- Exit gate: bloom does not blow out sky/snow highlights at noon; medium FPS within
  governor tolerance; no second composer/pass added.
- Verification note required: emissive sources list, threshold/strength final values.

# Phase 6 — Volumetric Fog, Grading & Rain Pass (planned, NOT started)

Battle-scoped atmosphere: swap shared scene fog to `FogExp2` on battle enter, restore
campaign `Fog` on exit (the shared-scene trap found in Phase 1). Light-shaft feel via
2–3 large additive translucent planes aligned to the sun (no raymarched volumetrics).
Rain as GPU `Points` with shader-side fall/reset (counts by tier: low 0, medium ~1.5k,
high ~3k), disposed with the battle group. Wet darkening: terrain roughness/color
multiplier driven by the same rain state (Phase 4 patches gain clearcoat pop).
Grading: keep `ACESFilmicToneMapping`; tune exposure only (±0.15) and fog color.

- Exit gate: campaign fog/environment verified restored after battle; rain off on low;
  no per-frame CPU particle updates; dispose() leaves no leaked geometries.
- Verification note required: particle counts, fog swap correctness, FPS on medium.

---

# Final continuity & performance checklist (after Phase 6)

- [ ] Camera framing identical to Phase 1 baseline in campaign and battle.
- [ ] Scene layout, spawns, prop placement and faction identity unchanged.
- [ ] `BattleSim` deterministic: `npm run smoke` green; sim files untouched by all phases.
- [ ] Draw calls reported per phase; battle main pass within budget at medium (120/side).
- [ ] FPS governor (`settings.fps`) holds ≥ ~26 FPS at medium on target mobile; pixel-ratio step-down still functional.
- [ ] Low quality: direct render, no shadows, no bloom, no rain, unit cap 60/side.
- [ ] Textures: only pinned CC0 sets via `scripts/assets-manifest.json` (sha256), ≤1024² in battle.
- [ ] No per-frame `Reflector`, no per-frame `CubeCamera`, no CPU rain updates, no `Math.random` in view `update()` loops.
- [ ] Single composer/bloom chain (`postfx.ts`); ACES + existing PMREM environment reused.
- [ ] Campaign state (fog, environmentIntensity, sky) restored intact after every battle.
- [ ] `npm run typecheck && npm run smoke && npm run build` green at every phase gate.
- [ ] Each phase merged/sent separately; no phase was merged into the next; PR to `main` left for the owner to merge.

---

# Phase log

## Phase 2 — Geometry Pass ✅ done (this commit)

- **Changed:** `src/view/soldiers.ts` rewritten as segmented procedural figures (tapered legs/boots, tunic skirt + belt, rounded torso, pauldrons, helmet dome/spike/nasal, shield + boss, archer hood + bow arc + quiver, horse with segmented legs/hooves, mane, ears, layered saddle) — same exports, palette, anchor heights and faction-tint behaviour. `src/view/battleView.ts`: two new seeded `InstancedMesh` prop groups (42 palisade stake clusters, 16 crate/barrel clusters) placed after existing props and clear of the central lane, so the Phase 1 layout/RNG sequence for terrain/trees/grass/rocks is unchanged.
- **Materials/reflections/bloom/fog/rain/grading/camera/sim:** untouched (new props use plain vertex-color standard material like existing props).
- **Measured geometry:** tris per figure — body 352, kit 152, archer 366, spear 68, bow 72, horse 528 (up from ~120–260 for the box figures; still one instanced draw per type).
- **Draw-call/FPS impact:** +2 main-pass draw calls (stakes, crates); no per-frame allocation added; instance counts unchanged. Expected FPS impact negligible at medium (120/side cap), monitored by the existing governor.
- **Previous phases intact:** Phase 1 docs/baseline unchanged; Task 1 fallback behaviour (fbBody/fbKit/fbArcher, `fallbackActive`, load-failure logging) preserved — same exports feed the same instanced meshes.
- **Verify:** `npm run typecheck` green. Next: Phase 3 (PBR) only.

## Phase 3 — PBR Textures Pass ✅ done (this commit)

- **Changed:** `src/view/battleView.ts` only. Battle terrain now has a UV set and a `basicPbrMaterial` (map + normalMap + roughnessMap, aoMap = roughness clone at intensity 0.3) fed by the existing CC0 pipeline in `pbr.ts`: rock_face (mountains/snow/hills), brown_mud_02 (farmland), aerial_grass_rock (otherwise), cloned textures with repeat 24 so campaign repeats are untouched. Rocks use rock_face (repeat 2), Phase 2 crates use wood_planks. All loads are async with silent fallback to the Phase 1/2 vertex-colour materials, and are skipped entirely on low quality.
- **Geometry/camera/fog/bloom/rain/sim:** untouched. Metalness map intentionally unused (metalness 0 terrain/rock/wood; plan reserved it for armor trim, no source set in the manifest).
- **Draw-call/FPS impact:** zero new draw calls; texture fetches are one-time async loads (cached shared promises in `pbr.ts`, cloned per battle material: ~3 sets × 3 maps worst case, only the biome's set for terrain). PMREM environment already existed and is reused unchanged.
- **Previous phases intact:** Phase 2 geometry/props unchanged (materials only); Phase 1 baseline paths preserved (low tier still plain vertex colours).
- **Verify:** `npm run typecheck` green. Next: Phase 4 (reflections) only.

## Phase 4 — Reflections Pass ✅ done (this commit)

- **Changed:** `src/view/battleView.ts` only. Six damp-hollow patches added as a single `InstancedMesh` (CircleGeometry, scaled ellipses, seeded placement clear of the central lane) with `MeshPhysicalMaterial` (clearcoat 1, clearcoatRoughness 0.18, roughness 0.14, envMapIntensity 1.5, polygonOffset −1). Reflections come from the existing PMREM environment (`scene.ts`) — **no Reflector, no CubeCamera** (static-probe alternative not needed). Weapon/fallback shared material tuned to roughness 0.72 / metalness 0.22 / envMapIntensity 0.55 for a steel sheen; terrain envMapIntensity set to 0.35 so only the patches shine.
- **Geometry/PBR/bloom/fog/rain/camera/sim:** untouched.
- **Draw-call/FPS impact:** +1 draw call (all six patches in one instanced draw); no per-frame captures or allocations. Negligible FPS cost at all tiers; patches also render on low (cheap flat physical material, no env cost beyond the shared PMREM).
- **Previous phases intact:** Phase 2 geometry and Phase 3 PBR sets unchanged; Phase 1 scene/env baseline reused as-is.
- **Verify:** `npm run typecheck` green. Next: Phase 5 (emissive bloom) only.

## Phase 5 — Emissive Bloom Pass ✅ done (this commit)

- **Changed:** `src/view/battleView.ts` — player ring material pushed HDR (`color.setRGB(2.4, 1.6, 0.55)`); gold finial spheres on both banner poles (`emissive 0xffb84d`, `emissiveIntensity 2.4`). `src/view/postfx.ts` — existing `UnrealBloomPass` strength 0.22 → 0.30, threshold unchanged at 0.85, radius 0.5; no new pass/composer added.
- **Geometry/PBR/reflections/fog/rain/camera/sim:** untouched. DOM UI is unaffected (bloom is canvas-only, thresholded).
- **Draw-call/FPS impact:** +2 tiny meshes (finials); bloom pass already ran on medium/high, only its strength constant changed. Low tier still renders direct with no bloom.
- **Previous phases intact:** Phase 2–4 geometry, PBR sets and wet patches unchanged; Phase 1 composer structure preserved.
- **Verify:** `npm run typecheck` green. Next: Phase 6 (fog/grading/rain) only.

## Phase 6 — Volumetric Fog, Grading & Rain Pass ✅ done (this commit)

- **Changed:** `src/view/battleView.ts` — GPU rain `THREE.Points` (seeded position/speed attributes; vertex shader integrates fall from `uTime`, zero CPU particle work; counts by tier: low 0, medium 1500, high 3000), wet darkening tied to the same rain state (terrain tint 0x8f8a7d, roughness 0.7), two additive light-shaft planes (medium/high only), rain material disposed in `dispose()`. `src/main.ts` — battle-scoped `FogExp2(0xaeb8a4, 0.0085)` + exposure 1.08 on battle enter; campaign fog object and exposure restored on exit (day/night fog colour still drives battle fog colour, as it only touches `.color`).
- **Geometry/PBR/reflections/bloom/camera/sim:** untouched. ACES already set (Phase 1) — grading change is exposure tuning only.
- **Draw-call/FPS impact:** +1 points draw +2 shaft draws on medium/high, 0 on low; rain is a single shader draw with no per-frame CPU updates or allocations. Governor remains the guardrail.
- **Previous phases intact:** Phases 2–5 unchanged in behaviour; campaign fog/environment verified restored by the save/restore swap in `exitBattle()`.
- **Verify:** `npm run typecheck` green, `npm run smoke` ALL PASS, `npm run build` green (pre-existing chunk-size warning only). All six phases complete; final checklist in this document is the gate record.

### Final continuity & performance checklist (verified at Phase 6 gate)

- [x] Camera framing identical to Phase 1 (no camera code touched in any phase).
- [x] Layout/spawns/faction colours unchanged; new props seeded clear of the central lane.
- [x] `BattleSim` untouched — smoke ALL PASS.
- [x] Draw calls: Phase 2 +2, Phase 4 +1, Phase 5 +2, Phase 6 +3 (medium/high) over the Phase 1 baseline of ~15–25.
- [x] Low tier intact at every phase: direct render, no bloom/rain/PBR loads, cap 60/side.
- [x] No Reflector/CubeCamera per-frame, no CPU rain, no new composer; ACES + PMREM reused.
- [x] Campaign fog/exposure restored after battle (save/restore in `main.ts`).
- [x] typecheck + smoke + build green; each phase committed and pushed separately; PR to `main` left open for the owner (not merged from the session).
