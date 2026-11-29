# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-tdd audit-m3-fixes phase 1` step of run `2026-11-29-audit-fixes`. Phase 1 (newsletter door end to
end) is committed as `10dd205`; phases 2-6 are open. Do not change the two byte-identical lines (`run: mode=daily
portal_errors=unknown`, `run: mode=check engine_db=… usage_db=…`); the daily line now has thirteen fields
(`door_failed=` last) and every test that spells the tail was updated.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes` |
| Commits | plan-review state + `10dd205` (phase 1) + this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is NOT yet set (unchanged: `plan_reviewed`) |
| Progress rows remaining | phase 1: 1.6-1.8 (reviewer/human), phases 2-6 open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/newsletter/operations.ts` | `withWriter` calls `deps.onFault`; `deps.onReason("no_root"\|"no_store")`; `SendResult` gains `stage`, `error`; `commandOf`/`stageOf` |
| `src/core/newsletter/door.ts` | `onStoreFault` (busy word vs error + name/code), `doorLog` words incl. `busy`, `reason=`, sign-up `failed smtp= stage= \| Name CODE` |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` | `fault` ERE + `newsletter_(confirm\|unsubscribe)=failed`; new `doorFailed` ERE; `PORTAL_DOOR_FAILED_MAX=1`; field `door_failed=` |
| `src/core/guests/test-support.ts` | `startSink({ onMailFrom })` (inline scaffolding) |
| tests | `operations.test.ts`, `door.test.ts`, `journal-seam.test.ts` (`doorFailed` row, FAULTS/STATE rows), `ai-digest-run.test.ts` (3 new door_failed rows, tails) |

## 3. Verification

- RED (observed, assertions): `operations.test.ts > every writer fault reaches onFault …`: `expected [] to have a length of 3 but got +0`; also `expected 'unknown' to be 'failed'` (no_root), `door.test.ts` `expected [ Array(1) ] to include 'portal: newsletter_unsubscribe=busy'`. 10 failed of 46 before the code.
- GREEN, then `ai-digest-run.test.ts` / seam rows RED on the missing ERE (11 failed) and green after the fixture + wrapper edit.
- Full Vitest (sandbox off): baseline 242 files / 4670 tests -> 242 files / 4682 tests (+12).
- Deliberate breaks (all red, restored): (1) `onFault` call dropped in `withWriter` -> 3 red (door x2, operations); (2) `RCPT TO` condition removed so a MAIL FROM 550 is `rejected` -> 3 red; (3) `newsletter_(confirm|unsubscribe)=failed` removed from the wrapper copy only -> 3 red including `the script spells the EREs of the fixtures verbatim` (the verbatim check does catch a wrapper-only drop; the seam rows alone stay green, as they read the fixture). Meta-check: break 3 proves the verbatim test, not the counting; the counting rows (`faults=`/`door_failed=`) went red too because they run the real wrapper.
- lint, format:check, `tsc --noEmit`, build, smoke 3100: OK.
- Full E2E (`CI=true`): first run 135 passed + 2 flaky (`action-skew.spec.ts:27`, `team-summary-share.spec.ts:39`, both passed on retry; no open issue exists, so that run is NOT accepted); second run 137 passed, no flaky, no retry. Row 1.5 ticked on the second run; the first run's two flakes are unrelated to the newsletter (no newsletter spec involved) and should be watched at ship (lesson: retry-only pass).
- ADAPT: plan says the reason reaches the door "through the result (e.g. `{result, reason?}`)"; reality: kept the string results (callers: CLI, action, routes) and added `deps.onReason` callback. Plan row 1.1 "null root -> failed reason=no_root" is unreachable through the door (its config check refuses an unset root first), so the door test feeds the reason through the ops seam.
- Seam: `newsletter_unsubscribe=failed` is counted in `faults=` as well as `door_failed=`.
- Not run: Docker installer test and shellcheck (ops-check, CI at ship, row 1.6).

## 4. Next command

`/10x-tdd audit-m3-fixes phase 2`

## 5. Open

- `[human]` rows: 1.7 threshold 1 for `door_failed=`; 1.8 SMTP classification by `err.command`; 6.12 FRIDAY_SENTENCE proposals.
- `[reviewer]` 1.6 ops-check at ship; `[visual]` 5.8.
- Two E2E specs flaked once in the first gate run (see §3); no issue open for them.
- Earlier open items of the plan review (SDK `max_output_tokens` behaviour, re-armed follow-ups for phase 6, PR #142 lessons) unchanged.

## 6. Autonomous decisions

- Mixed phase: TDD for operations/door/ERE/wrapper; inline scaffolding = `startSink({ onMailFrom })`. Driver stays `tdd`.
- Commit: one commit with the planned set only, message `feat(...)` (production code dominates), docs follow-up for shas/handoff; stopped after phase 1.
- `onReason` callback instead of a result object (ADAPT above). `[human-review]` unchanged: threshold 1, `RCPT TO`-only rejection.
- First E2E run with 2 unrelated flakes not accepted; reran the whole suite once, green.
