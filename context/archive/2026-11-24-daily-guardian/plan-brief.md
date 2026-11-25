# daily-guardian — Plan Brief

> Full plan: `context/changes/daily-guardian/plan.md`
> Research: `context/changes/daily-guardian/research.md`

## What & Why

Theme A of the 2026-11-24 audit review: the server's alarms have blind spots. Nothing watches the check timer, readiness
and the landing are read weekly or only by hand, and several readers treat an empty or unknown answer as „clean”
(OB-247, OB-258 readiness half, OB-266, OB-249, OB-251, OB-252, OB-256, OB-250; audit 11-24).

## Starting Point

`ai-digest-check.timer` fires Fridays 09:15 only; `mode_check` reads readiness but not the landing; `mode_daily` reads
no timer but the backup one. Empty `systemctl` answers, `portal_errors=unknown`, `deploy=unknown` and failed stamp writes
leave no reason. `ssh ad-ops runs` drops `run: timer=` lines; `ssh ad-ops status` shows few stamp ages.

## Desired End State

The check runs every day: readiness, the landing word, stamps and timers are judged daily, and its alarm mail lists the
reasons. The daily run watches the check and Friday timers. Every `unknown` is a reason somewhere; `ssh ad-ops` shows
the timer lines, stamp ages and about three runs per mode.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
|---|---|---|---|
| Who watches the timers | R1: daily check + daily run watches check/Friday timers | Reuses `portal_line` unchanged, catches a dead daily timer ≤ 24–48 h | Research (vs change.md R2) |
| Class of `guardian-timer` | advisory (daily) | A non-advisory reason withholds `last-daily-ok` → false `daily-stamp` | Research; deviates from audit OB-247 |
| Class of `stamp-failed` | advisory daily, alarm elsewhere | Same stamp reasoning | Research |
| Landing on the server | prerendered `landing.html` needle → `predates` | Git is not on the server; image-smoke guards the file | Research |
| Landing `unknown` while ready=yes | alarm `portal-landing` | Empty ≠ clean | Plan |
| One landing JS | byte-equality seam test | One literal, two readers | Research |
| Check reasons in mail | `run: mode=check alert= reasons=` + „Powody: <lista>.” | No 16-entry sentence map | Research |
| `systemctl-unknown` sentence | kept as accepted; widening only proposed | Run contract keeps accepted copy (plan review F3) | Plan review (`[human]`) |
| Symlink-safe stamps (F4) | remove link, refuse directory, plain `mv -f` | BSD `mv` lacks `-T`; harness runs on macOS | Plan |
| Streak / deploy | `portal-errors-unknown` at 48 h, `deploy-unknown` alarm | Mirrors `settings-store-repeat` | Research |
| Check timeout | `TimeoutStartSec=11min` (595 s sum) | Landing exec adds 15 s to 580 s | Research |

## Scope

**In scope:** wrapper (`ai-digest-run.sh`), check timer/service, `ad-ops-root` (landing JS, F10, status, runs),
`run-notify-failure.ts`, image-smoke landing check, tests, runbook §§ 15–17, `AGENTS.md`, follow-ups.

**Out of scope:** OB-248 (Pi side), `db error` counts / caller class / OOM (theme B), `QUIET_WINDOWS` values,
existing thresholds and bounds, migrations, UI/routes.

## Architecture / Approach

Daily = engine work + advisory hygiene (keeps `last-daily-ok` meaningful); check = liveness alarms (exit 1), now daily.
Readiness and landing ride on the check; the daily run only reads two timers. All shell work is test-led in the wrapper
and ops harnesses; the engine image changes only in `run-notify-failure.ts`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Empty is never clean (tdd) | `unit_enabled` helper, `stamp=failed`, symlink-safe stamps, `run: mode=<m> timer=` | Ordering of `systemctl-unknown` in `mode_check` |
| 2. Daily check + guardian (tdd) | daily timer, `previous=sent`, `guardian-timer` | Daily alarm mail volume (owner row) |
| 3. Landing in the check (tdd) | `predates`, `portal-landing`, seam test, 11 min, image-smoke | Two JS copies drifting |
| 4. Unknown streaks + reasons mail (tdd) | `portal-errors-unknown`, `deploy-unknown`, reasons line, „Powody:” | Production without `deploy-history` alarms at once |
| 5. ad-ops visibility + sweep (tdd) | status keys, tails 40/48, runbook, AGENTS.md, follow-ups | Docs drift |

**Prerequisites:** branch `feat/daily-guardian`; Docker for the installer test and image build at impl-review.
**Estimated effort:** ~5 phase sessions plus impl-review; post-ship reinstall of `deploy/` outside Friday 05:00–09:15.

## Open Risks & Assumptions

- Owner may reject daily check mails (R1) → R2 follow-up.
- 12 `[human]` rows: R1, five reason classes, four sentences, two post-ship checks.
- The landing stays prerendered; image-smoke fails first if not.

## Success Criteria (Summary)

- A dead check, Friday or daily timer, a broken landing or readiness, or any `unknown` reaches a mail within a day.
- The check mail lists its reasons; `ssh ad-ops runs/status` show the evidence.
- Local gate green per phase; ci-local `image` and `ops-check` green at ship.
