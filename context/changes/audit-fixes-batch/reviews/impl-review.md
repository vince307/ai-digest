<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Batched observability audit fixes and the owner's alerting decisions

- **Plan**: context/changes/audit-fixes-batch/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-12
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning (fixed), 7 observations

Step `/10x-impl-review audit-fixes-batch` of run `2026-11-11-audit-fixes-s09`, no human in the loop. The reviewer read the
diff `main...HEAD`, the wrapper `deploy/systemd/ai-digest-run.sh` in full and the engine runners. It re-ran every suite
itself. No `context/foundation/lessons.md` exists, so no lesson applied.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (one drift found and fixed: F1) |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Suites re-run in this step (sandbox disabled where the profile requires it)

| Suite | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (before F1 fix) | 46 files / 1028 tests passed. Baseline 45 / 959, so +1 file (`run-check-mail.test.ts`) and +69 tests from the branch |
| same, after F1 fix (`258892f`) | 46 files / 1029 tests passed: 959 + 69 + 1 review test = 1029 |
| `pnpm build` | exit 0 |
| shellcheck (CI file set, `koalaman/shellcheck:v0.11.0`) | exit 0 |
| `docker run … ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | `PASS: systemd units installed and verified`, `ALL PASSED` |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | `PASS: check-mail fails closed without SMTP configuration (exit 2, names SMTP_HOST)`, `ALL PASSED` |
| E2E | off (profile § 11) |

**Deliberate breaks re-executed:**

1. Classifier pattern `'^stopped: '` changed to `'^NOPEstopped: '` in `daily_alerts`. Two tests went red (`transcripts exit 1 with a stopped: line alerts …` and `summarise …`), then it was restored. Meta-check: the stub docker prints the line, and only the wrapper's grep turns it into a reason. The break therefore proves that the wrapper reads `stopped:` and exits 2 on it.
2. TDD RED re-check for Phase 2: `if (older)` changed to `if (false && older)` in `sendOneWeek`. `an older week that cannot be composed is skipped (exit 1, SE-7) …` went red, then it was restored. The test fails without the production branch.
3. F1, test-first: a new test with `run:` lines between engine lines went red against `HEAD_LINES = 3` (received the omission line where the second `run:` line belonged). It turned green after the fix.

**Not run:** `check-mail` against a real SMTP host. The run holds no secrets, so this is not allowed. It is covered by the in-process `smtp-server` tests and the image smoke line above. The first real verify is `[human]` row 6.10.

**Migration:** none. `git diff --name-only main...HEAD -- src/core/db/migrations` is empty. `src/core/db/attempts.ts`, `summarise/agent.ts` and `db/summaries.ts` are untouched.

**Hosts:** the branch adds no real server host name, IP or port. Only the placeholders `<host>.<tailnet>.ts.net` and `127.0.0.1` appear in tests.

## Live schedule safety (top risk): verdict SAFE

- **(a) New image + old wrapper/units.** The old wrapper never calls `check-mail` or `check-sent --previous`. `check-sent` without an argument is unchanged. Every changed engine exit keeps its old meaning to the old wrapper:
  - A per-video DB error used to crash with exit 2 and is now exit 1, which is still non-zero and still mails under the old unit (no `SuccessExitStatus`).
  - SE-7 goes from 2 to 1, still non-zero.
  - `notify-failure` arguments are unchanged. The head keep only applies above 500 lines, which the old `tail -n 500` never feeds.

  No new silent path. No double send: the explicit path is unchanged. In `sendOneWeek`, `older` is true only in the automatic loop. A `markSent` failure keeps the marker, so the next run says `uncertain` and never re-sends. The older-week compose failure is still `stop: false`, as on main.
- **(b) New wrapper + old image (reinstall before deploy).** `check-mail` on the old CLI gives `Unknown command`, exit 2, reason `check-mail-exit2`, exit 2 and a mail every day. No stamp is written, so the Friday check prints `daily_ok=missing` and exits 1. On Mon–Thu, `check-sent --previous` on the old `runCheckSent` gives `usage: check-sent`, exit 2. Loud in every mode, never silent.
- **(c) `SuccessExitStatus=1` cannot hide an outage.** Each case below ends with a mail:

  | Case | Path to exit ≥ 2 or 3 |
  |---|---|
  | Stopped batch | `stopped:` reason, exit ≥ 2 |
  | DB write failure | `(record|count)=failed` gives `db-write`. Every such line coincides with exit 1 (`bad`/`failed > 0`), so the grep is reached |
  | check-mail failure | exit 1 gives `check-mail`; exit ≥ 2 gives `check-mail-exit<rc>` |
  | Wrapper failure | `die` gives 3. Any other unplanned non-zero exit goes through the `cleanup` EXIT trap, which maps it to 3 when `FINISHED=0`. A `tee` failure gives `die "capture failed"`, because the rc is taken from `PIPESTATUS[0]` |
  | Missing image or tag, `secrets.env` missing, lock busy | `resolve_tag` / `need_secrets` / `lock` → `die`, exit 3 |
  | Invalid proxy | `WORST=3` plus `transcripts-skipped` |

  The only exit 1 outside the trap is the non-root guard. It cannot run under the root unit: no `User=` (O2).
- **(d) Check timing.** The worst case is `resolve_tag` inspect, plus lock 300 s, plus four `systemctl` reads, plus `docker rm`, plus step 120 s + `--kill-after=30`, plus `docker rm`. That is about 460 s, under `TimeoutStartSec=10min`. Waiting in the queue behind `After=` is not counted. The constraint is written in the `mode_check` comment. A hung Docker daemon would hit the 10 min timeout: a unit failure with an alert, so loud (pre-existing, O7).
- **(e) Stamp integrity.** `last-daily-ok` is written only in `mode_daily`'s `alert=no` branch, under the lock. With no reason, `WORST ≤ 1`, because every rc ≥ 2 adds `<step>-exit<rc>` and `WORST=3` adds `transcripts-skipped`. `grep` finds no other writer in `deploy/`, `src/` or `scripts/`. `mode_check` and `ad-ops-root` only read it.

## Findings

### F1 — Alert mail kept only leading consecutive `run:` lines (max 3), plan said every `run:` line of the cut head up to 50

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/core/run-notify-failure.ts` `runNotifyFailure` / `HEAD_LINES`
- **Detail**: The plan (Critical Implementation Details, "Notify header keep") and the Desired End State said "keeps every `^run: ` line from the cut head (≤ 50)". Phase 3 instead kept only consecutive leading `run:` lines, at most 3. Its test fed three adjacent `run:` lines, which a real daily journal never has, because engine output sits between the step lines. In a long daily journal the mail kept the `start` line but lost the `step=check-mail`/`step=fetch exit=` lines.
- **Fix**: Take up to 50 `run: ` lines from the dropped part, wherever they sit. Added a test with interleaved lines (red first) and updated the `AGENTS.md` notify-failure text.
- **Decision**: FIXED — `258892f` `fix(audit-fixes-batch): mail alarmu zachowuje wszystkie linie run: z uciętej głowy (do 50)`

