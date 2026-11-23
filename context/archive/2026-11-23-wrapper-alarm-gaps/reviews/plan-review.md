<!-- PLAN-REVIEW-REPORT -->
# Plan Review: wrapper-alarm-gaps Implementation Plan

- **Plan**: context/changes/wrapper-alarm-gaps/plan.md
- **Mode**: Deep (code checked inline by the reviewer, no sub-agent)
- **Date**: 2026-11-23
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 1 critical, 3 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING (CRITICAL fixed) |

## Grounding

Grounding: 8/8 paths ✓ (`deploy/systemd/ai-digest-run.sh`, `deploy/engine-line-fixtures.ts`, `src/core/run-send.ts`,
`src/core/settings/recipients.ts`, `src/core/settings/test-mail.ts`, `src/core/settings/effective.ts`,
`src/core/portal/log.ts`, `src/core/run-notify-failure.ts`), 14/14 symbols ✓ (`daily_alerts`, `friday_alerts`,
`mode_friday`, `mode_check`, `manual_path_line`, `stamp_line`, `only_advisory_reasons`, `check_fail`, `runSend` `floor`,
`effectiveRecipients` no-root branch, `sendTestMail` `fallback`/`source`, `BUSY_RETRIES`, `describeOne`/`describeDbError`,
`ADVISORY_REASONS`/`DAILY_ALERT_LINE_RE`/`FRIDAY_REASONS_LINE_RE`), brief↔plan ✓.

## Claims checked against the code (focus areas of the step prompt)

- **Friday `WORST` raise cannot turn a good Friday into an alarm.** `RUN_REASONS` is filled in Friday mode only by
  `friday_alerts` (`check_fail` from the `send` capture); `record_run` only reads it. A Friday with no reason keeps
  `WORST` from the step exits. `recipients-store` already exits ≥ 1 (`runSend` `floor = storeFault ? 1 : 0`) and
  `recipients-rejected` already exits 1, so the raise only newly mails `recipients-ignored` (pre-S-09 image, exit 0).
  The 07:30 retry after a sent week prints no `sent` line, so the OB-213 rule stays quiet. ✓
- **Advisory vs alarm.** `only_advisory_reasons` + `ADVISORY_REASONS` parity is tested against the real script;
  `backup-stamp` / `pull-stamp` already double as check alarm and daily advisory (precedent). ✓
- **Stamp lifecycles.** Day one after the reinstall: no `settings-configured`, `recipients-configured` or
  `settings-store-since` → nothing fires; `mode_check` reads the since-stamp only when it exists. `settings-store-since`
  is cleared by a clean night; `settings-configured` is never cleared by the wrapper — see F4 (accepted, owner row).
  Tmp names under `.stamp.*` are swept by `lock_sweep`. ✓
- **Shared regexes.** New EREs live in `deploy/engine-line-fixtures.ts` with `*_PREVIOUS` rollback twins;
  `DAILY_ALERT_LINE_RE`/`FRIDAY_REASONS_LINE_RE` are `$`-anchored, so new fields go on separate `run:` lines (plan does
  this). `ad-ops-root` `cmd_runs` passes every `^run: mode=<m> ` line, so `settings_fault=`/`store_fault=` reach
  `ssh ad-ops runs` without an `ad-ops-root` change. The new tokens fit `record-run`'s `^(?!sk-)[a-z0-9-]{1,40}$`. ✓
- **Engine image build (contract lesson).** Runtime stage copies `src/core` and `src/lib`; portal-build copies
  `deploy/engine-line-fixtures.ts` and `.dockerignore` whitelists it; the only `src/core` → `deploy/` import is
  `src/core/manual/status.ts`. No phase adds an import edge. The guard command was wrong (F1, fixed). ✓
- **Drivers / E2E lines.** P1–P4 `tdd` (nothing implemented, each has a red-first test home), P5 `impl` (docs only):
  right. All `Full e2e in phase gate: no`: right — no view, route or form-state change (the portal keeps
  `refused/store` for test mail; `no_root` cannot reach the portal's own root, and `src/app` does not read
  `EffectiveRecipients["store"]`).
- **Triggered follow-ups.** Archived `2026-11-23-engine-store-faults`: „OB-221 escalation half” (= OB-235) and
  „`alert=no reasons=recipients-store`” (= OB-243) are both included and closed in Phase 5. „`run-settings.ts` `show`
  prints no fault tail” fires only if `run-settings.ts` is edited — plan now says so (F7). „BUSY `guardStore`” not fired.
  `2026-11-11-audit-fixes-batch` #8 (next change to `step`): not fired — the plan edits `daily_alerts`/`friday_alerts`,
  not `step`. OB-230 (11-18) deferral accepted: no genuinely read-only route (a `:ro` mount of a WAL store fails the
  `openDatabase` open; `immutable=1` misses `-wal` pages), and no `send:` line carries an address today.

