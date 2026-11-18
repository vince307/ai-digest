# silent-fallback-alarms — Plan Brief

> Full plan: `context/changes/silent-fallback-alarms/plan.md`
> Research: `context/changes/silent-fallback-alarms/research.md`

## What & Why

Four failures currently happen without any alarm. A faulty `settings.db` makes the nightly summarise use the image
prompt and model (OB-165). A dead `ai-digest-manual.path` blocks the portal's manual run forever (OB-189). Pool-gate
store faults log only `| Error` (OB-176). A failed home-device pull is seen only after 72 h on a Friday. The owner put
this fix slice ahead of S-09 on 2026-11-18.

## Starting Point

`summarise` prints `settings=<word>`, but `daily_alerts` skips every grep on exit 0. `requestManualRun` blocks on any
unpicked request with no age limit, and `actionsDisabled` blocks on `not_picked_up`. `describeDbError` never reads
`cause`. The pull stamp is checked only by the weekly check, and only at 72 h.

## Desired End State

A fallback night or a pull stamp older than 30 h mails the owner at 05:00 (`settings-store`, `pull-stamp`), and the
daily stamp is still written. A BUSY settings read is retried first. Portal fault lines name `SqliteError SQLITE_*`.
After 60 s, an unserved manual request stops blocking, and the wrapper serves the newest request. The check and
`ssh ad-ops status` report the path unit and any orphan, and alarm `manual-path`.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| BUSY retry site | `effectiveSummariseConfig`, 2 extra reads, no sleep | `readSettingsState` serves synchronous portal requests | Research |
| OB-166 | fold in: `fault` carried in the state, two `/settings` log tails | needed anyway to tell BUSY apart | Plan |
| New daily reasons and the stamp | advisory: mail, but `last-daily-ok` still written | the stamp means "engine steps ran"; avoids a misleading Friday line | Plan (research rec.) |
| Pull alarm | daily run, 30 h, gated on the backup timer; Friday 72 h kept | correct for any device time zone; no new unit | Research |
| Orphan rule | not busy after `NOT_PICKED_UP_MS` (60 s), in core and buttons | both halves needed for a way out | Research |
| Wrapper pick | newest valid request (and the fake pickup) | a revived unit serves the owner's latest click | Research |
| Path visibility | check line + 4 status keys incl. `manual_path_orphan`; not daily | the portal already shows the orphan; the check is the backstop | Plan |
| Backup status keys | `backup_timer=`, `backup_ok_age=`, `pull_ok_age=` in `ssh ad-ops status` (P4) | open db-offsite-backup follow-up 4 triggers on this `cmd_status` change | Plan review F3 |
| OB-178 | out | needs a policy mechanism, not an identity edit | Research |

## Scope

**In scope:** OB-165 (retry + daily alarm), OB-166 (fault carry), OB-176 (`cause` walk), OB-189 (busy rule, buttons,
newest pick, path visibility), daily pull alarm, runbook §§ 15/17/18 and AGENTS.md, including the stale § 17 „48 h”.

**Out of scope:** OB-178 and the audit's other findings; summarise header words; pull script, `ad-backup` and stamp
format; a daily `manual_path=` line; enabling any unit; migrations; UI copy.

## Architecture / Approach

Engine/portal fixes ship in the image (Phases 1, 3). Wrapper and `ad-ops-root` changes (Phases 2–4) ship with the
`[human]` reinstall of `deploy/`. Old and new readers tolerate each other's lines in both directions. Shared constants
and fixture rows live in `deploy/manual-fixtures.ts`, which binds the wrapper, `ad-ops-root` and the portal.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Error identity + settings read (tdd) | `cause` walk, `fault` carry, BUSY retry, `/settings` tails | a coded top error losing its own code |
| 2. Daily alarms (tdd) | `settings-store`, `pull-stamp`, advisory stamp, `stamp_line` mode | grep placed after the rc-1 early return |
| 3. Manual way out (tdd, full e2e) | non-blocking orphan, enabled buttons, newest pick | old wrapper + new image drops one request |
| 4. Path visibility + seam sweep (tdd) | `manual_path=` check line, 4 + 3 backup status keys, docs sweep | pre-setup false alarm |
| 5. E2E way out (e2e) | browser journey: orphan → click → newest served | fake pickup diverging from the wrapper |

**Prerequisites:** branch `feat/silent-fallback-alarms` at `4eebd99` + docs; Docker for shellcheck and the installer test.
**Estimated effort:** 5 phase sessions plus review and ship; reinstall of `deploy/` after the deploy.

## Open Risks & Assumptions

- The device time zone is unknown: 30 h tolerates one missed pull, and the second miss mails.
- Production keeps the old wrapper until the reinstall.
- An unfixed pull failure mails every morning (by design).

## Success Criteria (Summary)

- A `settings=unreadable` night and a stale pull each produce exactly one daily alarm mail, with the reason named.
- The owner can always start a manual run again 60 s after an unserved request.
- `ssh ad-ops status` shows whether the manual path unit is alive.
