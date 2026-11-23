# Handoff — `engine-store-faults` (slice fix:engine-store-faults)

Written by the `/10x-impl-review` step (full plan, phases 1–3) of run `2026-11-23-audit-fixes`. Verdict APPROVED, `MERGE: CLEAR`, after fix commit `6eaeb17`: the engine image did not build (src/core tests import `deploy/engine-line-fixtures.ts`, which the `portal-build` stage lacked) and `cmd_runs` printed a blank line on an empty portal journal. Do not get wrong: the ship step must see the `ci-local` `image` job green (it would have failed before `6eaeb17`), and `deploy/` reaches the server only by the reinstall after the verified deploy (runbook § 15).

## 1. State

| | |
|---|---|
| Branch | `feat/engine-store-faults`, cut from `main` at `c37fc20` |
| Commits | `799be5e`, `9687e76`, `137a931` (phases), `6eaeb17` (review fixes), plus docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 3: `2.6` [human], `3.8` [reviewer] (CI at ship), `3.10` [human] |
| Working tree | clean after the review docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `Dockerfile` (stage `portal-build`), `.dockerignore` | copy and un-ignore `deploy/engine-line-fixtures.ts` like `deploy/manual-fixtures.ts` (F1) |
| `deploy/ops/ad-ops-root` `cmd_runs` | split portal tail guarded by `[[ -n "$pl" ]]` (F2) |
| `deploy/ops/ad-ops.test.ts` | row „an empty portal journal adds no blank line to the split tail” |
| `context/changes/engine-store-faults/reviews/impl-review.md` | the review report, ends `MERGE: CLEAR — …` |
| `context/changes/engine-store-faults/plan.md` | Progress 1.7, 2.7, 3.9 ticked |
| `context/changes/engine-store-faults/change.md` | status `impl_reviewed` |
| `context/changes/engine-store-faults/follow-ups/review-fixes.md` | F4 closed entry reworded |

## 3. Verification

All observed in this step (sandbox disabled): lint + format:check OK; typecheck OK; Vitest 183 files / 3391 tests = baseline 183 / 3331 + 60 (59 phase rows + 1 review row); `pnpm build` OK; smoke 3100 `portal-local: ok`; full E2E 109 passed = baseline 109 + 0; shellcheck v0.11.0 over 21 files exit 0; `install-ops.test.sh` ALL PASSED; `docker build --platform linux/amd64 -t ai-digest:review .` FAILED before `6eaeb17` (`TS2307 Cannot find module '../../deploy/engine-line-fixtures'` in `run-send.test.ts`, `run-summarise.test.ts`), exit 0 after; `scripts/image-smoke.sh ai-digest:review` ALL PASSED. Deliberate breaks: `friday_alerts` regex reverted in the real script → 2 red, restored (rows run the real wrapper and read the ERE from the script, so they prove the wrapper); F2 row red on the unguarded `cmd_runs` (`expected … not to match /\n\n/`), green after. Rollback matrix (image × wrapper) checked against the fixture rows: no false or lost alarm (report § Rollback safety). Import guard: only `src/core/manual/status.ts` imports `deploy/` at run time (pre-existing).

## 4. Next command

`/10x-archive engine-store-faults` then ship (no visual gate: no rendered UI changed)

## 5. Open

- [ ] 3.8 [reviewer] (CI at ship): `scripts/ci-local.sh --log <sha> ops-check` shows `::: shellcheck (21 files)` and ends `ALL PASSED`; also the `image` job green.
- [ ] 2.6 [human]: owner accepts the advisory subject, intro and four reason sentences (`src/core/run-notify-failure.ts` `ADVISORY_INTRO`, `ADVISORY_SENTENCE`, `FRIDAY_SENTENCE`).
- [ ] 3.10 [human]: post-ship reinstall of `deploy/` (runbook § 15); after Friday 2026-11-27 `ssh ad-ops runs` shows `run: mode=friday alert=`.
- Follow-ups in `follow-ups/review-fixes.md` (OB-221 escalation, `run-settings.ts` `show` tail, BUSY `guardStore`, Friday `alert=no reasons=`), each with `Trigger:`.
- No `DESIGN-GAP`, no lessons file.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | F1 fixed by copying the fixture into the build stage (precedent `deploy/manual-fixtures.ts`) | move the ERE assertions out of `src/core` tests | one-line precedent, keeps the plan's engine-side proof rows | a rule that the image build must not see `deploy/` at all |
| 2 | F2 fixed now with a test row | follow-up | cheap, ops output regression | none |
| 3 | Triage done in place, no AskUserQuestion; „how to proceed” = stop after this step | ask | contract rule 1 | none |
| 4 | Rows 1.7, 2.7, 3.9 ticked; 3.8 left for the ship step | tick 3.8 on the local shellcheck run | 3.8 names the ci-local log | none |
