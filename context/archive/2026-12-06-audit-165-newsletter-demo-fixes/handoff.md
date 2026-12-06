# Handoff — `audit-165-newsletter-demo-fixes` (slice fix:audit-165-newsletter-demo-fixes)

Written by the `/10x-impl-review` step of run `2026-12-06-audit-165-fixes`, updated by the ship step (archive + ship): the whole plan (phases 1–4) is reviewed, verdict APPROVED, `MERGE: CLEAR`. Review fixes are in `a20c9cd3`, among them a test-only fix of the known flaky #143, without which the full E2E was red and 50 chained tests never ran. The next agent must not tick the `(CI at ship)` rows on a retry-only pass (lesson).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-165-newsletter-demo-fixes` (cut from `main` at `f185e03`) |
| Commits | phases `b2c0d80b`, `ee4ce156`, `2c63b8b9`, `950eb054`; review fixes `a20c9cd3`; plus this docs commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-12-06-audit-165-fixes/run-log.md |
| `change.md` status | `archived` (folder `context/archive/2026-12-06-audit-165-newsletter-demo-fixes/`) |
| `## Progress` rows remaining | 13: `[human]` 1.7, 1.8, 2.9, 2.10, 3.10, 3.11, 4.7, 4.12–4.14; `[reviewer] (CI at ship)` 4.9–4.11 |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-165-newsletter-demo-fixes/reviews/impl-review.md` | the review (F1–F7, evidence table, `MERGE: CLEAR`) |
| `src/core/run-notify-failure.ts`, `src/core/run-notify-failure.test.ts` | F1: `INTRO["ai-digest-newsletter.service"]` duplicate removed, phrase pinned |
| `deploy/README.md` | F4: § 7 week-row marker sentence |
| `tests/e2e/team-summary-share.spec.ts` | F2: #143 de-flake (`[e2e:long]` stop question, „Linia 1”, `click({ force: true })`) |
| `context/changes/audit-165-newsletter-demo-fixes/follow-ups/review-fixes.md` | F3 closure corrected; F5, F6, F7 follow-ups with `Trigger:` |
| `context/changes/audit-165-newsletter-demo-fixes/plan.md` | rows 1.9, 3.12, 4.8 ticked `— reviewed 93d395d0` |
| `context/changes/audit-165-newsletter-demo-fixes/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| Vitest full (sandbox disabled, alone) | 270 files / 5513 tests passed = baseline 267 / 5372 + 3 files / +141 tests; again after the fixes: 270 / 5513 |
| lint / format / typecheck | OK / OK / OK |
| build / smoke 3100 | OK / `portal-local: ok` |
| E2E `CI=true pnpm exec playwright test` before F2 (×2) | `1 failed (team-summary-share.spec.ts:39, #143, 3/3 attempts) / 50 did not run / 102 passed`; the spec alone: `1 failed / 6 did not run / 53 passed` |
| E2E full with the F2 fix | `153 passed (2.9m)` = baseline 153, delta 0, no `flaky`; spec alone after the final edit `60 passed` |
| `install-ops.test.sh` (container) | `ALL PASSED` |
| shellcheck v0.11.0 | clean |
| migrations | no file under `src/core/db/*-migrations/` changed |
| hooks | `.claude/settings.json`, `.claude/hooks/*` untouched (mtimes Oct/Nov); no bypass |
| Deliberate break | `check.ts` `runCheck` `started` branch disabled → `partial reason=started` row red (`expected +0 to be 1`); restored, green. Meta-check: only that branch removed, the row naming it fails |
| Production | not reachable from this step (no ssh, no `scripts/prod-*.sh`): wrapper/`ad-ops-root` behaviour proved by fakes and the container test only (F7, WARNING) |

## 4. Next command

`none — shipped`

## 5. Open

- `[human]` rows: 1.7 (decision 1, confirm time), 1.8, 2.9, 2.10, 3.10, 3.11, 4.7 (DESIGN-GAP sentences), 4.12–4.14 (post-ship deploy + reinstall, first 09:15 check, opening the demo door).
- `[reviewer] (CI at ship)`: 4.9 job `gate`, expect `Test Files  270 passed (270)`; 4.10 job `ops-check`, `ALL PASSED`; 4.11 job `e2e`, `153 passed`, no `flaky` line.
- Issue #143: fixed in the test by `a20c9cd3` (`Refs: #143`); close it once the ship's ci-local `e2e` is green.
- Follow-ups: `follow-ups/review-fixes.md` (dead helpers `confirmedCountAtOrBefore`/`deliveryRowCount`, the list hint of `runConfirm`, production-only proofs, plus the out-of-scope #165 findings).
- `ARTIFACT GAP`: none.

## 6. Autonomous decisions

1. Fixed #143 in the test (F2) instead of reporting a red suite: the issue's own fix direction, test-only, proved by a full 153-passed run; without it the 50 chained tests (guests, demo pages this slice touches) could not run here or in the ship's ci-local. Would change: the owner wanting #143 fixed in its own change — then revert `tests/e2e/team-summary-share.spec.ts` from `a20c9cd3`.
2. F5 and F6 deferred to follow-ups (cheap but outside the plan's contract; F6 is an accepted Known risk).
3. F7 recorded as WARNING, not blocking: production proofs belong to rows 4.12–4.14.
4. Review triage done in place (contract rule 1): no AskUserQuestion; „Done” path after writing the report.
5. Ship step, archive: continued despite the 13 open rows (`[human]` rows are a post-run checklist; `(CI at ship)` rows 4.9–4.11 are ticked from the ship's ci-local logs); SHA repoint declined (the phase SHAs are the run's evidence). Would change: none — the step prompt fixes both.
