<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: daily-guardian

- **Plan**: context/changes/daily-guardian/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-25
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

Evidence for Success Criteria: the p4 and p5 gates ran in this session (Vitest 201 files / 3714 tests, lint, format,
tsc, build, smoke 3100, `install-ops.test.sh` ALL PASSED, shellcheck clean). Row 5.7: `docker build --platform
linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` exited 0 with 49 PASS lines, including
`PASS: notify-failure fails closed without SMTP configuration (exit 2, names SMTP_HOST)`, `PASS: portal / renders the
landing` and `PASS: portal image ships the prerendered landing (landing.html carries the needle)`. `Dockerfile` is
unchanged. Every planned change checked by the drift pass is MATCH.

## Findings

### F1 — Unguarded `rm -f` of the streak stamp can end the daily run

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh:732
- **Detail**: `portal_errors_line` removes `portal-errors-unknown-since` with a bare `rm -f "$since"` under `set -euf -o pipefail`. If `rm` fails on an existing file (read-only or failing filesystem), the daily run ends before the alert line and `last-daily-ok`. That breaks the change's own rule that a stamp fault never fails the run. The same pattern was already in `settings_alerts` (`rm -f "$since"`) and in the Friday marker removal.
- **Fix**: `rm -f "$since" 2>/dev/null || stamp_failed "$since"` (it records `stamp-failed`, which is advisory in daily), plus one harness row.
- **Decision**: FIXED — `rm -f "$since" 2>/dev/null || stamp_failed "$since"`, plus a harness row: a directory at the stamp gives `stamp=failed name=portal-errors-unknown-since`, `reasons=stamp-failed`, and `last-daily-ok` is still written

### F2 — Stale „piątkowa kontrola” wording after the check became daily

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/README.md (9 places: §§ 15–18, e.g. 395, 642, 693); AGENTS.md:48; deploy/systemd/ai-digest-run.sh:10
- **Detail**: The seam sweep (row 5.6) should leave the runbook and AGENTS.md matching Phases 1–4. Nine runbook sentences still call the check „piątkowa”. AGENTS.md:48 says „the Friday check shows it without an alarm” for `ready=unsupported`, but `portal_line` already treats `unsupported` as an alarm; that part of the drift predates this change. The wrapper header comment says „which the Friday check reads”.
- **Fix**: Change „piątkowa kontrola” to „kontrola” or „codzienna kontrola” in those places. Rewrite AGENTS.md:48 to say that `unsupported` is an alarm for an enabled portal. Change the header comment to „the check”.
- **Decision**: FIXED — „piątkowa kontrola” changed to „kontrola” in 9 runbook places; AGENTS.md:48 and :34 now say `unsupported` alarms; the wrapper header says „the daily check” and that `deploy=unknown` alarms

### F3 — `prod-verify.sh` gained a `predates` branch despite „No edit of prod-verify.sh logic”

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: scripts/prod-verify.sh:195-197
- **Detail**: The plan's „What We're NOT Doing” says „No edit of `scripts/prod-verify.sh` logic (`predates` is already a notice there)”. Phase 3 added an `elif predates` branch with its own notice text. Before the edit, `predates` printed the generic „unknown (landing not checked)”. Exit codes are unchanged and a test row covers the branch. Neither the plan nor the handoff records the edit.
- **Fix**: Record it as an addendum in the plan's Autonomous decisions (a clearer notice, same exit code), and keep the code.
- **Decision**: FIXED — addendum added to the plan's Autonomous decisions; the code stays

### F4 — An empty `is-active` answer still gives a timer verdict

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `timer_line` (~1013)
- **Detail**: `timer_line` treats only an empty `is-enabled` answer as „no verdict” (`systemctl-unknown`). An empty `is-active` answer prints `active=unknown` and returns 1. That raises `guardian-timer` in daily and `daily-timer`/`friday-timer` in the check, which is the „empty is a verdict” class this change removes. The plan does not cover this case.
- **Fix A ⭐ Recommended**: Carry it to the follow-ups file, with the trigger „the next edit of `timer_line`, or an `active=unknown` seen in `ssh ad-ops runs`”.
  - Strength: A dead bus empties `is-enabled` too, so in the likely case `systemctl-unknown` already fires and the extra timer reason only adds noise. No new copy or `[human]` row is needed.
  - Tradeoff: In that case the mail names two reasons instead of one.
  - Confidence: MED — both reads go through the same bus, but it has not been observed live.
  - Blind spot: A partial systemd answer (enabled read works, active read empty) has not been seen.
- **Fix B**: Treat an empty `ac` like an empty `is-enabled`: set `SYSTEMCTL_UNKNOWN`, return 0, and add harness rows.
  - Strength: The rule is symmetric for every systemctl read.
  - Tradeoff: It changes the class of an already planned line after plan review, and needs new rows in both modes.
  - Confidence: HIGH — the same pattern as `unit_enabled`.
  - Blind spot: None significant.
- **Decision**: FIXED via Fix A — carried to follow-ups/review-fixes.md with its trigger

### F5 — Redundant empty-word handling left in `manual_path_line`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/systemd/ai-digest-run.sh `manual_path_line` (~1278)
- **Detail**: After the switch to `unit_enabled`, `en="${en%%$'\n'*}"` and the loop's empty→unknown step for `en` do nothing. They are harmless.
- **Fix**: Remove the two redundant steps for `en` and keep those for `active`/`result`.
- **Decision**: FIXED — the two redundant steps for `en` removed in `manual_path_line`

Not raised (already accepted in the plan): the Friday `stamp-failed` has no `FRIDAY_SENTENCE` (Open Risks, plan review F6); `place_stamp` removes and moves instead of `mv -T` (portable F4 decision; `/opt/ai-digest` is root-only).
