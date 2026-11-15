<!-- PLAN-REVIEW-REPORT -->
# Plan Review: portal-audit-fixes Implementation Plan

- **Plan**: context/changes/portal-audit-fixes/plan.md
- **Mode**: Deep (claims checked in code by the reviewer inline; no sub-agent)
- **Date**: 2026-11-15
- **Verdict**: REVISE → SOUND after triage (all fixes applied to plan.md)
- **Findings**: 1 critical, 4 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING (F1, fixed) |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, F4, F5, fixed; F7, F8 recorded) |
| Plan Completeness | WARNING (F3, fixed; F6 recorded) |

## Grounding

Grounding: 27/27 paths ✓ (`ls`), symbols ✓ (`withReadPass`, `classifyDbError`, `SAFE_CODE`, `portalLog`, `write_env`,
`portal_restart`, `portal_ready` ×2, `portal_line`, `record_run`, `lock`, `cleanup`, `deploy_job_ok`, `lastLogged` ×2,
`db=version_mismatch` in `scripts/prod-verify.test.ts`), brief↔plan ✓. No `src/app/**/error.tsx` exists (as planned).
Progress↔Phase: 6/6 headings, 42 rows match the Success Criteria one-to-one; no checkboxes outside Progress.
`Driver:` and `Full e2e in phase gate:` present in all 6 phases and correct (P1 yes UI, P2 yes route + readiness spec,
P3 no deploy/mail, P4 yes run line, P5 no deploy/docs, P6 yes e2e; drivers: 5× tdd with failing tests available, P6 e2e
after the P5 seam sweep, builds on P4, contract E2E=on).

CI at ship citations (sandbox disabled, `scripts/ci-local.sh --log 682c8ce32680b7497a77b9901e5f2c2fc5fcf231 <job>`):
`image` has `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` and `ALL PASSED`;
`ops-check` has `PASS: systemd units installed and verified`, `PASS: second run: no changes`, `ALL PASSED`; summary has
`ops-check success 23`. Rows 2.6, 3.8, 5.6 cite real lines.

## Deploy compatibility (checked in code)

- Readiness lines `engine_db=`/`runs_db=`: both installed parsers (`deploy/ops/ad-ops-root` `portal_ready`, wrapper
  `portal_ready`) `case` on whole-line patterns `ready=yes|no`, `config=invalid problems=*`, `db=*`, `smtp=*`; a line
  starting `engine_db=` matches none, so `portal_ready=`/`portal_problems=` are unchanged and every `prod-verify.sh`
  checkout (it reads those keys) is unaffected. Body stays far under `head -c 4000`. `ready` and HTTP status unchanged
  → no rollback loop.
- `prod-deploy.sh` `wait`/rollback: a run with a failing new `portal` job concludes `failure`; the plan's change verifies
  when the `deploy` job succeeded, so verify (exit 1 = rollback when the enabled portal is unhealthy) still decides. An
  older checkout reads it as "did not deploy" exit 1 — the same outcome verify would give for an unhealthy portal, so no
  silent green. A red run with a green verify is mailed by GitHub (not silent).
- Preflight reads only workflow `CI`/the `ci-local` status, so a red `Deploy` run does not mark main red.
- Wrapper/new image and old wrapper/new image combinations: missing lines/history → `unknown`, no alarm (plan Migration Notes) ✓.

## Findings

### F1 — Installer seed makes the first rollback "newest"

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 3 §1, Critical Implementation Details
- **Detail**: The installer seeded `deploy-history` from `APP_TAG` only. `write_env` appends any sha not yet listed, and
  `prod-deploy.sh rollback` targets the previous production sha (`PREV_TAG`), which the seed did not list: the first
  rollback after the reinstall would be appended as newest and `deploy=current` — the owner's alarm silent in exactly
  its case (`deploy/ops/ad-deploy-root` `write_env`, `cmd_deploy`).
- **Fix**: Seed `PREV_TAG` then `APP_TAG` (full shas, distinct, oldest first); test a rollback starting from the seed;
  installer test asserts both lines; runbook § 15 "reinstall only after a verified forward deploy".
