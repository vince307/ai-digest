<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: portal-audit-fixes Implementation Plan

- **Plan**: context/changes/portal-audit-fixes/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-15
- **Verdict**: APPROVED (after the two WARNING fixes below)
- **Findings**: 0 critical, 2 warnings (both fixed), 3 observations

Reviewed `git diff 682c8ce...HEAD` (commits b30d9a8, 6b78f9d, e1953e2, 60c5fee, 059986a, 4908025) against every phase's
Changes Required, with the deploy-safety cases reasoned through against the code (below). Run step
`/10x-impl-review` of run `2026-11-15-obsfix4-s04-s06-s05`; triage decided in place (no human), per the agent contract.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (F1 fixed) |
| Architecture | PASS |
| Pattern Consistency | PASS (F2 fixed) |
| Success Criteria | PASS |

## Deploy safety (reasoned against the code)

- **Server's installed `ad-ops-root` with the new image**: `portal_ready` is byte-unchanged since `682c8ce` (only
  `cmd_runs` changed); its `case` matches `db=*` at the line start, so `engine_db=`/`runs_db=` lines fall through.
  `READINESS_FIXTURES` rows "ready with engine_db…", "…DB_TOO_OLD (informational)", "not ready, engine lines present"
  prove the same `portal_ready=`/`portal_problems=` in `ad-ops.test.ts`. No false rollback from an older `prod-verify.sh`
  checkout (it reads only those two keys).
- **Server's installed wrapper with the new image**: same `case` shape; the old wrapper ignores the new lines. New wrapper
  with the old image: no engine lines → `unknown` → no alarm; missing `deploy-history` → `deploy=unknown`, no alarm.
- **`ready=` never flips** on `engine_db`/`runs_db` (`checkReadiness` `ready = configOk && db.ok && smtp.ok`), so no
  checkout of `prod-verify.sh` can roll back on them. `DB_CODES` gained `DB_TOO_OLD`, shared with the portal `db=` word;
  `probePortalDb` migrates forward so it never raises it, and `prod-verify` would treat it like `other` (exit 1) anyway.
- **Deploy `portal` job**: separate job, `needs: deploy`; job `deploy` (and its `Verify`) keep their meaning, so
  `deploy_job_ok` still says "the sha is on the server". `prod-deploy.sh` `wait` and rollback verify a `failure` run only
  when `deploy_job_ok`; a failed `deploy` job still exits 1 "did not deploy" (re-run in the suite). A rollback run whose
  portal job is red is verified once and the run stops: no loop. An unhealthy portal after a forward deploy makes
  `prod-verify` exit 1 → one rollback — the same outcome as before this slice (verify already required a healthy
  enabled portal).
- **F1 below** was the one path where a deploy could end half-done.

## Findings

### F1 — A deploy-history write failure aborted the deploy half-way

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/ad-deploy-root `write_env`, `record_history`
- **Detail**: `ad-deploy-root` runs `set -euf -o pipefail`; `record_history` ran after `mv` of `deploy.env`. A failed
  write (full disk, a stray `deploy-history.tmp` directory) exited the deploy with `deploy.env` already on the new sha,
  the portal not restarted and no `prune`: job `deploy` red → `prod-deploy.sh` "did not deploy" → BLOCKED with engine
  and portal on different images. Bookkeeping must not fail a deploy.
- **Fix**: `write_env` calls `if ! record_history "$sha"` and on failure removes the tmp, prints
  `warning: deploy-history not updated` and audits `history_failed`; `record_history` returns non-zero explicitly at
  each write (errexit is off inside a condition), so the old file is never replaced by a partial one. The Friday check
  then reads `deploy=older` (an alarm, not silence). New test `ad-deploy.test.ts` "a history that cannot be written never
  aborts the deploy and keeps the old file" — red against the pre-fix script (`expected 1 to be +0`), green after.
- **Decision**: FIXED

### F2 — The sources failure word was computed by two copies of the same rule

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/status/dashboard.ts `sourcesReason`, src/core/status/items.ts `yamlSources`
- **Detail**: Phase 1 wrote the syscall+code regex twice (dashboard `sources_<CODE>`, items `sources=<CODE>`); Phase 5's
  seam sweep ("remove duplicated helpers") missed it. Two copies of a risk-#7 filter drift apart.
