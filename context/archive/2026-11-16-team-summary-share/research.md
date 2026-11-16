---
date: 2026-11-16T03:38:19+01:00
researcher: Claude (autonomous run 2026-11-15-obsfix4-s04-s06-s05, research step)
git_commit: 2682f0c78c1585113af43f17867b347af5525830
branch: feat/team-summary-share
repository: ai-digest
topic: "S-05 team-summary-share: storage and rollback safety, generation guards, e-mail share, copy-for-Slack, F6–F8, UI placement, production gate"
tags: [research, chat, share, sqlite, rollback, smtp, portal, design-gap]
status: complete
last_updated: 2026-11-16
last_updated_by: Claude (research step)
---

# Research: S-05 `team-summary-share`

**Date**: 2026-11-16T03:38:19+01:00
**Git Commit**: `2682f0c` (= `6f421de` for `src/`, `deploy/`, `scripts/`: `git diff --stat 6f421de HEAD -- src deploy scripts` is empty, so every code finding below is also the behaviour of the previous image `6f421de`)
**Branch**: `feat/team-summary-share`

## Research Question

From `change.md` (decisions D1–D7, Production risks, follow-ups table) and the step prompt, unknowns (a)–(g):
(a) rollback safety of a `chat.db` 0002 under the `AGENTS.md` rule „Schema changes are forward-only migrations … that
the current and the previous image both tolerate”; (b) where the generated summary and its edits live, how generation
reuses the chat guards and adapter; (c) e-mail sharing; (d) copy-for-Slack; (e) F6 and F7/F8 scope; (f) UI placement and
design sources; (g) production gate while chat is disabled, and the E2E proof.

## Summary

- **(a) A `chat.db` 0002 is not rollback-safe once `chat.db` exists; recommend a separate `share.db` track instead.**
  On `6f421de` a `chat.db` at `user_version` 2 makes every item page throw (`chatProps` → `listThreads` → `readHandle`
  → `openDatabase` → `DB_TOO_NEW`, reproduced live on a temporary root), the chat POST route fail (`settleStale` runs
  before any guard), and the nightly backup exit 1 every night (`snapshotDatabase` verify), which fires the failure mail
  and later the Friday `backup-stamp` alarm. Readiness, `ssh ad-ops status` and `prod-verify.sh` see none of it. Today
  production almost certainly has **no** `chat.db` (every writer is gated on chat being enabled, chat is `disabled`;
  inferred from code, not observed on the server), so the risk would materialise only after the owner enables chat
  (S-04 row 3.8) while `6f421de` is still the previous image. A new file `data/share.db` with its own track
  (`src/core/db/share-migrations/`) is never opened by `6f421de` (no code path names it) and is not part of the backup
  snapshot (run-backup lists files explicitly), so it satisfies the rule with no reinstall. Its cost: shares are
  **not backed up** (like `portal.db`) until a later slice adds it together with the installed-script name change.
  Accepting a `chat.db` 0002 instead would be a [human] decision (below).
- **(b)** Generation reuses `createChatAgent` unchanged (it is prompt-agnostic), the guards `chatAvailability`, the
  single-flight `beginTurn`, `childEnv`, the `TURN_MAX_MS` limit and the limit → `setPause` rule, through a sibling
  operation `runShareGeneration` beside `runChatTurn`; drafts, edits and send records live in `share.db`; the daily
  budget becomes `countTurnsSince` (chat.db) **plus** generations counted in `share.db`.
- **(c)** One `sendMail` per share over `createTransport(readTransportConfig(env))` (the login-mail path), recipients
  parsed server-side from owner input only, per-send and per-day caps counted from `share.db`, a `sending` marker with
  the `isCertainlyUndelivered` classification; missing `SMTP_*` disables „Wyślij” with a fixed reason while copy works.
- **(d)** Port the kit's `copyForSlack` onto `markdown-it` (already a dependency; the kit uses `marked`, which the repo
  does not have) as a pure function; clipboard in a client leaf with the kit's failure copy.
- **(e)** F6 is mandatory in any design (it also protects future rollbacks); F7 rest and F8 are small and fit the phases
  that touch the same files; chat-answer Markdown stays a follow-up.
