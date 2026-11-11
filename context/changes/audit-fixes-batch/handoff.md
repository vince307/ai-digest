# Handoff — `audit-fixes-batch` (slice fix)

Written by the `/10x-tdd audit-fixes-batch phase 5` step of run `2026-11-11-audit-fixes-s09`: Phase 5 is committed
(`f7b70df`), rows 5.1–5.6 ticked, 5.7–5.8 are `[reviewer]`. Next is Phase 6 (runbook, agent docs, follow-ups, seam
sweep, owner rows; driver `impl`). Do not break: the stamp `last-daily-ok` is read by `mode_check` (regular, non-symlink,
root-owned, one line `^[0-9]{1,12}$`, stale > 172800 s) and written only by `mode_daily`; the check now needs the new
wrapper AND the new unit (`After=`) and `ad-ops-root` (`--since -14d`), all reaching the server only on the reinstall.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-batch`, cut from `main` at `0eca3c0` |
| Commits | docs commits + p1 (`864da68`) + p2 (`7021ed4`) + p3 (`93eec53`) + p4 (`f35d9e9`) + p5 (`f7b70df`, `feat(audit-fixes-batch): żywotność checku, blokada i reguła poprzedniego tygodnia (p5)`) + this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |
| Roadmap | not touched: non-roadmap change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `mode_check`: `resolve_tag`, `lock 300`, header, `timer_line` (returns non-zero unless enabled+active; line unchanged) x2, `stamp_line` (`run: mode=check daily_ok=<N>h[ stale]\|missing\|invalid`), then Fri–Sun `step check-sent`, Mon–Thu `step check-sent-previous … check-sent --previous` with `run: mode=check late: previous week sent …` / `missed: …`; exit = worst step, at least 1 on a liveness failure. `weekday_gate` stays for `mode_friday` only |
| `deploy/systemd/ai-digest-check.service` | `After=` also names `ai-digest-daily.service ai-digest-friday.service` (no Wants/Requires); `TimeoutStartSec=10min` unchanged (arithmetic in the wrapper comment) |
| `deploy/ops/ad-ops-root` | `cmd_runs` journal read is `--since -14d` |
| tests | `deploy/systemd/ai-digest-run.test.ts` (describe "ai-digest-run check", 13 cases; `find` stub `STUB_FIND_NOT_OWNED`), `deploy/systemd/units.test.ts` (After= case; the old "no daily/friday in the check unit" case removed), `deploy/ops/ad-ops.test.ts` (runs argv) |
| `context/changes/audit-fixes-batch/plan.md` | Progress 5.1–5.6 ticked with `f7b70df` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-batch` |
| RED (before edits) | 11 failures in 3 files, other files passed: `expected 'run: mode=check app_tag=0123456789abc…' to contain 'run: mode=check daily_ok=27h\n'`; `expected +0 to be 1` (stale, missing, timers disabled/inactive); `expected 'DOCKER image inspect …' to match /FLOCK -w 300 9/`; `expected 1 to be +0` (Monday late); units `expected 'network-online.target docker.service' to contain 'ai-digest-daily.service'`; ad-ops argv `to deeply equal` (no `--since -14d`) |
| GREEN `vitest run deploy` | 226 passed (one old units case contradicted the new `After=` rule and was replaced) |
| Break 1: threshold 172800 -> 176400 (49 h) | red: the 49 h stale case (plus one daily identity-lines case, not understood; passes restored); restored |
| Break 2: `timer_line` back to print-only | red: both timer cases; restored |
| Break 3: Monday `missed` despite exit 1 (`LAST_RC == 0 \|\| 1` prints `late`) | red: the Monday missed case; restored. Meta-check: Monday-with-sent-prints-missed was not a separate break, the late case already passes through that exit 0 branch |
| Break 4: `lock 300` removed from `mode_check` | red: the lock case only; restored |
| Break 5: `After=` daily/friday removed | red: the units After case; restored. Meta-check: `systemd-analyze verify` would stay green, only `units.test.ts` guards it |
| `pnpm lint` / `tsc --noEmit` / `pnpm build` | OK / OK / OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 46 files, 1028 tests (after p4 46 / 1017: +0 files, +11 tests; no new file, cases live in existing files) |
| shellcheck v0.11.0 on the CI file set | exit 0 |
| `docker run ... install-ops.test.sh` | `PASS: systemd units installed and verified`, `ALL PASSED` |
| e2e / smoke | skipped: `Full e2e in phase gate: no`, E2E=off |
| Hooks | fired on edits; nothing outstanding |

