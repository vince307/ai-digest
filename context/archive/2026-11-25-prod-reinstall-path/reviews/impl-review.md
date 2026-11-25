<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: prod-reinstall-path

- **Plan**: context/changes/prod-reinstall-path/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-11-25
- **Verdict**: APPROVED
- **Findings**: 0 critical 0 warnings 2 observations

Inline review by the implementing agent (owner delegated the whole chain on 2026-11-25, „dalej, leci ze wszystkim sam”);
no subagents. Checked: `scripts/prod-reinstall-local.sh` against the Phase 1 contract, `scripts/prod-reinstall-local.test.ts`
(36 rows green), shellcheck clean, full Vitest 3751/3751, `pnpm lint` clean, runbook § 15 and `AGENTS.md` lines.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Findings

### F1 — A missing unit makes the timer check fail closed

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/prod-reinstall-local.sh (timer_words)
- **Detail**: `systemctl is-enabled` on a unit the server does not have prints nothing on stdout, so the answer has fewer than five lines and the script refuses before installing. All five exist on the server today; a future change that adds a timer must install it by hand (or first through this script with the list unchanged) before the list grows.
- **Fix**: none now; note for the change that adds a timer.
- **Decision**: ACCEPTED (no change)

### F2 — The profile edit is the owner's step

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/foundation/autonomous-run.{md,env}
- **Detail**: Plan Phase 2 item 3 was refused by the auto-mode classifier for the agent (it widens the agent's own limits); the plan addendum records it. The owner applies the prepared patch; until then the run's `DEPLOY_CMD` does not chain the reinstall.
- **Fix**: owner applies the patch (also aligns the env's stale `DEPLOY_CMD`/`PROD_ROLLBACK_CMD`).
- **Decision**: ACCEPTED (owner step)
