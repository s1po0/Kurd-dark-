# KurdCastle: Banners of Zagros 🏰⚔️

A **Mount & Blade: Bannerlord-style** medieval strategy/action game for the browser — set in the Zagros mountains, inspired by the real Kurdish dynasties of the 11th century (Shaddadids, Marwanids, Hasanwayhids, Annazids, Ayyubids).

**Stack:** TypeScript + Three.js (WebGL) · mobile-first · deterministic simulation · zero external assets (all procedural)

## Play / Run

```bash
npm install
npm run dev        # local dev server
npm run build      # production build → dist/
npm run smoke      # headless simulation test (no browser needed)
```

Deploy: GitHub Pages via `.github/workflows/pages.yml` (auto on push to main) → https://s1po0.github.io/Kurd-dark-/ · Android APK via `.github/workflows/android-apk.yml` (workflow_dispatch, see `android/README.md`).

## Controls

**Campaign:** tap map = move · tap party/settlement = info · drag = pan · wheel/pinch = zoom · Space = pause · 1/2/4 = speed · ☰ = menu (save/load/settings) · settlement panel → ⚖ Trade / recruit · party panel → upgrades / prisoners · lord encounter → 🗣 Parley
**Battle:** WASD/arrows or touch stick = move lord · LMB/Hit = attack · RMB/Block = block · 1/2/3 = group · Q charge · E hold · R advance · F follow · T retreat · G formation · Space pause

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

## Design

Full design document: [`docs/GDD.md`](docs/GDD.md) — systems, formulas, unit stats, faction lore, acceptance criteria.
Changelog: [`docs/CHANGELOG.md`](docs/CHANGELOG.md).
Upstream agent skills manifest: [`skills/upstream/README.md`](skills/upstream/README.md).

## Agent

Built by **Kurd Game Forge** (dedicated game-dev agent, see `skills/bannerlord-game-agent/`), with imported specialist skills `threejs-awesome-graphics`, `threejs-web-engines`, `gamedev-disciplines`.
Iron rule: every verified increment is pushed here — GitHub history is the backup.
