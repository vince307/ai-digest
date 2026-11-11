<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Automatic Friday run with daily collection, failure mail and an independent sent check

- **Plan**: context/changes/automatic-friday-run/plan.md
- **Mode**: Deep
- **Date**: 2026-11-11
- **Verdict**: REVISE → SOUND after the fixes below (applied in plan.md by this step)
- **Findings**: 0 critical, 6 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Grounding: 7/7 paths ✓ (`deploy/ops/ad-ops-root`, `deploy/ops/ad-ops`, `deploy/ops/install-ops.sh`,
`deploy/ops/install-ops.test.sh`, `scripts/image-smoke.sh`, `scripts/ci-local.sh`, `Dockerfile`; `deploy/systemd/` is
new), symbols 9/12 ✓ (`read_tag`, `read_proxy_file`, `cmd_probe_transcripts`, `install_file`, `job_ops_check`,
`unsentOlder`, `RunSendDeps.openDatabase`, `isoWeek`, `digest()`; contradicted: `redactor` takes a `MailConfig`, no
batch-level `catch` in `runTranscripts`, summarise lines carry no `counted=` suffix — F3), brief↔plan ✓ (brief
adjusted for F6). CI citations re-observed with `scripts/ci-local.sh --log ab831c5bd8be797b2c9376662cf09a469c6072c8
<job>`: ops-check `::: shellcheck (14 files)`, `PASS: second run: no changes`, `ALL PASSED`; image `PASS: summarise
loads in the image: nothing waiting, exit 0`, `ALL PASSED`; gate `Test Files  41 passed (41)`. The ops-check log
prints each shellchecked path, so row 4.7 is observable. Progress↔Phase: 42 rows, 6/6/6/9/15, 1:1 with the Success
Criteria; every phase has `Driver:` (tdd, tdd, tdd, impl, impl — correct: Phases 1–3 have no implementation and
stub/temp-SQLite tests can fail first; Phase 4 declarative units proven by `systemd-analyze verify`; Phase 5 docs)
and `Full e2e in phase gate: no`. No `lessons.md` exists.

Checked and fine: every S-07-triggered follow-up is placed (included, closed, or deferred with a dated or
conditional `Trigger:`; D4–D6 justified); owner decisions (daily chain, Friday by 09:00, failure mail, no double
summarise/send, same-VPS check, human activation, proxy only from the root file) are kept and carried by `[human]`
rows 5.10–5.15 (5.14 = FR-012 literal gap, 5.15 = times/missed-Friday/7-day bound). Repeat safety: automatic `send`
of a week with a kept marker exits 1 without sending (`run-send.ts` `refuse`), a sent week exits 0 — the 07:30 retry
cannot send twice; no timer path reaches `--force` or `send <week>` (asserted in Phases 3 and 4). Secrets reach
containers only through `--env-file` (root-read), the proxy through a builtin-written 600 temp file; none on argv; the
failure mail redacts by value. `ad-ops runs` keeps the § 8 model (forced command char filter, fixed argv, no
arguments). `100.64.0.1` in `install-ops.sh` is the existing well-formed probe value, not a real address. Daily
step timeouts (~2 h 17 min) fit the 3 h `TimeoutStartSec`, Friday's 80 min wait + 10 min of steps fit 2 h.

## Findings

### F1 — Exit-3 causes also kill the alert (silent failure)

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Alert; Phase 3
- **Detail**: The wrapper's exit 3 cases (no valid `APP_TAG`, image absent) are exactly what the `alert` mode needs to start the `notify-failure` container, so a broken `deploy.env` or a pruned image makes the daily run, the Friday run, the check and every alert fail with no mail — total silence on the failure classes most likely after a bad deploy.
- **Fix**: `alert` falls back to the newest locally present 40-hex image of `ghcr.io/vince307/ai-digest` with a `fallback image=` line; no image at all or no `secrets.env` stays a Known risk. Test case added to Phase 3.
- **Decision**: FIXED

### F2 — Friday 06:00 lock wait ends exactly at the 07:30 retry

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Lock; Known risks
- **Detail**: `flock -w 5400` from 06:00 ends at 07:30. A timer elapsing while its oneshot service is still activating is merged into the running job, so the 07:30 retry is lost exactly in the case it exists for; the Known-risks line claimed "the 07:30 retry sends".
- **Fix**: Friday `flock -w 4800` (06:00 gives up by 07:20, 07:30 by 08:50); Known-risks text corrected.
- **Decision**: FIXED

