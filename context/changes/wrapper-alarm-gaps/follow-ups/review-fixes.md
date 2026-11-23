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

## Closed here

- Archived `2026-11-23-engine-store-faults` follow-up „OB-221 escalation half”: closed by `settings-store-since` and the
  `settings-store-repeat` check reason (72 h).
- Archived `2026-11-23-engine-store-faults` follow-up „`alert=no reasons=recipients-store`”: every Friday reason now raises
  the exit, so the fallback send mails; the runbook sentence is gone.
