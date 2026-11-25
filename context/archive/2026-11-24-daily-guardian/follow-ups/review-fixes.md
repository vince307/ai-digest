# Follow-ups — daily-guardian

Status of the follow-ups whose `Trigger:` this change fired (table in `change.md`), and what it carries forward.

## Closed or met here

- **`2026-11-23-wrapper-alarm-gaps` F4** (`write_stamp`/`mv -f` onto a symlinked directory): closed in Phase 1, portable
  form. A symlink at the target is removed (never followed), a real directory at the target is a failed write
  (`stamp=failed`, `stamp-failed`), then plain `mv -f`; applies to `write_stamp`, `last-daily-ok`, `last-backup-ok` and
  `record_run`'s `last-record-failed`. Not `mv -fT`: BSD `mv` has no `-T` and the harness runs the real `mv` on macOS.
- **`2026-11-13-portal-login-readiness` OB-50** (`cmd_runs` window loses the Friday check; timer lines not under
  `^run: mode=`): closed by OB-250. Timer lines are `run: mode=<m> timer=` (Phase 1); `cmd_runs` tails daily 40 /
  check 48 (Phase 5).
- **`2026-11-15-portal-audit-fixes` F4** (`docker:` head in `cmd_runs`): met. `cmd_runs` keeps only
  `docker: Error response from daemon` or prints `docker: other`; `cmd_runs` was edited (tails) without touching it.
- **`2026-11-15-portal-audit-fixes` F3** (record container name per mode): closed in Phase 1 (record container per mode).
- **`2026-11-24-landing-gates` F10** (`portal_landing` runs while readiness is `unknown`): closed in Phase 3.
  `ad-ops-root` `portal_state` and the wrapper's `portal_line` read the landing only when readiness is `yes|no`.
- **Backup keys in `cmd_status`** (`db-offsite-backup` #4, `portal-login-readiness`, `portal-readiness-classify`,
  `audit-fixes-ob158`): met earlier (`backup_timer=`, `backup_ok_age=`, `pull_ok_age=`); this change adds the
  daily-guardian keys after them.
- **`2026-11-13-portal-backup-watch` #1** (check intro digest-oriented): met earlier; Phase 4 adds „Powody: <lista>.”
  from the check's reasons line.
- **`2026-11-23-engine-store-faults` OB-221 escalation**: met. `settings-store-since` and the check reason
  `settings-store-repeat` (72 h) already exist.
- **`2026-11-13-portal-proc-lookup` #1** (`ai-digest-run.test.ts` fixture cleanup): met in substance (`afterAll` removes
  only `made[]`).

## Carried to `fix:portal-error-counting`

## OB-258 counting half: `db error` lines and the caller class

The daily `portal_errors_line` does not count the four `db error` heads, and a client error's caller class is still
`owner|anon` from the cookie only. This change moved only the readiness half (a broken `portal.db` is now caught by the
daily check's readiness `db=` within a day).
Trigger: the next edit of `portal_errors_line` or `acceptClientError`, or the `fix:portal-error-counting` slice opening.

## `2026-11-23-portal-error-alarms` F4/F5: `client_error=refused` never counted; `caller=unknown`

`portal_errors_line` was edited here only on its `unknown` path (the streak stamp); the counters are unchanged.
Trigger: as above (`fix:portal-error-counting`).

## `2026-11-16-chat-share-obs-fixes` OOM read (OB-113 deploy half)

`portal_ready` now runs every morning (the check is daily), but the OOM read stays out of scope (theme B, OB-259).
Trigger: the first `portal: stopped … oom=true` or `cause=exited_137` in `ssh ad-ops runs`, or `fix:portal-error-counting`.

## Not fired

- `2026-11-23-engine-store-faults` „`alert=no reasons=recipients-store` mails nothing”: no Friday reason class changed.
- `2026-11-13-portal-login-readiness` OB-46 / `2026-11-23-portal-error-alarms` re-deferred OB-46: no hang seen.
- `2026-11-11-audit-fixes-batch` #30 (`step`) and #36 (`HARDEN` flags): neither edited.

## New here

## OB-248: both same-server watchers dead at once

The daily run watches the check and Friday timers (`guardian-timer`) and the check watches the daily timer; when both
the daily and the check timer die together, nothing on the server reports it.
Trigger: the off-server check (Pi or another host reading `ssh ad-ops status` `daily_timer=`/`check_timer=` and
`daily_ok_age=`) being planned, or one silent week seen.

## Impl-review F4: an empty `is-active` answer still gives a timer verdict

`deploy/systemd/ai-digest-run.sh` `timer_line` treats only an empty `is-enabled` answer as „no verdict”
(`systemctl-unknown`). An empty `is-active` answer prints `active=unknown` and returns 1, which raises `guardian-timer`
in the daily run and `daily-timer`/`friday-timer`/`backup-timer` in the check. A dead bus usually empties `is-enabled` too,
so `systemctl-unknown` fires as well and the timer reason is extra noise. The symmetric fix: an empty `ac` sets
`SYSTEMCTL_UNKNOWN` and returns 0, with harness rows in both modes.
Trigger: the next edit of `timer_line`, or a `timer=… enabled=enabled active=unknown` line seen in `ssh ad-ops runs`.
