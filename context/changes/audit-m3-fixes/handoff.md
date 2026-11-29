# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-new` step of run `2026-11-29-audit-fixes`. The change identity exists: `change.md` checks every
in-scope audit finding against the repo (all still true at `a6743ad`), records the owner's 2026-11-29 constraints and
the triggered follow-ups. The next agent must not drop the S-07 plan-review F4 rule (`newsletter_signup=rejected` is a
state, not a fault) nor add an alarm for the previous image after a rollback (owner row 4.12, H-145).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes`, cut from `main` at `a6743ad` |
| Commits | 1 on top of `a6743ad`: `docs(audit-m3-fixes): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| Progress rows remaining | no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/audit-m3-fixes/change.md` | change identity: scope (OB-345 critical; OB-346, OB-353, OB-354, OB-359, OB-360, OB-369, OB-376, OB-377, OB-382, OB-383 high; OB-347 medium kept), finding/file:symbol/repo-now/correction table, medium/low findings on the same lines, migration (none), `deploy/` + reinstall, user-visible copy and DESIGN-GAPs, owner decisions of 2026-11-29, triggered follow-ups, autonomous decisions |
| `context/changes/audit-m3-fixes/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/audit-m3-fixes` |
| `git show origin/docs/observability-audit-2026-11-28-m3:context/audits/observability/2026-11-29_plan-usage-meter-…-newsletter-signup.md` | read; front matter `critical: 1, high: 10`; the eleven ids match the step prompt; OB-347 is **medium** (§ 5.7) |
| grep/sed of each cited symbol (`withWriter`, `handleDoor`, `PORTAL_ERROR_EREs.fault`, wrapper `portal_errors_line`, seam `STATE`, `readiness.ts`, `PlanTiles`, `planReadingsOf`, `openGuests`/`sessionRole`/`confirmLoginLink`, `chat/agent.ts` result branch, `legacyState`, `friday_alerts`, `signup` `send`) | every finding still true; line cites in `change.md` |
| Follow-up sweep of `context/archive/*/follow-ups/review-fixes.md` (Explore subagent, spot-checked) | open audit-triggered entries listed in `change.md`; none directly in scope; OB-74 adjacent; F7 near miss in scope if `optionalStoreLines` is reused |
| Gate suites | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research audit-m3-fixes`

## 5. Open

- DESIGN-GAP (expected, not yet written): Polish sentences for the new Friday reasons of OB-377 in
  `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE`, and for an OB-359 lost-store reason in `ADVISORY_SENTENCE` if
  advisory; each needs a `// DESIGN-GAP` comment and a `[human]` row in the plan.
- Research must settle: the OB-383 way to make a relay-wide refusal visible without counting a visitor's bad address
  (`change.md` decision 3, `[human-review]`); whether OB-347 lines reuse `readiness.ts` `optionalStoreLines`
  (follow-up F7 of `portal-error-counting`) and `withReadPass` (OB-352); the `stop_reason` field in the pinned SDK
  `.d.ts` for OB-369; how the current image detects an orphaned edition week for OB-376 (`digest/<YYYY-Www-d>.md`
  vs `editions.db`), and whether two-weekly-editions follow-up #9 (`EditionStore.unsentBefore`) is the same lines as
  OB-377.
- PR #142 (`docs/human-decisions-2026-11-29`, owner decisions and `lessons.md`) is not merged; `change.md` cites it
  from its branch.

## 6. Autonomous decisions

- Next step `/10x-research` instead of the skill's default `/10x-plan`: the step prompt fixes it, and the scope spans
  six subsystems with seams. Would change: a scope cut to OB-345 + OB-346.
- The skill's clipboard copy and „Next step” banner were skipped (unattended run).
- Decisions 1–6 in `change.md` `## Autonomous decisions` (OB-347 kept; `rejected` stays a state `[human-review]`;
  OB-376 current image only; same-line medium/low join; no migration).
