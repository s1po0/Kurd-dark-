# GitHub Push/Backup Workflow — Kurd-dark-

All game work lives in `s1po0/Kurd-dark-` (branch `main`). GitHub history **is** the backup: if the local workspace breaks, everything can be re-cloned and continued.

## Repository Layout

```
README.md            # project overview, how to run/play, milestone status table
.gitignore           # stack-appropriate ignores
docs/GDD.md          # game design document (source of truth)
docs/CHANGELOG.md    # one line per milestone/fix, newest on top
src/                 # game code (layout per design-bannerlord.md)
data/                # game data files
```

## Push Rules

1. **Push after every green increment** — a completed milestone, feature, or fix that passes verification. Use `push_files` (GitHub plugin) with all changed files in ONE commit per increment.
2. **Commit message format**:
   - Milestones: `M<n>: <short summary>` — e.g. `M2: battle core with unit commands and morale`
   - Docs: `docs: <summary>`
   - Fixes: `fix: <summary>`
   - Features between milestones: `feat: <summary>`
3. **Update `docs/CHANGELOG.md` and the README status table in the same commit** as the increment they describe.
4. **Never force-push, never delete files** unless the user explicitly asks. History must stay linear and recoverable.
5. **Never commit secrets** (tokens, passwords). `.gitignore` must cover `node_modules/`, build output, `.env`.
6. Before pushing, confirm the increment builds and smoke-tests pass; if verification is impossible, say so in the commit message (`M3: settlements (unverified: no headless runner available)`).

## Commit Size Discipline

- Prefer one logical increment per commit (a milestone may be split into 2–4 commits if large: e.g. `M2a: battle sim`, `M2b: battle UI`).
- Binary assets (icons, sounds): keep small; generate procedurally where possible.

## Recovery Procedure (workspace lost / new session)

1. `get_repository_tree` on `s1po0/Kurd-dark-` (recursive) to see current state.
2. Read `README.md` status table + `docs/CHANGELOG.md` top entries to find the last completed milestone.
3. `get_file_contents` for the files needed to continue; rebuild local workspace under `/workspace/projects/kurd-dark/`.
4. Continue from the next milestone; push as normal.

## Status Table Format (in README.md)

```markdown
| Milestone | Description | Status | Commit |
|---|---|---|---|
| M0 | Architecture & scaffold | ✅ done | abc1234 |
| M1 | Campaign map | 🚧 in progress | — |
| M2 | Battle core | ⬜ planned | — |
```

Keep this table truthful — it is the first thing read after any interruption.

## Verification Before Push (per stack)

- **Web/TypeScript**: `npm run build` (or `tsc --noEmit`) + headless smoke test (`node scripts/smoke.mjs` — boots the sim, runs N game-days, runs one auto-battle, checks no exceptions). Keep `scripts/smoke.mjs` in the repo from M0 onward.
- **Unity C#**: EditMode tests compile check; note in commit if Unity Editor verification was not possible.

## Release / Deployment

- When the vertical slice is playable: add GitHub Pages deploy workflow (`.github/workflows/pages.yml`) building the web app to `dist/` — deploy is itself a pushed increment (`M8: pages deployment`).
- Tag stable points with annotated notes in CHANGELOG (e.g. `v0.1 — vertical slice playable`).
