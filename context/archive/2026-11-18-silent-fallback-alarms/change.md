---
change_id: silent-fallback-alarms
title: Alarmy dla cichych awarii — settings.db, ręczny przebieg, bramka puli, pull kopii
status: archived
created: 2026-11-18
updated: 2026-11-18
archived_at: 2026-11-18T19:13:29Z
---

## Notes

NON-ROADMAP change `fix:silent-fallback-alarms` (run `2026-11-18-silent-fallbacks-s09`, first of two slices; S-09
`digest-recipients-test-mail` follows), branch `feat/silent-fallback-alarms`, cut from `main` at `4eebd99`. No roadmap
item, so no roadmap status edit.

### Source (verbatim, as handed to the run)

Owner decision 2026-11-18 (Step 6 session of run 2026-11-17-landing-obs-s07-s08: „Slice poprawek przed S-09”); audit
2026-11-18 PR #97: OB-165 CRITICAL (src/core/settings/effective.ts effectiveSummariseConfig + src/core/db/settings.ts
readSettingsState: a faulty settings.db silently falls back to the image prompt/model; deploy/systemd/ai-digest-run.sh
daily_alerts never reads the summarise `settings=` header), OB-189 HIGH (src/core/manual/request.ts requestManualRun:
with ai-digest-manual.path disabled or stopped by its trigger limit the first request blocks the section as busy
forever, no alarm; = S-08 follow-ups 5–6), OB-176 HIGH (src/core/chat/guards.ts StoreFault + src/core/portal/log.ts
describeDbError: pool-gate failures log only `usage_db=error | Error`, code lost); plus a new item: a failed
home-device pull raises no alarm (2026-11-18 04:15 the Pi pull failed on DNS, nothing alerted; the server-side
ad-backup sees `list`/`get`/`ack` lines and the newest snapshot staying un-acked — decide in research whether the
Friday/daily check alarms on an un-acked snapshot older than ~30 h). Optionally fold in OB-178 (pool gate fails open
when only usage.db writes fail) if research finds it the same fix; other audit findings stay in the audit for the
periodic batch.