### F3 — Current-state claims contradicted by the code

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Current State Analysis; Critical Implementation Details — Age bound; Phases 1–2
- **Detail**: (a) `AGENTS.md`'s `send` entry is not stale — it already describes the older-week catch-up (commit `433c1c6`); Phase 1 § 3 told the implementer to replace text that is not there. (b) `runTranscripts` has no batch-level `catch`, only the per-video one, which can leave a failure unrecorded (`record=failed`). (c) Summarise failing lines end ` class=environment`, never ` counted=pending`. (d) `redactor(config)` takes the `MailConfig`, not a value list.
- **Fix**: Text corrected: Phase 1 § 3 only adds the `not tried`/error-line facts; age rule names the per-video `catch` and never counts an unrecorded failure; summarise line gains ` counted=age` after `class=environment`; `notify-failure` composes `redactor` with a value-list masker.
- **Decision**: FIXED

### F4 — `ad-ops runs`: loose line filter, README § 8 not updated

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 4 § 3; Phase 5 § 1
- **Detail**: All service stdout (engine output included) is journald-tagged `ai-digest-run`; filtering on `^run: ` lets an engine line that starts with raw error text through to the agent. § 8 of the runbook (command list + proofs) was not in Phase 5's edit list.
- **Fix**: Filter `^run: mode=(daily|friday|check|alert) `, `tr -cd '[:print:]'`, 300-char cut, `--no-pager`, fixed argv, `runs x` → exit 2 test; README § 8 gains `runs` in the help comment and a proof line.
- **Decision**: FIXED

### F5 — `systemd-analyze verify` on the bare template file

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 § 2
- **Detail**: Verifying `ai-digest-alert@.service` directly may be refused as a template; the installer test would then fail for the wrong reason.
- **Fix**: Verify through an instance name (`ai-digest-alert@ai-digest-daily.service.service`) if the bare template is refused.
- **Decision**: FIXED

### F6 — Every engine container receives every secret

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Critical Implementation Details — Engine container line; Phase 3
- **Detail**: `--env-file secrets.env` on every step gives the Claude token and SMTP password to `transcripts` (the step that parses third-party pages through the proxy), `build-digest` and `check-sent`, which read no secret (`AGENTS.md`: "Needs no secret").
- **Fix**: `secrets.env` only for `fetch`, `summarise`, `send`, `notify-failure`; Phase 3 asserts it per container; brief adjusted.
- **Decision**: FIXED

### F7 — Proxy env-file leftovers after a SIGKILL

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Proxy env-file
- **Detail**: The EXIT trap does not run on SIGKILL (`TimeoutStartSec` kill), leaving a root-only file with the proxy credential; `cmd_probe_transcripts` already deletes its leftovers under the lock.
- **Fix**: Delete `.run-env.*` under the lock before the first step; Phase 3 test case.
- **Decision**: FIXED

### F8 — Age bound counts from collection, not from the first failure

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Age bound
- **Detail**: Videos collected before the timers are installed (15 on the server since 2026-11-11) count at their first outage failure once 7 days old; a short Pi outage after a late install can exhaust them. Consistent with the owner leaving the threshold to the plan and with no migration.
- **Fix**: Known risk, carried by `[human]` 5.15; `transcripts <id>` overrides the limit.
- **Decision**: ACCEPTED

### F9 — Phase sizes

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phases 4, 5
- **Detail**: Phase 4 (9 rows: units, installer + test, `ad-ops runs`, image smoke, static test; three Docker checks) is the heaviest but cohesive around the installer test. Phase 5's 15 rows include 7 manual rows (6 `[human]`, 1 CI-at-ship) that the phase agent does not execute; its own work is docs and bookkeeping. Both fit one fresh agent.
- **Fix**: Kept; Known risks names `ad-ops runs` as the piece to hand to a continuation if Phase 4 runs long.
- **Decision**: ACCEPTED

VERDICT: PROCEED — the approach (root wrapper + systemd timers + `OnFailure=` alert, engine-owned repeat safety, human activation) fits the code and owner decisions; six warnings fixed in plan.md, two observations recorded under Known risks.
