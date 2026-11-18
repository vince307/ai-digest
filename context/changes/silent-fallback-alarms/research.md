---
date: 2026-11-18T18:44:29+0100
researcher: Claude (autonomous run 2026-11-18-silent-fallbacks-s09, research step)
git_commit: af741e17eb1b983d871f462f0d616f64c8297c94
branch: feat/silent-fallback-alarms
repository: ai-digest
topic: "silent-fallback-alarms: OB-165 settings fallback alarm, OB-189 dead manual path unit, OB-176 pool-gate error identity, home-device pull alarm (OB-178 optional)"
tags: [research, settings, summarise, daily-wrapper, backup-pull, manual-run, chat-guards, portal-log]
status: complete
last_updated: 2026-11-18
last_updated_by: Claude (research step)
---

# Research: silent-fallback-alarms

**Date**: 2026-11-18T18:44:29+0100
**Researcher**: Claude (autonomous run step, no human in the loop)
**Git Commit**: af741e17eb1b983d871f462f0d616f64c8297c94 (branch head; `main` base `4eebd99`)
**Branch**: feat/silent-fallback-alarms
**Repository**: ai-digest

Anchors are `file` + SYMBOL (agent contract: never line numbers). No lessons file exists in `context/foundation/`.

## Research Question

From `change.md` § Scope: (1) OB-165 — where the `settings=` word is produced, how `daily_alerts` (early return unless
rc 1) picks it up on exit 0, which words alarm, where SQLITE_BUSY is retried; (2) OB-189 — how the portal tells an
unpicked request, what the check and `ad-ops status` can report about `ai-digest-manual.path`; (3) OB-176 —
`describeDbError` vs `StoreFault`, and whether OB-166 / OB-178 are the same fix; (4) the home-device pull alarm:
cadence, threshold, site, rollback safety, "no alarm before setup"; (5) a coarse phase shape for `/10x-plan`.

## Summary

- **OB-165.** `readSettingsState` (`src/core/db/settings.ts`) yields `absent | too_new | unreadable | ok` and drops the
  error code; `effectiveSummariseConfig` (`src/core/settings/effective.ts`) copies the word into `store`;
  `runSummarise` (`src/core/run-summarise.ts`) prints it as the last header word `settings=<word>`, on every batch run
  including "nothing waiting" (exit 0). `daily_alerts` (`deploy/systemd/ai-digest-run.sh`) runs `((rc == 1)) || return 0`
  before its greps, so a fallback night (exit 0) is never read. **Fix:** a grep for ` settings=(too_new|unreadable)( |$)`
  on the `summarise` step placed *before* the rc-1 early return (rc 0 and 1; rc ≥ 2 already alarms as
  `summarise-exit<rc>`), reason `settings-store`; `ok` and `absent` stay quiet. **BUSY:** `openDatabase`
  (`src/core/db/open.ts`) already sets `busy_timeout = 5000`, so a BUSY word means more than 5 s of lock wait. Retry in
  `effectiveSummariseConfig` (engine-only callers: `defaultRunSummariseDeps`, `run-settings.ts` `show`). Each extra
  attempt gets SQLite's 5 s busy wait again, so no sleep is needed. Do not retry in `readSettingsState`: portal request
  paths call it too (`settings-props.ts` `settingsProps`, `settings/operations.ts`).
- **OB-166 folds in partly.** `readSettingsState` returning `code` (shaped like `describeDbError`) is the same function
  edit that the BUSY retry needs anyway (it must tell `SQLITE_BUSY*` apart from other faults). Passing that code on to
  the two portal log sites (`settingsProps`, `guardStore`) is the rest of OB-166. Recommendation: carry the code in the
  state and use it for the retry. The portal log sites are a small optional add-on; the plan decides.