Audit report: `context/audits/observability/2026-11-18_1759-settings-usage-manual-run-landing.md` on branch
`docs/observability-audit-2026-11-17-landing-obs-s07-s08` (PR #97, not merged into this branch; read with `git show`).
S-08 follow-ups: `context/archive/2026-11-14-manual-run-with-log/follow-ups/review-fixes.md` items 5 and 6.

### Scope — four items (plus one optional)

1. **OB-165 settings store fallback (CRITICAL).** A `settings.db` that is `too_new` or `unreadable` (including a
   transient `SQLITE_BUSY`) makes `summarise` run every night on the image prompt and model; only the header word
   `settings=` shows it, and nothing reads it. Target: an alert reason in `daily_alerts` (audit suggests
   `settings-store`) when `settings=` is not `ok|absent`, the same word visible to the Friday check / `ssh ad-ops runs`,
   and BUSY retried rather than degraded (research: retry in `readSettingsState` or in the caller).
2. **OB-189 manual path unit dead (HIGH; S-08 follow-ups 5–6).** With `ai-digest-manual.path` disabled, or stopped in
   `trigger-limit-hit` (`TriggerLimitBurst=5`), the first request is orphaned and every later click answers `busy`
   forever. Target: the `busy` rule in `requestManualRun` ignores a request older than `NOT_PICKED_UP_MS` (so the owner
   has a way out), and the path unit's state (`manual_path=<enabled|disabled> active=`) is reported by `ssh ad-ops
   status` and the check line, an alarm when the spool exists but the unit is not active.
3. **OB-176 pool-gate error identity (HIGH).** `StoreFault` keeps the store error only in `cause`; `describeDbError`
   reads only `name`/`code`, so every pool-gate failure logs `usage_db=error | Error` / `settings_db=error | Error`.
   Target: one level of `cause` in `describeDbError` (or `StoreFault` copying `name`/`code`); the audit pairs it with
   OB-166 (`readSettingsState` keeping the code) — research decides whether OB-166 is the same edit as item 1.
4. **Home-device pull failure unalarmed (new).** 2026-11-18 04:15 the Pi pull failed on DNS; nothing alerted. Repo now:
   the Pi pull (`deploy/home/ai-digest-pull.sh`, timer 04:15 `Persistent=true`) acks only the server's newest snapshot
   once held; the server's `ad-backup ack` writes `/var/lib/ad-backup/last-pull`; `mode_check` reads it with
   `stamp_line "$PULL_STAMP" pull_ok 72 ad-backup` — but only when `ai-digest-backup.timer` is enabled, and the check
   timer fires **once a week** (`ai-digest-check.timer`, Fri 09:15). So a failed pull is seen at best on Friday and only
   after 72 h. Research decides: (a) the daily wrapper (05:00, after the 04:15 pull) checks pull freshness at ~30 h as
   an alert reason, (b) the threshold is expressed as "newest published snapshot un-acked for more than ~30 h" vs. the
   stamp age, (c) whether the 72 h Friday threshold drops to match. The Pi itself has no mail path; the alarm must be
   server-side.
5. **Optional — OB-178 pool gate fail-open on write-only failure.** `bindUsage` (`src/core/usage/record.ts`) swallows
   every `recordCall` fault after one log line while reads keep working, so the pool sum stops growing and the gate
   lets everything through; readiness says `usage_db=ok`. Fold in only if research finds it shares the fix with item 3
   (same error-identity path); otherwise it stays in the audit for the periodic batch.

Out of scope: every other finding of the 2026-11-18 audit (OB-166 unless folded into item 1/3, OB-167, OB-177, OB-179,
OB-190 and later) stays in the audit for the periodic batch (memory: audit findings batched).

### Claims checked against the repo now (`feat/silent-fallback-alarms` at `4eebd99`, 2026-11-18)

| Claim | Repo now | Correction |
|---|---|---|
| A faulty `settings.db` silently falls back | `effectiveSummariseConfig` uses stored prompts/model only when `readSettingsState` is `ok`; `readSettingsState` maps `DB_TOO_NEW` to `too_new` and any other throw to `unreadable` (code dropped) | holds |
| `daily_alerts` never reads `settings=` | `daily_alerts` greps only `channels ok`, `^blogs: 0/`, `^stopped: `, `(record|count)=failed`; `run-summarise.ts` header ends `settings=${deps.settings.store}` | holds; note `summarise` exits 0 on a fallback night, and `daily_alerts` returns early unless `rc == 1` — the new grep must run on rc 0 too |
| Manual first request blocks forever | `requestManualRun`: `busy` when any run has `requestPresent && !hasStateFile`, no age bound; `NOT_PICKED_UP_MS = 60_000` exists in `src/core/manual/config.ts` but only the status side uses it | holds |
| Path unit state unseen | `mode_check` lists daily/friday/backup timers, stamps, portal, stores; nothing about `ai-digest-manual.path` | holds |
| Pool-gate code lost | `StoreFault` `super(msg, { cause })`, no `name`/`code`; `describeDbError` reads `e.name`, `e.code` only | holds |
| Pull failure unalarmed | pull stamp checked at 72 h, weekly check only, gated on the backup timer being enabled | holds (narrower than "no check at all": a 72 h stale stamp alarms on Friday) |

### Migration

**None expected.** No engine schema change (profile § 4: `src/core/db/migrations` untouched), and no `settings.db`,
`usage.db`, `portal.db`, `runs.db`, `chat.db`, `share.db` track change. The changes are reader behaviour, log words and
wrapper/ops checks. Rollback to `4eebd99` is safe: the previous image ignores the new words.

### `deploy/` changes and reinstall

Items 1, 2 (status/check side) and 4 change `deploy/systemd/ai-digest-run.sh` and likely `deploy/ops/ad-ops-root`
(`cmd_status`). These reach production **only via the reinstall of `deploy/`** (runbook § 15), which the orchestrator
runs itself after a verified deploy. The image deploy alone ships items 2 (portal `busy` rule), 3 and the engine side of
item 1. The tests: `deploy/systemd/*.test.ts` dry-run fixtures, `install-ops.test.sh`, shellcheck (CI `ops-check`). If
the home-device pull script changes, it must be copied to the Pi in the same sitting (runbook § 17).

### Security and privacy

Only fixed words and counts in new journal/alert lines: no prompt text, no paths beyond the existing fixed ones, no host
names, IPs or e-mail addresses in the repo (§ 17 placeholders only). The `cause` walk in `describeDbError` keeps the
existing `NAME`/`CODE` patterns, so no free text enters a portal line.

### Suggested phase cut (coarse, for `/10x-plan`; research may move rows)

1. Error identity: `describeDbError` one `cause` level (+ `readSettingsState` code, if OB-166 folds in) — `tdd`.
2. Settings fallback: BUSY retry, `daily_alerts` reason on `settings=too_new|unreadable` — `tdd` (engine) + wrapper
   dry-run test.
3. Manual: `busy` ignores an orphaned request past `NOT_PICKED_UP_MS`; path-unit state in `status` and check — `tdd` +
   wrapper test; an E2E row only if the dashboard copy changes.
4. Pull freshness alarm in the daily/check path — wrapper dry-run test.

## Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Next step after `/10x-new` | `/10x-research silent-fallback-alarms` | `/10x-plan` (skill default), `/10x-frame` | Step prompt fixes research next; four items across engine, portal and wrapper need grounding (pull threshold, BUSY retry site, OB-178 fold-in are open) | none: fixed by the run |
| 2 | Title in Polish | Polish title naming the four items | English title | Recent archived change titles are Polish (`portal-landing-page`) | a project rule asking English titles |
| 3 | Migration | none expected | — | All four items are reader behaviour, log words and ops checks | research finding a stored state is needed (e.g. a persisted pull-ack age) |
| 4 | OB-178 | left optional, decided in research | folding it in now | Step prompt: fold in only if the same fix; `bindUsage` swallowing writes is a gate-policy change, not an error-identity one, on first reading | research showing the item-3 edit also closes it |
| 5 | Archive with warnings (ship step) | Continue archiving, no SHA repoint | hold the archive; repoint | 6 open rows: 3.6 `[visual]` waived by the orchestrator (only UI change is button enablement, proven by the phase-5 E2E break); 2.7, 4.10–4.12 `[human]` and 4.9 `[reviewer] (CI at ship)` are the post-merge checklist. 4 ticked rows without SHA are review/doc rows. Progress SHAs are on the branch, not yet on `main` (no merged PR), so there is no verified integration commit to repoint to | a red CI at ship, or a squash merge making the branch SHAs unreachable from `main` |
