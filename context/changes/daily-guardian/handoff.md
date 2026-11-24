# Handoff — `daily-guardian` (slice fix:daily-guardian)

Written by the `/10x-plan-review daily-guardian` step of run `2026-11-24-audit-fixes-3`. Verdict PROCEED; `plan.md` was
fixed in place (2 CRITICAL, 3 WARNING) and `change.md` is `plan_reviewed`. The next agent must not miss: `unit_enabled`
sets a global `UNIT_EN` and is never called inside `$( … )` (the flag would be lost in the subshell), and the accepted
`systemctl-unknown` mail sentence stays byte for byte (the widened text is only a `[human]` proposal).

## 1. State

| | |
|---|---|
| Branch | `feat/daily-guardian`, cut from `main` at `9368768` |
| Commits | 4 on the branch after this step's commit (`681a993` identity, `68796af` research, `cca8733` plan, then `docs(daily-guardian): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 44 (`grep -c '^- \[ \]' plan.md`), 12 `[human]`, 4 `[reviewer]` |
| Working tree | clean after the commit (four files staged by explicit path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/daily-guardian/reviews/plan-review.md` | review report (F1–F7, decisions, grounding, verdict line) |
| `context/changes/daily-guardian/plan.md` | fixes: helper contract (F2), check reasons line incl. `<step>-exit<rc>` (F1), accepted `systemctl-unknown` text kept (F3, rows 1.4/1.10), import guard incl. tests (F4, row 1.6), `record_run` container per mode (F5), follow-up closures, Open Risks F6/F7, review decision bullet |
| `context/changes/daily-guardian/plan-brief.md` | key-decision row for the `systemctl-unknown` sentence |
| `context/changes/daily-guardian/change.md` | `status: plan_reviewed` |
| `context/changes/daily-guardian/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/daily-guardian` |
| Read by symbol: `ai-digest-run.sh` `step`, `mode_check`, `mode_daily`, `timer_line`, `portal_line`, `portal_errors_line`, `deploy_line`, `write_stamp`, `record_run`, `manual_path_line`, `only_advisory_reasons`; `ad-ops-root` `portal_landing`, `unit_word`, `cmd_status`, `cmd_runs`; `run-notify-failure.ts` `ADVISORY_SENTENCE`, `FRIDAY_REASONS_LINE_RE` | plan claims hold except F1 (step failures set no `check_fail`) and F2 (subshell flag) |
| `grep` for `unit_enabled`, `predates` (code), `CHECK_REASONS` | absent → `Driver: tdd` right for all five phases |
| `units.test.ts` pins; grep `09:15` / `ai-digest-check` over `src scripts tests deploy` | only the timer pin, the `10min` pin, guards comment, prod-deploy-local refusal (F7) |
| `ls .next/standalone/.next/server/app/landing.html` + needle grep | present, 1 match |
| `grep -rhoE "from ['\"](\.\./)+deploy/[^'\"]+" src \| sed … \| sort -u` | `engine-line-fixtures`, `manual-fixtures` (new guard baseline) |
| `.ci-local/ff1e3996878ec670ec5d288c496386bba96cd25d/{image,ops-check}.log` | `PASS: portal / renders the landing`, `PASS: notify-failure fails closed without SMTP configuration (exit 2, names SMTP_HOST)`, `PASS: systemd units installed and verified`, `ALL PASSED` each 1 hit |
| Progress ↔ criteria | 7/3, 5/3, 6/2, 5/3, 5/5; 44 open rows |
| Lint / typecheck / unit / build / smoke / e2e | not run: docs-only step (baseline on main 201 files / 3660 tests, e2e 113 — inherited, unverified) |

## 4. Next command

`/10x-tdd daily-guardian phase 1`

## 5. Open

- `[human]` checklist (plan Progress): 1.8 `stamp-failed` class; 1.9 its sentence; 1.10 whether to widen the
  `systemctl-unknown` sentence (kept as accepted here); 2.6 route R1 (daily check mails, daily manual refusal 08:55–09:15,
  chat paused during the check; OB-247 deviation); 2.7 `guardian-timer` class (advisory); 2.8 its sentence; 3.7
  `portal-landing` class; 4.6 `portal-errors-unknown` class + 48 h; 4.7 `deploy-unknown` class; 4.8 „Powody: <lista>.”;
  5.9 post-ship reinstall of `deploy/` outside Friday 05:00–09:15 Warsaw; 5.10 first daily/non-Friday check lines.
- DESIGN-GAP sentences (mail only) in `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE` (`stamp-failed`,
  `guardian-timer`) and the check branch of `runNotifyFailure` („Powody:”), once implemented.
- New check tokens from F1: `check-sent-exit<rc>`, `check-sent-previous-exit<rc>` (names of an existing alarm, no new
  class) — appear in „Powody:” and `runs.db` reasons.
- Engine image affected (Phases 1, 2, 4: `run-notify-failure.ts`; Phase 3: `scripts/image-smoke.sh`): impl-review builds
  the image and runs `scripts/image-smoke.sh` (row 5.7). No `Dockerfile` change planned; guard rows 1.6/2.5/4.5 now
  include test files.
- Follow-ups file `context/changes/daily-guardian/follow-ups/review-fixes.md` is written in Phase 5 (closures incl.
  portal-audit-fixes F3 and engine-store-faults OB-221; carried to `fix:portal-error-counting`: OB-258 `db error` count +
  caller class, OOM read).
- Accepted risks (plan „Open Risks & Assumptions”): Friday `stamp-failed` without `FRIDAY_SENTENCE`; `missed:` wording on
  a daily check; daily ≈ 09:15–09:26 deploy refusal in `scripts/prod-deploy-local.sh`; production without a valid
  `deploy-history` line alarms `deploy-unknown`.

## 6. Autonomous decisions

- **Overturned the widened `systemctl-unknown` sentence** (F3). Chosen: keep the accepted 2026-11-24 text, make the
  widening a `[human]` proposal. Rejected: the plan's replacement (violates the binding „accepted copy unchanged”).
  Why: a dead bus empties the backup-timer read too, so the accepted text stays true. Would change: the owner accepting
  row 1.10 → a later change applies it.
- **Kept `guardian-timer` advisory and R1's daily check mails** (not clearly wrong; `[human]` rows 2.6/2.7 name them and
  the OB-247 deviation). Would change: the owner wanting an „alert but keep stamp” class or rejecting daily mails (R2).
- **F1 fixed with `<step>-exit<rc>` tokens** rather than deriving `alert=` from `WORST` alone: both make `alert=` match
  the exit, only the tokens also name the reason in „Powody:”. Would change: the owner preferring a fixed word such as
  `not-sent` → rename the token (no class change).
- **portal-audit-fixes F3 pulled into Phase 1** (its trigger fires; ~3 lines + one row). Would change: Phase 1 proving
  too large for one agent → move it to Phase 4 with the other `mode_check` edits.
- **No sub-agent for Step 3**: the risky claims were few and local; read directly. **No phase split/merge**: five coarse
  phases match the intended shape.
- No `AskUserQuestion`; triage decided in place per the run contract.
