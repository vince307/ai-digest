<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Batched observability audit fixes and the owner's alerting decisions

- **Plan**: `context/changes/audit-fixes-batch/plan.md`
- **Mode**: Deep (claims checked inline against the code; no sub-agent, the risky claims sit in four files)
- **Date**: 2026-11-12
- **Verdict**: SOUND after in-plan fixes (was REVISE)
- **Findings**: 1 critical, 1 warning, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1/F2 fixes |
| Plan Completeness | PASS |

## Grounding

Grounding: 13/13 paths ✓ (`deploy/systemd/ai-digest-run.sh`, the four units, `deploy/ops/ad-ops-root`,
`deploy/ops/ad-ops.test.ts`, `deploy/systemd/{ai-digest-run,units}.test.ts`, `src/core/run-{check-sent,notify-failure,fetch,build-digest}.test.ts`,
`src/core/db/digests.test.ts`, `scripts/image-smoke.sh`), 14/14 symbols ✓ (`step`, `LAST_RC`, `WORST`, `finish`, `die`,
`lock`, `mode_check`, `weekday_gate`, `timer_line`, `mode_alert`, `alert_container`, `cmd_runs`; `runTranscripts`
`unrecorded`/`hadPass`/`settle`, `runSummarise` `stopped:` lines and `ok === 0 ? 2 : 1`, `runFetch` `channels ok`, `runCheckSent` usage exit 2,
`cli.ts` `Unknown command` → 2, `describeError` scrubs userinfo, `createTransport` timeouts, `sendOneWeek`
`markSent`/`restoreSendStarted`/`refuse`, `DigestStore.unsentOlder`, `MAX_LINES`/`INTRO`), brief↔plan ✓.
Progress ↔ Success Criteria: 6/6, 6/6, 8/8, 8/8, 8/8, 12/12. Every phase has `Driver:` (tdd ×5, impl ×1, correct:
Phases 1–5 add behaviour that a failing test leads, Phase 6 is docs/sweep) and `Full e2e in phase gate: no` (E2E=off).

### Live-server safety, checked against the code

- **Old wrapper + new image**: the old wrapper never calls `check-mail` / `check-sent --previous`; Phase 1 turns a
  per-video DB throw in `runSummarise` from exit 2 into exit 1 and Phase 2 turns SE-7 from 2 into 1 — the old units
  (no `SuccessExitStatus`) mail on any non-zero, so both stay loud.
- **New wrapper + old image**: `cli.ts` prints `Unknown command` and returns 2 for `check-mail`; old `runCheckSent`
  returns 2 on any argument → alert, and no stamp → the check alarms. The `stopped:` and `<ok>/<total> channels ok`
  lines exist in today's code (`run-transcripts.ts`, `run-summarise.ts`, `run-fetch.ts`).
- **Double send**: no path re-sends. `markSent` failure keeps `send_started_at` → `refuse` → `uncertain` on the 07:30
  retry and every later automatic run; `check-mail` only calls `verify()`; SE-7 was already `stop: false`.
- **`SuccessExitStatus=1`**: could hide a wrapper-internal failure (F1) and a 1–2-video database write failure (F2);
  both fixed in the plan. Remaining by-design gap: F4.
- **Check lock vs `TimeoutStartSec=10min`**: 300 + 120 + 30 + inspect/systemctl ≈ 460 s < 600 s; arithmetic now in
  the Phase 5 contract (F3). The `After=` queue wait is a job wait, not counted in `TimeoutStartSec`.
