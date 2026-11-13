<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Run and source status (M-2 S-02)

- **Plan**: context/changes/run-and-source-status/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-13
- **Verdict**: APPROVED (after the F1 fix, `859e7a0`)
- **Findings**: 0 critical, 1 warning (fixed), 4 observations
- **Range**: `git diff c1409ce...HEAD` (73 files before the fix; P1 `7d18264` … P6 `15202c1`, fix `859e7a0`)

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (F1 fixed) |
| Scope Discipline | PASS (extras are seam fixes, F2) |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS (F3 observation) |
| Success Criteria | PASS |

## Suites re-run in this step (sandbox disabled where needed)

Baseline (contract, main `c1409ce`): 66 test files / 1609 tests, e2e 7 passed.

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | clean (before and after the fix) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | clean (before and after the fix) |
| `vitest run --passWithNoTests` | 73 files / 1686 tests passed = 66 + 7 files (read-only, dashboard, schedule, format, db/runs, status/runs, run-record-run), 1609 + 77 tests. The fix touches no unit-tested file |
| `pnpm build`; `ls .next/standalone/src/core/db/runs-migrations/` | ok; `0001_runs.sql` traced |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` (`/` redirects to `/login`), before and after the fix; 3100 free |
| `pnpm exec playwright test` (full, cold) | 11 passed = 7 baseline + 1 `engine-seed` (P5) + 3 `dashboard-matches-engine` (P6); after the fix again 11 passed; 3102/3103 free |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED`, incl. `PASS: record-run in the image: runs.db user_version 1`, `PASS: portal reads the idle engine database read-only (user_version 8, write refused)`, `PASS: portal engine root read-only, data writable`, `PASS: portal refuses a missing engine database and creates nothing` |
| `install-ops.test.sh` (ubuntu:24.04) | `PASS: systemd units installed and verified`, `ALL PASSED` |
| shellcheck v0.11.0 (AGENTS.md file set) | exit 0 |
| actionlint 1.7.7 | exit 0 |

## Deliberate breaks re-executed (one at a time, restored, `git status` clean after each)

1. `src/core/db/read-only.ts` `defaultOpen` with `readonly: false` → `read-only.test.ts` „opens an engine db at the current version and refuses a write” red (`expected function to throw`); 26 others green. Meta-check: only the write-refused case guards the flag; the byte-identical case stays green because the reader does not write — the two together prove "cannot write" and "did not write".
2. `src/core/status/dashboard.ts` `readEngineStatus` mapping `problem === "empty"` to `ok` → E2E „run results and source states …” red (`Expected substring: "Brak wpisów"`, received `…hollow.e2e.invalidBlogOK`); the counts test stayed green. Restored.
3. F1 RED: the new spec assertion `toContainText(SEED_APP_TAG.slice(0, 7))` red against the unfixed `RunLine` (received `DziennydailyBłąd13 lis, 20:59Powód: transcripts-failed…`), green after the render.

## Migration on data and rollback safety

