# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the ship step of run `2026-11-15-obsfix4-s04-s06-s05`, before the push: the change is archived and this is
its final pre-merge state. PR, CI, merge, deploy and verify are recorded in
`context/runs/2026-11-15-obsfix4-s04-s06-s05/run-log.md`, never here (after the merge the handoff is on `main`).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | `b30d9a8` (p1) … `4908025` (p6), impl-review fixes `d4be8d7`, visual fix `3f30b81`, docs, then this handoff and `chore(archive): close portal-audit-fixes` |
| Pushed / PR / CI / merged / deployed | PR/CI/merge/deploy recorded in `context/runs/2026-11-15-obsfix4-s04-s06-s05/run-log.md` |
| `change.md` status | `archived` (folder `context/archive/2026-11-15-portal-audit-fixes/`) |
| `## Progress` rows remaining | 7 at archive: `[reviewer] (CI at ship)` 2.6, 3.8, 5.6 (ticked by the ship step from the CI log, `docs(portal-audit-fixes): dowody z CI`); `[human]` 3.9, 3.10, 4.7, 5.8 |
| Working tree | clean after the archive commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/archive/2026-11-15-portal-audit-fixes/` | the archived change folder (moved by `/10x-archive`) |
| `context/archive/2026-11-15-portal-audit-fixes/handoff.md` | this final pre-merge handoff |

## 3. Verification

| command | result |
|---|---|
| `/10x-archive` warnings | 7 pending Progress rows (0 automated, 7 manual), 14 done rows without a sha suffix (reviewer/visual rows); review coverage 1–6 complete; every phase sha an ancestor of `HEAD` |
| local gate | not re-run in this step: the previous steps' gate (vitest 81 / 1811, baseline 80 / 1743, +1 file / +68; e2e 26, baseline 25, +1) stands; `ci-local` on the pushed head is the ship gate |

## 4. Next command

`none — shipped`

## 5. Open

**Ship**: `[reviewer] (CI at ship)` 2.6 (`image` job log: readiness PASS line, `ALL PASSED`), 3.8 (`ops-check`: units
verified, second run no changes, `ALL PASSED`), 5.6 (summary `ops-check success`) on the PR head sha.

**Human checklist**: 3.9 confirm "newest sha deployed here" instead of the head of `main`; 3.10 reinstall after the
verified deploy, `/opt/ai-digest/deploy-history` holds `PREV_TAG` then the prod sha, next check `deploy=current`; 4.7
`record=ok` lines and a recorded lock-busy run; 5.8 first Deploy after the merge: `portal` job green, `prod-deploy.sh
wait` verifies, `ad-ops runs` shows the per-mode tails.

**Follow-ups** (`follow-ups/review-fixes.md`): F3 `record_run` fixed container name; F4 `cmd_runs` `docker:` head; F6
`onRequestError` (`src/instrumentation.ts`, `src/core/portal/request-error.ts` `logRequestError`) logs once per digest
per process. Recorded only: F5.

**DESIGN-GAP**: none added (8 and 9 already in `change.md`).

**Carried risks**: as before (Deploy run red when the portal restarts unhealthy; server needs the installer re-run);
`prettier --check tests/e2e` pre-existing warnings outside `format:check`.

## 6. Autonomous decisions

- **Playwright fallback instead of Claude-in-Chrome.** Chrome's screenshot returns the image only to the agent; the gate
  must commit PNG files. Would change: a Chrome tool that saves screenshots to disk.
- **Login sink on 3102** (the E2E port, free at the time) with the portal on the visual port 3101, mirroring
  `playwright.config.ts` (`sink = port + 1`). Would change: an E2E run sharing the machine at the same time.
- **One temporary build with env-gated throws** (`VISUAL_THROW`), the layout throw in a Suspense child after
  `await connection()` so it happens at request time under Cache Components. Rejected: a build per state (slower, same
  result). Would change: Next inlining server env at build time (then one build per state).
- **V1 fixed in this step** (theme rule of `AGENTS.md`: the stored theme applies before paint on every page). Shared the
  toggle's effect as `useStoredTheme` instead of copying it. Would change: owner wanting global-error fixed dark.
- **Extra state `06` (global-error signed in)** captured beyond the plan's three, to show the fix on a protected route.
- **F6 recorded, not fixed**: Next framework behaviour, the error stays visible once per process. Would change: an alert
  that needs repeat counts.
- **Archive with 7 open manual rows** (ship step). Chosen: `Continue archiving (Recommended)` — the split is
  0 automated / 7 manual; the three `(CI at ship)` rows are ticked from the CI log after the push, the four `[human]`
  rows are the maintainer's post-run checklist (they need the server reinstall and a live Deploy). Would change: an
  automated row still open.
