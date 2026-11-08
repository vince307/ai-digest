<!-- PLAN-REVIEW-REPORT -->
# Plan Review: ci-local pending recovery Implementation Plan

- **Plan**: context/changes/ci-local-pending-recovery/plan.md
- **Mode**: Deep (code checked inline; no sub-agent — the touched code is one 395-line script and its test file)
- **Date**: 2026-11-08
- **Verdict**: SOUND
- **Findings**: 0 critical, 4 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, F3, F4) |
| Plan Completeness | WARNING (F1) |

## Grounding

Grounding: 3/3 paths ✓ (`scripts/ci-local.sh`, `scripts/ci-local.test.ts`, `deploy/README.md`; `follow-ups/review-fixes.md` is new), 8/8 symbols ✓ (`post_status`, `post_final`, `reuse_from`, `cleanup`, `die`/fd 4, `pending_posted`, `run="${sha:0:12}-$$"`, lock block `echo $$ >"$LOCK/pid"`), brief↔plan ✓.
Also checked against code/artifacts: the four exact pending assertions exist (`describe("job gate")`, `describe("commit status")`, `describe("status hardening")`, `describe("reuse of a green parent")` `it.each`); `GH_STUB` has `refuse-<state>`/`refusals`/`statuses`; `cleanup` fallback is `post_status error … 2>/dev/null || true`; `cleanup` releases the lock only when `$LOCK/pid` equals `$$`; no other consumer of the pending description or the lock file outside the script, its tests and § 11 (grep of `scripts`, `deploy`, the skill dir, `context/foundation`); § 11 bullets **Jeden przebieg naraz** (`blokada trzyma pid;`), **Status**, **Logi** exist.
`[reviewer] (CI at ship)` anchors observed in this step: `scripts/ci-local.sh --log ff230ba… gate` (ANSI stripped) has `✓ scripts/ci-local.test.ts (57 tests) 3064ms` (row 2.10); `gh api …/commits/ff230ba…/statuses` shows `pending|running: gate ops-check image` and `success|gate ops-check image passed (2 min)` (row 2.9's success regex matches the real shape; the pending regex is the new shape).
Contract checks: both phases have `Driver: tdd` — correct (no lock record, no `recover_dead`, no `post_status_to`, no `post_err` exist in `scripts/ci-local.sh`; each has a failing spawn test); both have `Full e2e in phase gate: no` (E2E=off). Progress ↔ Success Criteria 1:1 (1.1–1.7, 2.1–2.11), one `## Progress`, no checkboxes in phase bodies. No `lessons.md`.
Folded follow-up (`context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md` "Harden the signal and lock windows"): (a) empty-pid race → age rule ✓; pending half of (b) → flag before POST + test (12) ✓; (c) success→error and TERM 143 deferred — justified (F6). The file's other entries (Image workflow, test-plan, ci-gate close, smoke env) are unrelated to this change.
Special attention: recovery posts only when the dead sha's newest `ci-local` status (the combined-status endpoint keeps one per context) is `pending` AND names `run <dsha12>-<holder>` — a final status or any other run's pending (including the taker's own, posted later) is never overwritten; a live holder (`kill -0`) is never taken over, so no live run's pending can be targeted.

## Findings

### F1 — Test (2) expects a message the contract does not print

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Changes 1 (test (2)) vs Changes 2 (`die` message)
- **Detail**: test (2) asserted the message contains `being taken`; the contract's message is `another ad-ci run is taking $LOCK (no record yet)`. A test-first implementer would either fail or guess.
- **Fix**: test (2) asserts `no record yet`.
- **Decision**: FIXED (plan.md Phase 1 test (2))

### F2 — A `--no-status` takeover consumes the dead record, yet the notice promises a later repair

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Changes 4 (`--no-status` notice), Changes 5 (wording)
- **Detail**: the takeover removes `$LOCK/pid` and writes its own record, so after a `--no-status` taker no later run knows the dead sha; the notice said "a status-mode run repairs it" and the doc contract said "the next status-mode run posts …". Phase agents always run `--no-status`, so this is the common order in an autonomous run.
- **Fix** (applied): notice says `run scripts/ci-local.sh <dsha> with status to replace it` and that the record is consumed; docs say the recovery happens when the next run to take the lock is a status-mode run; Known risks records the gap. Keeping the record for a later status run (a side file) was rejected: more state for a rare path, and the notice already names the sha.
  - Strength: truthful docs and terminal; no new state.
  - Tradeoff: no automatic recovery after a `--no-status` taker.
  - Confidence: HIGH — follows from the lock block's `rm -f "$LOCK/pid"`.
  - Blind spot: none significant.
- **Decision**: FIXED

### F3 — A failed recovery GET was silent

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Changes 4 (`recover_dead`)
- **Detail**: only a refused POST warned; a GET that fails (network, gh auth) would skip recovery without a word — the same silent-pending class this change removes.
- **Fix**: a failed GET warns like a refused POST (naming `dsha` and the dead run id); the run continues.
- **Decision**: FIXED

### F4 — The async SIGTERM test can pass for the wrong reason

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1 — test (12); Known risks "TERM test timing"
- **Detail**: in a loaded `gate` container the test may see `pending-in-flight` late and send TERM after the stub recorded the pending; then even the old code (flag after the POST) posts `error`, so the test is green without proving window (b) (a false green, not a flake). If even later, the run ends with `success` first (a red flake).
- **Fix** (applied): the stub touches `pending-done` after its 2 s hold; the test polls the marker at ≤ 20 ms and, right after `kill`, asserts `pending-done` does not exist yet — a late TERM fails visibly with a timing message. Known risks updated; downgrade path unchanged (raise the hold, else `[reviewer]` with [E1]).
  - Strength: turns the false green into an honest failure; no fixed sleeps.
  - Tradeoff: a very slow container shows a red timing failure instead of a pass.
  - Confidence: MED — the gate container's scheduling is not measured.
  - Blind spot: real timing in `node:<.nvmrc>-bookworm` under the other parallel test files.
- **Decision**: FIXED

### F5 — Concurrent takeover race remains

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Changes 2
- **Detail**: two runs reading the same dead record at once: the second's `rm -f "$LOCK/pid"` can remove the first's fresh record and both hold the lock. Pre-existing, needs two starts within milliseconds; runs are serial. Recovery would post the same `error` at most twice; the run-id match keeps it off any live pending.
- **Fix**: recorded in `## Known risks`.
- **Decision**: ACCEPTED

### F6 — Deferral reason for follow-up part (c) fitted only TERM 143

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: What We're NOT Doing
- **Detail**: "exit-code contract" explains TERM → 143, not (c) (success overwritten by `error`). The real reason: setting `final_done` before the final POST trades an overwritten success for a possibly silent pending — the opposite of this change's goal. The deferral stands.
- **Fix**: reason added to the bullet.
- **Decision**: FIXED

### F7 — `post_err` capture under `set -e`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 — Changes 2
- **Detail**: a bare failing `post_err="$(…)"` exits under `set -e` unless in a condition; the plan required "must not abort" without saying how.
- **Fix**: Critical Implementation Details names the `if post_err="$(post_status … 2>&1)"` form and keeping callers in `||`/`if` context.
- **Decision**: FIXED

## Triage summary

Fixed: F1, F2, F3, F4, F6, F7 · Accepted (Known risks): F5 · Phase drivers unchanged (`tdd`, `tdd`), E2E lines unchanged (`no`, `no`), Progress unchanged (18 rows).

VERDICT: PROCEED — approach verified against scripts/ci-local.sh; recovery cannot overwrite a final status or a live run's pending, and the four warnings were fixed in plan.md.