## Findings

### F1 — Import-guard command fails at baseline

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 Automated Verification (reused by Phases 2–4, Progress 1.4/2.6/3.4/4.4)
- **Detail**: `grep -rln 'deploy/' src/core src/lib | grep -v '\.test\.ts$'` lists five files today
  (`run-notify-failure.ts`, `chat/guards.ts`, `status/schedule.ts`, `manual/config.ts` mention `deploy/` in comments),
  not only `src/core/manual/status.ts`; every phase gate would read red on an untouched tree.
- **Fix**: `grep -rlE "from ['\"](\.\./)+deploy/" src/core src/lib | grep -v '\.test\.ts$'` (verified: lists only
  `src/core/manual/status.ts`).
- **Decision**: FIXED (plan Phase 1 criterion)

### F2 — `describeDbError` fallback rule could regress today's cause naming

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 § 1
- **Detail**: „none coded → today's name rule on the top” can be read as naming the top only, but today a generic
  `Error` wrapping an uncoded `TypeError` reads `TypeError` (`describeDbError` follows one `cause`). The literal reading
  would turn that into `Error`.
- **Fix**: contract now says „today's rule unchanged (generic top described by its first non-generic link)” and that
  `NonError` applies to the top or to the link that would be described.
- **Decision**: FIXED

### F3 — OB-227 daily scope and the test stub left implicit

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 § 2
- **Detail**: the contract names both units for `mode_daily`, but the daily run only queries `ai-digest-backup.timer`;
  and the harness stub answers `${STUB_BACKUP_ENABLED:-disabled}`, so an empty answer cannot be produced without a stub
  change.
- **Fix**: daily reads only the backup timer (no new manual-path query); stub uses `${STUB_BACKUP_ENABLED-disabled}`
  (set but empty = nothing printed), like the `STUB_MP_*` knobs.
- **Decision**: FIXED

### F4 — `settings-lost` escalates into a weekly check alarm; product policy had no owner row

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details (markers), Phase 3, Phase 5
- **Detail**: `settings-store-since` starts on `settings-lost` too and `settings-configured` is never removed by the
  wrapper, so a deliberate store reset without the runbook step mails an advisory each morning and alarms every Friday
  check after 72 h. The token split (alarm vs advisory) and the bounds (72 h, 1800 s, 30 h) are product decisions the
  plan took from research, with `[human]` rows only for the sentences.
- **Fix**: kept (escalation is OB-235's intent, the runbook names the removal step); new `[human]` row 5.7 asks the owner
  to accept the policy; entry in `## Known risks`.
  - Strength: no plan rework; the owner sees the exact behaviour.
  - Tradeoff: if the owner rejects it, a later change narrows the since-stamp to `settings-store` only.
  - Confidence: HIGH — the lifecycle is fully specified in the plan.
  - Blind spot: none significant.
- **Decision**: FIXED (owner row + Known risks)

### F5 — Empty `is-enabled` for a missing unit file

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW
- **Dimension**: Blind Spots
- **Location**: Phase 4 § 2
- **Detail**: depending on the systemd version, `is-enabled` of an absent unit prints only to stderr, which now reads
  `systemctl-unknown`. `install-ops.sh` installs both units, so production is unaffected.
- **Fix**: recorded in `## Known risks`.
- **Decision**: ACCEPTED

### F6 — `cmd_runs` daily tail loses about one night

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW
- **Dimension**: Blind Spots
- **Location**: Phases 3–4
- **Detail**: the daily tail is 30 lines; a nightly `backup_ok=` line (and `settings_fault=` on a fault) shortens the
  visible history.
- **Fix**: recorded in `## Known risks`.
- **Decision**: ACCEPTED

### F7 — `run-settings.ts` follow-up trigger

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Phase 1 § 2
- **Detail**: `show` already prints any non-`ok|absent` word, so `no_root` needs no code change; an edit would fire the
  archived follow-up „`show` prints no fault tail”.
- **Fix**: Phase 1 now says: no code change expected; if edited, fold the fault tail in.
- **Decision**: FIXED

### F8 — Fixture rename touches three importers

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW
- **Dimension**: Architectural Fitness
- **Location**: Phase 3 § 4
- **Detail**: `SUMMARISE_SETTINGS_ERE` → `SUMMARISE_SETTINGS_ERE_PREVIOUS` is imported by `deploy/engine-line-fixtures.ts`,
  `deploy/systemd/ai-digest-run.test.ts` and `src/core/run-summarise.test.ts`; all must move in Phase 3.
- **Fix**: recorded in `## Known risks`.
- **Decision**: ACCEPTED

VERDICT: PROCEED — approach verified against the wrapper and engine code; one wrong guard command and three ambiguities fixed in plan.md, policy now has an owner row.