- **runs.db track 0001 on data**: an engine root seeded by `tests/e2e/support/engine-seed.ts` (engine stores + three real `record-run` calls) → `ai-digest.db` v8, `runs.db` v1 with 3 runs; a 4th `record-run` through the CLI re-opened the populated `runs.db` (`record-run: ok mode=backup steps=1`, now 4 rows, v1); then 25 × `readEngineStatus` + `readRunStatus` → `ok`, 4 sources, runs daily/friday/check/backup; `ai-digest.db` sha256 prefix `086100d55e66cfed` before and after, `user_version` 8, no `-wal`/`-shm` created by the portal reads.
- **Previous image + new wrapper**: `c1409ce`'s `src/core/cli.ts` (identical in `673076f`) run with `record-run …` → `Unknown command: record-run …`, exit 2, nothing created under the root. The wrapper maps that to `run: mode=<m> record=failed record_exit=2` before the unchanged final line (`deploy/systemd/ai-digest-run.test.ts`, friday case; exit, `alert=`, stamp asserted unchanged).
- **New image + old wrapper**: the new `ai-digest:local` image, run with the old portal mounts only (portal-state at `/srv/ai-digest/data/portal`, no `AI_DIGEST_ENGINE_ROOT`) → `engine: {"state":"unavailable","reason":"sources"}`, `runs: {"state":"none"}`, one `portal: engine_db=unavailable code=sources` line, nothing written.
- **Real timeout bound** (throw-away ubuntu:24.04 shell, the extracted `record_run`, a stub `docker`): a stub ignoring SIGTERM → `record=failed record_exit=137` after 15 s (12 + kill-after 3), followed by `docker rm`; a stub honouring SIGTERM → `record_exit=124` after 12 s; the run's own final line `exit=0` unchanged. Upper bound 2 + 15 + 3 = 20 s as planned.
- **Native arm64 mount** (alpine:3.20, sqlite3 CLI `-readonly`, idle WAL copy of the seeded DB): with `root:ro` + `root/data` rw → `wal`, `user_version` 8, write refused (`attempt to write a readonly database (8)`), `touch /srv/engine/x` refused, `/srv/engine/data` writable; with `root:ro` only on a fresh idle copy → `unable to open database file (14)`. Research experiment A reproduced natively; the server (amd64 Linux) proof stays the maintainer's row 4.11.

## Read paths

- Auth: `src/proxy.ts` gates `/` (anon spec: raw 307 to `/login`, no seeded name or reason in the body); `Dashboard` calls `await connection()` then `await requireSession()` before any read; the shell outside `Suspense` (nav, `h1`) holds no engine data.
- No `"use client"` file imports `src/core` (only `login-form.tsx`, `confirm-form.tsx` are client files); no `better-sqlite3` or SQL in `src/app`; no `AI_DIGEST_E2E_DIR` in `src scripts deploy Dockerfile`.
- `SQLITE_BUSY` → `classifyDbError` → `busy` → `EngineState kind="busy"` („Silnik właśnie pracuje”), never cached (unit tests); one BUSY classifier (`isBusyCode`) used by `read-only.ts`, `login.ts`, `readiness.ts`.
- Portal never writes `ai-digest.db`/`runs.db`: the only portal openers are `openReadOnly`/`readOnlyHandle` (`readonly: true, fileMustExist: true`); `openDatabase` for `runs.db` is called only by `run-record-run.ts`. Code-level proof confirmed (break 1, migration-on-data above); the privilege side (rw `data/`, same uid) is owner row 5.11 (c) and follow-up 6.

## Findings

### F1 — Run line did not show the record's `app_tag`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/app/dashboard/run-summary.tsx `RunLine`
- **Detail**: Plan „Desired End State” and P5 DESIGN-GAP 1 call for the short `app_tag` on each run line, and the archive closure of audit-fixes-batch PL-3 („Closed (narrowed) … the dashboard shows the `app_tag`”) depended on it; `RunLine` rendered the mode word but never `run.appTag`, and no spec asserted it.
- **Fix**: render `run.appTag.slice(0, 7)` mono muted after the date; `SEED_APP_TAG` shared in `tests/e2e/support/seed-constants.ts` (used by `engine-seed.ts`) and asserted in `run-and-source-status.spec.ts` (RED before, GREEN after).
- **Decision**: FIXED — `859e7a0`

### F2 — Diff holds files the plan does not list (row 5.7)

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: `src/core/summarise/blog-label.ts`, `src/core/summarise/input.ts`, `src/core/portal/readiness.ts`, `src/core/summarise/batch.ts`, `src/app/dashboard/icons.tsx`, `num.tsx`, `tests/e2e/support/seed-constants.ts`, `engine-expected.ts`, `context/changes/run-and-source-status/plan-brief.md`
- **Detail**: Each is a seam fix or a helper the plan's intent requires: `blogLabel` split out so the portal bundle does not pull `input.ts`'s `import.meta` prompt paths (the build broke otherwise; `input.ts` re-exports it, one implementation); `isBusyCode` merge is the plan's own „a second BUSY classifier” sweep item; `batch.ts` is the planned `POST_BATCH_CAP`/`postsDeferred` export; icons/num are local presentational pieces (no new dependency); the two E2E helpers are test-only. No "What We're NOT Doing" boundary is crossed (no engine migration, no buttons, no backup/readiness/ad-ops-root change).
- **Fix**: none; row 5.7 ticked with this judgement.
- **Decision**: ACCEPTED

