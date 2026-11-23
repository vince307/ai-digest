# Follow-ups — wrapper-alarm-gaps

## OB-230 (audit 2026-11-18): mask stored recipients in the failure mail

Deferred. No clean read-only route for the alert container: a read-write engine-root mount is not allowed, a `:ro` mount
cannot open the WAL database through `openDatabase`, SQLite `immutable=1` ignores `-wal` pages (a just-saved list would be
missed), and the wrapper never knows an address. No address reaches any line today, so the gap is a LOW second line of
defence.
Trigger: a read-only engine mount given to the alert container for another reason, or any engine line that can carry
recipient text.

## Retry count on `send: recipients=`

Not done: `recipients.ts` `BUSY_RETRIES` retries are invisible on the `send: recipients=` line (research open question 2;
the audit did not name it). The `summarise` header already carries ` settings_retry=<n>`.
Trigger: a `send: recipients=env … store=busy` fallback seen in `ssh ad-ops runs`, or the next change touching `run-send.ts`.

## Impl-review F4: `write_stamp` and `mv -f` onto a symlinked directory

`deploy/systemd/ai-digest-run.sh` `write_stamp` (and the older `last-daily-ok`/`last-backup-ok` writers) end with
`mv -f "$tmp" "$target"`; if `$target` were a symlink to a directory, GNU `mv` would move the stamp INTO that directory
instead of replacing the link. `$APP_DIR` is root-owned, so only root can plant such a link; `mv -fT` would close it for
every stamp at once.
Trigger: the next change touching a stamp writer in `ai-digest-run.sh`, or any stamp moved under a directory writable by
a non-root account.

## Impl-review F5: CLI `test-mail` loses the store fault code when the fallback send then fails

`src/core/run-test-mail.ts` `runTestMail` prints one tail: on a transport failure after a store fallback the line keeps
`store=<word>` but the tail names the transport fault, not the store's ` | Name CODE`.
Trigger: a `test-mail: failed … store=` line seen while diagnosing a store fault, or the next change touching
`runTestMail`.

## Closed here

- Archived `2026-11-23-engine-store-faults` follow-up „OB-221 escalation half”: closed by `settings-store-since` and the
  `settings-store-repeat` check reason (72 h).
- Archived `2026-11-23-engine-store-faults` follow-up „`alert=no reasons=recipients-store`”: every Friday reason now raises
  the exit, so the fallback send mails; the runbook sentence is gone.
