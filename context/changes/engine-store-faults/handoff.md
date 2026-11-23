# Handoff — `engine-store-faults` (slice fix:engine-store-faults)

Written by the `/10x-research` step of run `2026-11-23-audit-fixes`. Research is complete (`research.md`); nothing is
planned or implemented yet. The next agent must not get wrong: every new tail is ` | <Name>[ <CODE>]` from
`describeDbError` in `src/core/portal/log.ts` (there is no `src/core/log.ts`), never `fatal.ts` `describeError`, and the
wrapper EREs must stay matched by the tailed lines (`( |$)` already tolerates them — prove it with the shared fixture).

## 1. State

| | |
|---|---|
| Branch | `feat/engine-store-faults`, cut from `main` at `c37fc20` |
| Commits | 2 on the branch: `docs(engine-store-faults): change identity (autonomous run)`, `docs(engine-store-faults): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/engine-store-faults/research.md` | findings re-verified at `639907b`; `fault` shapes and per-command line grammar; grep-compatibility proof against `daily_alerts`, `friday_alerts`, `cmd_runs`; OB-218 design; Friday reasons line; advisory/Friday mail design; F4 split tail; old/new image × wrapper table; triggered follow-ups; 3-phase cut |
| `context/changes/engine-store-faults/change.md` | frontmatter `status: preparing`, `updated` (body unchanged) |
| `context/changes/engine-store-faults/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/engine-store-faults` |
| reads of every named symbol (`sendTestMail`, `runTestMail`, `sendTestMailAction`, `effectiveRecipients`, `effectiveSummariseConfig`, `guardStore`, `readSettingsState`, `claimTestMailSlot`, `runSend`/`sendOneWeek`, summarise header, `runNotifyFailure`/`INTRO`, `describeDbError`, `readTransportConfig`, `mode_daily`/`mode_friday`/`finish`/`record_run`/`daily_alerts`/`friday_alerts`/`only_advisory_reasons`/`mode_check`/`mode_alert`, `cmd_runs`, `acceptClientError`/`CAPS`) and the tests carrying the grammar | recorded in `research.md` § 1–9 |
| `metadata-guard.mjs inspect` / `mark-researched` | change.md `new` → `preparing` |
| lint / typecheck / unit / build / smoke / e2e | not run: research step (contract: no builds, servers or suites); baseline inherited, unverified: `c37fc20` lint OK, typecheck OK, unit 183 files / 3331 tests, build OK, smoke OK, e2e 109 passed |

## 4. Next command

`/10x-plan engine-store-faults`

## 5. Open

- Plan phases (research § 10): 1 core faults + CLI cap (`tdd`), 2 reason-aware failure mail in
  `src/core/run-notify-failure.ts` (`tdd`), 3 wrapper `deploy/systemd/ai-digest-run.sh` `mode_friday`/`friday_alerts`
  + `deploy/ops/ad-ops-root` `cmd_runs` + runbook/AGENTS (`tdd`, plus shellcheck and the `install-ops.test.sh` container
  test). All `Full e2e in phase gate: no` (no rendered UI or route response change).
- Copy of the advisory subject/intro and the Friday reason sentences is a proposal (research § 6); the plan fixes it.
- Deferred, to record in `follow-ups/review-fixes.md`: OB-221 (2026-11-18) escalation half (Friday check on a repeated
  `settings-store`; cheap variant = a wrapper stamp like `last-record-failed`); optional `run-settings.ts` `show` tail and
  `settings_save=busy` mapping of a BUSY `guardStore` fault (not named by any finding).
- Close in `follow-ups/review-fixes.md`: ob158 #4 (backup keys in `cmd_status`, met) and portal-backup-watch 1 (check
  intro, met). F5 (`TEST_MAIL_CODES`) does not fire.
- `deploy/` changes → the orchestrator reinstalls `deploy/` after the verified deploy (runbook § 15).
- No `DESIGN-GAP`.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | `fault?: unknown` in results, described at print time by `describeDbError` | carrying a pre-described string; `fatal.ts` `describeError` | same field name as `SettingsState.fault`; privacy rule (no messages/addresses) | none in this run |
| 2 | `summarise:` header gets a trailing ` | Name CODE` | a `settings_fault=` field | the described fault contains a space; the tail is the project's one pattern and `( |$)` already matches | a parser found that needs the header to end with `settings=` |
| 3 | `sendTestMailAction` catch logs `test_mail=failed | <Name CODE>` with no `recipients=` | `recipients=0`, `recipients=unknown` | the count is unknown; a false 0 was the finding | owner wanting a fixed field present on every line |
| 4 | OB-218: CLI skips `claimTestMailSlot` (no new output word) | counting only sends that left the client | CLI needs a root shell (runbook § 16); skipping also stops the CLI creating `settings.db` | evidence the CLI is reachable without a server shell |
| 5 | OB-221 escalation half deferred | in scope now | `pull-stamp` already escalates in `mode_check` (72 h); `settings-store` needs a new stamp or a `runs.db` reader (a new engine command would false-alarm on rollback) | owner asking for it (stamp variant) |
| 6 | Friday line `run: mode=friday alert=<yes|no>[ reasons=<list>]`, record unchanged (no `--alert`) | passing `--alert` for Friday | the existing test pins no `--alert`; reasons already recorded | owner wanting `alert` in the Friday record |
| 7 | OB-229 (2026-11-18) folded in: `daily:30`, plus `friday:12` | keep deferred | the new Friday line forces editing the same `for spec in …` line (handoff decision 7's reversal condition) | none |
| 8 | F4: separate last-10 `client_error` tail after the last-20 other portal lines | a synthesized anon count line | no line the portal never wrote; same filter, heads and cuts | owner preferring counts |
| 9 | Shared ERE fixture module (`deploy/engine-line-fixtures.ts`, name for the plan) | literal strings in two test files | proves the engine lines and the wrapper greps agree, as `READINESS_FIXTURES` does | plan finding a simpler equivalent proof |
| 10 | Advisory subject only when `--status` is `2` and the last daily alert line is advisory-only | any status | a `die` after the alert line ends 3 and must keep the error subject | none |
