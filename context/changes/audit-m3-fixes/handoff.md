# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-tdd audit-m3-fixes phase 4` step of run `2026-11-29-audit-fixes`. Phases 1 (`10dd205`), 2 (`a886c0f`), 3 (`ec885a7`) and 4 (`bf7cdcb`, fault list and emitter scan) are committed; phases 5-6 are open. Do not change the two byte-identical lines (`run: mode=daily
portal_errors=unknown`, `run: mode=check engine_db=… usage_db=…`); the daily line now has thirteen fields
(`door_failed=` last) and every test that spells the tail was updated.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes` |
| Commits | `10dd205` (p1), `a886c0f` (p2), `ec885a7` (p3), `bf7cdcb` (p4), docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is NOT yet set (unchanged: `plan_reviewed`) |
| Progress rows remaining | phase 1: 1.6-1.8 (reviewer/human); phases 2-3 automated rows ticked (3.5/3.6 reviewer); phase 4 automated rows ticked (4.6/4.7 reviewer); phases 5-6 open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/portal/journal-emitters-scan.test.ts` | new: walks `src/` (tests excluded), collects literal failure heads of `portalLog/logEvent/doorLog/line(`, plus a `TEMPLATES` table for template-built words and `STATE_WORDS` with a reason each; each must match `PORTAL_ERROR_EREs.fault` or be a state word |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` | `fault` ERE gains `newsletter_db=unavailable`, `newsletter_admin=remove result=failed`, `guest_admin=[a-z]+ result=failed`, `source_(add\|remove) result=failed`, `login_link send failed` (both copies, verbatim check green) |
| `src/core/portal/journal-seam.test.ts` | FAULTS/STATE rows moved; `login_link send failed` now counted, `login_link result=failed` not |
| `context/changes/audit-m3-fixes/plan.md` | Progress rows 4.1-4.5 ticked with sha |

## 3. Verification

- RED (assertions): scan test `expected [ …(2) ] to deeply equal []` listing `core/portal/login.ts: portal: login_link send failed` (x2), and `portal: newsletter_db=unavailable: expected false to be true`. The test file was the only new thing, no stub needed. (The other three words, newsletter_admin/guest_admin/source_*, are template-built; the table covers them, but the ERE change was applied in one step so they were not observed red individually.)
- GREEN: full `vitest run` (sandbox off) 243 files / 4775 tests (baseline after p3 242/4771, +1 file, +4). lint, format:check, next typegen + tsc, build, smoke 3100 OK. shellcheck v0.11.0 on the contract file set: clean. Docker installer test: ALL PASSED. E2E skipped (`Full e2e in phase gate: no`).
- Deliberate breaks, both red then restored: (1) scratch `src/core/portal/zz-scratch.ts` with `portalLog("foo_db=error")` -> scan red naming that file (removed); (2) `test_mail=(failed|uncertain)` in the fixtures ERE -> `portal: test_mail=uncertain: expected true to be false` red (restored). Meta-check: break 1 proves the walk reads real files and flags unlisted heads; break 2 proves the state/ERE overlap rule, but only through the `TEMPLATES` row for `share_send=uncertain` / `STATE_WORDS`, not through a literal emitter (test_mail is template-built).
- Limits of the scan: it sees literal heads and the hand-kept `TEMPLATES`; a new template-built word needs a table row (the table only checks that the needle still exists in the named file).
- Not run: rows 4.6/4.7 are [reviewer].

## 4. Next command

`/10x-tdd audit-m3-fixes phase 5`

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
- Phase 4: mixed phase not needed, `Driver: tdd` kept. Commit `test(...)` (the scan test leads; ERE edits are small). TEMPLATES table is hand-kept, accepted as the plan's "explicit table". `plan_db=unavailable` stays a state word (plan tile and check show it); `newsletter_db=unavailable` is a fault per the plan.
