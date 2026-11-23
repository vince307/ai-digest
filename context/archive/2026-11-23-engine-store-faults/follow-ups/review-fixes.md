# Follow-ups — engine-store-faults

Each entry has a `Trigger:` line; later slices grep for it.

## Open

- OB-221 escalation half: a Friday-check alarm on a repeated `settings-store` (needs a new wrapper stamp; `pull-stamp` already escalates at 72 h in `mode_check`).
  Trigger: next change touching `deploy/systemd/ai-digest-run.sh` `mode_daily` or `mode_check` stamps.
- `src/core/run-settings.ts` `show` prints no fault tail.
  Trigger: next change touching `run-settings.ts`.
- A BUSY `guardStore` fault is not mapped to `settings_save=busy`.
  Trigger: next change touching `src/core/settings/operations.ts` `guardStore`.
- `alert=no reasons=recipients-store` (fallback send succeeded) mails nothing; only `ssh ad-ops runs` and runs.db show it.
  Trigger: a decision to escalate Friday advisory reasons (same family as the OB-221 escalation).

## Closed here

- ob158 #4 (backup keys in `cmd_status`): already met.
- portal-backup-watch 1 (check intro): already met.
- F4 (follow-up 7 of `2026-11-23-portal-client-errors`: anon `client_error` lines crowding the `cmd_runs` portal tail): done in Phase 3 (split tail; the empty-journal blank line fixed in the implementation review).
- F5 (`TEST_MAIL_CODES` words): not fired, no new result word.
