# Handoff — `daily-guardian` (slice fix:daily-guardian)

Written by the `/10x-plan daily-guardian` step of run `2026-11-24-audit-fixes-3`. `plan.md` (5 phases, all
`Driver: tdd`, all `Full e2e in phase gate: no`) and `plan-brief.md` are written; `change.md` is `planned`. The next
agent must not miss that the plan follows research's **R1** (daily `ai-digest-check.timer`), not `change.md`'s R2
default, and closes follow-up F4 **without `mv -T`** (BSD `mv` on the local harness has no `-T`).

## 1. State

| | |
|---|---|
| Branch | `feat/daily-guardian`, cut from `main` at `9368768` |
| Commits | 3 on the branch after this step's commit (`681a993` identity, `68796af` research, then `docs(daily-guardian): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (via `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 44 (`grep -c '^- \[ \]' plan.md`), 12 of them `[human]`, 4 `[reviewer]` |
| Working tree | clean after the commit (four files staged by explicit path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/daily-guardian/plan.md` | the plan: Critical Implementation Details, 5 phases, Autonomous decisions, `## Progress` |
| `context/changes/daily-guardian/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/daily-guardian/change.md` | frontmatter `status: planned`, `updated: 2026-11-24` |
| `context/changes/daily-guardian/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/daily-guardian` |
| Re-read by symbol at `68796af`: `ai-digest-run.sh` `only_advisory_reasons`, `write_stamp`, `settings_alerts`, `portal_errors_line`, `mode_daily`, `timer_line`, `stamp_line`, `portal_line`, `portal_ready`, `deploy_line`, `manual_path_line`, `mode_check`; `ad-ops-root` `portal_state`, `portal_landing`, `unit_word`, `cmd_status`, `cmd_runs`; `run-notify-failure.ts` `INTRO`, `ADVISORY_*`, `runNotifyFailure`; `ai-digest-check.{timer,service}`; `units.test.ts` pins; `guards.ts` `QUIET_WINDOWS` | research findings hold; new finding: `mode_check` flags `systemctl-unknown` before `portal_line` (ordering row in the plan) |
| `deploy/systemd/ai-digest-run.test.ts` header | spawns `/bin/bash` 3.2 on macOS with stubs for docker/flock/timeout/journalctl/systemctl/date/mktemp; real `mv` → basis of the portable F4 decision |
| `.ci-local/ff1e3996878ec670ec5d288c496386bba96cd25d/{image,ops-check}.log` (green sha) | seen lines cited in plan rows: `PASS: portal / renders the landing`, `PASS: notify-failure fails closed without SMTP configuration (exit 2, names SMTP_HOST)`, `PASS: systemd units installed and verified`, `ALL PASSED` |
| Criteria ↔ Progress mapping (awk count per phase, A/M) | 7/3, 5/3, 6/2, 5/3, 5/5 in both the phase bodies and `## Progress` |
| `metadata-guard.mjs inspect` / `mark-planned` | `{"changed":true}`; roadmap has no `daily-guardian` item (non-roadmap, untouched) |
| Lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed (baseline on main 201 files / 3660 tests, e2e 113 — inherited, unverified) |

## 4. Next command

`/10x-plan-review daily-guardian`

## 5. Open

- `[human]` checklist (plan Progress): 1.8 `stamp-failed` class; 1.9 its sentence; 1.10 widened `systemctl-unknown`
  sentence (against accepted copy); 2.6 route R1 (daily check mails, daily manual refusal 08:55–09:15, chat paused
  during the check); 2.7 `guardian-timer` class (advisory, against audit OB-247's non-advisory); 2.8 its sentence; 3.7
  `portal-landing` class; 4.6 `portal-errors-unknown` class + 48 h; 4.7 `deploy-unknown` class; 4.8 „Powody: <lista>.”;
  5.9 post-ship reinstall of `deploy/` outside Friday 05:00–09:15 Warsaw; 5.10 first daily/non-Friday check lines in
  `ssh ad-ops runs`.
- DESIGN-GAP sentences (mail only) live in `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE` (`stamp-failed`,
  `guardian-timer`, widened `systemctl-unknown`) and the check branch of `runNotifyFailure` („Powody:”) once implemented.
- Engine image affected (Phases 1, 2, 4: `run-notify-failure.ts`; Phase 3: `scripts/image-smoke.sh` landing.html check):
  impl-review builds the image and runs `scripts/image-smoke.sh` (row 5.7). No `Dockerfile` change planned (import
  guard rows 1.6, 2.5, 4.5).
- Follow-ups file `context/changes/daily-guardian/follow-ups/review-fixes.md` is written in Phase 5 (closures F4,
  OB-50, portal-audit-fixes F4, landing-gates F10, backup-keys, check-intro; carried to `fix:portal-error-counting`:
  OB-258 `db error` count + caller class, OOM read).
- Risk: production without a valid `deploy-history` line alarms `deploy-unknown` on the first daily check (true finding).

## 6. Autonomous decisions

- **R1 over R2** (research's recommendation; `change.md` default R2). Rejected R2: duplicated wait loop, new advisory
  classes, dead daily timer silent until Friday. Would change: owner refusing daily check mails (row 2.6) → R2 follow-up.
- **`guardian-timer` and daily `stamp-failed` advisory**, deviating from audit (11-24) OB-247: a non-advisory daily
  reason withholds `last-daily-ok` and fakes `daily-stamp`. Would change: owner wanting an „alert but keep stamp” class.
- **`systemctl-unknown` sentence widened against the copy accepted 2026-11-24** (contract: accepted copy unchanged) —
  the old text misnames the unit for the new readers. Would change: owner rejecting row 1.10 → old text restored.
- **Landing `unknown` alarms while readiness is `yes`** (research said no reason). Would change: flaky `/` fetches.
- **F4 closed portably** (remove a symlink, refuse a directory, plain `mv -f`) instead of `mv -fT`. Would change: the
  harness gaining an `mv` stub or Linux-only gates.
- **Five coarse phases, all `tdd`**: Phase 5 is `tdd` because `cmd_status`/`cmd_runs` additions are absent and
  `ad-ops.test.ts` fails first; it also carries the seam sweep (last tdd phase). Would change: the ops additions being
  folded into Phase 3 → Phase 5 becomes `impl`.
- **Thresholds proposed** (48 h streak, tails daily 40 / check 48, `TimeoutStartSec=11min`) — owner rows for the
  classes; would change on owner numbers.
- No `AskUserQuestion`; complexity judged MEDIUM–HIGH with zero open product questions left after research (every
  choice recorded above and in `plan.md` `## Autonomous decisions`); no sub-agents (research already mapped the code).
