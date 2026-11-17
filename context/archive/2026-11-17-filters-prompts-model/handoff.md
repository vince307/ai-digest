# Handoff — `filters-prompts-model` (slice S-07)

The visual-gate step wrote this. `/settings` is captured in 16 states, light and dark, at 1280 and 400 px (64 shots), and the gate says `VISUAL: PASS`. Three real discrepancies were fixed on the branch with red-proven tests: `4969466` (the CRLF prompt save and the focus of the unsaved-edit question) and `5d54c68` (the disabled-preview copy). What the next agent must not get wrong: impl-review ran on `c59d6bb`, so these two fix commits came after it. Each was gated in full locally (lint through full E2E); CI at ship covers them like everything else.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model` (base `main` at `31add89`) |
| Commits | P1–P6, `c59d6bb` (impl-review fixes), `ccf9adf` (impl review), `4969466` and `5d54c68` (visual-gate fixes), then this `docs(filters-prompts-model): bramka wizualna` commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in `context/runs/2026-11-17-landing-obs-s07-s08/run-log.md` (ship step: archive, push, PR, CI, merge, deploy) |
| `change.md` status | `archived` (by `/10x-archive` in the ship step) |
| `## Progress` rows left | 5 (`grep -c '^- \[ \]' plan.md`): 2.6 `[reviewer] (CI at ship)`, and `[human]` 2.7, 3.6, 6.5, 6.6 |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/settings/actions.ts` | `savePromptAction` turns CRLF/CR into LF before `savePromptVersion` (fix 1) |
| `src/app/settings/actions.test.ts` | case "savePromptAction stores the form's CRLF line breaks as LF…" |
| `src/app/settings/version-list.tsx` | `VersionList`: the inline question focuses „Anuluj”; „Anuluj” refocuses the row's „Przywróć” (`refocus` ref, ref callback) |
| `src/app/settings/prompt-editor.tsx` | `PromptEditor`: the same for „Przywróć domyślny” (`refocusReset`) |
| `tests/e2e/settings.spec.ts` | `settings-prompt-versions` asserts the focus on both questions and that typing the saved text back clears „niezapisane zmiany” |
| `src/app/settings/copy.ts` | `previewEndText`: an `error` frame with `disabled` uses the chat's `pausedText("disabled")` sentence (fix 3) |
| `src/app/settings/nav.test.ts` | the disabled case in "preview endings reuse the chat's refusal sentences…" |
| `context/changes/filters-prompts-model/screenshots/` | 64 PNGs plus `README.md`: state, files, how reached |
| `context/changes/filters-prompts-model/reviews/visual-review.md` | method, fixed findings, verified checks, owner observations, hand check, gate, the `VISUAL:` line |
| `context/changes/filters-prompts-model/plan.md` | row 6.4 ticked |
| `context/changes/filters-prompts-model/follow-ups/review-fixes.md` | #14: a refused filters save resets the field to the stored value |

## 3. Verification

Baseline `31add89`: 117 files / 2560 tests (2558 + 2 skipped), e2e 55. The previous handoff recorded 2700 passed and e2e 60.

