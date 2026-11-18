# Handoff — `silent-fallback-alarms` (slice fix:silent-fallback-alarms)

Written by the `/10x-plan-review` step: verdict PROCEED, five warnings fixed in `plan.md`, `change.md` is
`plan_reviewed`. No product code has changed. The next agent must not get these wrong: the `describeDbError` cause walk
runs ONLY when the top error's name is exactly `Error` with no valid code (a `TypeError` with a cause keeps `TypeError`);
`guardStore` is not a log site and stays unchanged; Phase 3 must flip the existing E2E test „manual-run-state-visible: a
request nobody picks up …” (its gate runs the full suite); the settings grep in `daily_alerts` sits BEFORE
`((rc == 1)) || return 0`.

## 1. State

| | |
|---|---|
| Branch | `feat/silent-fallback-alarms`, cut from `main` at `4eebd99`, `main` merged in at `787cc43` |
| Commits | new, research, plan, merge, plus this plan-review commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 36 (`grep -c '^- \[ \]' plan.md`; +1 = row 2.7 `[human]`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/silent-fallback-alarms/reviews/plan-review.md` | the review: 0 critical, 5 warnings (all fixed), 3 observations, `VERDICT: PROCEED` |
| `context/changes/silent-fallback-alarms/plan.md` | fixes: Phase 1 change 1 (walk limited to generic `Error`), change 4 (`settingsProps` only), change 5 + row 1.2 (`TypeError` identity row); Phase 2 `[human]` row 2.7; Phase 4 change 3–5 (three backup status keys `backup_timer=`, `backup_ok_age=`, `pull_ok_age=`; follow-up closures; § 17 step 8 note), rows 4.1, 4.10 (copy the device pull script if it differs), 4.11; new `## Known risks` |
| `context/changes/silent-fallback-alarms/plan-brief.md` | decision row for the backup keys; Phase 4 row |
| `context/changes/silent-fallback-alarms/change.md` | `status: plan_reviewed` |
| `context/changes/silent-fallback-alarms/handoff.md` | this file |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `git branch --show-current` | `feat/silent-fallback-alarms` |
| Source checks (grep/sed) | `daily_alerts` early return, `mode_daily` stamp rule, `stamp_line` `mode=check`, `mode_check` pull 72 h behind `is-enabled ai-digest-backup.timer`, `mode_manual` oldest pick + `MANUAL_STALE_PAST=120` + `lock_nowait` + state before request removal, `requestManualRun` busy predicate, `actionsDisabled`, `StoreFault`, `describeDbError`, 7 `faultWord` call sites, `readSettingsState` both catches, `guardStore` (no log), summarise header, daily unit `SuccessExitStatus=1`/`OnFailure=`, timers (daily 05:00 Warsaw, device 04:15 local), `ad-backup ack` the only `last-pull` writer |
| Progress↔Phase | 5 phases; criteria = rows (5/7/7/12/5 = 36) |
| Driver / Full-e2e lines | present and right: P1 tdd/no, P2 tdd/no, P3 tdd/yes, P4 tdd/no, P5 e2e/yes |
| lint / typecheck / unit / build / smoke / e2e | not run: review-only step, no code changed (baseline `4eebd99` inherited, unverified here) |

## 4. Next command

`/10x-tdd silent-fallback-alarms phase 1`

## 5. Open

- `[human]` 2.7: owner confirms the daily alarm rules (pull-stamp at 30 h repeating each morning; advisory stamp for `settings-store`, `pull-stamp`) in the Step 6 session; not blocking.
- `[visual]` 3.6: „Ręczny przebieg” in 2 states at 1280 and 400 px, light and dark.
- `[human]` after the ship: 4.10 reinstall `deploy/` and, same sitting, copy `deploy/home/ai-digest-pull.sh` to the device if it differs; 4.11 `ssh ad-ops status` shows four `manual_path*` and three backup keys; 4.12 first daily shows `run: mode=daily pull_ok=<N>h`.
- Phase 4 seam sweep must mark `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` item 4 closed and amend S-08 follow-up 7 (newest pick: the older tab is the dropped one).
- Known risks in `plan.md` `## Known risks`: two-tab drop inverted, stale pull marks the daily run alarmed on the dashboard, first morning after a fresh backup setup can mail `pull_ok=missing`.
- OB-178 (`bindUsage`, `src/core/usage/record.ts`) stays in the audit for the periodic batch.
- No lessons file exists in the foundation folder.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Verdict | PROCEED (REVISE → SOUND after fixes) | RETHINK | every finding was a narrow plan edit; the approach fits the code | a finding showing the wrapper/portal split cannot be rolled back |
| 2 | Cause-walk scope (F2) | walk only for top name `Error` without a code | walk for any code-less top error | `describeDbError` tails ~25 files; `TypeError` tails are pinned by tests and informative | owner wanting network-error causes in every tail (then a separate edit with test updates) |
| 3 | `guardStore` (F1) | unchanged | carry `state.fault` into its `failed()` | it is not a log site; its fixed codes are the save line's documented words | a save line needing the SQLite code |
| 4 | Backup status keys (F3) | include in Phase 4 | defer with a justification | the follow-up's trigger is exactly this `cmd_status` change and it serves the slice's goal | Phase 4 overrunning one agent: then split the keys into a follow-up |
| 5 | Product rules of the new alarms (F5) | `[human]` row 2.7, non-blocking | overturn the 30 h / advisory rules | the rules are sound; PRD Open Question 1 leaves alerting to the owner | the owner rejecting repeated morning mails |
| 6 | Sub-agent for codebase verification | none; checked inline | one general-purpose sub-agent | each risky claim was a few greps; inline keeps evidence first-hand | a claim needing a wide search |
| 7 | Skill's interactive triage/save question | saved report, triaged in place | ask | unattended run; contract rule 1 | none |
