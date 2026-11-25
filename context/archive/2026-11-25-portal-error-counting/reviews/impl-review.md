<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: portal-error-counting

- **Plan**: context/changes/portal-error-counting/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-25
- **Verdict**: NEEDS ATTENTION (both CRITICAL findings fixed in `f90344a`; after the fixes: APPROVED)
- **Findings**: 2 critical, 3 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | FAIL → PASS after `f90344a` (F2) |
| Architecture | PASS |
| Pattern Consistency | WARNING (F3, F4 fixed; F8) |
| Success Criteria | FAIL → PASS after `f90344a` (F1) |

## Evidence (observed in this step)

| Check | Result |
|---|---|
| lint, format:check, typegen + tsc | ok |
| Vitest (sandbox off), before fixes | 206 files / 3874 tests (main baseline 202 / 3751: +4 files `caller`, `process-handlers`, `instrumentation`, `write-faults` tests; +123 tests) |
| Vitest after `f90344a` | 206 / 3875 (+1: the planted-journal-numbers harness row) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok, `portal-local: ok` |
| Full E2E `pnpm exec playwright test` (code incl. fixes) | 113 passed (baseline 113, +0) |
| `docker build --platform linux/amd64 -t ai-digest:local .` | ok |
| `scripts/image-smoke.sh ai-digest:local` | **FAIL** before fixes (`portal /api/health/ready does not answer 503 ready=no …`: body now ends `usage_db=absent settings_db=absent`); after `f90344a` `ALL PASSED`, 49 PASS lines incl. `PASS: portal bundle carries the client error reporter` |
| shellcheck v0.11.0 (AGENTS.md file list) | rc 0 |
| `install-ops.test.sh` in `ubuntu:24.04` | `PASS: systemd units installed and verified`, `ALL PASSED` |
| Migrations | no file under any `*-migrations/` in `02bd102..HEAD` |
| Hook bypass | none: `.claude/` untouched, no `--no-verify`, no new `eslint-disable`/`ts-ignore`/`.skip`/`.only` |
| `Dockerfile`, `.dockerignore` | unchanged |
| Deliberate break (Phase 4 a, re-executed) | `noteUsageWriteOk()` removed from `bindUsage` → red `two failing writes then a success leave the breaker open and the count reset: expected 2 to be +0`; restored. RED evidence of every tdd phase names real assertions (per-phase handoffs `0f44a6b`, `ea36bf8`, `7feabe4`, `a390297`, `ffef000`) |
| Deliberate break (F2 fix) | wrapper at `HEAD~` with the new row → red `expected '' to be 'faults=10 …'` (the daily run aborted before the line); restored. Meta: the harness runs the real script on a stub journal, so it proves the bash arithmetic |
| Real-source read `ssh ad-ops runs` (read-only, once) | 20 `portal:` lines: 7 `start tag=`, 7 `start config=ok`, 6 `stopped exit=143 oom=false …`. Through `PORTAL_ERROR_EREs` (scratch tsx): `start` 7, `restart` 6 → 0 after the 0/130/143 exclusion, every other class 0. The real wrapper counting code (extracted `portal_count` + body) on these lines prints `run: mode=daily portal_errors=0 client_owner=0 skew=0 capped=0 thumb=0 faults=0 anon_errors=0 refused=0 restarts=0 oom=0 starts=7 dropped=0` |
| Privacy | every new logger checked (`log.ts` `flushOne`/`repeats=`, `client-error.ts` `flushClientErrorDrops`, `request-error.ts` `logRequestError` `caller=`/`logProcessError`, `readiness.ts` store lines, `record.ts`): fixed words, counts, ` | Name CODE` only; `NAME` anchored and bounded |
| `/api/client-error` | auth posture unchanged except the caller class; content type, 1 KiB cap and parse unchanged; no owner id from the client (forged-cookie cost: F5) |

## Findings