| Command | Result (observed in this step) |
|---|---|
| lint + format:check | green after each fix |
| typegen + tsc | green after each fix |
| Vitest | 132 files / 2701 passed (baseline +15 files, +141; +1 against the handoff's 2700). Unchanged after fix 3, which added assertions, not a case |
| build + smoke 3100 | green after each fix |
| Full Playwright | 60 passed after fixes 1–2 and again after fix 3 |
| Ports 3100–3103 | free at the end; every server and sink this step started is stopped |

One gate run had to be redone. It first ran with my SMTP sink still on 3102, so E2E failed with "webServer not able to start"; with the sink stopped, E2E passed 60. An earlier run was red across the board because a scratch backup restored the wrong `actions.ts` (a `$TMPDIR` mismatch, profile § 8). I restored the file from git and re-applied the fix before the green runs above.

Deliberate breaks, each red and then restored:
- `autoFocus` removed from the version-list „Anuluj” turned `settings-prompt-versions` red (`toBeFocused` on „Anuluj”).
- The CRLF `replace` removed from `savePromptAction` turned the new `actions.test.ts` case red.
- `copy.ts` reverted to `HEAD` turned the disabled case in `nav.test.ts` red.

Meta-check:
- The unit case feeds CRLF straight into `FormData`. That the browser really sends CRLF is proven by the E2E: `settings-prompt-versions` failed on this bug before the fix.
- The focus-return assertion (after „Anuluj”) was only seen green, not broken on its own.

## 4. Next command

`none — shipped`

## 5. Open

- [ ] `[reviewer] (CI at ship)` 2.6: `scripts/ci-local.sh --log <merge sha> image` shows `PASS: backup in the image: settings.db snapshotted when present` and `ALL PASSED`; the `ops-check` log shows `PASS: systemd units installed and verified` and `ALL PASSED`.
- [ ] `[human]` 2.7: reinstall `deploy/` and copy `deploy/home/ai-digest-pull.sh` **before the first save in `/settings`**.
- [ ] `[human]` 3.6: preview budget and refusals; after the token, one live `claude-opus-5-5` preview.
- [ ] `[human]` 6.5: DESIGN-GAP layout and copy (from `screenshots/`), the nav label, history depth 20, the bounds, the 32 000 cap. The six observations under "Observations for owner row 6.5" in `reviews/visual-review.md` are input for this row.
- [ ] `[human]` 6.6: after the reinstall, the journal, the header `prompt=data`, backup meta and the pull ack.
- Follow-ups #1–#14 are in `follow-ups/review-fixes.md`. New: #14 (`filters-form.tsx`: a refused value is not kept in the field).
- No new DESIGN-GAP. Fix 3 brings the code in line with S9 as written.

## 6. Autonomous decisions

1. **Capture tool: Playwright only, no Claude-in-Chrome look.**
   - Rejected: a Chrome pass first.
   - Why:
     - the committed files must be PNGs and a desktop Chrome window cannot reach 400 px (the same reasons as the accepted landing gate);
     - the 16 states needed six server restarts over different engine roots plus a login;
     - Playwright also covered the keyboard and focus checks.
   - What would change it: an owner request for a live Chrome check of a specific state, or a state that headless Chromium renders differently.
2. **Two states use a scratchpad file the product does not write by itself:** the wrapper's `data/run-active` marker, and a `settings.db` with `user_version` 99. Both live only in throwaway roots, never in `data/`, and are the only way to reach "run active" and "too_new" without a scheduled run or a newer image. What would change it: a test hook in the product, which nobody wants.
3. **Fixed three findings in place, not as follow-ups.**
   - Why each was fixed: the CRLF save corrupts every saved prompt and breaks `unchanged`; the lost focus breaks the keyboard path the gate checks; the disabled copy contradicts DESIGN-GAP S9.
   - Each fix is small, red-proven and fully gated.
   - Left to the owner as a follow-up: the filters form reset (#14), which is a UX choice (keep the refused value or not).
   - What would change it: an owner decision in row 6.5.
4. **The CRLF fix sits at the form boundary (`savePromptAction`), not in `savePromptVersion`.**
   - Why: CRLF comes from HTML form encoding, and the CLI path reads files as-is.
   - What would change it: a CLI prompt-set command that reads CRLF files; normalise in `src/core/settings/operations.ts` then.
5. **Focus return is done with ref callbacks, not `useEffect` plus state.** The `react-hooks/set-state-in-effect` lint rule refused the effect version.
6. **Archive with open rows (ship step).** `/10x-archive` warns on 5 pending rows: 2.6 `[reviewer] (CI at ship)` is ticked after archive from the CI logs (step prompt), and the `[human]` rows 2.7, 3.6, 6.5, 6.6 are a post-run checklist for the owner, not a blocker. Chosen: Continue archiving. What would change it: an automated row failing in CI.
7. No lessons file exists, so none was applied. Builds, Vitest, Playwright and git writes ran with the sandbox disabled (profile § 8). No `AskUserQuestion`.