## 4. Next command

`/10x-implement audit-fixes-batch phase 6`

## 5. Open

- Manual rows `[reviewer]`: 1.6, 2.6, 4.7, 4.8 (both install orders: old image -> `check-mail` exit 2 -> `check-mail-exit2` alert, no stamp), 3.7 (image log `^PASS: check-mail fails closed` at ship), 3.8 (check-mail never sends; lazy import; no secret in lines; `check-sent` without argument unchanged).
- Phase 5 (done) note: stamp is `$APP_DIR/last-daily-ok` (`mode_check` must accept only a regular, non-symlink, root-owned one-line `^[0-9]{1,12}$`; stale > 172800 s). `check-sent --previous` is for the Monday–Thursday rule. `mode_check` has no lock yet; `step` now needs `mktemp` in `$APP_DIR` for every mode (check too). Wrapper/units change only reaches the server on the maintainer's reinstall (Phase 6 row).
- The old check alarm subject (`alarm: digest tygodnia nie wyszedł`) is gone; the check unit status text now lands in `(exit <status>)`.
- Human checklist (plan Phase 6): 6.9 reinstall `deploy/` only after `scripts/prod-verify.sh <merge sha>` exit 0,
  Saturday–Wednesday, never Friday 05:00–09:15, no unit running; 6.10 first daily run with the new wrapper; 6.11 first
  Friday check; 6.12 the Mon–Thu check rule (`check-sent --previous`) against the owner's 5.15.
- Known risks and deferred follow-ups: as in the plan; Phase 6 writes `follow-ups/review-fixes.md` with `Trigger:` lines.
- No `lessons.md` in the foundation folder.

## 6. Autonomous decisions

- **TDD gate: implementation absent, driver stays `tdd`.** The catches, the EF-1 branch and the DG-3/DG-4 lines did not
  exist (15 RED assertions). Would change: none.
- **Test seam: `faultyDb` Proxy helper** (`src/core/test-fault-db.ts`) instead of adding store injection to the
  runner deps, so runner signatures and the CLI stay unchanged. Rejected: faking `now()` call counts (cannot reach
  `countAttempt`/`save`). Would change: a reviewer preferring store injection.
- **Summarise database failure is held (rule R) like an environment failure**, with the reason `database write
  failed: <cause>`; it counts toward `failed` and the 3-in-a-row streak, so a broken database stops the batch with the
  existing `stopped:` line. Rejected: counting it as an item failure (would spend an attempt on a video whose summary
  was fine). Would change: the owner wanting DB write errors never to touch attempts.
- **Transcripts: a failure whose row `attempt()` already stored before the throw is not added to `pending` or settled**
  (plan: "the caught video is not added to `pending`"). Side effect: such a blocked row is not counted later in that
  batch; the next run decides. Would change: counting it at once for aged videos.
- **Aged summarise `recordFailure` failure prints `count=failed | <cause>`** after the already printed `failed … counted=age`
  line (not a second `record=failed`), and keeps the attempts from the outcome. Would change: none.
- **Commit type `fix`**: production code dominates the diff. Docs (Progress shas, this handoff) in a follow-up
  commit, since a row cannot cite the sha of its own commit and amending is forbidden.
- **Skill prompts decided in place** (manual gate, how to proceed, commit message, dirty paths): committed only the
  planned set, stopped after Phase 1.

### Phase 2 (this step)

