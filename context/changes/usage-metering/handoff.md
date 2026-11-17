# Handoff — `usage-metering` (slice fix:usage-metering)

The ship step (archive + ship) updated §1, §4 and §6 last, before the push; the visual gate step wrote the rest. Row 6.4 `[visual]` is captured and verified, and the result is `VISUAL: PASS`. The gate found one discrepancy, the Polish plural forms on the dashboard card, and it is fixed in `5f5f829`. The next agent must not get this wrong: rows 6.5–6.7 are `[human]` and stay open through archive and ship. Row 5.6 is checked at ship (CI logs).

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | <ul><li>phases 1–6: `3004c90`, `39cebf4`, `eb9d9e2`, `3d85a4c`, `fd4c396`, `22cc4ad`</li><li>review fix: `d83e31c`</li><li>visual-gate fix: `5f5f829`</li><li>docs and handoff commits, including this step's `docs(usage-metering): bramka wizualna`</li></ul> |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-17-landing-obs-s07-s08/run-log.md |
| `change.md` status | `archived` (folder `context/archive/2026-11-17-usage-metering/`) |
| `## Progress` rows remaining | 4 (`grep -c '^- \[ \]' plan.md`): 5.6 (CI at ship) and 6.5–6.7 `[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/lib/usage-format.ts` | new `plPlural` and `countCalls`: the Polish count forms (1 / 2–4 except 12–14 / the rest) |
| `src/lib/usage-format.test.ts` | case for `countCalls`/`plPlural`, covering 0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 104 and 112 |
| `src/app/dashboard/usage-card.tsx` | `figureDetail` uses `countCalls`; the last-run detail uses `plPlural` for „nieudane/nieudanych” |
| `src/app/dashboard/usage-card.test.ts` | new plural case; the existing assertion now expects „2 wywołania, 1 nieudane” |
| `context/changes/usage-metering/reviews/visual-review.md` | the review: method, the fix, the verified points, the hand check, owner observations, the gate and the `VISUAL:` line |
| `context/changes/usage-metering/screenshots/` | 44 PNGs (11 states × light/dark × 1280/400) plus `README.md` (state, files, how reached) |
| `context/changes/usage-metering/plan.md` | row 6.4 ticked `— visual gate (44 shots, plural fix 5f5f829)` |
| `context/changes/usage-metering/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| Capture | Playwright, 44 shots on visual port 3101 (sink on 3102). Every shot asserted the theme class and `scrollWidth` ≤ the viewport, and none failed. |
| Hand check | Day pool 301 400 = (300 000 + 200) + (1 000 + 200) + the unmeasured error call (0). The SQL sum over the scratch `usage.db` gave the same; USD 0,01 + 0,01 = „~0,02”. The last run gave 25 000 tokens and „~0,05 USD” (0,0451). Arithmetic in the review. |
| Plural fix test-first | the new `usage-card.test.ts` case failed before the fix (2 failed: „1 wywołanie, 1 nieudanych” and „2 wywołań”) and passed after it |
| lint + format:check | OK |
| typegen + tsc | OK |
| unit (sandbox off) | 149 files / 2854 tests (handoff baseline 2852, +2) |
| build / smoke 3100 | OK / OK (`portal-local: ok`) |
| full E2E | 66 passed (baseline 66, +0) |
| Ports | 3100–3103 free before and after; every server and sink this step started is stopped |
| Hooks | no findings |

## 4. Next command

`none — shipped`

## 5. Open

- **Row 5.6 `[reviewer]`**, checked at ship: `scripts/ci-local.sh --log <sha> image` and `ops-check`.
- **`[human]` rows:**
  - 6.5: tune the pool values and the DESIGN-GAP 17/18 copy. The observations in `reviews/visual-review.md` § Observations feed this row:
    - the „Dziś” tile wraps after the slash at 1280;
    - the pool fields are not grouped;
    - a refused save shows the stored value again (like S-07 follow-up #14);
    - an unknown day reads „—, — (…)”.
  - 6.6: reinstall `deploy/` and copy the Pi script in one sitting.
  - 6.7: decide whether the digest mail gets a cost line.
- **Recorded, not fixed (journal only):** on a too-new `usage.db` the pane's write path logs `portal: usage_db=error | Error` with no code, while readiness names `DB_TOO_NEW`. The line is written by `bindUsage`/`portalLog` in `src/core/usage/record.ts` or by the pool read in the guards.
- **Follow-ups** in `follow-ups/review-fixes.md`, unchanged in this step: #1–#5, #6 (`weekSummaryCost` partial sum), #7 (`migrate` re-read).
- **Recorded earlier and still open:**
  - `usageReport` has no production caller;
  - `readUsageStatus` reads `readRunStatus` twice;
  - `src/core/db/usage.ts` keeps two handles;
  - `readPoolSizes` falls back per key.

## 6. Autonomous decisions

1. **Playwright instead of Claude-in-Chrome.**
   - Why: the accepted precedent (filters-prompts-model and portal-landing-page gates). The Chrome screenshot tool returns images, not files to commit; a desktop Chrome window does not reach 400 px; and each scratch root needs its own login.
   - Rejected: a Chrome live look as well, because it would add nothing the 44 shots and the computed checks do not show.
   - Would change: a Chrome tool that saves files and can go to 400 px.
2. **Theme switched in place** (`localStorage` plus the `html` class swap the head script does) instead of a reload.
   - Why: transient states (the saved and refused messages, which disappear on reload) can then be shot in both themes from one action.
   - Rejected: repeating the action per theme, which would change the data (for example a second save).
   - Would change: a theme that depends on anything other than the class (it does not today: `theme.ts` `THEME_SCRIPT`).
3. **Some data written into scratch roots directly** (the „data” and „unavailable” states):
   - the nightly `summarise` usage rows and one summary cost, through the engine's own `recordCall` and summary store;
   - a `usage.db` with `user_version` 99.

   Why: no product path produces them without real Claude or a newer image. The S-07 gate did the same for `run-active` and a too-new `settings.db`. Only in throwaway scratchpad roots, never `data/`.
   Would change: an E2E fake for the engine's `summarise`.
4. **Plural fix in a shared pure helper** (`src/lib/usage-format.ts`), not inline in the card.
   - Why: client-safe and testable in Vitest, next to the other usage formatting. `countMaterials` in `src/core/status/item-query.ts` is engine-side and has a fixed word.
   - Rejected: unifying with `countMaterials`, which would be a refactor outside this slice.
   - Would change: a third plural site, which would justify one shared helper for both.
5. **The observations went to row 6.5, not into fixes.**
   - Why: they are design choices with no kit wording or layout to compare against (DESIGN-GAP 18), not defects. Nothing overflows, every text is legible and the copy is correct Polish.
   - Would change: the owner asking for any of them.
6. **Archived with rows 5.6 and 6.5–6.7 open** (ship step). Why: 5.6 is ticked at ship from the CI logs of the PR head; 6.5–6.7 are `[human]` and form the owner's post-run checklist (they need a week of metered data, a server reinstall plus the Pi, and an owner decision), so they are not a blocker. Rejected: „Resume implementation”, nothing left to implement. Would change: an automated row still open.
