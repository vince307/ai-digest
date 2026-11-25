<!-- PLAN-REVIEW-REPORT -->
# Plan Review: daily-guardian Implementation Plan

- **Plan**: context/changes/daily-guardian/plan.md
- **Mode**: Deep (code verified inline by the reviewer; no sub-agent — the claims sit in one wrapper, one ops script and one TS module)
- **Date**: 2026-11-24
- **Verdict**: REVISE → SOUND after the in-place fixes below
- **Findings**: 2 critical, 3 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING (F1, fixed) |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F4, F5, fixed) |
| Plan Completeness | WARNING (F2, F3, fixed) |

## Grounding

Grounding: 9/9 paths ✓ (`deploy/systemd/ai-digest-run.sh`, `ai-digest-check.{timer,service}`, `units.test.ts`,
`ai-digest-run.test.ts`, `deploy/ops/ad-ops-root`, `ad-ops.test.ts`, `src/core/run-notify-failure.ts`,
`scripts/image-smoke.sh`, `Dockerfile`), symbols ✓ (`timer_line`, `portal_line`, `portal_errors_line`, `deploy_line`,
`write_stamp`, `record_run`, `only_advisory_reasons`, `mode_check`, `manual_path_line`, `portal_landing`, `unit_word`,
`cmd_status`, `cmd_runs`, `ADVISORY_REASONS`, `FRIDAY_REASONS_LINE_RE`, `HEAD_LINES`); new symbols absent as the tdd
drivers require (`unit_enabled`, `predates`, `CHECK_REASONS_LINE_RE`: 0 hits), brief↔plan ✓ (brief row for the
`systemctl-unknown` sentence updated with F3).

Feasibility checks done against code:
- `units.test.ts` pins `TimeoutStartSec` `10min` for the check (shared row with alert) and `OnCalendar` `Fri *-*-* 09:15`;
  both pins are named in Phases 2/3 ✓. No other test or TS module pins the check cadence (grep `09:15`,
  `ai-digest-check` over `src scripts tests deploy`); `QUIET_WINDOWS` comment only ✓; `mode_manual` loops
  `daily friday check backup` through `list-timers`, so a daily elapse needs no code ✓.
- Harness: `/bin/bash` 3.2 with stubbed `mktemp`, real `mv` → the portable F4 decision (no `mv -T`) is right; BSD and GNU
  `mv -f` both move into a linked or real directory, so the „refuse a directory / remove a link” rows are meaningful.
- `install-ops.test.sh` lists the units only (no cadence) and runs `systemd-analyze verify`; `*-*-* 09:15 Europe/Warsaw`
  is a valid calendar ✓.
- Image: `Dockerfile` copies `.next/standalone` to `/app/portal`; the local standalone build has
  `.next/server/app/landing.html` with the needle (1 match) ✓; `docker exec` inherits `-w /app/portal` ✓. No phase adds
  a `Dockerfile` copy; the guard was too narrow (F4).
- `[reviewer] (CI at ship)` rows: `.ci-local/ff1e3996878ec670ec5d288c496386bba96cd25d/image.log` contains
  `PASS: portal / renders the landing` and `PASS: notify-failure fails closed without SMTP configuration (exit 2, names
  SMTP_HOST)`; `ops-check.log` contains `PASS: systemd units installed and verified`, `ALL PASSED` and
  `:::: shellcheck (22 files)` ✓ (files read directly; same content `scripts/ci-local.sh --log` prints).
- Progress ↔ phases: 7/3, 5/3, 6/2, 5/3, 5/5 criteria ↔ rows; 44 open rows; every phase has `Driver: tdd` and
  `Full e2e in phase gate: no` — both right (no rendered UI or route in any phase; every phase's core is absent and red
  first in the wrapper / ops harness or `units.test.ts`).

Policy checks (contract 2026-11-24):
- `guardian-timer` advisory vs OB-247 (HIGH) asking for an alarm: kept. A non-advisory daily reason withholds
  `last-daily-ok` and makes the next check raise a false `daily-stamp`; advisory still mails every morning. Named by
  `[human]` rows 2.6 (mentions the OB-247 deviation) and 2.7.
- Daily check → daily alarm mails, daily manual refusal 08:55–09:15, daily chat pause: named by `[human]` row 2.6.
- Widened owner-accepted sentence: overturned (F3).
- Existing advisory set, thresholds 3/5/3/1, bounds 72 h / 1800 s / 30 h: untouched ✓.

Follow-ups whose trigger fires: wrapper-alarm-gaps F4 (in, portable), portal-login-readiness OB-50 (closed by OB-250),
portal-audit-fixes F4 (met), landing-gates F10 (in), backup keys / check intro (met), portal-error-alarms F4/F5 and the
OOM read (carried to `fix:portal-error-counting`, justified: that change owns the counters) ✓. Missed by the plan:
portal-audit-fixes F3 (F5 below) and engine-store-faults OB-221 escalation (met by `settings-store-repeat`; now listed
for closure in Phase 5).

## Findings

### F1 — Check reasons line says `alert=no` while the check exits 1

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Critical Implementation Details „Reasons line”; Phase 4
- **Detail**: `mode_check` raises `WORST` for a failing `check-sent` / `check-sent-previous` step through `step`
  (`rc > WORST`) without any `check_fail`, so `RUN_REASONS` stays empty. The planned rule (`alert=yes` iff
  `RUN_REASONS` non-empty) would print `run: mode=check alert=no` on the exact run that mails because the digest was not
  sent, and „Powody:” would omit the check's most important alarm.
