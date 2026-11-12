# Handoff — `audit-fixes-batch` (slice fix)

Written by the `/10x-impl-review audit-fixes-batch` step of run `2026-11-11-audit-fixes-s09`. The review is done:
`reviews/impl-review.md` says `MERGE: CLEAR`, one WARNING was fixed in `258892f`, and `change.md` status is
`impl_reviewed`.

The next agent must not break this: the wrapper, unit and `ad-ops-root` changes reach the server only on the
maintainer's reinstall. That reinstall comes after the deploy (`deploy/README.md` § 15) and never on Friday
05:00–09:15. The `[reviewer] (CI at ship)` rows belong to the ship step.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-batch`, cut from `main` at `0eca3c0` |
| Commits | docs + p1 (`864da68`) … p6 (`7678ad3`), the phase handoffs, then `258892f` (`fix(audit-fixes-batch): mail alarmu zachowuje wszystkie linie run: z uciętej głowy (do 50)`), then this `docs(audit-fixes-batch): impl-review` commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-11-audit-fixes-s09/run-log.md |
| `change.md` status | `archived` (ship step, `/10x-archive audit-fixes-batch`) |
| `## Progress` rows remaining | 8 (`grep -c '^- \[ \]' plan.md`): 4 `[reviewer] (CI at ship)` (3.7, 4.7, 5.7, 6.8) and 4 `[human]` (6.9–6.12) |
| Working tree | clean after this commit |
| Roadmap | not touched: non-roadmap change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-fixes-batch/reviews/impl-review.md` | full-plan review (phases 1–6): suites, live-schedule safety (a)–(e), findings F1–F8, reviewer rows; ends `MERGE: CLEAR — …` |
| `src/core/run-notify-failure.ts` (`HEAD_LINES`, `runNotifyFailure`) | F1 fix: keeps up to 50 `run: ` lines from anywhere in the dropped head, not only 3 leading ones |
| `src/core/run-notify-failure.test.ts` | new case `a long journal keeps every run: line of the dropped head, also between engine lines` |
| `AGENTS.md` (`notify-failure` entry) | "plus up to 50 `run: ` lines of the dropped head" |
| `context/changes/audit-fixes-batch/plan.md` | rows 1.6, 2.6, 3.8, 4.8, 5.8 ticked (`258892f (impl-review)`) |
| `context/changes/audit-fixes-batch/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-batch` |
| `pnpm lint` / `tsc --noEmit` / `pnpm build` | exit 0 / 0 / 0 (before and after the fix) |
| `vitest run --passWithNoTests` (sandbox off) | 46 files / 1029 tests. Baseline 45 / 959: +1 file, +69 tests from the branch, +1 test from F1, so 959 + 70 = 1029. The run before the fix had 46 / 1028 |
| shellcheck (CI file set) | exit 0 |
| installer container test | `PASS: systemd units installed and verified`, `ALL PASSED` |
| image build + `scripts/image-smoke.sh ai-digest:local` | `PASS: check-mail fails closed without SMTP configuration (exit 2, names SMTP_HOST)`, `ALL PASSED` |
| `scripts/ci-local.sh --log 0eca3c019c47e1b00f8d598b9a314074319fc589 image\|ops-check\|gate` | contains every line the CI-at-ship rows cite (see review, Reviewer rows) |
| Break 1: classifier `^stopped: ` → `^NOPEstopped: ` | 2 wrapper tests red, then restored. Proves that the wrapper's grep turns `stopped:` into an alert |
| Break 2 (TDD re-check, Phase 2): `if (older)` → `if (false && older)` in `sendOneWeek` | SE-7 test red, then restored. The test needs the production branch |
| F1 red first | new notify test red against `HEAD_LINES = 3`, green after the fix |
| Migration | none (`src/core/db/migrations` not in the diff) |
| `check-mail` against a real SMTP host | not run: no secrets in the run. Covered by `[human]` 6.10 |
| e2e | off |
| Hooks | fired on the test edit (related tests red during the RED step, by design), nothing outstanding |

## 4. Next command

`none — shipped`

## 5. Open

- Ship-step rows (`plan.md` Progress): 3.7 image `^PASS: check-mail fails closed` + `ALL PASSED`; 4.7 ops-check `::: shellcheck (N files)`, `PASS: systemd units installed and verified`, `ALL PASSED`; 5.7 ops-check `PASS: ad-ops runs through the forced command …` + `ALL PASSED`; 6.8 gate `Test Files .*46 passed`, none failed. Each check uses the 40-hex PR head sha.
- Human checklist (`deploy/README.md` § 15 "Reinstall po zmianie w `deploy/`"):
  - 6.9: reinstall only after `scripts/prod-verify.sh <merge sha>` exits 0, Saturday–Wednesday after 09:00, with no unit running.
  - 6.10: first daily run shows `step=check-mail exit=0`, an `alert=` line, the stamp, and mail only on `alert=yes`.
  - 6.11: first Friday check shows both timers enabled/active, `daily_ok` under 48 h, the week sent, and no alarm.
  - 6.12: confirm the Mon–Thu check rule (decision A5).
- Observations, recorded and not fixed (review F2–F8):
  - The fetch pattern in `daily_alerts` is a superset of the plan's.
  - The non-root guard exits 1 before the trap; this is unreachable under systemd.
  - Quiet-day outage without mail is accepted by owner decision #16.
  - `resolve_tag` has no timeout of its own (pre-existing).
  - The `deploy/README.md` hostname placeholder predates the branch.
- Follow-ups: `follow-ups/review-fixes.md` (12 items with `Trigger:`). The review added none. The S-09 classifier item (`Trigger: S-09 blog-post-summaries`) binds the next slice: a blog-aware `runFetch` summary line must keep `0/N channels ok` meaning "every source failed", or the change must update `daily_alerts`.

## 6. Autonomous decisions

- **Ship step: archived despite 8 open Progress rows.** Chosen: `Continue archiving` (step prompt). The 4 `[reviewer] (CI at ship)` rows are ticked by the ship step from the PR head's `ci-local` logs; the 4 `[human]` rows (6.9–6.12) are a post-run checklist for the maintainer, listed in the PR body, not a blocker. Roadmap: non-roadmap change, no row to set done. Restated trigger: the S-09 classifier follow-up (`Trigger: S-09 blog-post-summaries`) binds the next slice. Would change: a CI log disproving a reviewer row (then BLOCKED).

- **F1 fixed in the review (WARNING, cheap), not deferred.** Chosen: up to 50 `run: ` lines from anywhere in the dropped head, as the plan's Critical Implementation Details say. Rejected: keeping Phase 3's 3-leading-lines version, because a real daily journal has engine lines between the step lines, so the mail lost `step=…` lines. Would change: the owner preferring a shorter mail head.
- **Reviewer rows 1.6, 2.6, 3.8, 4.8, 5.8 ticked** on evidence read in this step (diffs vs main, greps, tests). The four `(CI at ship)` rows stay open. Would change: a ship log missing a cited line.
- **Live-schedule safety judged SAFE** from code and tests (review section (a)–(e)). Would change: a systemd on the server that does not honour `SuccessExitStatus=1` for `Type=oneshot` (installer `systemd-analyze verify` passed), or an engine line rename that the contract tests do not catch.
- **Skill prompts decided in place**: the continuation question "how to proceed" was answered "Done", meaning stop after this step. Triage was done inline under the step prompt's rules (CRITICAL/WARNING fix, OBSERVATION record). Would change: none.
- **Commit split**: the fix commit `fix(audit-fixes-batch): …`, then this docs commit, because a row cannot cite its own sha and amend is forbidden.
