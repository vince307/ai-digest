<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Portal and backup watch between deploys (audit OB-15, OB-16, OB-17, OB-28, OB-29)

- **Plan**: context/changes/portal-backup-watch/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-13
- **Verdict**: APPROVED (after the fixes below; before them REJECTED: the amd64 image smoke was red)
- **Findings**: 1 critical (fixed) 2 warnings (fixed) 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (after F2) |
| Scope Discipline | PASS |
| Safety & Quality | PASS (after F1) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS (after F1; row 1.5 now proven) |

Mode: autonomous run, triage decided in place (contract rule 1); review done in the main context (no subagents: the
code diff is about 400 lines in seven files).

## Findings

### F1 — The kill path never found the server under amd64 emulation (image smoke red)

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `deploy/systemd/ai-digest-run.sh` `mode_portal` `health_js`; `scripts/image-smoke.sh` `health_js`, `stop_js`
- **Detail**: Plan row 1.5, first run in this step (`docker build --platform linux/amd64` then `scripts/image-smoke.sh
  ai-digest:local`): `FAIL: the hung portal container exited 0, expected 137`. A scratchpad repro read the container's
  `/proc`: under Docker Desktop's Rosetta emulation the server's cmdline is `node --no-opt -r /proc/.reset server.js`,
  so the lookup `split("\0")[1]==="server.js"` matched nothing: `stop_js` silently stopped no process (exit 0), every
  probe stayed `rc=0`, and the container kept running. Natively the cmdline is `node server.js`, so production would
  have worked, but the CI `image` job of `scripts/ci-local.sh` runs on this Mac under the same emulation: the ship gate
  (row 1.10) would have been red, and the lookup depended on the server having no node flags at all.
- **Fix**: Match the last argument (`a[a.length-2]==="server.js"`, the cmdline ends with NUL) and skip PID 1
  (`d!=="1"`; docker-init's cmdline also ends with `server.js`), in `health_js` (wrapper and smoke, byte-identical) and
  in `stop_js`; `stop_js` now exits 1 when it stopped nothing, so the smoke fails with a named cause instead of a
  misleading exit code. Pinned by the new test "finds the server by its last argument, never PID 1, …" in
  `deploy/systemd/ai-digest-run.test.ts` (red before the fix).
- **Decision**: FIXED

### F2 — `note` let logger stdout reach the verb's stdout (the `get` tar stream)

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `deploy/ops/ad-backup` `note`
- **Detail**: Plan "Critical Implementation Details" (plan review F4): every logger call is `>/dev/null 2>&1 || true`
  so nothing can ever enter the tar stream. `note` had only `2>/dev/null || true`. A logger that prints to stdout
  would corrupt `get` and add a line to `list`.
- **Fix**: `>/dev/null 2>&1 || true`; the failing-logger test's stub now also prints to stdout (red before: `list`
  output gained `logger-noise`).
- **Decision**: FIXED

### F3 — `ad-ops runs` help text missing a separator

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `deploy/ops/ad-ops-root` `usage` (`runs` line)
- **Detail**: "(enabled, active, next, last) the last wrapper run lines and …" read as one run-on phrase.
- **Fix**: "(enabled, active, next, last), the last wrapper run: lines and the last 10 pull: lines of the pull account".
- **Decision**: FIXED

### F4 — `list` now buffers the names before printing

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `deploy/ops/ad-backup` `list`
- **Detail**: To count names for `pull: list n=` the output is captured in `names`; a `find` failure under
  `set -euf -o pipefail` now ends the verb before any output (earlier: partial output). Harmless: the pull script
  treats a non-zero `list` as failure either way.
- **Fix**: none.
- **Decision**: ACCEPTED

### F5 — The kill step adds up to 240 s to the `image` job; probes run close to the 5 s timeout under emulation

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `scripts/image-smoke.sh` (kill step), `health_js` `AbortSignal.timeout(4000)`
- **Detail**: Node starts in about 0.7 s under emulation (measured), so a hung probe ends at about 4.7 s, under
  `--health-timeout 5s`. Plan risk F6 already names this; observed green in this step.
- **Fix**: none; plan "Open Risks" covers it.
- **Decision**: ACCEPTED

### F6 — `health_js` lives twice (wrapper and smoke)

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: `deploy/systemd/ai-digest-run.sh` `mode_portal`, `scripts/image-smoke.sh`
- **Detail**: Pre-existing pattern, pinned byte-for-byte by the equality test "PORTAL_FLAGS, the health command and the
  health flags equal the image smoke's exactly"; F1's fix changed both together and the pin held.
- **Fix**: none.
- **Decision**: ACCEPTED

## Verification observed in this review

- Lint OK, format OK, typegen + tsc OK, Vitest 58 files / 1354 tests passed outside the sandbox (baseline 58 files +0;
  tests 1353 +1, the F1 test). Inside the sandbox 13 files fail on `$HOME/.cache` locks and stubs of untouched suites
  (`scripts/ci-local.test.ts`, `deploy/ops/ad-deploy.test.ts`, …): environment, not product.
- `pnpm build` OK; `scripts/portal-local.sh smoke 3100` ok; Playwright full suite 1 passed (baseline 1, +0).
- install-ops container test `ALL PASSED` (incl. `PASS: systemd units installed and verified`, the `ad-backup` and
  `ad-ops runs` PASS lines); shellcheck exit 0; actionlint exit 0.
- amd64 image build OK; `scripts/image-smoke.sh ai-digest:local`: red before F1 (`FAIL: the hung portal container exited 0,
  expected 137`), green after it (`PASS: portal healthy under the server flags`, `PASS: portal health kills a hung server
  (exit 137)`, `ALL PASSED`, 28 PASS lines). Fixes committed as `e84e865`.
- Deliberate breaks, each red then restored: `RestartForceExitStatus=143` dropped (units test red); image compare
  accepting any image (`other image` case red); `note` stdout redirect removed (failing-logger case red); F1 test red
  against the old lookup.
- No migration, no route or write endpoint, no `src/` or `tests/` change; no `.claude/`, `.env`, `data/` in the diff;
  added lines carry no host, address or domain beyond public documentation URLs and `127.0.0.1`/`0.0.0.0`.

## Rows

- Ticked in this review: 1.5 (amd64 image smoke), [reviewer] 1.9, 2.6, 3.7.
- Open for the ship step, each naming its CI job and log line: 1.10 (`image`: `PASS: portal healthy under the server
  flags`, `^PASS: portal health kills a hung server`, `ALL PASSED`), 1.11 (`ops-check`: `PASS: systemd units installed
  and verified`, `ALL PASSED`), 3.8 (`ops-check`: the `ad-backup` and `ad-ops runs` PASS lines, `ALL PASSED`), 4.7
  (`gate`: `Test Files  58 passed (58)`).
- [human] 4.8-4.12 stay with the maintainer.

MERGE: CLEAR — the one CRITICAL (kill lookup missed the server under emulation) is fixed and the amd64 image smoke is green; every suite green, no criterion unmet
