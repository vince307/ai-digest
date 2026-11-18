<!-- PLAN-REVIEW-REPORT -->
# Plan Review: silent-fallback-alarms Implementation Plan

- **Plan**: context/changes/silent-fallback-alarms/plan.md
- **Mode**: Deep (claims checked in source by the reviewer, no sub-agent: every risky claim was a handful of greps)
- **Date**: 2026-11-18
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 0 critical, 5 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F2) |
| Blind Spots | WARNING (F3, F4, F5) |
| Plan Completeness | WARNING (F1) |

## Grounding

Grounding: 9/9 test and source paths ✓ (`src/core/portal/log.ts`, `src/core/db/settings.ts`, `src/core/settings/effective.ts`,
`src/core/manual/{request,status,config}.ts`, `src/app/dashboard/manual-copy.ts`, `deploy/systemd/ai-digest-run.sh`,
`deploy/ops/ad-ops-root`, `deploy/manual-fixtures.ts`, `tests/e2e/support/manual-pickup.ts` and all named test files exist);
symbols ✓ (`daily_alerts` early return `((rc == 1)) || return 0`, `mode_daily` stamp only on empty `ALERT_REASONS`,
`stamp_line` hard-coded `mode=check`, `mode_manual` oldest pick by `<`, `MANUAL_STALE_PAST=120`, `requestManualRun` unbounded
busy predicate, `actionsDisabled` includes `not_picked_up`, `StoreFault` `super(msg, { cause })`, `describeDbError` top only,
seven `faultWord` call sites, summarise header ends `settings=${store}`, `AI_DIGEST_RUN_PULL_STAMP` dry-run hook,
`SuccessExitStatus=1` + `OnFailure=` on the daily unit); brief↔plan ✓ (brief updated for F3).
Progress↔Phase ✓: five `## Phase N:` with matching `### Phase N:`, criteria 5/7/7/12/5 = rows after the fixes, no
checkboxes inside phase bodies, one `## Progress` at the end.
Driver/Full-e2e lines ✓: P1 tdd/no (the only `src/app` edit is a log line in `settings-props.ts`; nothing rendered or routed
changes, and no `describeDbError` output reaches a prop: `settings/actions.ts` returns only `code: "failed"`), P2 tdd/no,
P3 tdd/yes (buttons in the rendered dashboard), P4 tdd/no, P5 e2e/yes, after the P4 seam sweep, its feature built in P3.

Special checks requested by the run:
- **Rollback.** New wrapper + old image: the settings grep reads the same header (pre-S-07 images print no `settings=`,
  no match); newest pick is harmless with the old portal busy rule; `manual_path=` reads only systemd and request names, so
  the Friday check alarms only on a true dead unit/orphan. Old wrapper + new image: the second request passes, the old
  wrapper picks the orphan, refuses it `stale` (state written) and drops the fresh one with no state; one more click (P3
  note, accepted). The Friday check stays byte-identical (`stamp_line` keeps `mode=check` there; existing rows pinned, 2.2).
- **Daily exit/alert semantics.** New reasons go through `ALERT_REASONS` → `alert=yes`, exit ≥ 2 → `OnFailure=` mail;
  `SuccessExitStatus=1` untouched; the stamp is written only when every reason is advisory (`settings-store`,
  `pull-stamp`), so `summarise-stopped,settings-store` still withholds it (break 2.3c). Tokens pass the `record-run` grammar.
- **Pull alarm.** Gated on `systemctl is-enabled ai-digest-backup.timer` = `enabled`, so no line before backup setup; the
  reinstall does not touch `/var/lib/ad-backup/last-pull` (the `ad-backup ack` is its only writer) and the device acks on
  every successful pull, so the reinstall day is quiet. Two edge cases recorded: F4 (stale device script) and F8 (first
  morning after a fresh setup).
- **Newest pickup.** One `ai-digest-manual.service` instance at a time (systemd) plus `lock_nowait`; the scheduled-run and
  timer-window refusals are untouched; `manual_write_state running` happens before the request is removed, and the portal's
  busy predicate still covers a request under 60 s and a non-stale `running` state. No second run, no race with a timer run.
- **No host/IP/e-mail.** The plan names only `<host>.<tailnet>` placeholders and fixed paths.
- **Follow-ups.** S-08 items 5–6: absorbed (P3, P4). db-offsite-backup item 4 (trigger: next change to `cmd_status`):
  was missing → F3, now included. S-08 item 7: shape changes → F6. S-08 item 8 (kind lists) and 9 (`mode_portal`,
  `manual_mask_cut`): not triggered, those symbols are not edited. audit-fixes-batch item on `step`, observability-fixes
  item 26 (`run-summarise.ts` open catch): not triggered, not edited.
- **PRD.** FR-012 (manual run never parallel to a scheduled one) kept. New daily mails touch PRD Open Question 1 (alerts,
  owner, non-blocking) → `[human]` row 2.7 (F5).

## Findings

### F1 — `guardStore` is not a `settings_db=` log site

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, change 4
- **Detail**: The plan says the „existing `settings_db=too_new|unreadable` lines” in `settingsProps` and `guardStore` pass
  `{ error: state.fault }`. `guardStore` (`src/core/settings/operations.ts`) logs nothing: it returns
  `failed(Object.assign(new Error(…), { code: "DB_TOO_NEW" | "SETTINGS_UNREADABLE" }))`, whose `describeDbError` becomes the
  `settings_save=failed … | Error SETTINGS_UNREADABLE` tail in `src/app/settings/actions.ts`. The only `settings_db=` line is
  `settingsProps`.
