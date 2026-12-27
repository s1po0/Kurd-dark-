# KurdCastle: Banners of Zagros 🏰⚔️

A **Mount & Blade: Bannerlord-style** medieval strategy/action game for the browser — set in the Zagros mountains, inspired by the real Kurdish dynasties of the 11th century (Shaddadids, Marwanids, Hasanwayhids, Annazids, Ayyubids).

**Stack:** TypeScript + Three.js (WebGL) · mobile-first · deterministic simulation · CC0 photoscan textures + MakeHuman CC0 characters fetched at build time, everything else procedural

## Play / Run

```bash
npm install
npm run assets       # fetch CC0 textures/GLBs into public/assets (cache + sha256 verify)
npm run bake:trees   # bake seeded branching-tree GLBs headlessly
npm run bake:vat     # bake walk/attack vertex-animation texture for instanced armies
npm run dev          # local dev server
npm run build        # production build → dist/
npm run smoke        # headless simulation test (no browser needed)
```

Deploy: GitHub Pages via `.github/workflows/pages.yml` (auto on push to main) → https://s1po0.github.io/Kurd-dark-/ · Android APK via `.github/workflows/android-apk.yml` (workflow_dispatch, see `android/README.md`).

> **Deploy status: LIVE ✅** — https://s1po0.github.io/Kurd-dark-/ verified over HTTPS (200) and with headless Chromium via `scripts/live-check.mjs`: menu → New Game → campaign HUD, WebGL canvas, zero page errors. Pages run #28 (build + deploy) went green after the owner flipped **Settings → Pages → Source = GitHub Actions**. Android: APK run #18 green; signed APK + AAB in artifact `kurdcastle-apk`; `/.well-known/assetlinks.json` serves the real signing SHA256 (verified 200), so the TWA opens full-screen without a URL bar.

## Milestone Status

| Milestone | Description | Status | Commit |
|---|---|---|---|
| — | GDD + kickoff docs | ✅ done | 736396a |
| M0 | Architecture & scaffold | ✅ done | 196dd23 |
| M1 | Campaign map (3D terrain, parties, clock, camera) | ✅ done | 4d3707d |
| M1v | Visual quality pass (humanoid soldiers, detailed buildings, shader water/sky) | ✅ done | 722e1a4 |
| M2 | Battle core (units, orders, morale, rout) | ✅ done | 8798f17 |
| M3 | Settlements & economy (production, food, prosperity, market, trade) | ✅ done | c205ae6 |
| M4 | Troops & recruitment (XP/upgrades, wages, morale, wounded, prisoners) | ✅ done | 262a548 |
| M5 | Lords & diplomacy (AI lords, war/truce/peace, raids, sieges, fiefs) | ✅ done | cb4501b |
| M6 | Save/load, menus, settings, i18n ku/en + RTL, mobile polish | ✅ done | (this commit) |
| M7 | Balance & performance (respawn, town recruitment, quality caps, 180-day stability) | ✅ done | (this commit) |
| M8 | Pages deploy + PWA + Android TWA workflow | ✅ done | (this commit) |
| M9 | CC0 asset pipeline (pinned manifest, CI fetch, draco/webp, tree baker) | ✅ done | 5665f08 |
| M10 | Realistic-medieval world (PBR ground/buildings, castle details, trees+grass, Sky/IBL) | ✅ done | eb4e333 |
| M11 | Realistic humans (CC0 body/hair + morphs, plate & cloth kit, procedural poses, VAT-baked instanced armies) | ✅ done | 6d74393 |
| M11c | Character creator (3D preview, morph sliders, swatches) + save v2 with v1 migration | ✅ done | 5a59498 |
| M12 | Castle grandeur (concentric walls, great keep, 8+ towers, bailey) + clear settlement courtyards | ✅ done | 9b2a4f3 |
| M13a | Terrain splat layers + blended detail normals (r170 derivative TBN) | ✅ done | d29e637 |
| M13b | Post-processing tiers (GTAO/bloom/SMAA) + day/night sky driven by game clock | ✅ done | (this commit) |
| M14 | Performance pass (mobile default medium, adaptive pixel-ratio governor, 10Hz labels) | ✅ done | (this commit) |
| M15 | Bannerlord-style opening (story intro + tutorial battle + starting quest) | ✅ done | (this commit) |

## Design

Full design document: [`docs/GDD.md`](docs/GDD.md) — systems, formulas, unit stats, faction lore, acceptance criteria.
Changelog: [`docs/CHANGELOG.md`](docs/CHANGELOG.md).
RPG mode plan (M16): [`docs/PLAN-RPG.md`](docs/PLAN-RPG.md).
Companions plan (Bannerlord-style heroes): [`docs/PLAN-COMPANIONS.md`](docs/PLAN-COMPANIONS.md).
Asset sources & licenses: [`CREDITS.md`](CREDITS.md).
Upstream agent skills manifest: [`skills/upstream/README.md`](skills/upstream/README.md).

## Agent

Built by **Kurd Game Forge** (dedicated game-dev agent, see `skills/bannerlord-game-agent/`), with imported specialist skills `threejs-awesome-graphics`, `threejs-web-engines`, `gamedev-disciplines`.
Iron rule: every verified increment is pushed here — GitHub history is the backup.