### F2 — Fetch classifier pattern wider than the plan's literal

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `deploy/systemd/ai-digest-run.sh` `daily_alerts`
- **Detail**: The plan says `^0/[1-9][0-9]* channels ok`. The wrapper uses `(^|[^0-9])0/[0-9]+ channels ok`, a superset that alerts in more cases, never fewer. `10/30` does not match. The contract test `runFetch summary line contract` pins the engine side.
- **Fix**: none needed.
- **Decision**: RECORDED

### F3 — Non-root guard exits 1 before the EXIT trap

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `deploy/systemd/ai-digest-run.sh` (top-level `EUID` check)
- **Detail**: Exit 1 is a systemd success on the daily unit. The units have no `User=`, so the guard cannot fire under systemd, and the header documents it.
- **Fix**: none needed.
- **Decision**: RECORDED

### F4 — `check-mail` against a real SMTP host not exercised in the run

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `src/core/run-check-mail.ts` `runCheckMail`
- **Detail**: The run holds no secrets, so a live SMTP verify is not allowed. The in-process `smtp-server` tests and the image smoke (`PASS: check-mail fails closed …`) cover it. The first real verify is `[human]` row 6.10 (`step=check-mail exit=0`).
- **Fix**: none needed.
- **Decision**: RECORDED

