# Handoff — `daily-guardian` (slice fix:daily-guardian)

Written by the `/10x-research daily-guardian` step of run `2026-11-24-audit-fixes-3`. Research is complete
(`research.md`, status `complete`); `change.md` moved `new → preparing`. The next agent must not miss that research
recommends **R1 (daily `ai-digest-check.timer` + daily run watching the check/Friday timers)** over `change.md`'s
R2 default (readiness + landing in `mode_daily`); the choice and every new reason class / mail sentence stay `[human]` rows.

## 1. State

| | |
|---|---|
| Branch | `feat/daily-guardian`, cut from `main` at `9368768` |
| Commits | 2 on the branch after this step's commit (`681a993` change identity, then `docs(daily-guardian): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (via `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (three files staged by explicit path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/daily-guardian/research.md` | research: R1 vs R2, time budgets, server-side `ships_landing`, landing JS seam, check reasons → mail, empty≠clean helper, `ad-ops` visibility, reason-class table, DESIGN-GAP sentences, proposed 5 phases |
| `context/changes/daily-guardian/change.md` | frontmatter only: `status: preparing`, `updated: 2026-11-24` |
| `context/changes/daily-guardian/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/daily-guardian` |
| Read by symbol at `681a993`: `ai-digest-run.sh` `mode_daily`, `mode_check`, `timer_line`, `stamp_line`, `portal_line`, `portal_ready`, `portal_errors_line`, `deploy_line`, `write_stamp`, `only_advisory_reasons`, `record_run`, `mode_alert`, `mode_manual` window loop; `ad-ops-root` `portal_state`, `portal_landing`, `cmd_status`, `cmd_runs`; `run-notify-failure.ts`; `prod-verify.sh` `ships_landing`; timers/services; `units.test.ts` pins; `guards.ts` `QUIET_WINDOWS` | findings in `research.md` |
| `grep -c '<a class="login" href="/login"><span>Zaloguj</span>' .next/server/app/landing.html .next/standalone/.next/server/app/landing.html` (local build) | 1 and 1 — basis of the server-side `ships_landing` replacement |
| grep consumers of `run: timer=` and `late: previous` under `deploy src scripts` | wrapper, its test, `deploy/README.md` only (no TS parser) |
| `metadata-guard.mjs mark-researched` | `{"changed":true}` |
| Lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed (baseline on main 201 files / 3660 tests, e2e 113 — inherited, unverified) |

## 4. Next command

`/10x-plan daily-guardian`

## 5. Open

- Plan must carry `[human]` rows: R1 vs R2 (daily alarm mails while unfixed); class + Polish sentence of
  `guardian-timer`, `stamp-failed` (advisory in daily), `deploy-unknown`, `portal-errors-unknown` (48 h bound),
  `portal-landing`; widened `systemctl-unknown` sentence; check mail „Powody: <lista>.” (exact texts in `research.md`
  „DESIGN-GAP proposals”).
- R1 touches: `deploy/systemd/ai-digest-check.timer` `OnCalendar`, `ai-digest-check.service` `TimeoutStartSec` 10→11min
  (`units.test.ts` pin), `mode_check` Mon–Thu `late:` line → `previous=sent`; `src/core/chat/guards.ts` `QUIET_WINDOWS`
  comment only; manual-run refusal window `schedule-soon` becomes daily 08:55–09:15 (existing copy).
- Engine image affected (`src/core/run-notify-failure.ts`): impl-review builds the image + `scripts/image-smoke.sh`.
  No `Dockerfile` change expected (`deploy/landing-fixtures.ts`, if created, is test-only, never imported by `src/core`).
- `deploy/` reinstall after the verified deploy (runbook § 15), never Friday 05:00–09:15 Warsaw; with R1 the maintainer
  must also see the check timer's new schedule after reinstall (`systemctl list-timers 'ai-digest-*'`).
- Follow-ups to record in `context/changes/daily-guardian/follow-ups/review-fixes.md` (later step): wrapper-alarm-gaps F4
  (in scope, `mv -fT`), portal-login-readiness OB-50 (closed by OB-250), portal-audit-fixes F4 (met), landing-gates F10
  (fires: `ad-ops-root` `portal_state` edited → skip landing on `ready=unknown`), backup-keys / check-intro (met).
- Carried to `fix:portal-error-counting`: OB-258 `db error` count + caller class, portal-error-alarms F4/F5, OOM read.

## 6. Autonomous decisions

- **R1 recommended over `change.md`'s R2.** Reuses `portal_line` unchanged, makes readiness/landing check alarms (no
  `last-daily-ok` conflict), catches a dead daily timer in ≤ 48 h. Rejected R2 as default (duplicate wait loop,
  `mode=check` literals, new advisory classes, dead daily timer still silent to Friday). Would change: owner refusing
  daily check mails, or journal showing frequent check `lock busy`.
- **`guardian-timer` proposed advisory**, deviating from audit (11-24) OB-247's „powód niedoradczy”: a non-advisory daily
  reason withholds `last-daily-ok` and raises a false `daily-stamp`. Would change: owner wanting a third
  „alert-but-keep-stamp” class.
- **Server-side `ships_landing`** = the container's prerendered `/app/portal/.next/server/app/landing.html` contains the
  needle (new non-alarm word, e.g. `predates`). Would change: the landing ceasing to be prerendered.
- **Landing JS drift guard** = byte-equality seam test between wrapper and `ad-ops-root` literals, not a TS module.
  Would change: a second literal or parser appearing.
- **Researched locally, no sub-agents** (one wrapper, one ops script, one TS module). Would change: a wider scope.
- No `AskUserQuestion`; no schema change (confirmed: stamps are files, no `src/core/db/**` touch); no UI → every phase
  `Full e2e in phase gate: no`.
