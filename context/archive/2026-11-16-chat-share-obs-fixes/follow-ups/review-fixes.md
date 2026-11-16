# Follow-ups — chat-share-obs-fixes

Each entry carries a `Trigger:` line; later slices grep for them.

## Escalation for a revoked token (OB-116)

The UI names the state (G2) and the journal carries `cause`, but nothing raises an alarm: no readiness word, no Friday mail.

Trigger: the first `chat_turn=error reason=auth` in `ssh ad-ops runs`, or any slice that edits `readiness.ts` `chatLine` again.

## Friday read of the container's cgroup `oom_kill` (OB-113, deploy half)

Only the adapter's `cause` word exists; the live-container probe was deferred.

Trigger: the first `cause=exited_137` or `cause=signal_SIGKILL` word in `ssh ad-ops runs` (the adapter's words; `killed` never appears), or an edit of `deploy/systemd/ai-digest-run.sh` `portal_ready`.

## The rejected-recipient list survives a refresh (OB-135 UI)

After a refresh the page says only „Serwer odrzucił część adresów.”; the addresses are not stored. Storing them needs `share-migrations/0002` and the backup follow-up (`runBackup` fails the whole snapshot on a newer optional database).

Trigger: `share-migrations/0002`, or an owner request to see the refused addresses after a reload.

## Deferred MEDIUM/LOW audit findings

OB-118 to OB-124, OB-129 to OB-134, OB-139 to OB-142, OB-144 to OB-146 (the table in `change.md` § Deferred).

Trigger: the periodic review of all audits (one fix slice), or the first slice that edits the file named in the table row.

## Archived follow-up „Revisit the usage API for the chat budget” no longer describes the code

`context/archive/2026-11-15-item-chat/follow-ups/review-fixes.md` says the chat stops at any `rate_limit_event` status other than `allowed`. Since Phase 1 of this change the adapter stops only on `rejected` and remembers `allowed_warning` (owner decision 2026-11-16). The archive is not edited; the premise of that follow-up is stale and only the „stable usage API” half remains open.

Trigger: a stable SDK usage API, or the next slice that edits `src/core/chat/agent.ts` `rate_limit_event`.

## Impl-review warnings and observations left open (2026-11-16)

- **E2E flake in `tests/e2e/team-summary-share.spec.ts`** „the copy buttons put the Markdown and the Slack text on the clipboard”: failed once in three full-suite runs of the impl review (`expect(slack).not.toContain("## ")`); the stored draft was the manual edit followed by a whole generated note (`Share it.## Context …`), so a generation stream landed in the edited body of case 2. The start/delta path (`share-composer.tsx` auto-start under `startedRef`, `use-share-stream.ts`, `db/share.ts` `updateGenerating`) is untouched by this change; cause not found. Trigger: the next red of that case in `ci-local` or a phase gate, or any slice editing `share-composer.tsx` auto-start or `use-share-stream.ts`.
- **`turn.ts`/`share.ts` duplicate the execute/log shape** (`words` out-param, `logTurn`/`logShare`, `refuse`, the three catch-and-log store blocks, the limit case). Trigger: the next slice that edits either `execute`.
- **`share/actions.ts` `context()` labels a `readItem` (engine DB) failure `share_db=error`**, and `saveShareDraft` logs `share_db=error` with dedup while the action logs with `dedup: false` (0–2 lines per error). Trigger: the first `share_db=error` in `ssh ad-ops runs`, or the next edit of `share/actions.ts`.
- **`operations.ts` `sendShare` partial needs both `accepted` and `rejected` as string lists**; a resolve with only `rejected` reads as a full send. nodemailer 10.5.0 always gives both. Trigger: a nodemailer major upgrade.
- **Refused-request lines (`reason=bad_request`) use `dedup: false`**: a looping signed-in client can fill the journal. Trigger: more than a few `reason=bad_request` lines a day in `ssh ad-ops runs`.
- **Chat `pausedText("disabled")` always shows the `no_token` sentence** (the `paused` frame carries no disabled reason; the page props do). Trigger: owner row 5.7 or the visual gate showing `api_key`/`no_binary` mid-session.