- **Fix**: a failing check-sent step adds `<step>-exit<rc>` via `check_fail` (the daily `"$name-exit$rc"` pattern);
  harness rows for rc 1 on both branches.
- **Decision**: FIXED (plan: Critical Implementation Details „Reasons line”, Phase 4 check end lines criterion)

### F2 — `unit_enabled` cannot set a flag from inside `$( … )`

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Critical Implementation Details „Helper contract”; Phase 1 § 1
- **Detail**: The helper „prints the word … and sets `SYSTEMCTL_UNKNOWN=yes`”. Every existing reader captures systemctl
  output with `x="$(…)"`; called the same way, the helper runs in a subshell and the flag is lost, so the central
  OB-251 promise (empty → `systemctl-unknown`) would silently fail in the natural implementation.
- **Fix**: the helper sets a global `UNIT_EN` (no stdout) and must never be called inside a command substitution.
- **Decision**: FIXED (plan: Critical Implementation Details)

### F3 — Widening the owner-accepted `systemctl-unknown` sentence breaks the run contract

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 1 § 4, row 1.10, What We're NOT Doing, Autonomous decisions
- **Detail**: The contract binds „Accepted copy stays unchanged”; only NEW sentences may be DESIGN-GAP proposals. The plan
  replaced the accepted 2026-11-24 text. A compliant option costs nothing: on a dead bus every `systemctl` read is empty,
  including the backup-timer read the accepted sentence names, so the accepted text stays true (only incomplete).
- **Fix**: keep the accepted sentence verbatim (test asserts it byte for byte); the widened text becomes a proposal in
  `[human]` row 1.10, applied by a later change on a yes. Overturned as clearly against a binding rule.
  - Strength: honours the contract; no owner-visible copy change without the owner.
  - Tradeoff: an empty portal-unit or check-timer read mails a sentence that names only backup/manual units.
  - Confidence: HIGH — the contract text is explicit.
  - Blind spot: a partial systemctl failure (one unit empty, backup fine) is not modelled; rare.
- **Decision**: FIXED (plan, brief)

### F4 — Import guard excludes test files that `next build` type-checks in the image

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 criterion „Import guard” (reused „as Phase 1” in Phases 2, 4)
- **Detail**: The guard filtered `grep -v '\.test\.ts$'` over `src/core src/lib`, but the `Dockerfile` already copies
  `deploy/engine-line-fixtures.ts` precisely because `src/core` tests import it and `next build` type-checks them; and
  `src/app` imports `deploy/manual-fixtures` too. A Phase 4 seam placed in `src/core/run-notify-failure.test.ts` against a
  new `deploy/*.ts` would pass the phase gate and break the image build — the binding image lesson.
- **Fix**: guard = `grep -rhoE "from ['\"](\.\./)+deploy/[^'\"]+" src | sed -E 's#.*deploy/##' | sort -u` prints exactly
  `engine-line-fixtures` and `manual-fixtures` (verified now).
- **Decision**: FIXED (plan Phase 1 criterion, row 1.6)

### F5 — Fired follow-up portal-audit-fixes F3 (record container per mode) not handled

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 § 2 (`record_run`), Phase 5 follow-ups list
- **Detail**: Trigger „the next edit of `record_run`” fires: Phase 1 edits `record_run`'s `last-record-failed` write.
  `change.md` judged it not fired because it assumed no `record_run` edit. A daily check also makes lock waits daily,
  raising the odds that a waiter's `record_run` removes the holder's `ai-digest-run-record` container.
- **Fix**: name the container `ai-digest-run-record-$MODE` (both `docker rm -f` and `--name`), harness `REC_NAME` follows,
  one row with two modes; closed in the Phase 5 follow-ups file.
- **Decision**: FIXED (plan Phase 1, Phase 5)

### F6 — Friday `stamp-failed` has no mail sentence; `missed:` wording on a daily check

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 (`stamp_failed` in Friday), Phase 2 (weekday branch)
- **Detail**: `runNotifyFailure` filters Friday tokens through `FRIDAY_SENTENCE`; `stamp-failed` would show only in the
  subject. The kept `missed:` text says „after the Friday slot” on a routine Mon–Thu check.
- **Fix**: recorded in plan „Open Risks & Assumptions”; no change.
- **Decision**: ACCEPTED

### F7 — Daily deploy refusal window

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2
- **Detail**: `scripts/prod-deploy-local.sh` refuses while `ai-digest-check.service` is active; a daily check makes that a
  daily ≈ 09:15–09:26 refusal. Harmless (retry).
- **Fix**: recorded in plan „Open Risks & Assumptions”.
- **Decision**: ACCEPTED

## Triage summary

Fixed: F1, F2, F3, F4, F5 (5) · Accepted: F6, F7 (2). Verdict after fixes: SOUND. Five coarse phases, each green on its
own and sized for one agent (Phase 1 is the heaviest: helper over six readers, stamps, timer lines, record name, mail
words — one coherent wrapper change; not split).

VERDICT: PROCEED — R1 and the advisory guardian are sound and named by [human] rows; the two critical gaps (check alert= vs exit, helper subshell) and three warnings are fixed in plan.md.
