# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the visual-gate step of run `2026-11-29-audit-fixes`, finalised by the archive + ship step: archived as `a796d86` (`context/archive/2026-11-29-audit-m3-fixes/`); non-roadmap change, so no roadmap row and no Backlog Handoff edit. `deploy/` changed, so the ship reinstalls `deploy/` after the deploy (`scripts/prod-reinstall-local.sh`); no migration, no hosted db push. Do not tick the `[human]` rows or the CI-at-ship and post-ship `[reviewer]` rows before the evidence they name exists.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes` (cut from `main` at `a6743ad`) |
| Commits | p1 `10dd205`, p2 `a886c0f`, p3 `ec885a7`, p4 `bf7cdcb`, p5 `c63f7fc`, p6 `52628f2`, review fixes `8283674`, docs commits, `docs(audit-m3-fixes): bramka wizualna`, archive `a796d86` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-29-audit-fixes/run-log.md |
| `change.md` status | `archived` (2026-11-29T21:48:33Z) |
| Progress rows remaining | 12 (`grep -c '^- \[ \]' plan.md`): 1.6, 3.5, 4.6, 6.8, 6.9 [reviewer] (CI at ship); 3.6, 4.7, 5.9, 6.11 [reviewer] post-ship; 1.7, 1.8, 6.12 [human]. 5.8 [visual] ticked by this step |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/audit-m3-fixes/screenshots/*.png` | 21 frames: `none-`, `fresh-`, `stale-`, `busy-`, `unavailable-` × `1280-{dark,light}`, `400-{dark,light}`, plus `fresh-400-dark-top` |
| `context/changes/audit-m3-fixes/screenshots/README.md` | method, scratch root, how each state was reached (table state · 1280 · 400 · how) |
| `context/changes/audit-m3-fixes/reviews/visual-review.md` | the review: DOM attributes per state, hand-checked numbers, comparison, observations, `VISUAL: PASS` line |
| `context/changes/audit-m3-fixes/plan.md` | row 5.8 ticked |

## 3. Verification

- Build: `pnpm build` at `893f7a4` OK; served by `scripts/portal-local.sh serve 3101` with the E2E env of `playwright.config.ts` (chat fake, SMTP sink 3103), engine root `…/scratchpad/vgam3/root` seeded by `tests/e2e/support/engine-seed.ts` (never `data/`).
- Capture: Claude-in-Chrome, own tab; same-origin iframe at 1280 / 400; theme via `localStorage` `ai-digest-theme`. On every load the tile wrappers read as expected: none `unknown:none`; fresh `fresh:ok` ×2; stale `five_hour:stale:ok` + `seven_day:fresh:ok`; busy `unknown:busy` ×2 „Silnik pracuje”; unavailable `unknown:unavailable` ×2 „Niedostępne”. `scrollWidth` = frame width on every frame.
- Hand-check: stored `five_hour` 0.42, reset 22:14:48Z, observed 21:14:48.912Z → 42 %, „reset 23:14” (UTC+1); age at 21:45:23.37Z = 1 834 458 ms > 1 800 000 → stale, „30 min”; `seven_day` 0.17, reset 2026-12-02 21:14:48Z → 17 %, „śr 22:14”, still fresh (6 h bound). All match.
- Journal: `portal: plan_db=busy | SQLITE_BUSY` once across seven loads with the lock held; `portal: plan_db=unavailable | SQLITE_NOTADB` once; after releasing the lock the next load read `fresh:ok` (busy is not cached).
- Lint, typecheck, Vitest, smoke and E2E not re-run: this step changed no code (docs and screenshots only); the last observed gate is in `reviews/impl-review.md` (inherited, unverified here).
- Cleanup: tab closed; 3101 and 3103 servers stopped; lock holder stopped (its transaction wrote nothing and rolled back); 3100, 3101, 3102, 3103 free at the end.

## 4. Next command

`none — shipped`

## 5. Open

- `[reviewer] (CI at ship)` rows. Expected lines:
  - **1.6, 3.5, 6.9:** `ops-check` shows `^ALL PASSED$`, `^PASS: systemd units installed and verified$` and `^PASS: timers not enabled by the installer$`.
  - **4.6:** `gate` shows `Test Files  243 passed (243)`, with 4838 tests in all (ci-local may show some as skipped).
  - **6.8:** `e2e` shows `137 passed`. Only issue #143 is accepted as a retry-only pass.
- `[reviewer]` post-ship rows 3.6, 4.7, 5.9, 6.11 (`ssh ad-ops status` / `ssh ad-ops runs` reads named in the plan).
- `[human]` 1.7 (threshold 1 for `door_failed=`), 1.8 (SMTP classification), 6.12 (the five `FRIDAY_SENTENCE` proposals, DESIGN-GAP).
- F5 follow-up: one `AUTH_ERRORS` set (`follow-ups/review-fixes.md`).
- `plan_events` counts only events that reached `onPlan`. Informational (F6).
- Seen in the gate, out of scope (plan out-of-scope table, `2026-11-28-plan-usage-meter` #11): the „Dziś” tile of `src/app/dashboard/usage-card.tsx` `UsageCard` breaks „1 200 / 1 000 000” over two lines at 1280.
- The busy/unavailable tile copy reuses `PLACEHOLDER` of `usage-card.tsx`; it remains under DESIGN-GAP 18 (owner acceptance tracked by plan-usage-meter, not this change).

## 6. Autonomous decisions

- **Busy reached with an exclusive-locking-mode transaction, not a plain write lock.** In WAL mode `BEGIN IMMEDIATE` never blocks a reader, and the first try at an exclusive lock failed (`database is locked`) while the portal held its handles. Chosen: stop the portal, take `PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE` in a Python `sqlite3` holder (no write), restart the portal. Rejected: corrupting the WAL or editing rows by hand (writes to the DB). Would change if the store gains a busy path a WAL writer can trigger; then hold a real write.
- **Stale reached by waiting 30 minutes, not by back-dating the row.** The profile says states come through the product, never by writing to the DB. The fake chat's 5 h reset (+1 h) left a 30-minute stale window, captured at 21:45:23Z. Would change if a clock seam existed for the portal.
- **Unavailable by replacing `plan.db` with a non-SQLite file and restarting the portal** (as the newsletter gate did), the original files kept aside in the scratch root. Rejected: `chmod 000` (the running process keeps its cached handle). Would change if the reader dropped its handle on a changed inode.
- **Compared against the accepted `2026-11-28-plan-usage-meter` frames** besides the `2026-11-22-signal-portal` card pattern, as the step prompt asks; the board has no usage card (DESIGN-GAP 18).
- **No gate re-run**: no code changed in this step. Would change if a discrepancy had needed a fix.
- **Archived although 12 Progress rows are open** (archive step). Chosen: archive. Rejected: resume implementation. Why: every open row is a `[reviewer]` CI-at-ship row (ticked by this step from the ci-local logs), a post-ship `[reviewer]` read, or a `[human]` owner row; none is code work, and open `[human]` rows are a post-run checklist (step prompt). SHA-repoint offer declined (step prompt). Would change: an open automated row needing code.
