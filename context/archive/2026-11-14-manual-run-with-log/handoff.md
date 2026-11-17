# Handoff — `manual-run-with-log` (slice S-08)

Written by the visual gate (run 2026-11-17-landing-obs-s07-s08). The result is `VISUAL: PASS` for the dashboard's
„Ręczny przebieg” section: 21 states, both themes, 1280 and 400 px, 84 shots. One discrepancy was fixed in `8ccd948`:
during a scheduled run the section now says why its buttons are off.

The next agent must not lose the `[human]` row 5.10 or follow-ups 5–6. Whenever `manual/` exists while
`ai-digest-manual.path` is disabled, the manual buttons are live but nothing serves them.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f`; `main` `e30c22d` was merged in as `5f16481` |
| Commits | phases `0f3ff80`, `e303d23`, `5889aec`, `acde934`, `e62ecec`; review fix `dfda698`; review docs `c33de0f`; visual fix `8ccd948` (`fix(manual-run-with-log): sekcja mówi, czemu przyciski są wyłączone podczas przebiegu z harmonogramu`); this docs commit `docs(manual-run-with-log): bramka wizualna` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in `context/runs/2026-11-17-landing-obs-s07-s08/run-log.md` |
| `change.md` status | `archived` (ship step, 2026-11-17) |
| `## Progress` rows remaining | 8 (`grep -c '^- \[ \]' plan.md`): 2.7 and 5.5 `[reviewer] (CI at ship)`; 2.8, 2.9, 5.6, 5.7, 5.9 and 5.10 `[human]`. Row 4.10 `[visual]` is ticked. |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/dashboard/manual-copy.ts` | new pure `scheduledNote(status)`: „Trwa przebieg z harmonogramu.” (`REQUEST_REFUSAL_COPY.scheduled`) when installed and a scheduled run is fresh, else null |
| `src/app/dashboard/manual-copy.test.ts` | `describe("scheduledNote")`, 2 cases (red before the fix) |
| `src/app/dashboard/manual-run.tsx` | renders the note as a muted line under the helper, unless the portal refusal already shows the same words |
| `tests/e2e/manual-run.spec.ts` | the scheduled-run case also asserts the note |
| `context/changes/manual-run-with-log/reviews/visual-review.md` | the review: method, fix, verified checks, observations, hand checks, gate; ends `VISUAL: PASS — …` |
| `context/changes/manual-run-with-log/screenshots/*.png` + `README.md` | 84 shots (21 states × light/dark × desktop/mobile) and the index (state, status line, how reached) |
| `context/changes/manual-run-with-log/plan.md` | Progress 4.10 ticked with `8ccd948` |
| `context/changes/manual-run-with-log/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| Live look in Claude-in-Chrome (preselected browser, own tab, closed) on `scripts/portal-local.sh serve 3101` | Login via the sink link. Then: click → „Czeka na serwer”; `pickupRunning` → „W toku”, log open with the start line, buttons disabled; `settleRun(done)` → „Zakończono · 17 lis, 22:33” with no reload. The `role="status"` node stayed the same element across both transitions. |
| Playwright capture (scratchpad script, repo Chromium) | 84 of 84 status lines as expected, theme class right, `scrollWidth` ≤ viewport, buttons 44 px, the log `<pre>` 256 px with scroll, no `SMTP_PASS` value in the HTML; contrast ≥ 5.78 (table in the review) |
| `pnpm lint && pnpm format:check` | OK (after `prettier --write` of the new test) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | OK |
| Vitest full (sandbox off) | 158 files, 3039 passed (impl review 3037, +2) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; port free |
| `pnpm exec playwright test` (full) | 74 passed (impl review 74, +0; one assertion added); 3102 and 3103 free after |
| Red first | `manual-copy.test.ts`: 2 failed before `scheduledNote` existed |
| Deliberate break | I removed the note render line in `manual-run.tsx`, then ran `playwright test tests/e2e/manual-run.spec.ts` (its project chain). Only „a fresh scheduled run disables both buttons and names itself” went red (1 failed, 53 passed). Restored, and rebuilt before the re-capture. Meta-check: the assertion is on the rendered text, so it proves the leaf shows it, not just the pure function. |
| Hand check | `ended=1794951201` → `TZ=Europe/Warsaw date -r` gives 22:33:21 CET = „22:33” ✓. Log in shot 19: (8058 − 32) / 20.02 ≈ 401 lines = 1 + 398 + truncation + end ✓ |
| Servers | 3101 (portal) and 3102 (sink) stopped at the end; 3100–3103 free |

## 4. Next command

none — shipped

## 5. Open

- `[reviewer] (CI at ship)` rows:
  - 2.7: the ops-check log has `PASS: manual intake:` lines; the image log has
    `PASS: portal manual requests writable, state read-only`.
  - 5.5: the gate log has `Test Files .*passed` and `✓ Compiled successfully`.
- `[human]` checklist:
  - 2.8: reinstall `deploy/`, check the owners, enable `ai-digest-manual.path`.
  - 2.9: `systemctl show --timestamp=unix` prints `@<epoch>`, and the `TriggerLimit*` keys are accepted.
  - 5.6: one live fetch and one live build.
  - 5.7: a refusal against a running timer.
  - 5.9: `/10x-test-plan --refresh`.
  - 5.10: restart the portal and enable the path unit in one sitting; click at most 5 times a minute.
- WARNING F1: a request nobody serves blocks the section until root acts (follow-up 5). Code: `src/core/manual/request.ts`
  `requestManualRun`, `src/app/dashboard/manual-copy.ts` `actionsDisabled`, `deploy/systemd/ai-digest-run.sh`
  `mode_portal`.
- WARNING F2: a silent `trigger-limit-hit` (follow-up 6). Code: `deploy/systemd/ai-digest-manual.path`
  `TriggerLimitBurst`.
- Visual observations, not fixed (see `reviews/visual-review.md`):
  - „Stan nieznany” leaves the buttons enabled. This is by design (`actionsDisabled`), and the wrapper's lock still
    refuses a parallel run.
  - The `busy` warning renders above the status line.
- The new note reuses the accepted DESIGN-GAP 6 copy, so it adds no new DESIGN-GAP.
- Follow-ups 1–9 are in `follow-ups/review-fixes.md`, each with a `Trigger:` line.

## 6. Autonomous decisions

0. **Ship step: archived with 8 open Progress rows.** 2.7 and 5.5 are `[reviewer] (CI at ship)` and are ticked from the
   CI logs after the push; 2.8, 2.9, 5.6, 5.7, 5.9 and 5.10 are `[human]` rows, a post-run checklist for the owner, not a
   blocker. No SHA repointing: the branch is merged with `--merge`, so every Progress sha stays in `main` history.
   Trigger restated: after the deploy the orchestrator reinstalls `deploy/` and enables `ai-digest-manual.path` in the
   same sitting as the portal restart (owner's decision 2026-11-17, option 1; row 5.10, follow-ups 5–6).
   - Would change: a reviewer row the CI log disproves (then BLOCKED).


1. **Capture tool: Claude-in-Chrome for a live look, Playwright for the committed PNGs.**
   - Rejected: Chrome-only capture.
   - Why: the Chrome screenshot tool returns images, not files, and a desktop Chrome window does not reach 400 px.
     Accepted earlier gates did the same.
   - Would change: a Chrome tool that saves files at 400 px.
2. **Fixed the scheduled-run gap instead of only recording it.**
   - Rejected: a follow-up only.
   - Why: disabled buttons with no reason inside the section are a real usability defect at 400 px. The fix reuses
     copy the owner already accepted (DESIGN-GAP 6), so it invents no wording, and it costs one pure function plus one
     line.
   - Rejected alternative: repeating `scheduledLine` („Trwa: Dzienny od …”). It would duplicate the runs card's text and
     break the spec's single-match `getByText(/^Trwa: Dzienny od /)`.
   - Would change: the owner wanting a different sentence. Changing the constant in `manual-copy.ts` is enough.
3. **States beyond row 4.10 captured too**: `schedule-unknown`, `cooldown`, `stale`, `timeout`, portal `busy`, the stale
   running state and focus.
   - Why: the step prompt asked for every refusal reason and the stale state.
   - Would change: none.
4. **Two states needed a spool file the product never writes by itself:** an old request name (not picked up, stale
   running) and a renamed spool directory (not installed). Each touched only the scratchpad spool, the same way
   `manual-run.spec.ts` reaches it. No database write.
   - Would change: a product path to reach them (none exists).
5. **Ended the review with `VISUAL: PASS`** (the step prompt's PASS|FAIL form), not the skill's GAPS form.
   - Why: nothing is missing, and the one discrepancy is fixed.
   - Would change: an unfixed discrepancy.
