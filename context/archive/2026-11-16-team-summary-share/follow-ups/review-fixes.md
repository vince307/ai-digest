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

Re-deferred by digest-recipients-test-mail: the digest list is a different audience (plan „What We're NOT Doing”).

## Impl-review leftovers: store errors outside the typed results

- `src/app/items/[id]/share/actions.ts` `context()` (used by `previewAction`) calls `readShare`/`readItem` outside a try: a
  broken `share.db` becomes an uncaught Server Action error, not a typed result with a `share_db=` line.
- `src/core/chat/share.ts` limit case writes `generation_failed` (`fail("limit")`) before `setPause`: when that
  `share.db` write throws, no pause is written and the next request calls the model again.
- `src/app/items/[id]/share-props.ts`: a `share.db` error raised inside `chatAvailability` (`countGenerationsSince`) is
  logged as `chat_db=error` (the Phase 5 decision; a distinct word needs the guard split).

Trigger: the first `share_db=error` or `chat_db=error` line in `ssh ad-ops runs`, or the next slice touching `src/core/chat/share.ts`

## Impl-review leftovers: duplication and small bounds

- `src/core/chat/turn.ts` and `src/core/chat/share.ts` repeat the refusal/log helpers, the timer + run-active poll + abort
  wiring, the delta persist loop and the deadline expiry block (~40 lines): a shared runner.
- `readBoundedBody` is copied in `src/app/api/items/[id]/chat/route.ts` and `share/route.ts`.
- `src/core/share/operations.ts` `warsawDayStart` duplicates `src/core/chat/guards.ts` `warsawMidnight` (with the F7 third
  Warsaw helper); `SUBJECT_MAX` (`src/core/share/rules.ts`) and `SHARE_SUBJECT_MAX` (`src/core/chat/share-input.ts`) are
  both 200.
- `src/core/db/share.ts` `recentRecipients` reads every `sent` row with `.all()` (no LIMIT); bounded by 10 sends a day.
- `src/core/share/rules.ts` `ADDRESS` accepts `<`, `>`, `:`, `(`, `"` in the local part; nodemailer may read `a:b@c.d` as
  a group. Not header injection (no CR/LF), but a narrower charset is safer.
- A confirmed resend of an `uncertain` row reuses the row, so the daily cap counts rows, not mails.

Trigger: a third chat-path use of the Claude adapter (the shared runner), or an owner report of a refused address

## E2E: `share` project depends on `chromium`

`playwright.config.ts` runs `team-summary-share.spec.ts` only after the whole `chromium` project; a chromium failure marks
the share cases „did not run” (the run is still red, so nothing is hidden, but share coverage is lost for that run), and
running the share spec alone also runs every chromium spec. The dependency exists only for the chat-wide pause left by
`item-chat.spec.ts`'s limit case.

Trigger: E2E becoming a `scripts/ci-local.sh` job, or the limit case clearing its own pause

## Visual gate observations (share page copy and small UI)

- `src/app/items/[id]/share/page.tsx` `ShareView` (`refused`) and `share-composer.tsx` `Composer` reuse
  `chat/availability-copy.ts` `stateBlock`: with the chat disabled the share page reads „Rozmowa niedostępna” /
  „Rozmowa niedostępna: portal nie ma dostępu do subskrypcji.” (heading repeated in the sentence, and „Rozmowa” on the
  note page), while `REFUSAL_TEXT.disabled` says „Notatka niedostępna: …”. Screenshots `11-disabled-*`, `11b-*`.
- `share-composer.tsx` „Ostatnio:” chips list addresses already in the recipients field (`addRecipient` ignores them, the
  chip stays). Screenshots `07-*`, `08-*`.
- The sandboxed preview `<iframe>` is a tab stop between the editor and the action row.

Trigger: owner row 5.7 (DESIGN-GAP copy and layout acceptance)
