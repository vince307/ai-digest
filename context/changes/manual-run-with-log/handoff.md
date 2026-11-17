# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-impl-review manual-run-with-log` (run 2026-11-17-landing-obs-s07-s08). The full review of phases 1–5 says MERGE: CLEAR; three warnings and one observation are fixed in `dfda698`. The next agent must not lose `[human]` row 5.10 or follow-ups 5–6: the manual buttons are live but unserved whenever `manual/` exists with `ai-digest-manual.path` disabled.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f`; `main` `e30c22d` merged in as `5f16481` |
| Commits | phases `0f3ff80`, `e303d23`, `5889aec`, `acde934`, `e62ecec`; review fix `dfda698` (`fix(manual-run-with-log): poprawki z przeglądu implementacji`); this docs commit `docs(manual-run-with-log): przegląd implementacji` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` (updated 2026-11-17) |
| `## Progress` rows remaining | 9 (`grep -c '^- \[ \]' plan.md`): 2.7, 5.5 `[reviewer] (CI at ship)`; 4.10 `[visual]`; 2.8, 2.9, 5.6, 5.7, 5.9, 5.10 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/manual-run-with-log/reviews/impl-review.md` | review report (F1–F10, verdicts, suites, breaks, `[reviewer]` rows, `MERGE: CLEAR`) |
| `deploy/systemd/ai-digest-run.sh` | `manual_log_start` (start line of `<id>.log` when the run is `running`), `manual_refuse` now calls `manual_prune` |
| `deploy/systemd/ai-digest-run.test.ts` | 3 cases: refusal retention, the start line present while docker runs, `MANUAL_REQ_RE` equal to `REQUEST_NAME` |
| `tests/e2e/support/manual-pickup.ts` | `pickupRunning` picks by id and writes only the start line (like the wrapper); signature `(dir, now?)` |
| `tests/e2e/manual-run.spec.ts` | two `pickupRunning(SPOOL)` call sites updated |
| `AGENTS.md` | `ssh ad-ops runs` head list gains `manual_request`, `run_active=`, `usage_db=` |
| `context/changes/manual-run-with-log/plan.md` | `[reviewer]` rows 1.7, 2.6, 3.7, 4.12, 5.4 ticked; new `[human]` row 5.10 |
| `context/changes/manual-run-with-log/follow-ups/review-fixes.md` | item 5 extended; items 6–9 added (9 `Trigger:` lines) |
| `context/changes/manual-run-with-log/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| Vitest full (sandbox off), before the fix | 158 files, 3034 passed (P5 3034, +0; main gate 150 files, +8 new files of this slice) |
| Vitest full, after `dfda698` | 158 files, 3037 passed (+3 new wrapper cases) |
| Playwright full, all projects, before and after the fix | 74 passed both times (main 66, +8); no flake (the `team-summary-share` clipboard flake did not recur); 3102 and 3103 free |
| lint + format:check, typegen + tsc | OK |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, port free |
| `install-ops.test.sh` in `ubuntu:24.04`, before and after the fix | `ALL PASSED`, with 3 `manual intake:` lines, units verified, timers not enabled |
| shellcheck (AGENTS.md list), before and after | clean |
| Hook bypass / migrations | none / none |
| Break 1, phase 1 tdd: `flock -n` → `flock -w 5` in `lock_nowait` | 2 manual cases red on `FLOCK -n`; restored green. Meta-check: this is the stub argv; the real non-wait proof is the container case, re-run green |
| Break 2: `manual_prune` removed from `manual_refuse` | the new refusal-retention case red; restored green |
| Red first for F3 | the new start-line case failed with ENOENT before `manual_log_start`, green after |
| Not run | the production server (never contacted); the CI `image` job, which carries `PASS: portal manual requests writable, state read-only` (row 2.7, at ship) |

## 4. Next command

`visual gate (orchestrator)`

## 5. Open

- `[visual]` 4.10: the screenshots of states (a)–(l). Note for state (c): the running log now really shows the start line (`manual_log_start`).
- `[reviewer] (CI at ship)` 2.7 (ops-check `PASS: manual intake:` lines; image `PASS: portal manual requests writable, state read-only`) and 5.5 (gate `Test Files .*passed`, `✓ Compiled successfully`).
- `[human]` checklist:
  - 2.8: reinstall `deploy/`, check the owners, enable `ai-digest-manual.path`.
  - 2.9: `systemctl show --timestamp=unix` prints `@<epoch>`; the `TriggerLimit*` keys are accepted.
  - 5.6: one live fetch and one live build.
  - 5.7: a refusal against a running timer.
  - 5.9: `/10x-test-plan --refresh`.
  - 5.10: restart the portal and enable the path unit in one sitting; at most 5 clicks a minute.
- WARNING F1 (`src/core/manual/request.ts` `requestManualRun`, `src/app/dashboard/manual-copy.ts` `actionsDisabled`, `deploy/systemd/ai-digest-run.sh` `mode_portal`): a request nobody serves blocks the section until root acts. Follow-up 5.
- WARNING F2 (`deploy/systemd/ai-digest-manual.path` `TriggerLimitBurst`): a silent `trigger-limit-hit`. Follow-up 6.
- Follow-ups 1–9 in `follow-ups/review-fixes.md`, each with a `Trigger:` line.

## 6. Autonomous decisions

1. **"How to proceed" → triage now, myself** (contract rule 1). The CRITICAL count was 0. I fixed the cheap warnings (F3, F4, F5) and the regex half of F6; I deferred F1 and F2. Why: F1 and F2 change the server contract, touching `mode_portal`, the check, the units, the runbook and the E2E expectations, so neither is cheap. Would change: the owner asking to close F1 before ship (then Fix A, mounting only when the path unit is enabled).
2. **F3 fixed on the product side**: the wrapper writes the start line early. Rejected: only trimming the fake and the spec. Why: the kit asks for the log to be open after a manual start, and making production match the tested contract is better than weakening the test. Would change: a grammar rule saying `<id>.log` may exist only for a terminal run (there is none).
3. **F1 rated WARNING, not CRITICAL**: before the reinstall the section is correctly „not installed”, and § 18 restarts the portal and enables the unit together; the dead end needs a maintainer step out of order, or the trigger limit (F2). Would change: production showing `manual=mounted` with the path unit disabled at ship time.
4. **A new `[human]` row 5.10 added to Progress** (adding a row, no existing title renamed). It makes F1 and F2 a visible checklist item at deploy. Would change: none.
5. **No E2E-level break re-executed** (the P5 breaks are recorded in the previous handoff). I re-executed the tdd break of phase 1, plus two red-first or break checks of my own fixes; the full E2E suite ran twice, green. Would change: the orchestrator requiring an E2E break per review.
