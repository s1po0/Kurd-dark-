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

Deploy: GitHub Pages (M8). Android: TWA wrapper (M8).

## Milestone Status

| Milestone | Description | Status | Commit |
|---|---|---|---|
| — | GDD + kickoff docs | ✅ done | 736396a |
| M0 | Architecture & scaffold | ✅ done | 196dd23 |
| M1 | Campaign map (3D terrain, parties, clock, camera) | ✅ done | (this commit) |
| M2 | Battle core (units, orders, morale, rout) | ⬜ planned | — |
| M3 | Settlements & economy | ⬜ planned | — |
| M4 | Troops & recruitment | ⬜ planned | — |
| M5 | Lords & diplomacy | ⬜ planned | — |
| M6 | Save/load, UI, i18n (ku/en) | ⬜ planned | — |
| M7 | Balance & performance | ⬜ planned | — |
| M8 | Pages deploy + Android | ⬜ planned | — |

## Design

Full design document: [`docs/GDD.md`](docs/GDD.md) — systems, formulas, unit stats, faction lore, acceptance criteria.
Changelog: [`docs/CHANGELOG.md`](docs/CHANGELOG.md).

## Agent

Built by **Kurd Game Forge** (dedicated game-dev agent, see `skills/bannerlord-game-agent/`).
Iron rule: every verified increment is pushed here — GitHub history is the backup.
