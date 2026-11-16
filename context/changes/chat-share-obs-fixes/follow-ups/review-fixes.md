# Follow-ups — chat-share-obs-fixes

Each entry carries a `Trigger:` line; later slices grep for them.

## Escalation for a revoked token (OB-116)

The UI names the state (G2) and the journal carries `cause`, but nothing raises an alarm: no readiness word, no Friday mail.

Trigger: the first `chat_turn=error reason=auth` in `ssh ad-ops runs`, or any slice that edits `readiness.ts` `chatLine` again.

## Friday read of the container's cgroup `oom_kill` (OB-113, deploy half)

Only the adapter's `cause` word exists; the live-container probe was deferred.

Trigger: the first `killed` cause word in `ssh ad-ops runs`, or an edit of `deploy/systemd/ai-digest-run.sh` `portal_ready`.

## The rejected-recipient list survives a refresh (OB-135 UI)

After a refresh the page says only „Serwer odrzucił część adresów.”; the addresses are not stored. Storing them needs `share-migrations/0002` and the backup follow-up (`runBackup` fails the whole snapshot on a newer optional database).

Trigger: `share-migrations/0002`, or an owner request to see the refused addresses after a reload.

## Deferred MEDIUM/LOW audit findings

OB-118 to OB-124, OB-129 to OB-134, OB-139 to OB-142, OB-144 to OB-146 (the table in `change.md` § Deferred).

Trigger: the periodic review of all audits (one fix slice), or the first slice that edits the file named in the table row.

## Archived follow-up „Revisit the usage API for the chat budget” no longer describes the code

`context/archive/2026-11-15-item-chat/follow-ups/review-fixes.md` says the chat stops at any `rate_limit_event` status other than `allowed`. Since Phase 1 of this change the adapter stops only on `rejected` and remembers `allowed_warning` (owner decision 2026-11-16). The archive is not edited; the premise of that follow-up is stale and only the „stable usage API” half remains open.

Trigger: a stable SDK usage API, or the next slice that edits `src/core/chat/agent.ts` `rate_limit_event`.