- **Decision**: FIXED

### F2 — 26 h daily stale threshold fires during a normal long run

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 §2
- **Detail**: Daily timer 05:00, `ai-digest-daily.service` `TimeoutStartSec=3h`, `lock 1800`. Staleness is measured
  from the previous row's `ended_at`: a short run then a long one gives ~27.5 h between ends, so the line reads stale
  while a healthy run is still going.
- **Fix**: 30 h (tests at 29 h/31 h); decision text updated.
- **Decision**: FIXED

### F3 — Fired follow-up missing: portal-proc-lookup #1

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 §2
- **Detail**: `context/archive/2026-11-13-portal-proc-lookup/follow-ups/review-fixes.md` #1, Trigger "the next edit of
  `deploy/systemd/ai-digest-run.test.ts`" — Phases 2–4 edit that file; neither change.md nor the plan lists it.
- **Fix**: Phase 3 keeps the `mkdtempSync` dirs in an array and removes only those in the `afterAll`.
- **Decision**: FIXED

### F4 — Readiness probe could throw after Phase 1's rethrow; unconfigured root unnamed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 §1
- **Detail**: Phase 1 makes `withReadPass` rethrow uncoded errors; a probe built on it could fail the readiness route
  (parsers → `unknown` → `prod-verify` exit 1 by git rule). The word for an unset engine root was not named.
- **Fix**: Probe in its own `try/catch` (uncoded → `other`), `not_configured` for no root, two new test cases.
- **Decision**: FIXED

### F5 — `tee` in the Deploy step loses the ssh exit code

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 §2
- **Detail**: Actions' default shell is `bash -e {0}` without `pipefail`; `ssh … | tee` would report tee's exit and hide
  a failed `ad-deploy`.
- **Fix**: Use `${PIPESTATUS[1]}` or a file plus `cat` (named in the plan).
- **Decision**: FIXED

### F6 — OB-60 trigger fires without a recorded deferral

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: What We're NOT Doing
- **Detail**: `portal-login-readiness` follow-up OB-58–62 "next edit of the named file"; the wrapper is edited, but
  `mode_portal` is not, and changing the log driver alters journald capture that `cmd_runs` reads.
- **Fix**: Deferral recorded with reason; Trigger re-armed as "the next edit of `mode_portal`".
- **Decision**: FIXED (recorded)

### F7 — Coded SQL bugs still read as "unavailable"

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 §1
- **Detail**: `SAFE_CODE` matches `SQLITE_ERROR`, so a bad query is classified, not rethrown. It is logged with its code.
- **Fix**: Recorded in `## Known risks`.
- **Decision**: ACCEPTED

### F8 — `engine_db=DB_TOO_OLD` Friday alarm window

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 §2
- **Detail**: A migration-carrying deploy landing Friday 05:00–09:15 alarms once until the next daily run.
- **Fix**: Recorded in `## Known risks`.
- **Decision**: ACCEPTED

### F9 — change.md P3 Friday stale-record alarm narrowed

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 4 §1
- **Detail**: change.md P3 proposed a Friday alarm on a stale run record; the plan alarms on a `record=failed` stamp
  (7 d) and relies on the existing 48 h `last-daily-ok` stamp and timer checks for a wrapper that stopped. The responder
  outcome (5) is still met; no plan change.
- **Decision**: DISMISSED

Follow-ups whose Trigger names this slice or fires on its files: all in change.md's table checked — included (FU-older-image,
OB-48/50, backup-watch #1/#4, run-and-source-status #8, item-browse #8, walking-skeleton #3, readiness-classify "Old test
word") or deferred with reasons (OB-46, OB-67, OB-74, db-offsite-backup #4, walking-skeleton #6); plus F3 and F6 above.
Product decisions vs PRD: none overturned; the "newest sha deployed here" deviation keeps its `[human]` row 3.9.

VERDICT: PROCEED — approach is sound and deploy-compatible with installed parsers and older checkouts; 1 critical (history seed) and 4 warnings fixed in plan.md.
