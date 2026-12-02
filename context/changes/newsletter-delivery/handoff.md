# Handoff — `newsletter-delivery` (slice S-08)

Written by `/10x-implement newsletter-delivery phase 4` (commit `6d4be31`): the list unit, the wrapper mode, the Friday/Tuesday trigger, every unit list, the failure-mail intro, the runbook and AGENTS.md are in; phase 5 (E2E) is open. The next agent must not get wrong: the `List-Unsubscribe` target is the one-click `POST /api/newsletter/unsubscribe?token=` (phase 3), the six `newsletterOpen` pairs are documented, and phase 5 is `Driver: e2e` (spec `tests/e2e/newsletter-delivery.anon.spec.ts`, full E2E in its gate).

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery` |
| Commits | phase 1 `bed5984`, phase 2 `99e7c9e`, phase 3 `edd8b70`, phase 4 `6d4be31` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| Progress | 1.1-1.4, 2.1-2.5, 3.1-3.5, 4.1-4.6 ticked; 2.6, 4.7, 4.8, 4.9 `[human]`; 1.5, 3.6, 4.10, 4.11, 4.12 `[reviewer]` left; phase 5 open |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `mode_newsletter`, `step` second argument `portal` (portal.env), counts/usage capture for `MODE newsletter`, trigger in `mode_friday` (`send_ran`), manual refusal loop, `mode_alert` unit case, dispatch, header comment |
| `deploy/systemd/ai-digest-newsletter.service` | new static oneshot, no `[Install]`, no timer |
| `deploy/engine-line-fixtures.ts` | `NEWSLETTER_SEND_ERE` (new), `NEWSLETTER_USAGE_PREDATES` (existing) |
| `deploy/ops/install-ops.sh`, `install-ops.test.sh`, `scripts/prod-reinstall-local.sh`, `scripts/prod-deploy-local.sh`, `deploy/ops/ad-ops-root` | the unit in every list; `newsletter:12` tail |
| `src/core/status/run-active.ts`, `src/core/run-notify-failure.ts` | `STALE_AGE_MS.newsletter` 45 min; `INTRO` for the list unit (DESIGN-GAP 3 sentence) |
| tests | `ai-digest-run.test.ts` (new describe: 15 rows), `units.test.ts`, `ad-ops.test.ts`, `prod-*-local.test.ts`, `run-notify-failure.test.ts`, `run-active.test.ts` |
| `deploy/README.md` §§ 1, 7 (via 15), 15, 16, 17; `AGENTS.md` | runbook and agent guide: fifteen units, list unit, six pairs, `newsletter send`, `newsletter-sends.db` not backed up |
| `context/changes/newsletter-delivery/follow-ups/review-fixes.md` | #1 `readBoundedBody` copies and #2 quiet-window re-arm re-armed with triggers |

## 3. Verification

- Driver `impl`. Baseline row from the contract: Vitest 246 files / 4951 tests on main; p3 branch 250 / 4996. Now: Vitest 250 files / 5013 tests (delta +0 files / +17 tests vs p3); lint OK, format OK, typecheck OK, build OK, smoke 3100 OK (all observed). E2E skipped (phase says `Full e2e in phase gate: no`).
- Installer container test `ALL PASSED` (15 units installed and `systemd-analyze verify`); shellcheck v0.11.0 over the tracked scripts and the ad-ops files: clean (no output).
- Deliberate breaks, each restored with `git checkout --` from the staged copy: (1) trigger failure sets `WORST=1` -> `friday` and `tuesday` trigger rows red on `expected 1 to be +0` (exit code), meta-check: the row compares exit, alert line and the line set with the start line stripped against a clean run, so it proves the trigger cannot leak into the alert; (2) `step newsletter-send yes no` -> env-file row red on `[ 'newsletter secrets.env' ]` vs `[ 'newsletter portal.env' ]`; (3) unit dropped from `install-ops.sh` `UNITS` -> `units.test.ts` red AND the container test red (`FAIL: /etc/systemd/system/ai-digest-newsletter.service mode/owner`), so not only the static test; (4) unit dropped from `mode_alert` case -> alert row red on exit 2 (`unknown unit`).
- Seam-sweep greps (`src/`, `deploy/`, `scripts/`, `AGENTS.md`, non-test): stale "five pairs"/"five exact" -> none left (AGENTS.md and README now say six; the two remaining README "pięć/pięciu" are the five timers, correct); "fourteen units" -> none (the README `dwanaście` was already stale, now fifteen; the two remaining `fourteen` hits are the daily line's fourteen fields, correct); old usage text `usage: newsletter counts | remove <address> | prune` -> only the fixture and its wrapper copy (a test keeps them equal); pause/deadline/stale constants (`LIST_PAUSE_MS`, `LIST_DEADLINE_MS`, `LIST_STALE_MS`) -> one definition in `src/core/newsletter/deliver.ts`; SMTP stage classifier -> one (`smtpStage` in `src/core/mail/smtp.ts`, no copy); caps -> `SUBSCRIBER_CAP`/`PENDING_CAP` only in `src/core/db/newsletter.ts`. No duplicated helper or stale comment found; no kit rows (this phase has no UI).
- ADAPT: the existing Friday row "alert=no ... the line comes before the record and the exit line" now filters the new `run: mode=friday newsletter=` line before taking `slice(-3)`; the alert line, record and exit are unchanged.

## 4. Next command

`/10x-e2e newsletter-delivery phase 5`

## 5. Open

- Manual-only rows: 1.5 `[reviewer] (CI at ship)`; 2.6, 4.7, 4.8, 4.9 `[human]`; 3.6, 4.10, 4.11, 4.12, 5.4, 5.5 `[reviewer]`.
- DESIGN-GAPs: 1 subscriber footer (`composeListMail`), 3 list failure intro (`INTRO["ai-digest-newsletter.service"]` in `src/core/run-notify-failure.ts`).
- Follow-ups: `context/changes/newsletter-delivery/follow-ups/review-fixes.md` (#1 `readBoundedBody` copies, #2 quiet-window re-arm).
- Reinstall note: `deploy/` changed (wrapper, new unit, `ad-ops-root`); it reaches the server only through `scripts/prod-reinstall-local.sh <sha>` after the deploy; until then the old wrapper ignores the new unit.
- No `QUESTION:` lines.

## 6. Autonomous decisions

1. The trigger fires whenever the `send` step ran, whatever its exit (plan wording "ran (not skipped)"); the engine itself answers `stale`, `no_edition` or sends. Would change: owner wanting no list start after a failed owner send.
2. `no_portal_env` exits through `finish 0` (prints `exit=0`, no record: `record_run` returns for this mode). Would change: none.
3. Counts line pattern allows an optional ` smtp=<3 digits>` after `stopped=`; the `run:` line copies only the stop word, never the code. Would change: owner wanting `smtp=` on the `run:` line.
4. Prod scripts' unit-answer line counts moved 5 -> 6 (deploy) and 6 -> 7 (reinstall) with the new unit appended last. Would change: none.
5. README § 15/16/17 and AGENTS.md written in the languages of their existing text (Polish / English); a stale "dwanaście" in § 15 corrected to fifteen. Would change: none.
6. Phase 4 commit `feat(...) (p4)`. Would change: none.
7. Earlier phases kept: p3 decisions 1-4 (mixed TDD phase, multipart 415 rule, action-skew flaky one-off [human-review]) and p2 (`stopped=conn` mapping, `stopped=store` exit 2, `refused reason=no_file|compose` exit 2 [human-review]).