- **TDD gate: implementation absent, driver stays `tdd`** (5 RED assertions). Would change: none.
- **Success line format** `sent message_id=<id> response="<text>"` with both fields omitted when the transport returns
  none; the line prefix `send: week=<w> sent` is unchanged. Two existing tests that matched the bare line were
  loosened to the prefix. Would change: the Phase 4 classifier needing a fixed field order.
- **SE-4 second line goes to stderr** right after the `marker=kept` failure line. Would change: none.
- **Commit type `fix`; docs (Progress shas, handoff) in a follow-up commit**; manual gate, how to proceed, commit
  message and dirty-path prompts decided in place; stopped after Phase 2.

### Phase 3 (this step)

- **TDD gate: implementation absent, driver stays `tdd`** (7 + 3 + 4 RED assertions). Would change: none.
- **`check-mail` ok line** `check-mail: ok host=***` (host is a configured value, so `redact` masks it, matching the
  plan's "style line without any secret"). Would change: the wrapper wanting the host visible.
- **Journal head**: only leading lines starting with `run: ` (max 3) are kept, and only when the journal exceeds 500
  lines; the `pominięto` count excludes them. Would change: keeping the head even for short journals (no need, nothing is cut).
- **Old check-subject test removed** (the plan replaces that subject); the new case asserts the new one.
- **Commit type `feat`; docs (Progress shas, handoff) in a follow-up commit**; manual gate, how to proceed, commit
  message and dirty-path prompts decided in place; stopped after Phase 3.

### Phase 4 (this step)

- **TDD gate: implementation absent, driver stays `tdd`** (25 RED assertions). Would change: none.
- **`check-mail` exit 2 gives reason `check-mail-exit2`** (not `check-mail`): token `check-mail` is exit 1 only; any rc >= 2 is `<step>-exit<rc>`. Would change: the owner wanting one token.
- **Alert exit** is `max(worst, 2)`; the invalid-proxy path keeps 3 and adds `transcripts-skipped`. All steps still run after an earlier alert reason.
- **`HARDEN` includes the two `-e` flags** (CLAUDE_CONFIG_DIR, DISABLE_NONESSENTIAL_TRAFFIC), so the docker argv order changed (env-file args now after them); the tests assert content, not order.
- **Journal feed 5000 lines** (engine keeps its last 500 plus head, Phase 3); the fallback `-n 300` journal read is unchanged.
- **`daily_alerts` also runs for `friday`?** No: only `MODE=daily`; friday/check capture the output but classify nothing and keep exit = worst.
- **Commit type `feat`; docs (Progress shas, handoff) in a follow-up commit**; manual gate, how to proceed, commit message and dirty-path prompts decided in place; stopped after Phase 4. No `lessons.md`.

### Phase 5 (this step)

- **TDD gate: implementation absent, driver stays `tdd`** (11 RED assertions). Would change: none.
- **Stamp reader** reads the epoch from the file content (not mtime); a future epoch (> now + 300 s) is `invalid`; exactly 48 h is fine, > 48 h `stale`. Would change: the owner preferring mtime.
- **Mon–Thu `late`/`missed` lines** printed only for step exit 0 / 1; exit >= 2 prints neither (step error, exit 2). The old test "Mon–Thu: missed, no docker call" was rewritten: Mon–Thu now calls `check-sent --previous`. Would change: none.
- **Foreign-owner case** simulated with a `find` stub that hides `-user` matches (dry-run owner = invoking user). Would change: none.
- **Check step name `check-sent-previous`** gives container `ai-digest-run-check-sent-previous`. Would change: none.
- **Commit type `feat`; docs (Progress shas, handoff) in a follow-up commit**; manual gate, how to proceed, commit message and dirty-path prompts decided in place; stopped after Phase 5. Both install orders stay loud: old wrapper + new image unchanged (Phase 4); new wrapper + old image: `check-sent --previous` on an old image answers an unknown-command exit 2 on Mon–Thu (exit 2, loud), Fri–Sun unaffected.