### F1 — Image smoke red: readiness body gained `settings_db=` but the smoke regex did not

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/image-smoke.sh (the `^ready 503 ready=no …` grep)
- **Detail**: Phase 5 appended `settings_db=absent` to `/api/health/ready`; the image smoke matches the whole body exactly, so the ci-local `image` job would fail. Phase gates never build the image (the contract's image lesson, again).
- **Fix**: add `settings_db=absent` after `usage_db=absent` in the expected body.
- **Decision**: FIXED in `f90344a` (re-run: ALL PASSED)

### F2 — Journal numbers reach bash arithmetic unbounded; one planted line aborts the daily run

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `portal_count`, `portal_errors_line` (`dropped` loop)
- **Detail**: `n=$((n + v))` with `v` from the journal: `suppressed=08` is invalid octal and `dropped=1 dropped=a[$(…)]` (greedy `sed 's/^.*dropped=//'`) is evaluated as an expression; under `set -e` either kills the daily run (no stamp, no other reason). Next writes free text (error messages) under the same journal tag, so a line starting `portal: …` is not guaranteed to be ours.
- **Fix**: extract only `[0-9]{1,6}` followed by a space or end, add as `10#$v`; harness row with planted values.
- **Decision**: FIXED in `f90344a` (row red on the old wrapper, green now)

### F3 — Runbook § 16 described the write-fault refusal wrongly

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/README.md § 16 „Magazyny w gotowości”; src/core/usage/write-faults.ts header
- **Detail**: said the gate refuses with reason `pool_day` and that one call runs half-open; the code refuses `unavailable` with `usage_db=error | UsageWriteClosed` (counted in `faults=`) and every call runs half-open until the first write result.
- **Fix**: rewrite both sentences.
- **Decision**: FIXED in `f90344a`

### F4 — `AGENTS.md` and `src/instrumentation.ts` header lagged the change

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: AGENTS.md (`ssh ad-ops status` key list, S-04 check-alarm list); src/instrumentation.ts header
- **Detail**: the status keys stopped at `portal_share_db=`, the check alarm list lacked `settings-db`/`usage-db`, `prod-verify.sh` classes of the two keys were unstated; the `register()` header did not mention the process listeners.
- **Fix**: add them.
- **Decision**: FIXED in `f90344a`

### F5 — A forged session-named cookie counts as owner

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/portal/caller.ts `callerFromCookieHeader` (via `src/app/api/client-error/route.ts` `POST`, `src/instrumentation.ts` `onRequestError`)
- **Detail**: planned and disclosed in `[human]` row 1.7. Anyone can fill the owner's 60-report window (owner reports become `dropped=`) and raise the advisory `portal-errors` (owner `capped` at 1). No data or session is granted.
- **Fix**: presence first, then `hasSession`; a store fault keeps `owner`, a clean „no session” gives `anon`.
  - Strength: keeps the OB-258 goal (a broken `portal.db` does not demote the owner) and the alarm's integrity.
  - Tradeoff: one `portal.db` read per report again.
  - Confidence: MED — depends on the owner's answer to row 1.7.
  - Blind spot: whether scanners send session-named cookies at all.
- **Decision**: DEFERRED to `follow-ups/review-fixes.md` (Trigger: owner rejects row 1.7)

### F6 — `usage_db=write_fault` outlives the closed window

- **Severity**: 💡 OBSERVATION
- **Dimension**: Architecture
- **Location**: src/core/portal/readiness.ts `optionalStoreLines`
- **Detail**: plan Known risk F3, already a follow-up; row 5.7 decides.
- **Decision**: RECORDED

### F7 — A store newer than the image prints `ok version=<v>/<track>`

- **Severity**: 💡 OBSERVATION
- **Dimension**: Safety & Quality
- **Location**: src/core/portal/readiness.ts `optionalStoreLines`
- **Detail**: no `DB_TOO_NEW` word when `<v>` > track; predates this change (`<v>/<v>`), now at least visible in the number.
- **Decision**: RECORDED as follow-up

### F8 — `prod-verify.test.ts` does not read `deploy/readiness-fixtures.ts`

- **Severity**: 💡 OBSERVATION
- **Dimension**: Plan Adherence
- **Location**: scripts/prod-verify.test.ts (`describe("prod-verify.sh store keys …")`)
- **Detail**: the two readiness-body parsers (wrapper, `ad-ops-root`) loop over `READINESS_FIXTURES`; verify parses `ad-ops status` keys and carries its own class rows (write_fault, DB_TOO_NEW, weird, missing). Row 5.5 ticked on that reading.
- **Decision**: RECORDED

### F9 — A thrown value with a throwing `name`/`cause` getter leaves no line

- **Severity**: 💡 OBSERVATION
- **Dimension**: Safety & Quality
- **Location**: src/core/portal/log.ts `describeOne`; src/core/portal/client-error.ts `flushClientErrorDrops`
- **Detail**: `portalLog`'s outer try swallows it, so such a `route=process` error is uncounted; the drop flush relies on `portalLog` never throwing.
- **Decision**: RECORDED as follow-up

## Reviewer rows

- Ticked: 4.5, 5.5 (F8 note), 6.4, 6.5.
- Left for ship: 6.6 `(CI at ship)` — `scripts/ci-local.sh --log <40-hex sha> ops-check` must show `PASS: systemd units installed and verified` and `ALL PASSED`; 6.7 `(after deploy)` — `ssh ad-ops runs` line `run: mode=daily portal_errors=… faults=… starts=…` after the next daily run, `ssh ad-ops status` lines `portal_settings_db=` and `portal_usage_db=` after `DEPLOY_CMD`'s reinstall.

MERGE: CLEAR — both CRITICAL findings fixed in f90344a, every automated criterion re-run green (Vitest 206/3875, E2E 113, image smoke ALL PASSED, ops-check), warnings fixed or recorded with triggers