- **Fix**: one exported `sourcesFailureWord(e)` in `src/core/config/sources.ts` beside `loadSources`, used by both.
  Behaviour unchanged (existing `dashboard.test.ts` `sources_ENOENT`/`sources_invalid` and `items.test.ts`
  `sources=invalid` cases green).
- **Decision**: FIXED

### F3 — A lock-busy record can remove the lock holder's in-flight record container

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `record_run` (`docker rm -f ai-digest-run-record`), `lock`
- **Detail**: `RUN_STARTED` now precedes `lock`, so a waiter whose `flock -w` expires calls `record_run`, which first
  `docker rm -f`s the fixed name `ai-digest-run-record`. If the holder is recording in that same ~12 s window, its
  record is killed (`record=failed`, stamp, Friday `record-failed` alarm). Rare (needs the waiter's timeout to land
  inside the holder's final record) and loud, never silent.
- **Fix**: per-mode container name (`ai-digest-run-record-$MODE`) — recorded in follow-ups.
- **Decision**: DEFERRED → follow-ups/review-fixes.md

### F4 — `docker:` head in `ad-ops runs` keeps the text before the first colon

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/ad-ops-root `cmd_runs` (sed `/^docker:/`)
- **Detail**: As planned (Phase 5 § 1 "the text up to the first `:`"). Docker CLI heads are fixed phrases ("Error
  response from daemon"), but a head that carries a path before its first colon would pass. Only the server's own
  docker output reaches this tag; no secret value. Recorded, not changed.
- **Decision**: RECORDED

### F5 — An older checkout's `prod-deploy.sh` reads a red `portal` job as "did not deploy"

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: scripts/prod-deploy.sh `wait` (pre-change copy), .github/workflows/deploy.yml job `portal`
- **Detail**: Only with an unhealthy portal restart and a checkout that predates this slice: exit 1 without verify →
  BLOCKED, no rollback (a human looks). The ship step of this run runs from a checkout that has the new script.
- **Decision**: RECORDED

## Success criteria re-run (this step)

| Check | Result |
|---|---|
| Vitest full | 81 files / 1810 tests passed (baseline 80 / 1743: +1 file `request-error.test.ts`, +67 tests); after F1 +1 test → 1811 |
| Playwright full | 26 passed (baseline 25, +1 `dashboard-matches-engine (#1)`) |
| Shellcheck, actionlint, installer container test | exit 0, exit 0, `ALL PASSED` incl. `deploy-history seeded once: PREV_TAG then APP_TAG` |
| Image build + `scripts/image-smoke.sh` | `ALL PASSED`, incl. `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` (pinned `engine_db=ok version=8/8 runs_db=ok version=1/1`); built before F1/F2, which touch no readiness path |
| After the fixes | lint + format:check OK, typegen + tsc OK, Vitest 81/1811, build OK, smoke 3100 `portal-local: ok`, Playwright 26 passed, shellcheck `ad-deploy-root` exit 0 |
| Deliberate break 1 | `isClassifiable` returns true for every error → `read-only.test.ts` "an uncoded error (a bug) is logged and rethrown…" red (`expected function to throw an error, but it didn't`); restored |
| Deliberate break 2 (handoff's E2E break) | `isStale` returns false → `dashboard-matches-engine (#1)` red (`Expected substring: "Brak nowszego przebiegu"`, `Received string: "PiątkowyZakończono…"`), the other 4 tests of the spec green; restored |

## Manual rows

- Ticked `[reviewer]`: 1.5, 1.6, 2.5 (`portal_ready` in `ad-ops-root` unchanged; the file changes only in `cmd_runs`,
  Phase 5, as planned; `prod-verify.sh` not in the diff), 3.7 (deploy words from fixed set + validated 12-hex; budget
  comment sums to 580 s ≤ 600 s), 4.5, 5.7 (with F4 recorded), 6.4.
- Left open `[reviewer] (CI at ship)`: 2.6 (job `image`), 3.8 (job `ops-check`), 5.6 (summary `ops-check success`) —
  each named log line is present in `scripts/ci-local.sh --log 682c8ce32680b7497a77b9901e5f2c2fc5fcf231 <job>`.
- `[visual]` 1.7, 4.6 → visual gate; `[human]` 3.9, 3.10, 4.7, 5.8 → maintainer.

MERGE: CLEAR — no open CRITICAL, both WARNINGs fixed with tests, every suite green on re-run, criteria met (CI-at-ship, visual and human rows left for their own steps).