- **OB-176.** `StoreFault` (`src/core/chat/guards.ts`) is `super(msg, { cause })` with neither `name` nor `code`.
  `describeDbError` (`src/core/portal/log.ts`) reads only `e.name`/`e.code`, so the tail is `Error`. **Fix:** in
  `describeDbError`, when the top error has no well-formed code and has an `Error` `cause`, describe the cause (one
  level, same `NAME`/`CODE` patterns). This covers all 7 `faultWord` call sites at once. Readiness does not use
  `describeDbError`, so `prod-verify.sh` tokens are unaffected.
- **OB-178 stays out.** `bindUsage` (`src/core/usage/record.ts`) logs the raw `recordCall` error through `portalLog` with
  `error: e`, not a `StoreFault`. Its identity is intact and the OB-176 edit does not change it. The defect is gate
  *policy*: the write fails while reads keep working, so the pool sum stops growing. That needs a failure counter or a
  write probe, a different mechanism. It stays in the audit for the periodic batch.
- **Pull alarm: in the daily run, 30 h, from the existing stamp.** Order each night (Europe/Warsaw): backup 03:30 →
  pull 04:15 (device-local time) → daily 05:00; the check runs only on Friday at 09:15. The pull acks the server's newest
  snapshot on every successful run, including runs with nothing new (`ai-digest-pull.sh`), so `last-pull` age = time
  since the last good pull. The daily wrapper checks `stamp_line "$PULL_STAMP" pull_ok 30 ad-backup`, gated on
  `ai-digest-backup.timer` enabled (the check's own "no alarm before setup" gate), reason `pull-stamp`. The Friday
  72 h check stays as the backstop (a 30 h Friday threshold would mail twice on the same morning). No change to
  `ad-backup`, the pull script or the stamp format, so nothing needs copying to the device.
- **OB-189.** The deadlock has two halves: the `busy` predicate in `requestManualRun` (`requestPresent && !hasStateFile`,
  no age bound) and `actionsDisabled` (`src/app/dashboard/manual-copy.ts`), which also disables on `not_picked_up`. The
  E2E test `manual-run-state-visible: a request nobody picks up … blocks a second one` (`tests/e2e/manual-run.spec.ts`)
  pins the current behaviour and must flip. **Fix:** treat a request older than `NOT_PICKED_UP_MS` without a state file
  as not blocking, in both places. Server side: a `manual_path=` line in `mode_check` and `cmd_status` from
  `systemctl is-enabled` / `show -p ActiveState,Result`. It alarms when the unit is enabled but not active (for example
  `Result=trigger-limit-hit`), or when it is not enabled and a request older than the pickup bound sits in `requests/`.
  It does not alarm when disabled with an empty spool (pre-setup). The run never enables units.

## Detailed Findings

### 1. OB-165 — settings store fallback

- **Producer of the word.** `readSettingsState` (`src/core/db/settings.ts`): `absent` when no root or no file; on a
  `handle()` throw → `too_new` iff `code === "DB_TOO_NEW"`, else `unreadable`; any throw in the SELECTs → `unreadable`.
  The error is discarded in both `catch` blocks. `handle()` caches one `openDatabase(path, settingsMigrationsDir)` per
  path, and only on success. A retry after an open failure therefore reopens, and a retry after a SELECT failure reuses
  the handle.
- **Pass-through.** `effectiveSummariseConfig` (`src/core/settings/effective.ts`): `store: state.state`; prompts and
  model fall back to `imagePrompt` / `SUMMARY_MODEL` unless the state is `ok`. Type `SettingsStore = "ok" | "absent" |
  "too_new" | "unreadable"`.
- **Header.** `defaultRunSummariseDeps` (`src/core/run-summarise.ts`) takes one snapshot per process and passes
  `settings.store`. `runSummarise` prints `summarise: … settings=${deps.settings.store}` as the last word, before
  `No videos waiting for a summary` / exit 0. The header is not printed on the early exit-2 paths (`ANTHROPIC_API_KEY`,
  usage, DB open), which `summarise-exit2` already covers. `run-summarise.test.ts` pins the header end
  (`/ settings=too_new$/`, `/… settings=unreadable$/`), so appending a new word after `settings=` breaks those tests.
  A cause word, if wanted, needs either a separate line or test edits.
- **Consumer gap.** `daily_alerts` (`deploy/systemd/ai-digest-run.sh`): check-mail rc 1 → `check-mail`; rc ≥ 2 →
  `<step>-exit<rc>`; then `((rc == 1)) || return 0`; only then the `fetch` / `transcripts|summarise` greps. A rc-0
  fallback night therefore never reaches a grep (confirmed; change.md claim holds).
- **Words.** Alarm: `too_new` (a rollback after a future `settings.db` migration: the engine CLI refuses a newer track,
  `migrate` → `DB_TOO_NEW`) and `unreadable` (CORRUPT, NOTADB, EACCES, BUSY after the retry). Quiet: `ok`, and `absent`
  (lazily created by the first portal write, AGENTS.md § Settings; the normal state before the owner saves anything).
- **Reason token.** `settings-store` fits the record-run grammar `^(?!sk-)[a-z0-9-]{1,40}$` (AGENTS.md
  `record-run`); it reaches `ssh ad-ops runs` through the existing `run: mode=daily alert=yes reasons=…` line, and the
  runs record through `--reasons`. That is the "same word visible" path; a Friday re-alarm is not needed because the
  daily run already mails.
- **BUSY.** `openDatabase` sets `journal_mode = WAL`, `busy_timeout = 5000` and migrates (a write transaction) on the
  first open. A BUSY therefore surfaces only after 5 s of SQLite's own retrying. Realistic holders: a portal settings
  write, or a portal first-open migration racing the nightly open. Both are short. Recommended: up to 2 extra attempts
  in `effectiveSummariseConfig` when the state carries an `SQLITE_BUSY*` code (worst case about 15 s of lock wait at
  05:00 Warsaw), then degrade and alarm. Rejected: a retry in `readSettingsState`. It is synchronous and on the
  portal's request paths (`settingsProps`, `guardStore`, `restore`/`default`/`setModel` in `settings/operations.ts`),
  where a 15 s block is worse than the current `unreadable` copy.
- **PRD.** FR-014 (`prd-v2.md` § Zachowane): „ustawienia zmienione w portalu silnik czyta przy każdym przebiegu”.
  A silent fallback breaks that contract, which justifies the alarm. The PRD has no rule on whether alarms mail
  (Open Question 1, „Czy alerty mailowe … mają zostać bez zmian?”, Block: no). Recommendation: reuse the one existing
  daily alarm path (exit ≥ 2 → `OnFailure=` mail).

### 2. Daily stamp semantics for the two new daily reasons

`mode_daily` writes `last-daily-ok` only on `alert=no`, and the Friday check alarms `daily-stamp` past 48 h.
`settings-store` and `pull-stamp` are not failures of the engine steps. If they withheld the stamp, a two-night
condition would add a misleading `daily_ok=…h stale` on Friday. Recommendation: an *advisory* reason set
(`settings-store`, `pull-stamp`) that sets `alert=yes`, raises the exit to 2 (mail) and keeps the reason in
`reasons=`, but still writes the stamp when every reason is advisory. The plan must document this as a deliberate
change to the "stamp only on `alert=no`" sentence in the wrapper header and runbook § 15. Alternative (rejected, but
viable): keep the stamp rule and accept the double signal.

### 3. Home-device pull alarm — cadence and evidence

| Event | When | Source |
|---|---|---|
| Backup + publish | 03:30 Europe/Warsaw daily (`Persistent=true`), stamp `$APP_DIR/last-backup-ok` | `deploy/systemd/ai-digest-backup.timer`; `mode_backup` |
| Pull + ack | 04:15 **device-local** time (no zone in `OnCalendar`), `Persistent=true` | `deploy/home/ai-digest-pull.timer` |
| Daily run | 05:00 Europe/Warsaw | `deploy/systemd/ai-digest-daily.timer` |
| Check | Fri 09:15 Europe/Warsaw only | `deploy/systemd/ai-digest-check.timer` |

In November (CET) these are 02:30, ~03:15 (if the device runs on Warsaw time), 04:00 and Fri 08:15 UTC. The step
prompt's 02:30/04:00 UTC matches CET.

- **What the server can observe.** `ad-backup` `ack` writes `/var/lib/ad-backup/last-pull` (one epoch line, owner
  `ad-backup`, 644, atomic). Every verb also logs `pull: list n=… | get name=… rc=… | ack name=… | ack failed step=… |
  store missing` (tag `ad-backup`, shown by `cmd_runs`). The stamp holds no snapshot name.
- **Ack semantics.** `ai-digest-pull.sh` acks `target = latest` (the server's newest) whenever `held > 0` and the target
  is held, including runs with `new=0`. A failed `list` exits 3 before any ack; a rejected newest snapshot is never
  acked. So stamp age = time since the last fully successful pull, and "newest snapshot un-acked" is equivalent to
  `last-pull` older than `last-backup-ok`. The stamp age is enough on its own. A name-bearing stamp would change the
  format the old wrapper's `stamp_line` validates (one-line epoch), which would break rollback, so it is rejected.
- **Threshold.** At 05:00 a healthy stamp is about 0.75 h old (Warsaw-time device) or about 23.75 h old (a UTC device:
  04:15 UTC is 05:15 CET, after the daily run). The device time zone is not recorded in the repo. A threshold that
  catches the *first* miss (< 24 h) would false-alarm every day on a UTC device, so 30 h is robust to both. Effect: one
  missed pull (the 2026-11-18 DNS case) is tolerated, and the second consecutive miss mails at 05:00 the next morning
  (stamp about 48.75 h old). The server keeps 7 snapshots (`prune_backups`), so two misses lose nothing. If the
  maintainer wants the first miss to alarm, the alternative is `last-pull < last-backup-ok` plus at least 3 h since
  publish, and that needs the device's zone confirmed (Open Questions).
- **Site.** The daily run is the only enabled timer that runs every day after the pull. A new timer or unit would need
  the maintainer to enable it (the run never enables units), and making the check daily would trip its Mon–Thu
  `missed`/`late` logic (`mode_check` `check-sent --previous`). So the daily run is the site.
- **Gate ("no alarm before setup").** Same predicate as `mode_check`:
  `systemctl is-enabled ai-digest-backup.timer == enabled`. Runbook § 17 step 8 enables the timer last, after the
  device is set up. A missing stamp with the timer enabled alarms, as in the check.
- **Line prefix.** `stamp_line` hard-codes `run: mode=check <label>=…`. Called from the daily run it would print a
  `mode=check` line, which `cmd_runs` would file under the check tail. `stamp_line` must print `mode=$MODE` (check
  output is unchanged because `MODE=check` there).
- **Friday 72 h.** Keep it. D6 of `context/archive/2026-11-12-db-offsite-backup/plan.md` chose the weekly check on
  purpose. With 30 h on Friday, the 05:00 daily and the 09:15 check would both mail on the same morning.
- **Rollback.** The change is wrapper-only and reaches production only by the reinstall of `deploy/` (runbook § 15).
  An old wrapper with a new image is today's behaviour. A new wrapper with an old image is unaffected (the pull check
  needs no image, and the `settings=` grep does not match a pre-S-07 header). No `ad-backup`, pull script or stamp
  change, so no device copy (runbook § 17 rule).
- **PRD.** `prd-v2.md` § Constraints „Baza ma regularną kopię poza serwerem, a odtworzenie z kopii jest sprawdzone”.
  A pull that fails silently weakens that constraint. The PRD names no detection latency.

### 4. OB-189 — orphaned manual request

- **Busy rule.** `requestManualRun` (`src/core/manual/request.ts`): `busy` if any of the newest 10 `listRuns` entries has
  `requestPresent && !hasStateFile`, or `running` and not `runningIsStale`. A request is never aged out.
- **Status side already ages.** `view` (`src/core/manual/status.ts`): no state file and
  `now − idEpoch > NOT_PICKED_UP_MS` (60 000, `src/core/manual/config.ts`) → `not_picked_up`, so the portal can already
  tell an unpicked request by age.
- **UI half.** `actionsDisabled` (`src/app/dashboard/manual-copy.ts`) returns true for `pending`, `not_picked_up` and
  `running`. Fixing only the core predicate would leave the buttons off, so both must change. `isNonTerminal` already
  treats `not_picked_up` as terminal (polling stops). The copy „Serwer nie podjął żądania.” stays. Tests to flip:
  `manual-copy.test.ts` (`actionsDisabled`), `manual.test.ts` (busy), and the E2E test named above, which asserts both
  buttons disabled and `requests()` length 1.
- **Inside the container the path unit is invisible.** The portal mounts the spool only (`AI_DIGEST_MANUAL_DIR=/srv/manual`,
  `PORTAL_FLAGS`). It has no systemd access, so request age is its only signal.
- **Wrapper interaction.** `mode_manual` keeps the *oldest* valid request and deletes the others as duplicates.
  Suppose the portal lets a second request through past an orphan and the unit is later revived (enable or
  `reset-failed`; `DirectoryNotEmpty=` fires at once). The orphan is then picked and refused `stale`, and the owner's
  newer request is deleted with no state, so that tab polls „Czeka na serwer” (follow-up 7 shape). Recommendation:
  `mode_manual` picks the *newest* valid request (the fake pickup `tests/e2e/support/manual-pickup.ts` sorts the same
  way and must follow; runbook § 18 says „wybiera najstarszą”). Rollback: an old wrapper keeps "oldest", which costs one
  extra click and no harm. This is the fix candidate named in S-08 follow-up 5 (`review-fixes.md` item 5, impl review F1).
- **Server-side visibility.** `mode_check` lists daily/friday/backup timers, stamps, portal and stores; nothing about
  `ai-digest-manual.path` (confirmed). `cmd_status` (`deploy/ops/ad-ops-root`) prints `app_tag`, `image`,
  `image_present`, `proxy_file` and `portal_state`; `cmd_runs` loops `systemctl show` over four timers only.
  Proposal: `run: mode=check manual_path=<enabled|disabled|…> active=<word> result=<word>`, with the words validated like
  `unit_state_line`. Alarm `manual-path` when the unit is enabled and not `active`, which covers `trigger-limit-hit`
  (`TriggerLimitBurst=5`/`TriggerLimitIntervalSec=60`, `deploy/systemd/ai-digest-manual.path`; follow-up 6). When the
  unit is not enabled, alarm only if `requests/` holds a valid request older than the pickup bound: the portal invited a
  click nobody serves (follow-up 5 F1). When disabled with an empty spool, or with no `manual/` at all, no alarm
  (pre-setup, runbook § 18 „Instalacja i włączenie” is the maintainer's step). Same keys in `cmd_status` as
  `manual_path=`, `manual_path_active=`, `manual_path_result=`. `prod-verify.sh` reads status keys by name
  (`sed -n 's/^portal_ready=//p'`), so new keys are ignored there.
- **Cadence caveat.** The check is weekly, so an orphan is reported on Friday at the latest. Reusing the same function
  in the daily run is cheap and optional (plan decides; not in change.md scope).
- **Rejected:** `mode_portal` mounting the spool only when the path unit is enabled. It couples enablement to a portal
  restart, and a later disable or trigger-limit stop still leaves the spool mounted.

### 5. OB-176 / OB-178 — error identity

- `StoreFault` + `fault` + `faultWord` (`src/core/chat/guards.ts`). The 7 `faultWord(e, …)` → `portalLog(…, { error: e })`
  call sites: `settings/preview.ts`, `chat/share.ts`, `chat/turn.ts` (2), `items/[id]/chat-props.ts` (2),
  `items/[id]/share-props.ts`. Outside guards, `StoreFault` is consumed only via `faultWord`.
- `describeDbError` callers: `portalLog` (`opts.error`) and `settings/operations.ts` `failed`. A one-level `cause` walk,
  taken only when the top error lacks a valid code, keeps `coded(...)` errors (`MIGRATION_FAILED` with a cause) on their
  own code. `cmd_runs` keeps a ` | <Name CODE>` tail, so the shape stays compatible.
- OB-178: see Summary. It needs its own mechanism (consecutive write-failure counter → refusal + readiness problem, per
  the audit), not an identity edit, so it is out.

## Code References

- `src/core/db/settings.ts` — `readSettingsState`, `handle`, `SettingsState`
- `src/core/settings/effective.ts` — `effectiveSummariseConfig`, `SettingsStore`
- `src/core/run-summarise.ts` — `defaultRunSummariseDeps`, `runSummarise` header
- `src/core/db/open.ts` — `openDatabase` (`busy_timeout = 5000`), `migrate` (`DB_TOO_NEW`), `coded`
- `src/core/settings/operations.ts` — `guardStore`, `failed`; `src/app/settings/settings-props.ts` — `settingsProps`
- `deploy/systemd/ai-digest-run.sh` — `daily_alerts`, `mode_daily`, `stamp_line`, `mode_check`, `unit_state_line`, `mode_manual`, `PULL_STAMP`
- `deploy/ops/ad-backup` — `ack` verb, `note`; `deploy/home/ai-digest-pull.sh` — ack of `target`
- `deploy/ops/ad-ops-root` — `cmd_status`, `cmd_runs`; `scripts/prod-verify.sh` — key reads
- `src/core/manual/request.ts` — `requestManualRun`; `src/core/manual/status.ts` — `listRuns`, `view`, `runningIsStale`; `src/core/manual/config.ts` — `NOT_PICKED_UP_MS`
- `src/app/dashboard/manual-copy.ts` — `actionsDisabled`, `isNonTerminal`, `runLine`
- `tests/e2e/manual-run.spec.ts` — the not-picked-up test; `tests/e2e/support/manual-pickup.ts` — oldest-first pick
- `src/core/chat/guards.ts` — `StoreFault`, `fault`, `faultWord`; `src/core/portal/log.ts` — `describeDbError`, `portalLog`
- `src/core/usage/record.ts` — `bindUsage`
- Test homes: `src/core/run-summarise.test.ts`, `deploy/systemd/ai-digest-run.test.ts` (systemctl stub: `STUB_BACKUP_ENABLED`, `STUB_ENABLED`, `AI_DIGEST_RUN_PULL_STAMP`), `deploy/ops/ad-ops.test.ts`, `src/core/manual/manual.test.ts`, `src/app/dashboard/manual-copy.test.ts`

## Architecture Insights

- One alarm path: exit ≥ 2 on a daily run, or exit ≥ 1 on the check, triggers `OnFailure=` → `ai-digest-alert@` →
  `notify-failure` mail. New alarms are reason tokens on it, never a new mail kind (D6 precedent).
- Fixed-word lines, validated with regexes, keep free text out of the journal (`unit_state_line`, `cmd_runs` filters).
  The new `manual_path=` words follow the same pattern.
- Shared fixtures pin grammars across the shell/TS boundary (`deploy/readiness-fixtures.ts`, `deploy/manual-fixtures.ts`).
  Candidate: the `manual_path=` word set (enabled/active/result → alarm or not), shared by the wrapper test and the
  `ad-ops` test. The daily reasons `settings-store` and `pull-stamp` can stay literal in `ai-digest-run.test.ts` like
  the existing reasons.
- `deploy/` changes ship only with the reinstall the orchestrator runs after a verified deploy. The image ships the
  engine and portal items alone.

## Historical Context (from prior changes)

- `context/archive/2026-11-12-db-offsite-backup/plan.md` D6 — staleness through the weekly check (backup 48 h, pull
  72 h), no new mail kind and no status keys. Reversal named there: "the maintainer wanting faster detection of a
  silent stop". The 2026-11-18 incident and this change are that trigger (supported).
- `context/archive/2026-11-14-manual-run-with-log/follow-ups/review-fixes.md` items 5–6 — orphaned request dead end,
  and trigger-limit stop with no `OnFailure=` and nothing in the check. Both claims hold at `af741e1`. Item 5's fix
  candidates (non-blocking `not_picked_up` + newest-first pick) are the ones recommended here.
- `deploy/README.md` § 17 (`usage.db` paragraph) says the Friday check starts alarming "po 48 godzinach" for a
  rejected snapshot. The code uses 72 h (`mode_check` `pull_ok 72`; § 17 step-8 text says 72 h). The paragraph is stale
  (contradicted) and should be fixed in the docs phase.

## Related Research

- `context/archive/2026-11-12-db-offsite-backup/research.md` — the pull/ack design.
- Audit `context/audits/observability/2026-11-18_1759-settings-usage-manual-run-landing.md` (branch
  `docs/observability-audit-2026-11-17-landing-obs-s07-s08`, PR #97) — OB-165, OB-166, OB-176, OB-178, OB-189.

## Proposed phase shape (coarse; for `/10x-plan`)

1. **Error identity** — `describeDbError` one `cause` level (OB-176); `readSettingsState` carries `code` (OB-166 core).
   Driver `tdd`. No UI or route change (portal log tails only). Full e2e: no.
2. **Settings fallback (engine)** — BUSY retry in `effectiveSummariseConfig` on an `SQLITE_BUSY*` code; header words
   unchanged; optional `settings_db=<word> | <Name CODE>` pass-through at `settingsProps` / `guardStore`. Driver `tdd`.
   It touches the `/settings` props log line only, no rendered change. Full e2e: no.
3. **Daily wrapper alarms** — `settings-store` grep before the rc-1 return; `pull-stamp` at 30 h gated on the backup
   timer; `stamp_line` prints `mode=$MODE`; the advisory reason set still writes `last-daily-ok`. Driver `tdd`
   (`ai-digest-run.test.ts` dry runs). No UI.
4. **Manual way out (portal + wrapper pick)** — `requestManualRun` busy ignores an orphan past `NOT_PICKED_UP_MS`;
   `actionsDisabled` stops disabling on `not_picked_up`; `mode_manual` + fake pickup pick the newest. Driver `tdd`
   (core, copy, wrapper), then `e2e` for flipping the not-picked-up test. **Touches rendered UI** (dashboard
   „Ręczny przebieg” buttons) and the `/` route. Full e2e: yes.
5. **Manual path unit visibility** — `manual_path=` line and the `manual-path` alarm in `mode_check`; the same keys in
   `ad-ops-root` `cmd_status`; a shared fixture for the word set. Driver `tdd` (wrapper and ad-ops tests,
   `install-ops.test.sh`, shellcheck). No UI.
6. **Docs** — runbook §§ 15, 17 (daily pull alarm, stale 48 h sentence), 18 (newest pick, `manual_path=`), AGENTS.md
   command/status lines, wrapper header comment. Driver `impl`. Can fold into phases 3–5 if the plan prefers 5 phases.

Migration: none (confirmed: no stored state is needed; the pull check reuses the existing stamp).

## Open Questions

- The home device's time zone is not in the repo (`ai-digest-pull.timer` has no zone). 30 h is chosen to be correct
  either way. A first-miss alarm needs it confirmed (owner or `ssh pi timedatectl`, outside this step).
- Whether `manual_path=` also runs in the daily run (faster than Friday). It is cheap, outside change.md's scope, and
  the plan decides.
- Advisory reasons keeping the daily stamp is a semantic change. The plan records it as a decision with a reversal
  condition.
