# Handoff — `audit-s09-fixes` (slice fix:audit-s09-fixes)

Written by the `/10x-plan` step: `plan.md` (4 phases, 29 Progress rows) and `plan-brief.md` are on the branch, nothing is
implemented. The next agent must not change visitor-facing tester/newsletter copy (H-254) nor the backup snapshot file
set (H-220), and must keep both copies of every ERE (fixture + wrapper) in the same phase.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-s09-fixes`, cut from `main` at `350d342` (code tree = `2bbc66d`, production) |
| Commits | 3 on the branch: change identity, research, `docs(audit-s09-fixes): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 29 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-s09-fixes/plan.md` | implementation plan: 4 phases (tdd, tdd, tdd, impl), Autonomous decisions, Progress |
| `context/changes/audit-s09-fixes/plan-brief.md` | two-page brief |
| `context/changes/audit-s09-fixes/change.md` | frontmatter `status: planned` |
| `context/changes/audit-s09-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-s09-fixes` |
| Code re-read (symbols): `public-form.ts` `originAllowed`, both doors' helpers and `reason=origin` lines, `PORTAL_ERROR_EREs.doorFailed`, `portal_errors_line`, `ADVISORY_SENTENCE`, `orphanedEditions`, `mode_check`/`check_previous`/`step`/`friday_alerts` | match research.md and the plan contracts |
| `.ci-local/9cf14d8fd0c0b1854ab71e437ae2e24db188dae1/` logs | gate `Test Files  246 passed (246)`; ops-check `PASS: timers not enabled by the installer`, `ALL PASSED`; e2e `140 passed (2.9m)` — cited in the `(CI at ship)` rows |
| Plan mapping check | phase bodies 7+4, 3+2, 6+2, 2+3 criteria = 29 Progress rows, one to one; each phase body starts with `Driver:`, `Driver why:`, `Full e2e in phase gate:` |
| `roadmap.md` lookup | no item with Change ID `audit-s09-fixes`: untouched |
| Gate suites | not run: docs-only step. Baseline on main inherited, unverified (unit 246 files / 4905 tests, e2e 140) |

No deliberate break: no test or code written.

## 4. Next command

`/10x-plan-review audit-s09-fixes`

## 5. Open

- Phases: (1) public doors — `originCause`, `cause=`, widened `doorFailed`, `origin_mismatch=`, door helpers — tdd, full
  e2e yes; (2) mail clauses + `verdict-skew` ending — tdd, no; (3) `orphanedEditions` `sent_at` rule, `check_alerts`,
  `CHECK_ORPHANED_ERE`, real fixtures, runbook § 7 — tdd, no; (4) docs and seam sweep + follow-ups file — impl, no.
- Human checklist (`[human]` Progress rows): 1.9 tester/busy in `door_failed=` threshold 1; 1.10 `origin_mismatch=`
  field threshold 1; 1.11 first real fourteen-field daily line (post-ship); 2.4 clauses D/O copy; 2.5 `verdict-skew`
  ending copy.
- DESIGN-GAPs to be added in phase 2: `src/core/run-notify-failure.ts` clauses D and O of `portal-errors`,
  `ADVISORY_SENTENCE["verdict-skew"]` ending.
- Post-ship reviewer rows 3.8 (check line) need `scripts/prod-reinstall-local.sh <sha>` (inside `DEPLOY_CMD`).
- Follow-ups: tester-request-form #2 fires (phase 1); `readBoundedBody` entries re-armed in phase 4's
  `follow-ups/review-fixes.md`.

## 6. Autonomous decisions

- QUESTION 1 (origin count home) decided: separate fourteenth field `origin_mismatch=` at threshold 1 `[human-review]`
  (plan decision 2). Rejected: folding into `door_failed=`. Would change: the owner wanting no new daily field.
- QUESTION 2 (weekday window) decided: Monday–Thursday (`ORPHAN_WEEKDAYS`), not change.md's Tuesday–Thursday (plan
  decision 3); not against the PRD or an owner decision, no `[human]` row. Would change: an owner preference for the
  timer's window or a real legacy week sent on a Monday of its own week.
- Tester `failed|uncertain` and unsubscribe `busy` in `door_failed=` at threshold 1 `[human-review]` (plan decision 1;
  the owner's H-254 note names `faults=` as the alarm side). Would change: the owner saying `faults=` is enough.
- Skill interview decided in place: MEDIUM complexity, zero questions (change.md + research settle every solution
  choice), four phases approved as research proposed, no `e2e` phase (no new browser risk). Would change: plan review
  asking for a split.
- `readBoundedBody` follow-ups judged not fired (owner routes untouched) although `public-form.ts` is edited. Would
  change: an edit of one of the four owner routes.
- No `plan-brief` deviation; no roadmap edit (non-roadmap change).
