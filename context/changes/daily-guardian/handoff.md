# Handoff — `daily-guardian` (slice fix:daily-guardian)

Written by the `/10x-new daily-guardian` step of run `2026-11-24-audit-fixes-3`. The change folder exists with
`change.md` (status `new`): source, an audit-vs-repo table (8 findings in scope, OB-258 split, OB-248 out), follow-up
triggers and proposed decisions. The next agent must not plan before research settles the check-timer route and the
daily run's time budget, and must keep every new reason's class and every new mail sentence as a `[human]` row.

## 1. State

| | |
|---|---|
| Branch | `feat/daily-guardian`, cut from `main` at `9368768` |
| Commits | 1 on the branch (`docs(daily-guardian): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/daily-guardian/change.md` | change identity: source (audit 2026-11-24 theme A, owner „A + B”), finding table (audit claim / repo now / scope), facts for research, migration none, `deploy/` yes (reinstall), image affected (`run-notify-failure.ts`), DESIGN-GAP mail sentence proposals, fired follow-ups, `## Autonomous decisions` |
| `context/changes/daily-guardian/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/daily-guardian` |
| Uniqueness: `context/changes/daily-guardian`, `context/archive/*daily-guardian` | absent before creation |
| Re-read by symbol at `9368768`: `ai-digest-run.sh` `mode_daily`, `mode_check`, `timer_line`, `portal_line`, `portal_errors_line`, `deploy_line`, `write_stamp`, `stamp_line`; `deploy/systemd/*.timer`; `ad-ops-root` `cmd_runs`, `cmd_status`, `portal_landing`; `login.ts` `hasSession`/`open`; `client-error/route.ts` caller; `prod-verify.sh` landing rule; `run-notify-failure.ts` `INTRO`, `ADVISORY_REASONS` | all eight findings hold; commits after the audit (`ff1e399`, `9df2df0`) touch none of these |
| Lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed (baseline on main: unit 201 files / 3660 tests, e2e 113 passed — inherited, unverified) |

## 4. Next command

`/10x-research daily-guardian`

## 5. Open

- Research questions (`change.md` „Facts research must settle”): daily vs Friday-only `ai-digest-check.timer`
  (`mode_check` Mon–Thu branch), `mode_daily` time budget for readiness + landing `docker exec`, a server-side guard
  replacing `prod-verify.sh` `ships_landing`, a shared fixture for the landing JS (`ad-ops-root` `portal_landing`),
  how the check `reasons=` line reaches `run-notify-failure.ts`.
- `[human]` rows to come in the plan: class (advisory proposed) of `guardian-timer`, `portal-ready`, `portal-landing`,
  `stamp-failed`, `portal-errors-unknown` streak, `deploy-unknown`; the `unknown`-streak threshold; every new or widened
  Polish mail sentence (`systemctl-unknown` widened; DESIGN-GAP proposals in `change.md`).
- Carried to `fix:portal-error-counting`: OB-258 (11-24) `db error` line count and cookie-presence caller class;
  `2026-11-23-portal-error-alarms` F4/F5 (`client_error=refused`); OOM read (`2026-11-16-chat-share-obs-fixes`).
- Fired follow-ups to close or act on in this change: `2026-11-23-wrapper-alarm-gaps` F4 (`mv -fT`, in scope);
  `2026-11-13-portal-login-readiness` OB-50 (closed by OB-250); `2026-11-15-portal-audit-fixes` F4 (`cmd_runs` `docker:`
  head, confirm met); backup-keys and check-intro follow-ups already met — record closure in
  `context/changes/daily-guardian/follow-ups/review-fixes.md` (to be created by a later step).
- `deploy/` reinstall after the deploy (runbook § 15), never Friday 05:00–09:15 Warsaw.

## 6. Autonomous decisions

- `/10x-new` next-step suggestion: chose `/10x-research` over the skill default `/10x-plan`, because the step prompt fixes
  it and the check-timer route and time budget need code measurement. Would change: nothing (fixed by the prompt).
- Change title written in Polish like the archived examples; `## Notes` holds the full identity instead of the bare
  intent (the step prompt asks for source, table, migration, `deploy/`, follow-ups there). Would change: a skill rule
  forbidding extra Notes content.
- OB-258 split (readiness here, line count + caller class to `fix:portal-error-counting`); new daily reasons proposed
  advisory to keep `last-daily-ok` meaningful; readiness without `?smtp=1`; landing via shared fixture, skipped on
  `ready=unknown`. Each with rejected option and reversal condition in `change.md` `## Autonomous decisions`.
- No `AskUserQuestion`; no roadmap edit (non-roadmap change).
