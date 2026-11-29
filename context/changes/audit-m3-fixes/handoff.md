# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-tdd audit-m3-fixes phase 3` step of run `2026-11-29-audit-fixes`. Phases 1 (`10dd205`), 2 (`a886c0f`) and 3 (`ec885a7`, store words in the parsers) are committed; phases 4-6 are open. Do not change the two byte-identical lines (`run: mode=daily
portal_errors=unknown`, `run: mode=check engine_db=… usage_db=…`); the daily line now has thirteen fields
(`door_failed=` last) and every test that spells the tail was updated.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes` |
| Commits | `10dd205` (p1), `a886c0f` (p2), `ec885a7` (p3), docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is NOT yet set (unchanged: `plan_reviewed`) |
| Progress rows remaining | phase 1: 1.6-1.8 (reviewer/human); phases 2-3 automated rows ticked (3.5/3.6 reviewer); phases 4-6 open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/portal/readiness.ts` | lines `plan_db=`, `guests_db=`, `newsletter_db=`, `editions_db=` after `settings_db=`; probe branch answers `DB_TOO_NEW`/`DB_TOO_OLD` (F7), probes `probePlanDb` etc. |
| `src/core/db/read-only.ts` | `withReadPass` `deps.head` (default `engine_db=error`); the four `with*Read` pass their own head |
| `src/core/db/guests.ts` | `hasGuestsHandle`, `dropGuestsHandle` |
| `src/core/portal/login.ts` | `guestsFailed(env, op, e, deps)`: `portal: guests_db=error op=session\|confirm\|link\|logout \| Name CODE`, drops only the guests handle; `confirmLoginLink` owner and guest consume split |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` | `fault` ERE gains `plan\|guests\|editions` (both copies) |
| `deploy/ops/ad-ops-root` | `portal_ready` names `plan_db=|guests_db=|newsletter_db=|editions_db=` each; `portal_state` prints `portal_{plan,guests,newsletter,editions}_db=` after `portal_usage_db=`; `cmd_runs` regex gains `guests_db=|editions_db=` |
| `deploy/systemd/ai-digest-run.sh` | `PORTAL_{PLAN,GUESTS,NEWSLETTER,EDITIONS}_DB`, new line `run: mode=check plan_db= guests_db= newsletter_db= editions_db=` after the engine line, reasons `<name>-db`, `portal_lost_store` (stamps `guests-configured`/`newsletter-configured`, `guests-lost`/`newsletter-lost`) |
| `scripts/prod-verify.sh`, `deploy/readiness-fixtures.ts` | second key group with its own missing notice; `M3Words`/`NO_M3`, two M-3 fixtures |
| tests | `read-only.test.ts` (head rows), `readiness.test.ts` (M-3 lines), `login.test.ts` (guest faults), `journal-seam.test.ts` FAULTS rows, `tests/e2e/portal-readiness.anon.spec.ts` (four new lines) |

## 3. Verification

- RED (assertions, no stub needed): `prod-verify.test.ts` `expected +0 to be 3` (file-system word on a M-3 key) and `expected '' to contain 'prod-verify: portal_guests_db=unknown'`; `ad-ops.test.ts` `expected [ 'portal_usage_db=write_fault', …(1) ] to deeply equal [ …(5) ]` and `expected [] to deeply equal [ 'portal_plan_db=unknown', …(3) ]`; wrapper: ~35 shared-fixture rows red on the missing `run: mode=check plan_db=… ` line, then the new-describe rows.
- GREEN: `vitest run` full (sandbox off): 242 files / 4771 tests (baseline after p2 4700, +71, most from the shared fixtures looping in three parsers). lint, format:check, typecheck, build, smoke 3100 OK. shellcheck v0.11.0 on the three scripts: only SC1091 info (prod-common not passed as input; contract run passes all files). Docker installer test: ALL PASSED. E2E skipped (`Full e2e in phase gate: no`).
- Deliberate breaks, both red then restored: (1) `portal_lost_store` writing the stamp on `unknown` -> 2 red (`a previous image…no stamp`, `unknown never alarms and never touches a stamp`); (2) `plan_db=*) plan_db=` case line removed from `ad-ops-root portal_ready` (plan falls into the `usage_db` default arm, `portal_plan_db` stays unknown and usage is overwritten) -> 6 red. Meta-check: break 1 proves the stamp rule (file existence), not the alarm; break 2 proves the arm naming through the shared fixtures and the usage-not-overwritten row.
- ADAPT: existing exact-list tests updated for the new keys/line (PORTAL_NONE and three `portalLines` rows, landing-after-editions row, prod-verify `chat`/`stores` helpers now include `M3_OK`, the two exact missing-notice rows gain `M3_MISSING_NOTICE`); the `cmd_runs` tail keeps the last 20 portal lines, so the `chat_turn` pair fell out of that test's expected window when `guests_db`/`editions_db` rows were added (comment in the test); the wrapper test's reason filter regex lists the four new `-db` names.
- Not run: rows 3.5/3.6 are [reviewer].

## 4. Next command

`/10x-tdd audit-m3-fixes phase 4`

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
- Phase 3: mixed phase not needed, `Driver: tdd` kept. Commit `feat(...)` (production shell dominates). The new check line is printed under the same condition as the engine line (ready known). `guests-lost`/`newsletter-lost` use `check_fail` directly (check mode), stamp write failure follows `stamp_failed` (`stamp-failed`, tested with a directory in the way). No `ADVISORY_REASONS` change: new reasons are alarms in the check, not the daily run.
