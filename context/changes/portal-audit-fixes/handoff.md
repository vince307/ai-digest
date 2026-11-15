# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the visual-gate step of run `2026-11-15-obsfix4-s04-s06-s05`. `VISUAL: PASS`; one real discrepancy
(`global-error.tsx` always dark) fixed in `3f30b81` and recaptured. The temporary throws used to reach the error pages
were reverted and never committed; the next agent must not look for them.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | `b30d9a8` (p1) … `4908025` (p6), `00cadae`, `d4be8d7` (impl-review fixes), `16ef3d2` (impl-review docs), `3f30b81` (visual fix), then the docs commit with this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 7: `[reviewer] (CI at ship)` 2.6, 3.8, 5.6; `[human]` 3.9, 3.10, 4.7, 5.8 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/app/global-error.tsx` | fix V1: `<head><ThemeScript /></head>`, `className={DEFAULT_THEME}` + `suppressHydrationWarning`, `useStoredTheme()` |
| `src/components/reading-desk/theme-toggle.tsx` | exported `useStoredTheme` (the toggle's mount layout effect, now shared); `ThemeToggle` calls it |
| `context/changes/portal-audit-fixes/screenshots/*.png` + `README.md` | 24 shots: `01` stale run, `02` fresh run, `03` error on `/`, `04` error on `/login`, `05` global-error on `/login`, `06` global-error signed in; dark/light × desktop/mobile |
| `context/changes/portal-audit-fixes/reviews/visual-review.md` | method, findings V1 and O1, stale-rule arithmetic, gate; ends `VISUAL: PASS — …` |
| `context/changes/portal-audit-fixes/follow-ups/review-fixes.md` | new F6 (`onRequestError` once per digest per process) with `Trigger:` |
| `context/changes/portal-audit-fixes/plan.md` | `[visual]` 1.7 and 4.6 ticked |

## 3. Verification

| command | result |
|---|---|
| capture (Playwright, port 3101, sink 3102) | 24 PNGs; every shot asserted `html.class` = theme; before the fix `05-*-light-*` gave `html.class="dark"` (red), after `3f30b81` `light` (green) |
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 81 files / 1811 tests (previous step 81 / 1811, +0; baseline 80 / 1743); includes `scripts/ui-literals.test.ts` |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `pnpm exec playwright test` | 26 passed (previous step 26, +0) |
| `git diff` after reverting the throws | only the two fix files changed; `layout.tsx`, `page.tsx`, `login/page.tsx` unchanged |
| Ports | 3100, 3101, 3102, 3103 free at the end; no background shell left |
| Meta-check of the fix | the pre-fix light capture is the break: it proves the state was `global-error.tsx` (it replaces `<html>`) and that the theme was lost; the recapture proves the fix in the client-rendered path. The server-rendered path (head script) is not reached by this throw and is code-reviewed only |

## 4. Next command

`/10x-archive portal-audit-fixes` then ship (no hosted db push: none exists).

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
