# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-tdd audit-m3-fixes phase 2` step of run `2026-11-29-audit-fixes`. Phases 1 (`10dd205`) and 2 (`a886c0f`, store words in the portal) are committed; phases 3-6 are open. Do not change the two byte-identical lines (`run: mode=daily
portal_errors=unknown`, `run: mode=check engine_db=… usage_db=…`); the daily line now has thirteen fields
(`door_failed=` last) and every test that spells the tail was updated.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes` |
| Commits | `10dd205` (p1), `a886c0f` (p2), docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is NOT yet set (unchanged: `plan_reviewed`) |
| Progress rows remaining | phase 1: 1.6-1.8 (reviewer/human); phase 2 all ticked; phases 3-6 open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/portal/readiness.ts` | lines `plan_db=`, `guests_db=`, `newsletter_db=`, `editions_db=` after `settings_db=`; probe branch answers `DB_TOO_NEW`/`DB_TOO_OLD` (F7), probes `probePlanDb` etc. |
| `src/core/db/read-only.ts` | `withReadPass` `deps.head` (default `engine_db=error`); the four `with*Read` pass their own head |
| `src/core/db/guests.ts` | `hasGuestsHandle`, `dropGuestsHandle` |
| `src/core/portal/login.ts` | `guestsFailed(env, op, e, deps)`: `portal: guests_db=error op=session\|confirm\|link\|logout \| Name CODE`, drops only the guests handle; `confirmLoginLink` owner and guest consume split |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` | `fault` ERE gains `plan\|guests\|editions` (both copies) |
| tests | `read-only.test.ts` (head rows), `readiness.test.ts` (M-3 lines), `login.test.ts` (guest faults), `journal-seam.test.ts` FAULTS rows, `tests/e2e/portal-readiness.anon.spec.ts` (four new lines) |

## 3. Verification

- RED (assertions): `read-only.test.ts` `expected [ Array(1) ] to deeply equal [ 'portal: plan_db=error | TypeError' ]` (4 stores + head option); `login.test.ts` `expected 'portal: login_link db error | SqliteE…' to contain 'portal: guests_db=error op=link | Sql…'` (also confirm, session, logout); `readiness.test.ts` `expected [...] to include 'plan_db=ok version=1/1'` and `to include 'plan_db=DB_TOO_NEW'` (13 failed); `ai-digest-run.test.ts` verbatim ERE red after the fixture edit. No stub needed (assertions failed on existing functions).
- GREEN, full Vitest (sandbox off): 242 files / 4682 tests (after p1) -> 242 files / 4700 tests (+18; baseline main 4670). lint, format:check, typecheck, build, smoke 3100, shellcheck (`ai-digest-run.sh`): OK.
- Deliberate breaks, all red then restored: (1) probe branch without the `DB_TOO_NEW` line -> 5 red (F7 rows); (2) `guestsFailed` calling `failed(e)` (closes owner handle) instead of `dropGuestsHandle` -> 4 red (guests handle still cached, owner opener called twice); (3) wrapper-only `guests` dropped from `fault` ERE -> 1 red (`the script spells the EREs of the fixtures verbatim`; seam rows read the fixture and stay green, as in p1). Meta-check: break 2 proves the handle identity (observed through `hasGuestsHandle` and the counting opener), not the log word alone; break 3 proves the verbatim copy only.
- Full E2E (`CI=true`): first run 135 passed, 1 failed, 1 did not run: `portal-readiness.anon.spec.ts:7` (the spec spelled the exact line list; expected, updated in this phase). Second run 137 passed, no flaky, no retry. `action-skew.spec.ts:27` did not flake this time.
- ADAPT: plan row 2.2 "portal handle kept" shown through a counting `openPortalDb`; `hasGuestsHandle` added as the test observation point.
- Not run: Docker installer test (phase 3 and 4 rows), `ad-ops` rows (no change to them).

## 4. Next command

`/10x-tdd audit-m3-fixes phase 3`

## 5. Open

- `[human]` rows: 1.7 threshold 1 for `door_failed=`; 1.8 SMTP classification by `err.command`; 6.12 FRIDAY_SENTENCE proposals.
- `[reviewer]` 1.6 ops-check at ship; `[visual]` 5.8.
- Phase 1's two flakes (`action-skew.spec.ts:27`, `team-summary-share.spec.ts:39`) did not recur in phase 2; no issue open for them.
- Earlier open items of the plan review (SDK `max_output_tokens` behaviour, re-armed follow-ups for phase 6, PR #142 lessons) unchanged.

## 6. Autonomous decisions

- Mixed phase: TDD for operations/door/ERE/wrapper; inline scaffolding = `startSink({ onMailFrom })`. Driver stays `tdd`.
- Commit: one commit with the planned set only, message `feat(...)` (production code dominates), docs follow-up for shas/handoff; stopped after phase 1.
- `onReason` callback instead of a result object (ADAPT above). `[human-review]` unchanged: threshold 1, `RCPT TO`-only rejection.
- First E2E run with 2 unrelated flakes not accepted; reran the whole suite once, green.
- Phase 2: mixed phase not needed (all testable), `Driver: tdd` kept. Commit message `feat(...)` (production code dominates). New `guests_db=error op=<w>` heads are counted in `faults=` via the ERE (both copies). `confirmLoginLink` split into two `try` blocks so an owner-store fault keeps the owner words. `portal-readiness.anon.spec.ts` updated in place (spelled-out line list).
