# Handoff — `newsletter-delivery` (slice S-08)

Written by `/10x-impl-review newsletter-delivery` (commit `2c4e67c`): the browser proof is in (one spec, new Playwright project `list-delivery`); all five phases are done and the change is `implemented`. The next agent must not get wrong: the spec runs in its own project after `subscribers` because other anon specs count sink mails, and the remaining rows are `[reviewer]`/`[human]`.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery` |
| Commits | phase 1 `bed5984`, phase 2 `99e7c9e`, phase 3 `edd8b70`, phase 4 `6d4be31`, phase 5 `2c4e67c` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| Progress | 1.1-1.4, 2.1-2.5, 3.1-3.5, 4.1-4.6 ticked; 2.6, 4.7, 4.8, 4.9 `[human]`; 1.5, 3.6, 4.10, 4.11, 4.12 `[reviewer]` left; 5.1-5.3 ticked; 5.4, 5.5 `[reviewer]` left |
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
| `tests/e2e/newsletter-delivery.anon.spec.ts`, `tests/e2e/support/list-send.ts`, `seed-constants.ts` `LIST_SEND_ADDRESS`, `playwright.config.ts` project `list-delivery` | the E2E: sign-up and confirm on the landing, engine `build-digest`/`send`/`newsletter send` on a scratch root under `$AI_DIGEST_E2E_DIR` with a one-address copy of `newsletter.db`, one-click POST |
| `context/changes/newsletter-delivery/follow-ups/review-fixes.md` | #1 `readBoundedBody` copies and #2 quiet-window re-arm re-armed with triggers |

## 3. Verification

- Driver `e2e`. Spec ND-E1 (one test, risk: nearest test-plan risk 6 „powtórzony run wysyła drugi raz"; no own id). Green alone from a cold server (13 s). Full E2E: 142 passed (baseline 140 + 1 from p3 + 1 new), no retry, no flaky seen. Vitest 250 files / 5013 tests (unchanged), lint, format, typecheck, build, smoke 3100 OK (all observed).
- Deliberate breaks, each restored from a saved copy (`git status` clean for `src/` after): (1) `composeListMail` headers set to `{}` -> red on `expect(unsubscribe).toMatch(/\/api\/newsletter\/unsubscribe\?token=/)` (received undefined); (2) door one-click branch reads the body token (`const token = new URLSearchParams(text).get("token") ?? ""`) -> red on `toHaveURL(/state=invalid$/)`, received `state=ok`. Meta-check: the one-click POST still answered 200 under break 2 (the 200 assertion passed), so the red is the row-gone proof, not the status.
- ADAPT / ISSUE found by the full run: the first full run failed `tester-request.anon.spec.ts:18` (it takes the first mail beyond a count and asserts unchanged `mailCount`), because anon specs run in parallel and my spec mails through the same sink. Fix: new project `list-delivery` (dependencies `subscribers`) and `testIgnore` for the spec in `anon`; `webServer` untouched. Reproduced alone-pass / together-fail, then 142 green.
- Isolation: the engine CLI gets a minimal env (explicit sink SMTP values), root `$AI_DIGEST_E2E_DIR/list-send-root` (helper refuses empty, relative or repo `data/` roots), the portal root only read through `VACUUM INTO`; the only address is `zzlist-delivery@example.org` plus the owner mail to `owner-digest@e2e.invalid`.

## 4. Next command

`/10x-impl-review newsletter-delivery`

## 5. Open

- Manual-only rows: 1.5 `[reviewer] (CI at ship)`; 2.6, 4.7, 4.8, 4.9 `[human]`; 3.6, 4.10, 4.11, 4.12, 5.4, 5.5 `[reviewer]` (5.5 notes the new expected count 142).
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
8. Phase 5 commit `test(...) (p5)`; extra Playwright project `list-delivery` instead of editing other specs. Would change: reviewer preferring a mailbox-by-address fix in `tester-request.anon.spec.ts`.
