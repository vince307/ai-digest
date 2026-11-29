# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-impl-review audit-m3-fixes` step of run `2026-11-29-audit-fixes`. The review is done and returned `MERGE: CLEAR`. The two WARNINGs it found are fixed in `8283674`. `change.md` is now `impl_reviewed`.

The next step is the visual gate of row 5.8 (the plan tiles on the dashboard „Zużycie” card). Do not tick the `[human]` rows or the CI-at-ship and post-ship `[reviewer]` rows before the evidence they name exists.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes` (cut from `main` at `a6743ad`) |
| Commits | p1 `10dd205`, p2 `a886c0f`, p3 `ec885a7`, p4 `bf7cdcb`, p5 `c63f7fc`, p6 `52628f2`, review fixes `8283674`, plus docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| Progress rows remaining | Every automated row is ticked. 6.10 was ticked by this review (`8283674`). Still open: 1.6, 3.5, 4.6, 6.8, 6.9 [reviewer] (CI at ship); 3.6, 4.7, 5.9, 6.11 [reviewer] post-ship; 5.8 [visual]; 1.7, 1.8, 6.12 [human] |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/audit-m3-fixes/reviews/impl-review.md` | The review report: verdict APPROVED, `MERGE: CLEAR`. It holds the suites with arithmetic, the breaks, the rollback proof and a table of audit findings to tests. Findings: F1 and F2 fixed; F3, F4 and F6–F8 accepted; F5 deferred |
| `deploy/systemd/ai-digest-run.sh` `friday_alerts` | F1: `edition-orphaned` is recorded once even when both build and send print the orphan suffix |
| `deploy/systemd/ai-digest-run.test.ts` | New row "an orphaned week named by both the build and the send line is one edition-orphaned reason (impl review F1)" |
| `AGENTS.md`, `deploy/README.md` § 16, `src/core/portal/login.ts` `sessionRole` doc | F2 seam fixes. Newsletter grammar gains `busy` and `stage=`. The full newsletter `faults=` list, the readiness line order and the `cmd_runs` word list are corrected, and the `withReadPass` head scope is stated |
| `context/changes/audit-m3-fixes/follow-ups/review-fixes.md` | Adds F5 (one `AUTH_ERRORS` set), with its `Trigger:` |
| `context/changes/audit-m3-fixes/plan.md` | Row 6.10 ticked |

## 3. Verification

The baseline is `a6743ad`: 242 files and 4670 tests, e2e 137.
- **Vitest:** 243 files / 4837 at `a964971`, which is +1 file and +167 tests; 243 / 4838 at `8283674`, one more test for F1.
- **Other gate commands:** lint, `format:check`, typegen with tsc, `pnpm build` and `smoke 3100` all OK, both before and after the fix.
- **Full E2E:** `137 passed (2.4m)` at `a964971`, with no retry. `team-summary-share.spec.ts:39` passed first time. The suite was not re-run after `8283674` because that commit touched no page or route (a shell guard, docs and a comment only).
- **shellcheck v0.11.0:** clean.
- **Installer container test:** `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`, `ALL PASSED`, and `ALL PASSED` again after the fix.
- **Ports:** 3100, 3102 and 3103 free at the end.

Breaks I re-ran (each red, then restored):
1. `onFault` removed (p1/p2).
2. A scratch `foo_db=error` emitter added (p3/p4, the scan goes red).
3. `BAD_STOP_REASONS` dropped (p5/p6: 8 failures in the chat, preview and share tests).
4. `orphanedEditions` stubbed to 0 (TDD RED of p6: 5 failures).
5. The F1 test before its fix (`expected 'edition-orphaned,edition-orphaned' to be 'edition-orphaned'`).

Rollback and deploy order were proven from the code, in both directions; details are in the report. The old `portal_ready` default arm is nested and cannot swallow the new keys. The previous image gives `unknown`: quiet, no stamp. H-145, H-177 and H-090 hold, and no address appears in any line.

Nothing ran against a real external source. There was no live Claude call, and `data/` was never touched.

ADAPT accepted by the review:
- The plan said a busy guest-store fault keeps its owner word. Now every guest-store fault logs `guests_db=error op=<w>`. The count is unchanged and the handle is dropped only on a non-busy fault (F3).
- The plan offered `{result, reason}` as an example. The reasons travel through the `onReason` callback instead (F8).

## 4. Next command

`visual gate (orchestrator)`

## 5. Open

- `[visual]` 5.8: the „Zużycie” plan tiles in the store states ok (fresh and stale), none, busy and unavailable. Both themes, at 1280 and 400 px. Use a scratch engine root under the scratchpad, never `data/`.
- `[reviewer] (CI at ship)` rows. Expected lines:
  - **1.6, 3.5, 6.9:** `ops-check` shows `^ALL PASSED$`, `^PASS: systemd units installed and verified$` and `^PASS: timers not enabled by the installer$`.
  - **4.6:** `gate` shows `Test Files  243 passed (243)`, with 4838 tests in all (ci-local may show some as skipped).
  - **6.8:** `e2e` shows `137 passed`. Only issue #143 is accepted as a retry-only pass.
- `[reviewer]` post-ship rows 3.6, 4.7, 5.9, 6.11 (`ssh ad-ops status` / `ssh ad-ops runs` reads named in the plan).
- `[human]` 1.7 (threshold 1 for `door_failed=`), 1.8 (SMTP classification), 6.12 (the five `FRIDAY_SENTENCE` proposals, DESIGN-GAP).
- F5 follow-up: one `AUTH_ERRORS` set (`follow-ups/review-fixes.md`).
- `plan_events` counts only events that reached `onPlan`. This is informational (F6).

## 6. Autonomous decisions

- **Review triage was done without a human.**
  - The two WARNINGs were fixed in one `fix(audit-m3-fixes): poprawki z przeglądu implementacji` commit, because each was cheap.
  - F5 went to the follow-ups file with a trigger.
  - The observations were accepted with a reason in the report.
  - The skill's "how to proceed" question means stop after this step.
- **F1 fix:** a `",$RUN_REASONS,"` guard in `friday_alerts`. I rejected a dedup inside `check_fail`, because that would change every mode's reason list. I also rejected running the orphan grep on one step only, because a build exit 2 skips the send and a send-only run still needs the reason. This would change if a second reason needs the same dedup; then `check_fail` should dedup globally.
- **F3 kept as is:** the new store word is the purpose of OB-360, and the count and reply are unchanged. This would change if the owner wants busy guest faults out of `faults=`; that is the same treatment as the owner words before, so it is not a regression.
- **E2E not re-run after `8283674`:** that commit has no rendered or route change. CI at ship (row 6.8) runs the full suite on the final sha.
