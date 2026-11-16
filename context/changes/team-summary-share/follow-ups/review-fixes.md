# Follow-ups — team-summary-share

Items left open by S-05 (the slice's own phases closed F5–F8 of the item-chat follow-ups). Each carries the condition
that makes it due.

## `runBackup` fails the whole snapshot on a newer optional database

A `chat.db` or `share.db` at a `user_version` newer than the code (a later track run forward, then rolled back) makes
`runBackup` fail the whole snapshot, including `ai-digest.db`. `chat`/`share` pages already degrade (plan-review F5), the
backup does not: an optional store should be skipped with a `meta` word, not fail the snapshot.

Trigger: first `chat-migrations/0002` or `share-migrations/0002`

## Chat answers rendered as Markdown with explicit code copy

Chat answers are plain text; the share preview and mail render escaped Markdown (markdown-it) but the chat pane does not.
Applying the same renderer to answers needs code-copy buttons and a sanitising decision.

Trigger: S-04 row 5.7 or a chat UI slice

## FR-009: archive, resend and forward of sent summaries

`/shares` and `/items/[id]/shares` (SCREENS.md) are not built; `sent` rows are kept in `share.db` with recipients, subject,
Markdown, HTML and message id, so the archive needs only a UI and a resend/forward operation.

Trigger: an FR-009 slice

## Share page: no recent-recipients management and no per-address chips

The recipients field is one text line with „Ostatnio:” buttons that append an address; there is no per-address chip
with a remove button and no way to forget a recent address.

Trigger: owner row 5.7 asks for it or S-09 (settings, default recipients)