- **(f)** A dedicated route `/items/[id]/share?thread=<id>` (full-width, kit 50/50 editor/preview), entered from a
  „Podsumuj i wyślij” action on a thread with a completed answer; needs `itemRouteDecision` extended for the real 404.
- **(g)** In production the share entry never appears (no threads exist, chat `disabled`); the share route shows the
  existing `disabled` refusal. Proof: unit tests with a fake `query` + in-process `smtp-server`, E2E with
  `AI_DIGEST_CHAT_FAKE=1` and the sink on 3103.

## Detailed Findings

### (a) Rollback safety

**What `6f421de` does with a `chat.db` newer than its track** (track = one file, `src/core/db/chat-migrations/0001_chat.sql`):

| Consumer | Path | Result on `user_version` 2 |
|---|---|---|
| Item page | `src/app/items/[id]/page.tsx` `chatProps` → `src/core/db/chat.ts` `listThreads` → `readHandle` → `handle` → `src/core/db/open.ts` `openDatabase` → `migrate` | throws `DB_TOO_NEW`; `chatProps` has no try/catch, so `Detail` fails and **every item page** renders the error boundary. Observed live: a temporary root with `chat.db` at version 2 → `listThreads` threw `DB_TOO_NEW` (experiment script in the step's scratchpad, not in the repo). `chatAvailability` with chat disabled returns `disabled` before touching the file, but `chatProps` calls `listThreads` unconditionally |
| Chat turn | `src/app/api/items/[id]/chat/route.ts` `POST` → `src/core/chat/turn.ts` `execute` → `settleStale` (before `chatAvailability`) | throws `DB_TOO_NEW`; the route's `.catch` emits `event: error` `reason: error` |
| Thread actions | `src/app/items/[id]/chat/actions.ts` `renameThreadAction`/`setPinnedAction` → `readThread` | throw |
| Nightly backup | `src/core/run-backup.ts` `runBackup` → `src/core/db/backup.ts` `snapshotDatabase` (`migrationsDir: chatMigrationsDir`) → verify | `SnapshotVerifyError` „user_version 2 is newer than the code” → `backup: failed`, exit 1; the **whole** snapshot is discarded (engine db too). `deploy/systemd/ai-digest-run.sh` `mode_backup` finishes 1, no publish, no `last-backup-ok` stamp; `ai-digest-backup.service` `OnFailure=ai-digest-alert@%n.service` mails every night; the Friday check `stamp_line last-backup-ok … 48` alarms `backup-stamp` (only with the backup timer enabled); the home pull stamp goes stale too |
| Readiness | `src/core/portal/readiness.ts` `chatLine` → `chatMode` | never opens `chat.db`: no token, `ready` unaffected |
| `ssh ad-ops status`, `scripts/prod-verify.sh` | `deploy/ops/ad-ops-root` `cmd_status`, `portal_ready` | no chat field: a broken item page is invisible to verify |

**Does `chat.db` exist in production today?** Writers: `createThread` (only from `createThreadAction`, refused when
`chatMode(...) === "disabled"`, impl-review F1 fix `46c721d`), and `appendUserMessage`/`startAssistantMessage`/`setPause`
(only from `turn.ts` `execute` after `chatAvailability` returns `ok`). Readers use `readHandle`, which opens an existing
file only. `context/changes/team-summary-share/handoff.md` § 3 records production on `6f421de` with chat inferred
`disabled` (S-04 row 3.8 open). Conclusion: **no `chat.db` in production** — inferred from these code paths; not
observable through the allowlisted `ad-ops` commands (none lists `data/`). The meta line `chat_db=absent` of the next
backup would confirm it (`runBackup` writes it), readable only by the maintainer.

**Options weighed against the rule** (requirement: the previous image tolerates the new schema):

| Option | Rollback to `6f421de` | Backup | Verdict |
|---|---|---|---|
| A. `chat.db` 0002 `shares` (D2 of `/10x-new`) | safe only while `chat.db` is absent; after the owner enables chat, item pages, chat and nightly backup break until roll-forward | snapshot needs no script change (name `data/chat.db` already allowed in `SNAP_FILE_RE`/`SUMS_LINE_RE`) | **violates the rule** in the window „chat enabled, `6f421de` still previous”; acceptable only as a stated [human] decision |
| B. `portal.db` 0002 | `6f421de` opens `portal.db` through `openDatabase` with its own track (`src/core/db/portal-auth.ts`) → `DB_TOO_NEW` → **login broken** | not backed up | rejected (worse than A) |
| C. New file `data/share.db`, own track `src/core/db/share-migrations/` | **safe**: no `6f421de` code path names `share.db` (non-test `openDatabase` callers: the engine `run-*.ts` commands, `run-record-run.ts` for `runs.db`, `db/portal-auth.ts`, `db/chat.ts`; `grep -rli 'share\.db' src deploy scripts` finds nothing); the file just lies unused | not in the snapshot: `runBackup` copies `data/ai-digest.db`, optional `data/chat.db`, `sources.yaml`, `digest/*.md` by explicit name. Adding it would make the **installed** `ai-digest-run.sh` (`SNAP_FILE_RE`) and `deploy/home/ai-digest-pull.sh` (`SUMS_LINE_RE`) refuse every snapshot until the maintainer reinstalls and updates the Pi — so it stays out | **recommended**: rule satisfied; shares disposable like `portal.db` until a slice (FR-009) adds backup coverage with the reinstall |
| D. No new table: a generation stored as a chat turn in 0001 tables (user row marked by `model`) + sent records elsewhere | safe | covered | rejected: pollutes thread history (`historyFromTurns` feeds it to later turns), owner edits have no row, sent records still need a store |
| E. `CREATE TABLE IF NOT EXISTS shares` in `chat.db` outside the track (no `user_version` bump) | safe and backed up | covered | rejected: breaks the project convention that schema changes are track migrations; a later real 0002 would have to adopt it |

`share.db` follows the `chat.db` creation rule: created only by the first write of a generation that passed
`chatAvailability` (so a disabled chat writes nothing), readers open an existing file only. The F6 tolerance applies to
it too (a bad/newer `share.db` degrades the share view, never the item page).

### (b) Generation: storage, guards, adapter

- **Adapter**: `src/core/chat/agent.ts` `createChatAgent` takes `systemPrompt`, `prompt`, `signal`, `onDelta` and returns
  a classified `ChatOutcome` (`complete|stopped|limit|auth|error`); nothing in it is chat-specific, `maxTurns: 1`,
  `tools: []`, the `API_KEY_SOURCES` refusal and `childEnv` (`CHILD_ENV_NAMES`, so `SMTP_PASS` never reaches the child).
  Reuse as is; no sibling adapter is needed (`AGENTS.md` § Claude Agent SDK asks one adapter per *use*; the plan should
  state that generation is the same use — one call over item context — or add a thin named wrapper).
- **Operation**: a sibling of `runChatTurn` in `src/core/chat/` (e.g. `share.ts` `runShareGeneration`) with the same
  order: `beginTurn` (one model call per process, so a generation never runs beside a chat turn and returns `busy`),
  `readItem`, `chatQueryFor` (fake/sdk/null), `chatAvailability`, input build, agent, `TURN_MAX_MS` timer +
  `runActiveMarker` poll, limit → `setPause` (writes `chat.db`; allowed because generation already passed the gate that
  allows creating `chat.db`), never retry. `turn.ts` imports `import.meta.url` for its prompt path; keep the new module
  out of the page's import graph like `active-turn.ts`.
- **Input**: `buildChatInput`'s item block plus the thread's usable answers (`historyFromTurns` keeps the newest
  `complete`/`stopped` answer per question; SCREENS „Sharing is offered for completed answers” → the plan should restrict
  to `complete`, or label `stopped` ones), the language (EN default, PL, D4) and a new prompt
  `src/core/prompts/share.md` (sections per plan § 8.4 and kit `renderShare`: context, key insight, how it applies, next
  step). The source line (title + URL) is appended by code from the item, never by the model. The prompt file must be
  added to `next.config.ts` `outputFileTracingIncludes` (it lists `src/core/prompts/chat.md` today).
- **Budget**: `chatAvailability` compares `countTurnsSince(env, warsawMidnight(now))` (assistant rows in `chat.db`) with
  `CHAT_DAILY_TURNS` (30). Generations stored in `share.db` must be added: a `countGenerationsSince` in the share store
  and the guard summing both (a dependency so `guards.ts` keeps working without `share.db`). The previous image counts
  only its own rows — harmless.
- **Storage** (`share.db` 0001, sketch from plan § 8.5, trimmed): `shares` (id, item_id, thread_id, language, subject,
  markdown, generated_markdown or a flag `edited`, status `generating|draft|sending|sent|failed|uncertain`, recipients
  JSON, model, created_at, updated_at, sent_at, generation reason). One row per generation; edits update `markdown` of a
  `draft` row (autosave or on send); a sent row is immutable (SCREENS). Regenerate creates a new row, so edits are never
  silently replaced. No `mail_log` (FR-009 out, D5).
- **Streaming**: the chat route's SSE shape (`frame`, `meta|delta|done|paused|stopped|error`) fits generation;
  a second route `src/app/api/items/[id]/share/route.ts` mirroring `POST` (session, JSON content type for CSRF, body
  cap) lets the owner stop it with `stopTurnAction`. A Server Action awaiting a full result is the simpler alternative
  (no live text, no stop); the plan picks.

### (c) Sharing by e-mail

- **Transport**: `src/core/mail/smtp.ts` `readTransportConfig` (five names, no `MAIL_TO`) + `createTransport`, exactly as
  `src/core/portal/login.ts` uses it for the login link (`redactor({...transport, to})`). `MailTransport.sendMail` types
  `to: string`; nodemailer accepts a list, so widen the type to `string | string[]` (`send` and login keep one address).
- **Recipients**: only from the request body the owner submits (never model output or item text). Server parse: split
  on `,`/`;`/whitespace, trim, lower-case dedupe, each `isSingleAddress` plus the kit's `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`
  (`designs/.../screen-gallery.tsx` `recipientList`), reject CR/LF/NUL; subject: non-empty, no CR/LF/NUL (kit
  `headerText`), length cap; Markdown length cap (kit preview route uses 32 000 chars). Caps per send and per day
  (counted from `share.db` `sent`/`sending` rows in the Warsaw day) are product values with no source: the plan proposes,
  the owner confirms (row-5.7 style). „Ostatnio:” chips come from the owner's own sent rows only, added on click.
- **Send semantics** (mirroring `run-send.ts`): mark `sending` before `sendMail`; on success `sent` + `message_id`;
  on failure `isCertainlyUndelivered` → `failed` (draft kept, retry allowed) else `uncertain` (no automatic retry, UI
  says it may have gone out). A double submit sends once: the row's status transition `draft → sending` is the lock.
  UI copy for acceptance: „Przekazano do wysyłki” + „Serwer SMTP przyjął wiadomość. Nie jest to potwierdzenie
  dostarczenia.” (kit `SentConfirmation`).
- **Mail body**: a `composeShareMail` beside `composeDigestMail`/`composeLoginMail` in `src/core/mail/`, reusing
  `htmlShell` and a markdown-it instance with `html: false` (raw HTML escaped). The digest `md` instance's
  `inline_styles` rule styles a paragraph after an `h3` as the digest meta line — the share needs its own instance or a
  parameter. Sections/eyebrow/source line per kit `renderShare` (eyebrow „AI Digest · team note”, „Source:”); the kit
  uses `marked` + `sanitize-html`, not ported (markdown-it `html:false` already escapes; `validateLink` drops
  `javascript:`).
- **Stored and logged**: the row keeps recipients (the owner's own data, on the server only); the journal line never
  carries an address or subject: `portal: share_send=sent|failed|uncertain recipients=<n>` and
  `portal: share_generate=<status> reason=<word>` (error name only), passed through `redactor` for any tail.
  `deploy/ops/ad-ops-root` filters portal lines by an allowlist regex (`portal: (start|stopped|…|logout)`), so the new
  words (and F5's `chat_turn=`) need that regex extended — on the server only after the maintainer's reinstall
  (runbook § 15): a [human] row.
- **SMTP missing**: `readTransportConfig` returns problem names; the share view disables „Wyślij” with a fixed reason
  (DESIGN-GAP copy) and keeps both copy buttons; `portal: config missing or invalid: <NAMES>` via `logConfigProblems`.
  Readiness already reports SMTP with `?smtp=1`; no readiness change needed.
- **Tests**: unit tests against the in-process `smtp-server` as `src/core/mail/smtp.test.ts` does; E2E against
  `tests/e2e/support/smtp-sink.ts` (writes each message to `$AI_DIGEST_E2E_DIR/mail/<n>.eml`, read by
  `support/mailbox.ts`; `playwright.config.ts` already sets `SMTP_HOST=127.0.0.1` and `AI_DIGEST_CHAT_FAKE=1`).

### (d) Copy-for-Slack

Kit `designs/src/lib/copy-for-slack.ts` `copyForSlack(markdown)`: pure, imports only `marked`; escapes `& < >` (so
`<!channel>` becomes inert); strong → `*x*`, em → `_x_`, del → `~x~`, code spans/fences kept with escaped text,
headings → bold, http(s) links → `<url|label>` (`|` encoded), other links → label, lists → `•`/`N.`, quotes `> `, hr `—`.
Port onto markdown-it tokens (no new dependency) as a pure module importable by a client leaf (`src/lib/`, never
`src/core/`), with its two kit test cases plus edge cases. Clipboard: `navigator.clipboard.writeText` in a client
component; failure copy „Schowek jest niedostępny. Zaznacz i skopiuj treść edytora.”, success „Skopiowano Markdown.” /
„Skopiowano dla Slacka.”. Copy creates no record.

### (e) F6, F7, F8, chat-answer Markdown

- **F6 (in, mandatory)**: guard `chatProps` (`chatAvailability`, `listThreads`, `readThread`) so any `chat.db` open error
  yields an `unavailable` availability and no threads, logged once by `portalLog` with `describeDbError`; same in the
  chat route (`settleStale` before the guard) and the thread actions. Apply the same to `share.db`. It protects images
  from S-05 on; it cannot change `6f421de` (hence the `share.db` choice). A follow-up should also make `runBackup`
  tolerate a newer optional `chat.db` instead of failing the whole snapshot (Trigger: first `chat-migrations/0002`).
- **F7 (in)**: hard deadline `Promise.race` around the agent call (`turn.ts` `execute`, and the new generation) so a
  generator ignoring the abort cannot keep `beginTurn` busy; `content-length` cap before `request.json()` in the chat and
  share routes; `renameThreadAction`/`setPinnedAction` take the item id and check `view.thread.itemId`; scope
  `tests/e2e/item-page.spec.ts` `details` locator. Out: CLI pin (SDK bump), third Warsaw helper.
- **F8 (in)**: `message-list.tsx` `statusLine` / `chat-pane.tsx` `END_LINE` drop „Zachowano otrzymany tekst.” when
  content is empty; one „Generowanie odpowiedzi…” (`chat-pane.tsx` `LiveAnswer` vs `composer.tsx`); focus into the
  rename field (`thread-picker.tsx`).
- **F5 (in)**: `portal: chat_turn=<status> reason=<word>` from `runChatTurn`'s end and the route `.catch`, same allowlist
  change as the share lines.
- **Chat answers as Markdown (out, re-trigger)**: needs a client-safe renderer for partial Markdown plus code-copy
  buttons in `message-list.tsx`; the share preview renders server-side mail HTML, so nothing drops in. Keep open with a
  new trigger (row 5.7 or a chat UI slice).

### (f) UI placement and design

- Kit (`designs/docs/SCREENS.md` „Summarise and send”, read-only): subject + language (EN default) → recipients
  („Ostatnio:”) → Markdown editor | e-mail preview 50/50 at 1280 px, stacked below; editor ≥ 320 px phone / 560 px
  desktop, mono 13 px; buttons „Wyślij”, „Kopiuj Markdown”, „Kopiuj dla Slacka”; preview refresh ~300 ms after typing
  with an `AbortController`; send disabled while invalid/generating/sending; draft kept on failure; regenerate confirms
  before discarding edits. Copy strings: „Sugerowany temat”, „Język treści”, „Edytuj Markdown”, „Podgląd wiadomości”,
  „Odbiorcy”, „Adresy z ustawień są wstępnie wpisane…” (no settings source: S-09; drop the first sentence = DESIGN-GAP),
  „Podaj co najmniej jeden poprawny adres.”, „Nie udało się odświeżyć podglądu.”, „Przekazano do wysyłki”. The gallery's
  chat sketch shows the „Podsumuj i wyślij” link only for `state === "complete"`.
- The item page's chat column is `xl:max-w-chat`; the 50/50 composer does not fit there. Recommend a dedicated page
  `src/app/items/[id]/share/page.tsx` (`?thread=<id>`, `requireSession`, `AppShell active="/items"`) entered from a
  „Podsumuj i wyślij” link in the chat pane on a thread with a complete answer. The proxy's real 404 covers only
  `/items/<id>` (`src/core/status/item-route.ts` `itemRouteDecision` regex `^/items/([^/]+)/?$`); extend it to
  `/items/<id>/share` or the share page keeps status 200 on an unknown id (Cache Components, `AGENTS.md`). Read
  `node_modules/next/dist/docs/01-app/` (dynamic routes, Server Actions, route handlers) before planning.
- Visual values: board + `theme-values.md` have no share view (checked: no share/podsumuj/udostęp mention) → layout
  values are a DESIGN-GAP; reuse `Card`, `Button`, `Input`, `FilterSelect`, tokens of `globals.css`, both themes via the
  existing class swap. Preview: server-rendered mail HTML in a sandboxed `iframe srcdoc` (mail shell is light by design).
- DESIGN-GAPs to record: share layout values; per-address error copy; SMTP failure / uncertain copy; caps copy; no
  completed answer; `disabled`/refusal copy on the share page (reuse S-04 refusal copy); generating/sending labels;
  regenerate-confirm copy; SMTP-unconfigured reason.

### (g) Production gate and E2E proof

- Production: `chatMode` = `disabled` → `createThreadAction` refuses, so no thread exists and the share link (shown only
  on a thread with a complete answer) never appears; a typed `/items/<id>/share` shows the `disabled` refusal; nothing
  creates `chat.db` or `share.db`; readiness unchanged (`chat=disabled` informational). Live proof joins S-04 rows
  3.8 → 5.6.
- E2E: the `chromium` project with `AI_DIGEST_CHAT_FAKE=1` (`fakeAccepted` guard) asks a question (fake answer), opens
  „Podsumuj i wyślij”, generates (fake text; the plan may teach `createE2eQuery` a share-shaped reply by a prompt
  marker), edits, sends to two typed addresses, then reads the `.eml` in the sink (recipients, subject, escaped
  Markdown); copy buttons with Chromium clipboard permissions; validation error keeps the draft. Anonymous spec: the
  share page and the share route answer login/401 without a session.

## Proposed phases (for `/10x-plan`; coarse, vertical)

| # | Phase | Driver | UI/route | Image smoke in gate |
|---|---|---|---|---|
| 1 | Chat hardening: F6 tolerance (page, route, actions), F7 (deadline, body cap, item tie, locator), F8 copy, F5 `chat_turn=` line + `ad-ops-root` allowlist | tdd | yes (item page, chat route) | yes (`ad-ops-root` → ops-check; portal output) |
| 2 | `share.db` track + store (proof test on a populated file, tolerance, creation rule, budget sum in `chatAvailability`) + `next.config.ts` tracing of the new track | tdd | no | yes (new migration dir must reach the standalone image) |
| 3 | Generation: `share.md` prompt, `runShareGeneration` over `createChatAgent` + guards + single-flight, share route (SSE or action), `share_generate=` line | tdd | yes (route) | yes (prompt file traced) |
| 4 | Send + compose: recipient/subject parsing, caps, `composeShareMail`, send with marker/classification, SMTP-missing state, `share_send=` line; `copyForSlack` port | tdd | no (core + action contract) | no |
| 5 | Share page UI: `/items/[id]/share`, entry link in the chat pane, editor/preview/recipients/copy buttons, `itemRouteDecision` extension, DESIGN-GAP rows | impl | yes | no |
| 6 | E2E: generate → edit → send → sink; copy; refusal; anon | e2e | yes (`Full e2e in phase gate: yes`) | no |

## Code References

- `src/app/items/[id]/page.tsx` `chatProps`, `Detail` — unguarded chat reads (F6)
- `src/core/db/chat.ts` `readHandle`, `writeHandle`, `countTurnsSince`, `settleStale`, `TURN_MAX_MS`
- `src/core/db/open.ts` `migrate` (`DB_TOO_NEW`), `openDatabase`, `probeDatabase`
- `src/core/db/backup.ts` `snapshotDatabase`; `src/core/run-backup.ts` `runBackup` (explicit file list, `chat_db=absent`)
- `deploy/systemd/ai-digest-run.sh` `SNAP_FILE_RE`, `SUMS_LINE_RE`, `mode_backup`; `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`
- `deploy/ops/ad-ops-root` `cmd_status`, the `runs` portal-line allowlist regex
- `src/core/chat/guards.ts` `chatAvailability`, `chatMode`, `CHAT_DAILY_TURNS`, `warsawMidnight`
- `src/core/chat/turn.ts` `runChatTurn`, `execute`; `src/core/chat/active-turn.ts` `beginTurn`, `stopTurn`
- `src/core/chat/agent.ts` `createChatAgent`, `childEnv`; `src/core/chat/query-source.ts` `chatQueryFor`, `fakeAccepted`; `src/core/chat/e2e-query.ts` `createE2eQuery`
- `src/core/chat/context.ts` `buildChatInput`, `historyFromTurns`
- `src/app/items/[id]/chat/actions.ts` `createThreadAction` (F1 gate), `renameThreadAction`, `setPinnedAction`
- `src/app/api/items/[id]/chat/route.ts` `POST`, `parseBody`, `frame`
- `src/core/mail/smtp.ts` `readTransportConfig`, `createTransport`, `isSingleAddress`, `isCertainlyUndelivered`, `redactor`; `src/core/mail/compose.ts` `htmlShell`, `md`; `src/core/portal/login.ts` (transport use)
- `src/core/portal/log.ts` `portalLog`, `describeDbError`, `logConfigProblems`; `src/core/portal/readiness.ts` `chatLine`
- `src/core/status/item-route.ts` `itemRouteDecision`; `next.config.ts` `outputFileTracingIncludes`
- Kit (read-only): `designs/docs/SCREENS.md`, `designs/src/lib/copy-for-slack.ts` `copyForSlack`, `designs/src/email/render.ts` `renderShare`, `headerText`, `safeHttpUrl`, `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` `ShareComposer`, `RecipientForm`, `recipientList`

## Architecture Insights

- Every portal-owned SQLite file is its own track opened by `openDatabase`, which refuses a newer file. A rollback is
  therefore safe only for files the previous image never opens; a track bump on a file the previous image opens is a
  rollback break unless that image degrades on `DB_TOO_NEW` (F6 introduces that degrade from S-05 on).
- Backup coverage is coupled to installed shell scripts by file name; a new backed-up file always costs a maintainer
  reinstall plus a Pi update.
- One model call per process (`beginTurn` on `globalThis`) is the single-flight for every Claude use in the portal.

## Historical Context (from prior changes)

- `context/archive/2026-11-15-item-chat/reviews/impl-review.md` F1: „Nowy wątek” created `chat.db` with chat disabled;
  fixed (`46c721d`); after it nothing creates `chat.db` while disabled.
- `context/archive/2026-11-15-item-chat/follow-ups/review-fixes.md`: F5–F8 and „Render chat answers as Markdown”
  (texts as summarised above).
- `context/changes/team-summary-share/change.md` D2 chose `chat.db` 0002 before this evidence; this research reverses it
  to `share.db` (its own reversal condition: „research finding the rollback consequence … unacceptable”), but without
  backup coverage instead of with the ops-script change.

## Related Research

- `context/archive/2026-11-15-item-chat/research.md` (chat store, guards, adapter).

## Open Questions

- [human] Accept `share.db` not being backed up until FR-009 (or a dedicated ops slice with reinstall + Pi update)?
  Alternative [human]: `chat.db` 0002 with the documented rollback break (item pages + nightly backup on `6f421de` once
  chat is enabled).
- [human] Cap values (recipients per send, sends per day), subject/body length caps, language default EN (D4).
- [human] DESIGN-GAP copy listed in (f); reinstall of `deploy/ops/ad-ops-root` for the new `portal:` words (runbook § 15).
- Plan choice: SSE route vs Server Action for generation; autosave vs save-on-send for edits; share prompt sections.