- **Fix**: Phase 1 change 4 names `settingsProps` only; `guardStore` stays (its fixed codes are the save line's words).
- **Decision**: FIXED (plan.md Phase 1 change 4)

### F2 — The cause walk reaches every `portalLog({ error })` site

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 1, change 1
- **Detail**: The plan frames the edit as covering „all seven `faultWord` call sites”, but `describeDbError` is the tail of
  every `portalLog({ error })` call (about 25 files under `src/core` and `src/app`) and of `failed()` in
  `settings/operations.ts`. As specified (walk whenever the top has no valid code), an undici `TypeError: fetch failed` with
  an `Error` cause would change its tail from `TypeError` to the cause's identity in sources, share and login lines, and
  existing tests pin `| TypeError` tails (`src/app/sources/actions.test.ts`, `src/core/status/*.test.ts` and others).
- **Fix**: walk only when the top `name` is exactly `Error` (the generic wrapper, i.e. `StoreFault`) with no valid code;
  add a byte-identity row for a `TypeError` with a coded cause.
- **Decision**: FIXED (plan.md Phase 1 changes 1 and 5, criterion and Progress 1.2)

### F3 — Open follow-up „`ad-ops status` backup keys” triggers on Phase 4

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 4, change 3
- **Detail**: `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` item 4 („`ssh ad-ops status` prints
  no backup keys (`backup_timer=`, `backup_ok_age=`, `pull_ok_age=`)”, Trigger: the next change to `cmd_status`) is still
  open (`ad-ops-root` has none of the keys) and Phase 4 changes `cmd_status`. The plan neither includes nor defers it, and
  it is on-theme: the slice is about seeing a failed pull without waiting for Friday.
- **Fix**: include the three keys after the `manual_path*` keys, stamp ages by the `stamp_line` rules without a stale
  verdict, tests in `ad-ops.test.ts` and `install-ops.test.sh`, the follow-up marked closed in the seam sweep.
  - Strength: closes a fired trigger in the same file and test loop the phase already opens; read-only.
  - Tradeoff: Phase 4 grows by one small helper and a few rows.
  - Confidence: HIGH — `cmd_status` already prints keyed lines from fixed reads.
  - Blind spot: `ad-ops-root` stamp owner checks may differ from the wrapper's; the phase decides with tests.
- **Decision**: FIXED (plan.md Phase 4 changes 3–5, criterion and Progress 4.1, 4.11; brief)

### F4 — Reinstall row ignores the home device script

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4, Manual Verification row 4.10
- **Detail**: Runbook § 17 (usage.db paragraph): an older device script refuses a snapshot the new wrapper publishes and
  stops acking. Today that alarms only on Friday; with the new daily `pull-stamp` at 30 h it mails from the second morning
  after the reinstall. The plan says „nothing to copy to the device”, true for this change, but not necessarily for the
  device's current copy.
- **Fix**: row 4.10 compares `deploy/home/ai-digest-pull.sh` with the device's copy and copies it in the same sitting.
- **Decision**: FIXED (plan.md row 4.10)

### F5 — New daily mail rules are an owner's product decision

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2, Manual Verification
- **Detail**: The 30 h threshold (first missed pull tolerated, then a mail every morning) and the advisory stamp rule are
  reasonable and within the owner's 2026-11-18 slice decision, but they shape alerting, which PRD Open Question 1 leaves to
  the owner. The plan's decision 11 records no `[human]` row.
- **Fix**: add a `[human]` row (2.7) for the owner to confirm both rules in the Step 6 session, not blocking the ship.
- **Decision**: FIXED (plan.md Phase 2 Manual Verification, Progress 2.7)

### F6 — Newest pick inverts S-08 follow-up 7

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, change 3
- **Detail**: Two tabs passing the busy check still produce one run, but now the older tab's request is dropped with no
  state and that tab polls „Czeka na serwer”. Follow-up 7 text says the opposite.
- **Fix**: recorded under `## Known risks`; the Phase 4 seam sweep amends the follow-up's text.
- **Decision**: FIXED (Known risks; Phase 4 change 5)

### F7 — A stale pull marks the daily run as alarmed on the dashboard

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2
- **Detail**: `record-run --alert yes --reasons pull-stamp` puts the run in `runs.db` as alarmed; „Przegląd” shows it on a
  morning when the engine steps were fine. Truthful; no change.
- **Fix**: recorded under `## Known risks`.
- **Decision**: ACCEPTED

### F8 — First morning after a fresh backup setup can mail `pull_ok=missing`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2, Phase 4 docs
- **Detail**: The device timer is `OnCalendar=*-*-* 04:15` in the device's zone; a UTC device pulls at 05:15 Warsaw in
  winter, after the 05:00 daily, so the first daily after enabling the backup timer finds no stamp. Production is past
  setup (2026-11-14), so only a future fresh setup meets it.
- **Fix**: recorded under `## Known risks`; § 17 step 8 notes it in the Phase 4 sweep.
- **Decision**: FIXED (Known risks; Phase 4 change 5)

VERDICT: PROCEED — the approach is sound and code-grounded; five warnings were narrow plan edits now applied (guardStore scope, cause-walk limited to generic `Error`, backup status keys follow-up included, device-script reinstall step, `[human]` row for the alarm rules), and the drivers and full-e2e lines are right.