- **Owner decisions**: #14 (Phase 3 + 4), #15 (Phase 5), #16 (Phase 4, daily unit only) are implemented as stated.
  A5 (Mon–Thu check asks about the previous week) narrows the 5.15 answer only for the check's false alarms;
  `mode_friday` keeps "pon–czw tylko alarm". It is not clearly wrong; `[human]` row 6.12 names it. A10 (FR-012
  narrowed by #16, no PRD edit) is the owner's decision, not the run's.
- **Scope**: every change.md row is in a phase or in "What We're NOT Doing" with a follow-up Trigger (Phase 6.3);
  #13d's fired trigger is deferred with a reason (server secret layout is a maintainer step).

## Findings

### F1 — A wrapper failure can exit 1 and become a silent systemd success

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details (Output capture); Phase 4
- **Detail**: `ai-digest-run.sh` runs `set -euf -o pipefail`. The plan adds `mktemp` for `OUT_FILE`, a stamp temp
  file and `mv`; under `set -e` their failure (disk full) exits with the command's status, usually 1. The plan also
  took the step rc from `… | tee "$OUT_FILE" || rc=$?`, where `pipefail` returns `tee`'s 1 when docker exited 0. With
  `SuccessExitStatus=1` on the daily unit both read as "items only": no `OnFailure=` mail, a real outage hidden
  until the Friday check (no stamp).
- **Fix**: rc from `PIPESTATUS[0]`, a failing `tee` → `die` (3); `FINISHED` flag set by `finish`/`die`/`usage`, the
  `EXIT` trap maps any other non-zero exit to 3; `|| die` after each new file operation; test with a stub `mktemp`
  exiting 1 and a failing `tee`, plus deliberate break (6).
- **Decision**: FIXED (plan: Critical Implementation Details "Output capture" and "No wrapper failure may exit 1";
  Phase 4 tests (b), Contract, breaks (6); Progress 4.5 title)

### F2 — A database write failure on a quiet day becomes a silent exit 1

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 (per-video catches) × Phase 4 (classifier)
- **Detail**: Phase 1 makes a per-video DB error a per-video failure (exit 1, `record=failed` / `count=failed`). The
  streak catches it only with three or more waiting videos; with one or two, the new daily policy sends no mail,
  although a database that refuses writes is an environment fault, not an item failure (#16 exempts "single-item
  failures" only).
- **Fix**: classifier reason `db-write` for `(record|count)=failed` in `transcripts`/`summarise` output; the Phase 3
  contract test pins the line form; Phase 4 test and deliberate break (7). The old image's `record=failed` has the
  same meaning, so both install orders hold.
- **Decision**: FIXED (plan: Critical Implementation Details "Database write failures alert"; Phase 3 test (d);
  Phase 4 test (b), reason tokens, break (7))

### F3 — Check lock wait vs `TimeoutStartSec` left as "fits"

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 Contract
- **Detail**: The sum was asserted, not shown; a later raise of the lock wait could silently cross 600 s.
- **Fix**: arithmetic (≈ 460 s < 600 s) and the invariant written into the Phase 5 Contract.
- **Decision**: FIXED

### F4 — Quiet-day outage gives no daily mail (by owner decision)

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 alert rule
- **Detail**: One or two `blocked` videos or summarise 529s with fewer than three waiting end exit 1 without
  `stopped:`, so no mail. This is #16 as the owner worded it; the videos stay waiting, a busier day stops the batch,
  the 7-day bound exhausts them into the digest.
- **Fix**: recorded under `## Known risks` with its reversal condition.
- **Decision**: ACCEPTED (owner decision #16)

### F5 — `check-mail` nodemailer timeouts can approach the 120 s step timeout

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 `runCheckMail`, Phase 4 `step check-mail … 120`
- **Detail**: `createTransport` uses connect 30 s + greeting 30 s + socket 60 s. A hang ends in `timeout` 124, which
  still alerts (loud), only with a vaguer cause line.
- **Fix**: recorded under `## Known risks`; Phase 3 may pass `socketTimeout: 30_000`.
- **Decision**: ACCEPTED

### F6 — Mon–Thu check rule (A5) narrows the owner's 5.15 answer for the check

- **Severity**: 💬 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 5, Autonomous decision A5, Progress 6.12
- **Detail**: 5.15 ("zaległy piątek pon–czw tylko alarm") governs the Friday run, which still alarms `missed`. The
  check's previous-week path removes only the false `missed` after downtime that follow-up #11 describes; a week not
  sent still alarms. Not clearly wrong, so not overturned; `[human]` 6.12 asks the owner to confirm.
- **Fix**: none needed; `[human]` 6.12 present.
- **Decision**: ACCEPTED

VERDICT: PROCEED — engine-first ordering and output-line classification stay loud in both install orders; the two holes `SuccessExitStatus=1` opened (wrapper failures exiting 1, quiet-day database write failures) are fixed in plan.md.