### F3 — E2E expected counts repeat the aggregator's verdict loop

- **Severity**: 👁 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Pattern Consistency
- **Location**: tests/e2e/support/engine-expected.ts (top-level), src/core/status/dashboard.ts `readEngineStatus`
- **Detail**: Both call the same store functions (`eligible`, `heldTotal`, `summaries.get`, `waitingVideos`, `waitingForSummary`), but the verdict-to-count mapping is written twice; a wrong mapping would be copied into the expectation. The P6 break 2 (waiting count off by one) shows the shared store calls are what the spec actually guards.
- **Fix**: extract `digestCounts` into `src/core/status/` and call it from both · Strength: one rule, the spec then guards rendering only · Tradeoff: touches the aggregator after its gate · Confidence: MED — small refactor · Blind spot: none significant.
- **Decision**: DEFERRED — follow-ups #7

### F4 — `ssh ad-ops runs` window holds one more line per run

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: deploy/ops/ad-ops-root `cmd_runs` (`tail -n 30`), deploy/systemd/ai-digest-run.sh `record_run`
- **Detail**: The new `run: mode=<m> record=ok|failed record_exit=<rc>` line matches the `cmd_runs` regex (as planned, no change there) and never reads as a final `exit=` line (no parser matches `record_exit=`), but it shares the 30-line window.
- **Fix**: none now; follow-ups #8.
- **Decision**: DEFERRED — follow-ups #8

### F5 — Unused `lastDigest` field and minor notes

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/status/dashboard.ts `EngineStatus.lastDigest`; src/app/dashboard/run-summary.tsx `detailLines` keys; runbook § 16 „Przed reinstalacją”
- **Detail**: `lastDigest` (via `digests.latest()`/`sendState`) is computed and unit-tested but not rendered (harmless, one indexed query; S-03 may use it). `detailLines` keys by text (`key={d}`), unique for the wrapper's vocabulary. The runbook says the dashboard shows „Stan jest niedostępny” before the reinstall; measured: the engine part is unavailable while the run part shows „Brak zapisanych przebiegów” — both are inert, the sentence is accurate for the engine section. A native read-only open of an idle WAL database leaves `-wal`/`-shm` in `data/` (owned by the reader's uid 1000, same as the engine), as research predicted.
- **Fix**: none.
- **Decision**: ACCEPTED

## Rows

- Ticked by this review (`859e7a0`): 1.6, 2.7, 3.6, 5.7, 5.12, 6.5 — each performed above (greps of `src/core/status` for SQL/Next/`await`: none; `record` one `.immediate()` transaction, `toISOString` UTC, grammar-only text; record container: `HARDEN` + one root mount, no `--env-file`, no proxy, touches neither `WORST` nor `ALERT_REASONS`, bound measured; check budget comment 560 + 20 = 580 s; `text-small` = 0.875rem = 14 px, „Wyloguj” `h-11` = 44 px, nav link `py-5`; specs: `getByRole` locators, auto-waiting `expect`, no `waitForTimeout`).
- Left open, `[reviewer] (CI at ship)`: 4.7 (job `image`: `^PASS: record-run in the image: runs\.db user_version 1$` and the two portal engine lines, `ALL PASSED`), 4.8 (job `gate`: `Test Files .*passed`, none `failed`; job `ops-check`: `PASS: systemd units installed and verified`, `ALL PASSED`) — both name the ci-local job and the log line.
- Not mine: 5.9 `[visual]`; 4.9, 4.10, 4.11, 5.10, 5.11, 6.6 `[human]`.

No hook bypass: no commit in range touches `.claude/`; `.claude/settings.json` unchanged (mtime 10 Oct); no `--no-verify`.

MERGE: CLEAR — no critical finding; the one warning (run line without `app_tag`) is fixed in `859e7a0` with a RED→GREEN spec, every suite re-run green against the baseline, migration-on-data, both rollback directions, the real 20 s record bound and the native arm64 mount proven.