### F5 — Quiet-day outage stays mail-free (accepted risk)

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `deploy/systemd/ai-digest-run.sh` `daily_alerts`
- **Detail**: One or two `blocked`/529 failures without `stopped:` end exit 1 with no mail, and the stamp is still written. Owner decision #16 accepts this, and the plan lists it as Known risk F4. A stopped batch, the 7-day `STUCK_AFTER_MS` bound and the digest's „Bez transkryptu” keep it visible.
- **Fix**: none needed.
- **Decision**: RECORDED

### F6 — A classifier `grep` error reads as "no match"

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `deploy/systemd/ai-digest-run.sh` `daily_alerts`
- **Detail**: `grep -qE` exiting 2 (unreadable `OUT_FILE`) inside `if` counts as no match. The file is created by the same `step` (root, 077), and only that step removes it, after classification. This is theoretical, not a reachable path.
- **Fix**: none needed.
- **Decision**: RECORDED

### F7 — Check `resolve_tag` has no own timeout

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `deploy/systemd/ai-digest-run.sh` `resolve_tag`
- **Detail**: This predates the branch. A hung Docker daemon in `docker image inspect` is bounded only by `TimeoutStartSec=10min`, which is a unit failure followed by an alert, so loud.
- **Fix**: none needed.
- **Decision**: RECORDED

### F8 — Placeholder hostname form in `deploy/README.md` (pre-existing)

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: `deploy/README.md` § 4 (main), plan row 6.9
- **Detail**: `root@<host>.<tailnet>.ts.net` is a placeholder already on main. The branch repeats only the placeholder and adds no real host. Out of scope.
- **Fix**: none needed.
- **Decision**: RECORDED

## Reviewer rows

| Row | Result |
|---|---|
| 1.6 | ticked. No migration. `ATTEMPT_LIMIT`, rule R and `STUCK_AFTER_MS` are untouched. The `stopped:` texts match main: the only extra emitter is the summarise `databaseFailure`, which uses the existing streak text. Open-db is still exit 2. Every changed test uses `mkdtemp` roots |
| 2.6 | ticked. Explicit `send <week>` has `older=false`, so its path is unchanged. Marker `cleared|kept|none` is unchanged. `response=`/`message_id=` go through `redact`. Tests use `SMTP_HOST: "127.0.0.1"` only. No migration |
| 3.8 | ticked. `runCheckMail` calls only `verify()`, then `close()`. It is lazy-imported in `cli.ts`. Lines go through `redactor`/`describeError(err, redact)`. `check-sent` without an argument is unchanged |
| 4.8 | ticked, see (a)–(c). Output is only `grep -q`'d and never evaluated or re-printed. Secrets travel only by `--env-file`. Friday and check units have no `SuccessExitStatus` (`units.test.ts`) |
| 5.8 | ticked. `mode_friday` and `weekday_gate` are textually identical to main except `FINISHED=1`. Check alerts on any non-zero. `cmd_runs` only reads (`--since -14d`). The stamp is written only by `mode_daily` |
| 3.7, 4.7, 5.7, 6.8 | `[reviewer] (CI at ship)`, left open for the ship step. Each names a job and lines that `scripts/ci-local.sh --log 0eca3c019c47e1b00f8d598b9a314074319fc589 <job>` really contains: image has `PASS: notify-failure fails closed without SMTP configuration (exit 2, names SMTP_HOST)` and `ALL PASSED`. ops-check has `::: shellcheck (15 files)`, `PASS: systemd units installed and verified`, `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected` and `ALL PASSED`. gate has `Test Files  45 passed (45)`, with ANSI codes; the row's regex `Test Files .*46 passed` still matches across them. Expected at ship: 46 files |
| 6.9–6.12 | `[human]`, open |

MERGE: CLEAR — no open CRITICAL, all automated criteria met and every suite green (46 files / 1029 tests); the one WARNING (F1) is fixed in 258892f; live-schedule safety (a)–(e) holds.
