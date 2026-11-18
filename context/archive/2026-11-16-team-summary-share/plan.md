# team-summary-share Implementation Plan

## Overview

Roadmap slice S-05 (FR-008, must-have): on a thread with a completed answer the owner presses „Podsumuj i wyślij”,
gets a team note generated through the same Claude path as the chat (same guards, same daily budget, one model call per
process), edits it beside a rendered e-mail preview, and either sends it through the portal's existing SMTP transport to
addresses they typed, or copies it as Markdown or in a Slack-style text dialect. FR-009 (archive, resend, forward) is out.

Drafts and send records live in a new portal-owned file `<engine root>/data/share.db` on its own forward-only track
`src/core/db/share-migrations/`, which the previous image (`6f421de`) never opens. Unlike research's proposal, `share.db`
**joins the nightly backup** under the same gate `chat.db` already uses (snapshotted only when present; the installed
scripts accept the name after the maintainer's reinstall, which must happen before the chat token exists — the only way
a share can exist). The slice also closes the S-04 follow-ups F5–F8 on the chat surface it reuses.

Production ships **dark**: chat is `disabled` there until the owner's S-04 rows 3.8/5.6, so no thread, no share entry
and no new file appear; readiness is unchanged.

## Current State Analysis

Grounded in `research.md` (a)–(g) and re-checked for this plan on `6a4b455` (code = `6f421de`):

- **Chat surface (S-04).** `src/core/chat/turn.ts` `runChatTurn` → `execute`: `beginTurn` (one model call per process,
  `globalThis` slot in `active-turn.ts`), `settleStale` (before any guard), `readItem`, `chatQueryFor`, `chatAvailability`,
  `buildChatInput`, `createChatAgent` with `childEnv`, `TURN_MAX_MS` timer + run-active poll, limit → `setPause`, never a
  retry. `src/core/chat/guards.ts` `chatAvailability` refuses in order `disabled` (API key set, or no token/binary unless
  the E2E fake) → `no_context` → `run_active` → `window` → `paused` → `budget` (`countTurnsSince` assistant rows of the
  Warsaw day ≥ `CHAT_DAILY_TURNS` 30). The agent call has no hard deadline beyond the abort (F7).
- **Unguarded chat reads (F6).** `src/app/items/[id]/page.tsx` `chatProps` calls `chatAvailability`, `listThreads`,
  `readThread` without a try: a `chat.db` at `user_version` 2 throws `DB_TOO_NEW` (`src/core/db/open.ts` `migrate`) and
  the whole item page fails (reproduced by research on a temporary root). The chat route reaches `settleStale` before any
  guard; `renameThreadAction`/`setPinnedAction` take only a thread id (F7 item tie).
- **Store pattern.** `src/core/db/chat.ts`: `chatDbPath(env)` under `engineRoot(env)`, one cached handle per path,
  `readHandle` only for an existing file (a read never creates the file), `writeHandle` for writers. `createThread` is the
  first writer and is reached only past the chat gate (S-04 impl-review F1, `46c721d`).
- **Backup chain.** `src/core/run-backup.ts` `runBackup` copies `data/ai-digest.db`, `sources.yaml` (effective), optional
  `data/chat.db` (`countedTables: ["threads","messages"]`, meta `chat_user_version=`/`chat_threads=`/`chat_messages=` or
  `chat_db=absent`), `digest/*.md` by explicit name. `deploy/systemd/ai-digest-run.sh` `publish_backup` (`SNAP_FILE_RE`,
  `SUMS_LINE_RE`) and `deploy/home/ai-digest-pull.sh` (`SUMS_LINE_RE`) accept exactly `data/(ai-digest|chat)\.db`,
  `sources.yaml`, `meta`, `SHA256SUMS`, `digest/<week>.md`; `meta` content is never parsed (checked: no reader of its
  lines in either script or `deploy/ops/ad-backup`, which checks only the snapshot directory name `NAME_RE`).
- **Mail.** `src/core/mail/smtp.ts` `readTransportConfig` (five names, no `MAIL_TO`), `createTransport`, `redactor`,
  `isSingleAddress`, `isCertainlyUndelivered`; `MailTransport.sendMail` types `to: string`. The login mail
  (`src/core/portal/login.ts`) is the portal's only sender today; `portal.env` carries the five transport names.
  `src/core/mail/compose.ts` `htmlShell` and a markdown-it instance styled for the digest.
- **Journal.** `src/core/portal/log.ts` `portalLog` (fixed words, error name/code tail, 60 s dedup);
  `deploy/ops/ad-ops-root` `runs` keeps only the portal words `start|stopped|health-kill|config|login_link|login_confirm|
  db=|engine_db=|runs_db=|sources=|source_add|source_remove|request_error|session_check|logout`. Chat turns log nothing (F5).
- **Routing.** `src/core/status/item-route.ts` `itemRouteDecision` matches `/items/<one segment>` only, so a future
  `/items/<unknown>/share` would keep status 200 under Cache Components.
- **Tests and gates.** `vitest.config.ts` `include` covers `src/core`, `src/app`, `deploy`, `scripts` — **not `src/lib`**.
  Packaging: `next.config.ts` `outputFileTracingIncludes` names every migration track and `src/core/prompts/chat.md`.
  E2E: `playwright.config.ts` sets `AI_DIGEST_CHAT_FAKE=1` and points SMTP at the sink on 3103
  (`tests/e2e/support/smtp-sink.ts`, `mailbox.ts`); `src/core/chat/e2e-query.ts` `createE2eQuery` answers chat-shaped
  text. `tests/e2e/support/engine-seed.ts` clears `data/sources.yaml*` but no chat/share file.
- **Last full CI** (`scripts/ci-local.sh --log d5c026044ca93df304dc88fd2733186b9699bb2f <job>`, read for this plan):
  `image` printed `PASS: backup in the image: snapshot verified`, `PASS: portal starts the bundled Claude CLI under the
  server flags`, `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)`, `ALL PASSED`;
  `ops-check` printed `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected`,
  `PASS: systemd units installed and verified`, `ALL PASSED`; `gate` printed `Test Files 96 passed (96)`.

## Desired End State

- On a thread whose newest answer for at least one question is `complete`, the chat pane shows „Podsumuj i wyślij”
  linking to `/items/<id>/share?thread=<tid>`. Opening it with no share for that thread starts one generation at once
  (the „one button” of FR-008); the text streams in, Stop works, and the result is a draft: suggested subject,
  language (EN default, PL), Markdown editor and rendered preview (50/50 at 1280 px, stacked below), recipients field with
  „Ostatnio:” chips from the owner's own sent shares, buttons „Wyślij”, „Kopiuj Markdown”, „Kopiuj dla Slacka”.
- Generation goes through every chat guard (API key refusal, token/binary, run-active marker, quiet windows, pause,
  budget), shares the single-flight slot with chat turns, uses `childEnv`, has a hard deadline, sets the pause on a
  usage/rate limit and never retries. Each generation counts against `CHAT_DAILY_TURNS` (chat turns + generations).
- Edits autosave; a regenerate or language change with edits asks before replacing (a new row; the old draft stays).
- „Wyślij” validates server-side (1–10 typed addresses, deduplicated, each a single address; subject 1–200 chars, no
  CR/LF/NUL; body ≤ 32 000 chars; ≤ 10 sends per Warsaw day), sends **one** mail to all recipients through the five
  transport variables, and shows „Przekazano do wysyłki” on SMTP acceptance only. A certain refusal keeps the draft for a
  retry; a lost reply marks it `uncertain` (no automatic resend; „Wyślij ponownie” after a confirm). A double submit sends
  once. Missing SMTP names disable „Wyślij” with a reason; copy still works. Copy creates no record.
- Every generation and send logs one fixed line (`portal: share_generate=…`, `portal: share_send=… recipients=<n>`),
  every chat turn `portal: chat_turn=…`; no address, subject, question or body ever reaches a log line.
- A broken or newer `chat.db` or `share.db` degrades the chat pane / share view to „niedostępne”; the item page renders.
- `share.db` is snapshotted by the nightly backup when present (meta `share_user_version=`, `share_shares=` or
  `share_db=absent`); both installed-script regexes accept `data/share.db`.
- With chat disabled (production today): no entry link, the share page shows the existing refusal, no `chat.db` or
  `share.db` is created, readiness and `ssh ad-ops status` are byte-identical to `6f421de`.

Verify: the local gate per phase (contract § Verification) with image build + `scripts/image-smoke.sh` in Phases 1–3,
the install-ops container test and shellcheck in Phases 1–2, the `[visual]` row, the `[reviewer] (CI at ship)` rows and
the `[human]` rows after the merge.

### Key Discoveries:

- `share.db` can only be created by a generation that passed `chatAvailability`, which needs the chat token (or the
  E2E fake). S-04's archived plan row 1.8 `[human]` already orders „reinstall `deploy/` and copy the pull script before
  the token”, so adding `data/share.db` to both regexes rides the same gate: the installed old scripts never meet a
  `share.db`. (Orchestrator input on research (a), verified against `run-backup.ts`, `publish_backup`,
  `ai-digest-pull.sh` and `ad-backup` above.)
- The previous image `6f421de` names no `share.db` anywhere (`openDatabase` callers: engine `run-*.ts`,
  `run-record-run.ts`, `db/portal-auth.ts`, `db/chat.ts`); its `runBackup` lists files explicitly, so a rollback leaves
  `share.db` on disk untouched and its snapshots simply lack it.
- `createE2eQuery` takes the text after the last `Pytanie:`; a share prompt carries no question, so the fake needs its
  own branch keyed on a fixed task line in the share input.
- `vitest.config.ts` does not collect `src/lib/**` (item-chat plan-review F1 class): a `copy-for-slack.test.ts` there would
  never run unless the include grows.

## What We're NOT Doing

- FR-009: no `/shares` or `/items/[id]/shares`, no resend/forward of sent notes, no „Udostępnione” nav, no `mail_log`.
- No chat track bump: `chat-migrations/` stays at 0001; `portal.db`, `runs.db` and the engine track are untouched.
- No recipients from settings (S-09 owns digest recipients); the kit's „Adresy z ustawień…” sentence is dropped (DESIGN-GAP).
- No allow-list of recipient domains (change.md D3); recipients only from the owner's typed input or a clicked chip.
- No Markdown rendering of chat answers and no code-copy buttons in the chat (follow-up stays open, new trigger).
- No partial (`stopped`, `paused`, `interrupted`, `error`) answers in the generation input: only `complete` ones
  (SCREENS „Sharing is offered for completed answers”).
- No readiness change, no new container flag, no new unit, no `portal.env` name, no secret.
- F7 leftovers stay out: the image-smoke CLI version pin (SDK bump only) and the third Warsaw time helper (refactor).
- The run never adds the token, reinstalls `deploy/`, copies the pull script or sends a real mail.

## Implementation Approach

Bottom-up, each phase green on its own: harden the chat surface the slice reuses (Phase 1), then the new store with its
budget and backup coverage before anything writes it (Phase 2), then generation behind the chat guards (Phase 3), then
draft edits, send and copy formats as engine operations with Server Actions (Phase 4), then the page and the seam sweep
(Phase 5), then browser proofs (Phase 6). The SSE generation route mirrors the chat route so Stop, live text and the
client stream hook pattern carry over.

## Critical Implementation Details

- **Creation order.** In `runShareGeneration` the first `share.db` write (`createShare`) comes after `beginTurn`,
  `readItem`, `chatAvailability`, the thread/item tie and the „has a complete answer” check. Every refusal writes nothing,
  so a disabled chat creates neither `chat.db` nor `share.db` (item-chat impl-review F1 class; the installed old backup
  scripts would refuse a snapshot with an unknown file). `settleStaleShares` runs before the guard, so it opens through
  the existence-gated handle (like `chat.ts` `settleStale` over `readHandle`): on an absent file it does nothing and
  creates nothing (plan-review F1).
- **Send transition is the lock.** `beginSend` is one `UPDATE … SET status='sending' WHERE id=? AND status IN
  ('draft'[, 'uncertain' only with the explicit confirm])` and proceeds only on `changes === 1`; the edited subject,
  Markdown and recipients are written in that same statement. The daily cap count (`countSendsSince`) and that `UPDATE`
  run in one `BEGIN IMMEDIATE` transaction, so two sends of different shares cannot both pass a cap of 9 (plan-review F3);
  `beginSend` returns `"ok" | "busy" | "cap"`. Then compose, `sendMail`, `finishSend`. (As built: compose runs before
  `beginSend` and there is no in-process `sending` precheck; see `## Autonomous decisions`, impl-review addendum.) A stale `sending` row (older than
  10 min; the transport's own timeouts are 30 s/30 s/60 s) is settled to `uncertain`, never back to `draft`, by
  `settleStaleShares`, which `sendShare`, `saveShareDraft` and the share page loader call first (existence-gated), not
  only a generation (plan-review F2).
- **Hard deadline.** The agent call is raced against `TURN_MAX_MS + 10 s`; on expiry the turn/generation ends `error`
  and the slot is cleared even if the SDK generator ignores the abort. One helper serves chat and share.
- **Log hygiene.** `share_send` lines carry the count, never an address; the error tail is `describeDbError`-shaped
  (name + code) after `redactor`; tests scan captured lines for the test addresses, subject and body.

## Phase 1: Chat hardening — F6 degrade, F7 deadline and scoping, F8 copy, F5 journal words

Driver: tdd
Driver why: the degrade path, the deadline race, the item tie and the `chat_turn` line do not exist; page-props, turn, actions and `ad-ops` tests can fail first.
Full e2e in phase gate: yes

Lessons: none (`context/foundation/lessons.md` absent). Applies item-chat impl-review F1 (no file created while
disabled) and plan-review F1 (tests must sit under a `vitest.config.ts` include).

### Overview

The chat surface the slice reuses stops taking the item page down on a bad `chat.db`, cannot keep the single-flight slot
past its limit, scopes thread actions to their item, fixes the copy wrinkles and leaves a journal line per turn; the
server filter learns all five new portal words at once so one reinstall covers the slice.

### Changes Required:

#### 1. Item page degrades on a bad `chat.db` (F6)

**File**: `src/app/items/[id]/chat-props.ts` (new, `chatProps` moved out of `page.tsx`), `src/app/items/[id]/chat-props.test.ts`
(new), `src/app/items/[id]/page.tsx`, `src/app/items/[id]/chat/types.ts`, `src/app/items/[id]/chat/chat-pane.tsx`

**Intent**: Any throw from `chatAvailability`, `listThreads` or `readThread` yields an `unavailable` availability, no
threads and no view, plus one deduped `portal: chat_db=<Name CODE>` line; the rest of the item page renders.

**Contract**: `AvailabilityView` gains `state: "unavailable"`; the pane shows a fixed line (DESIGN-GAP copy) and no
composer, no „Nowy wątek”. An absent `chat.db` stays absent.

#### 2. Turn: degrade, hard deadline, journal line (F6, F7, F5)

**File**: `src/core/chat/deadline.ts` (new), `src/core/chat/turn.ts`, `src/core/chat/turn.test.ts`

**Intent**: A store open error in `execute` before the agent call (`settleStale`, `chatAvailability` — which counts rows and,
from Phase 2, also reads `share.db` — and `readThread`) is a refusal `unavailable`, not a throw (plan-review F4);
the agent call is raced against the deadline (§ Critical); every outcome logs one line.

**Contract**: `withDeadline<T>(p: Promise<T>, ms: number, onExpire: () => T): Promise<T>`; `DEADLINE_GRACE_MS = 10_000`.
Line `portal: chat_turn=<complete|stopped|paused|interrupted|error|refused|busy> reason=<fixed word>` from `runChatTurn`
(refusal word for `refused`), never the question or answer; the route's `.catch` logs `chat_turn=error reason=error` with
the error-name tail.

#### 3. Chat route body cap (F7)

**File**: `src/app/api/items/[id]/chat/route.ts`, its test

**Intent**: Refuse a declared or actual body over 16 KiB with 413 before parsing JSON.

**Contract**: `Content-Length` > 16 384 → 413 `too_large`; the read is bounded the same way when the header is absent.

#### 4. Thread actions tied to the item (F7)

**File**: `src/app/items/[id]/chat/actions.ts`, `actions.test.ts`, `thread-picker.tsx`

**Intent**: `renameThreadAction(itemId, threadId, title)` and `setPinnedAction(itemId, threadId, pinned)` refuse a thread
of another item.

**Contract**: `{ ok: false, reason: "invalid" }` when `view.thread.itemId !== itemId`; `requireSession` stays first.

#### 5. Copy wrinkles (F8)

**File**: `src/app/items/[id]/chat/status-copy.ts` (new, pure), `status-copy.test.ts` (new), `message-list.tsx`,
`chat-pane.tsx`, `composer.tsx`, `thread-picker.tsx`

**Intent**: An empty paused/stopped/interrupted answer drops „Zachowano otrzymany tekst.”; one label „Generowanie
odpowiedzi…”; „Zmień nazwę” moves focus into the field.

**Contract**: `statusLine(status, reason, hasContent: boolean): string` used by both the list and the live answer.

#### 6. Server journal filter (F5)

**File**: `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts`

**Intent**: `ssh ad-ops runs` keeps the new portal words for the whole slice: `chat_turn=`, `chat_db=`,
`share_generate=`, `share_send=`, `share_db=`; the existing tail rule (error name + upper-case code only) applies.

**Contract**: the `portal: (…)` alternation in the `runs` awk filter gains the five words; other free text still dropped.

#### 7. Item-page E2E locator (F7)

**File**: `tests/e2e/item-page.spec.ts`

**Intent**: Scope the transcript `details` locator to the detail region so the chat pane's disclosures cannot match.

**Contract**: same assertions, narrower locator.

### Success Criteria:

#### Automated Verification:

- New Vitest cases green: `chat-props` with a real temporary `chat.db` set to `user_version` 2 → `unavailable`, no
  throw, one `chat_db=` line; with no `chat.db` → nothing created; turn on a newer `chat.db` → refusal `unavailable`
  (also when the throw comes from `chatAvailability`); a
  never-settling fake agent → the turn ends `error` after the deadline (fake timers) and `activeTurn()` is null; rename/pin
  with a foreign item → `invalid`; route 413 on 16 385 bytes; `statusLine` cases; `chat_turn` line per outcome without the
  question text; `ad-ops runs` keeps the five words and drops an unknown word
- Deliberate breaks, each red then restored: remove the try in `chatProps` → the version-2 case red (meta-check: the case
  opens a real file through `openDatabase`, so it proves the degrade on the real `DB_TOO_NEW`, not a mocked throw); drop the
  `withDeadline` race → the never-settling case red; drop the item check in `renameThreadAction` → the foreign-item case red
- `docker build --platform linux/amd64 -t ai-digest:local .` and `scripts/image-smoke.sh ai-digest:local` → `ALL PASSED`;
  `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck
  (AGENTS.md command) clean
- Gate counts: Vitest = baseline 96 files / 2189 + delta (handoff §3); local gate green incl. full E2E (41 baseline) and
  smoke 3100; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] No question, answer, address, subject or body in any new `portal:` line; the five words are the only change to `ad-ops-root`
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> ops-check` has `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected` and `ALL PASSED` (both seen in `--log d5c026044ca93df304dc88fd2733186b9699bb2f ops-check`)

**Implementation Note**: phase commit only on the full local gate (contract § Verification).

---

## Phase 2: `share.db` track, store, budget and backup coverage

Driver: tdd
Driver why: no share track, store, budget sum or backup case exists; `share.test.ts`, `guards.test.ts`, `run-backup.test.ts` and both script harnesses can fail first.
Full e2e in phase gate: no

### Overview

The new file and everything that must be true before anything writes it: migration, store with existence-gated readers,
the atomic send transition, the budget sum, packaging and backup coverage proven against old and new scripts.

### Changes Required:

#### 1. Migration

**File**: `src/core/db/share-migrations/0001_shares.sql` (new)

**Intent**: One table, one transaction.

**Contract**: `shares(id INTEGER PRIMARY KEY, item_id TEXT NOT NULL, thread_id INTEGER NOT NULL, language TEXT NOT NULL
CHECK (language IN ('en','pl')), status TEXT NOT NULL CHECK (status IN ('generating','draft','generation_failed',
'sending','sent','uncertain')), reason TEXT, subject TEXT NOT NULL DEFAULT '', markdown TEXT NOT NULL DEFAULT '',
edited INTEGER NOT NULL DEFAULT 0, recipients TEXT, html TEXT, message_id TEXT, model TEXT, created_at TEXT NOT NULL,
updated_at TEXT NOT NULL, send_started_at TEXT, sent_at TEXT)`; index on `(item_id, thread_id, id)`. No FK to `chat.db`
(another file).

#### 2. Store

**File**: `src/core/db/share.ts` (new), `src/core/db/share.test.ts` (new)

**Intent**: The only access to `share.db`, shaped like `chat.ts` (cached handle per path; readers return empty/0/null on
an absent file and never create it).

**Contract**: `shareMigrationsDir`, `shareDbPath(env)`, `closeShareDbs()`, `createShare(env, {itemId, threadId,
language, model}, now) → id`, `updateGenerating(env, id, markdown, now)`, `finishGeneration(env, id, {status: "draft" |
"generation_failed", reason, subject, markdown}, now)`, `latestShare(env, itemId, threadId) → Share | null`,
`readShare(env, id)`, `saveDraft(env, id, {subject, markdown, recipients}, now) → boolean` (only `draft`; sets `edited`),
`beginSend(env, id, {subject, markdown, recipients}, now, allowUncertain, sendsPerDay) → "ok" | "busy" | "cap"` (§ Critical:
cap count and transition in one `BEGIN IMMEDIATE` transaction), `finishSend(env, id,
{status: "sent", messageId, html} | {status: "draft", reason: "send_failed"} | {status: "uncertain"}, now)`,
`countGenerationsSince(env, since)` (every row whose `created_at` ≥ since, any status: each row is one model call),
`countSendsSince(env, since)` (rows `sent`/`uncertain` whose `send_started_at` ≥ since),
`recentRecipients(env, limit = 8)` (from `sent` rows, newest first, deduplicated), `settleStaleShares(env, now)`
(`generating` older than `TURN_MAX_MS` + grace → `generation_failed` reason `interrupted`; `sending` older than 10 min →
`uncertain`; existence-gated like every reader: an absent file is a no-op and is never created).

#### 3. Budget sum

**File**: `src/core/chat/guards.ts`, `src/core/chat/guards.test.ts`

**Intent**: `budget` counts chat turns plus generations of the Warsaw day; works without `share.db`.

**Contract**: `countTurnsSince(...) + countGenerationsSince(...) >= CHAT_DAILY_TURNS` → `budget`; an open error of either
file propagates to the caller (Phase 1 degrade).

#### 4. Backup carries `share.db` when present

**File**: `src/core/run-backup.ts`, `src/core/run-backup.test.ts`, `deploy/systemd/ai-digest-run.sh`,
`deploy/systemd/ai-digest-run.test.ts`, `deploy/home/ai-digest-pull.sh`, `deploy/home/ai-digest-pull.test.ts`

**Intent**: Same rule as `chat.db`: snapshot + verify only when `<root>/data/share.db` exists; both regexes accept the name.

**Contract**: `snapshotDatabase(..., { migrationsDir: shareMigrationsDir, countedTables: ["shares"] })`, file
`data/share.db`, meta `share_user_version=<n>`, `share_shares=<n>` or `share_db=absent`; `data/(ai-digest|chat|share)\.db`
in `SNAP_FILE_RE` and both `SUMS_LINE_RE`. Without `share.db` the file set and `SHA256SUMS` names are identical to today.

#### 5. Packaging and image smoke

**File**: `next.config.ts`, `scripts/image-smoke.sh`

**Intent**: The standalone trace carries the share track; the smoke proves it and the engine backup with a `share.db`.

**Contract**: `src/core/db/share-migrations/*.sql` in `outputFileTracingIncludes`; new smoke lines `PASS: portal image
carries the share track` (the file the portal's `shareMigrationsDir` resolves to exists in the image) and `PASS: backup
in the image: share.db snapshotted when present` (a root with a migrated `share.db` → snapshot lists `data/share.db`).

### Success Criteria:

#### Automated Verification:

- New Vitest cases green: fresh file → `user_version` 1; readers on an absent file return empty and create nothing;
  `DB_TOO_NEW` on `user_version` 2; two `beginSend` calls on one draft → exactly one `true`; `uncertain` needs
  `allowUncertain`; `settleStaleShares` (stale rows settled; on an absent file nothing is created); two `beginSend` of
  different drafts at 9 sends of the day → exactly one `ok`, one `cap`; 29 chat turns + 1 generation → `budget`; backup with `share.db` (file, sums line,
  meta keys) and without (file set identical); wrapper and pull harnesses accept a snapshot with `data/share.db`, still
  accept one without, still refuse `data/other.db`
- Deliberate breaks, each red then restored: make `runBackup` always write `data/share.db` → the „no share.db” file-set case
  red (meta-check: proves the old-script compatibility, not only that the file is copied); drop `countGenerationsSince`
  from the guard → the budget-sum case red; let a reader open without the existence check → the „absent creates nothing”
  case red
- Image build + `scripts/image-smoke.sh ai-digest:local` → both new PASS lines and `ALL PASSED`; install-ops container test
  `ALL PASSED`; shellcheck clean
- Gate counts: baseline + delta; local gate green (E2E skipped: `Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] `0001_shares.sql` is one transaction; nothing under `migrations/`, `portal-migrations/`, `runs-migrations/` or `chat-migrations/` in the diff; `git grep -n 'share\.db' 6f421de -- src deploy scripts` is empty (the previous image never opens it)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> image` has `PASS: backup in the image: snapshot verified` and `ALL PASSED` (both seen in `--log d5c026044ca93df304dc88fd2733186b9699bb2f image`)
- [human] After the merge and deploy, before the chat token: reinstall `deploy/` from this slice's merge sha or later (runbook § 15) and copy the new `deploy/home/ai-digest-pull.sh` to the home device (supersedes S-04 row 1.8 when still open; repeat it when 1.8 was done from an older tree); next nightly backup and pull stay `ok`

**Implementation Note**: phase commit only on the full local gate.

---

## Phase 3: Generation — prompt, operation, SSE route, journal line

Driver: tdd
Driver why: no share prompt, input builder, operation or route exists; `share.test.ts` with a fake agent and the route test can fail first.
Full e2e in phase gate: yes

### Overview

`runShareGeneration` is the chat turn's sibling: same slot, same guards, same adapter, its own prompt and rows.

### Changes Required:

#### 1. Prompt and reply parsing

**File**: `src/core/prompts/share.md` (new), `src/core/chat/share-input.ts` (new), `share-input.test.ts` (new),
`src/core/chat/context.ts` (export the item block builder and fence neutraliser)

**Intent**: Polish instructions (CLAUDE.md: prompts in Polish) asking for a team note in the selected language with
sections Context / Key insight / How it applies / Next step (EN) or Kontekst / Najważniejszy wniosek / Jak to zastosować /
Następny krok (PL), first line a subject. Input: the item block plus the thread's `complete` answers (newest per question)
as fenced data, ending with the fixed task line `Zadanie: podsumowanie dla zespołu (<en|pl>)`. The source line is never
the model's: code appends it in Phase 4.

**Contract**: `buildShareInput(item, answers, language, prompt) → { systemPrompt, prompt }` within the chat context caps;
`ShareContextError` when no complete answer; `parseShareReply(text, fallbackTitle) → { subject, markdown }` (`Subject:` /
`Temat:` first line, else the item title cut to 200; CR/LF stripped).

#### 2. Operation

**File**: `src/core/chat/share.ts` (new), `src/core/chat/share.test.ts` (new)

**Intent**: Order of § Critical: `beginTurn` → `settleStaleShares` → `readItem` → `chatQueryFor` → `chatAvailability` →
`readThread` (belongs to the item) → complete answers → agent (`createChatAgent`, `childEnv`, `withDeadline`, run-active
poll, Stop through the shared slot) → `createShare` just before the call, `updateGenerating` every second, then
`finishGeneration`. Limit → `setPause` + `generation_failed` reason `limit`, never a retry.

**Contract**: `runShareGeneration(env, { itemId, threadId, language }, emit, deps) → ShareResult`;
`ShareResult = { state: "busy" } | { state: "refused"; refusal: Refusal | "unavailable" | "invalid" | "no_answer"; until?: Date }
| { state: "finished"; status: "draft" | "generation_failed"; reason: string | null; shareId: number }`; events
`meta{shareId, turnId} | delta | done{shareId} | paused | stopped | error`. Line `portal: share_generate=<draft|failed|
refused|busy> reason=<fixed word>`.

#### 3. Route

**File**: `src/app/api/items/[id]/share/route.ts` (new), `route.test.ts` (new)

**Intent**: Mirror of the chat route: session first, JSON content type (CSRF), 4 KiB body cap, SSE frames of fixed words,
ids and model text only.

**Contract**: `POST` body `{ threadId: positive int, language: "en" | "pl" }`; 401 / 415 / 413 / 404 (bad id) / 400 as the
chat route.

#### 4. E2E fake and packaging

**File**: `src/core/chat/e2e-query.ts`, `src/core/chat/query-source.test.ts` (or a new `e2e-query.test.ts`),
`next.config.ts`, `scripts/image-smoke.sh`

**Intent**: The fake answers a share-shaped reply (subject line + four EN sections, in chunks) when the prompt contains
the task line; the prompt file is traced and the smoke's share-track line also checks `share.md`.

**Contract**: chat behaviour of the fake unchanged; `src/core/prompts/share.md` in `outputFileTracingIncludes`.

### Success Criteria:

#### Automated Verification:

- New Vitest cases green: disabled (no token; API key set) → refused, agent never called, no `chat.db` and no `share.db`
  created; busy while a chat turn holds the slot; foreign thread → `invalid`; only stopped answers → `no_answer`; complete
  → draft with parsed subject; limit → pause written + `generation_failed`; never-settling agent → ends at the deadline;
  one generation raises `countGenerationsSince` by 1 and a 30th unit refuses `budget`; `childEnv` passes no
  `ANTHROPIC_API_KEY` or `SMTP_PASS`; route 401/415/413/400 and the SSE sequence; fake share reply; `share_generate` lines
  without text
- Deliberate breaks, each red then restored: move `createShare` before `chatAvailability` → the disabled „no file” case red
  (meta-check: the case checks the real filesystem for both files, so it proves the creation order, not a mock call
  count); include `stopped` answers → the `no_answer` case red; drop the session check in the route → the 401 case red
- Image build + smoke → `PASS: portal image carries the share track` (now with the prompt) and `ALL PASSED`
- Gate counts: baseline + delta; local gate green incl. full E2E and smoke 3100; ports free

#### Manual Verification:

- [reviewer] Generation uses `chatAvailability`, `beginTurn`, `childEnv`, `createChatAgent` and `withDeadline`; no retry loop; `ANTHROPIC_API_KEY` appears only in refusal checks
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> image` has `PASS: portal starts the bundled Claude CLI under the server flags` and `ALL PASSED` (both seen in `--log d5c026044ca93df304dc88fd2733186b9699bb2f image`)

**Implementation Note**: phase commit only on the full local gate.

---

## Phase 4: Draft edits, e-mail send, preview and copy formats

Driver: tdd
Driver why: no recipient parser, share mail composer, send operation, actions or Slack converter exists; each has a failing test against the in-process `smtp-server` or a pure input.
Full e2e in phase gate: no

### Overview

The engine operations the page calls (FR-015 pattern), their Server Actions, and the client-safe copy formats.

### Changes Required:

#### 1. Input rules

**File**: `src/core/share/rules.ts` (new), `rules.test.ts` (new)

**Intent**: Server-side parsing and caps in one place.

**Contract**: `RECIPIENTS_MAX = 10`, `SENDS_PER_DAY = 10`, `SUBJECT_MAX = 200`, `MARKDOWN_MAX = 32_000`;
`parseRecipients(text) → { ok: true; list: string[] } | { ok: false; reason: "empty" | "invalid" | "too_many"; invalid?: string[] }`
(CR, LF or NUL anywhere in the raw text → `invalid` before splitting (the field is one line); then split on `,`, `;`,
spaces/tabs; trim; lower-case dedupe; each `isSingleAddress` + `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`; any
CR/LF/NUL invalid); `checkSubject`, `checkMarkdown`.

#### 2. Share mail

**File**: `src/core/mail/share-mail.ts` (new), `share-mail.test.ts` (new), `src/core/mail/smtp.ts`

**Intent**: Subject, text and HTML from the edited Markdown plus the code-made source line, with its own markdown-it
instance (`html: false`), inside `htmlShell`; `MailTransport.sendMail` accepts a list.

**Contract**: `composeShareMail({ subject, markdown, language, source: { title, url } }) → { subject, text, html }`;
eyebrow „AI Digest · team note” (EN) / „AI Digest · notatka dla zespołu” (PL, DESIGN-GAP); `to: string | string[]`
(digest and login still pass one address).

#### 3. Operations

**File**: `src/core/share/operations.ts` (new), `operations.test.ts` (new)

**Intent**: `saveShareDraft`, `previewShare` and `sendShare` over the store; send order: `settleStaleShares` → tie to item
→ rules → `readTransportConfig` → `beginSend` (daily cap inside, § Critical) → compose → `sendMail({ to: list })` → `finishSend`; certain failure
(`isCertainlyUndelivered`) back to `draft` (not counted), otherwise `uncertain`.

**Contract**:
```ts
type SendResult =
  | { status: "sent"; messageId: string }
  | { status: "invalid"; field: "recipients" | "subject" | "markdown"; reason: string; invalid?: string[] }
  | { status: "cap" } | { status: "smtp_unconfigured"; names: string[] }
  | { status: "failed" } | { status: "uncertain" } | { status: "busy" } | { status: "not_found" } | { status: "closed" };
sendShare(env, { itemId, shareId, subject, markdown, recipientsText, confirmUncertain?: boolean }, deps?: { transport?, now? }): Promise<SendResult>
saveShareDraft(env, { itemId, shareId, subject, markdown, recipientsText }) → { status: "saved" | "not_found" | "closed" | "invalid" }
previewShare({ subject, markdown, language, source }) → { html } | { status: "invalid" }
```
Line `portal: share_send=<sent|failed|uncertain|refused|cap|busy> recipients=<n>` with a redacted error-name tail. No
operation creates `share.db`: an absent file is `not_found`.

#### 4. Server Actions

**File**: `src/app/items/[id]/share/actions.ts` (new), `actions.test.ts` (new)

**Intent**: `saveDraftAction`, `previewAction`, `sendAction`: `requireSession` first, then the operation; typed results only.

**Contract**: item id from the route param validated by `itemIdFromParam`; source title/URL read server-side from the item,
never from the request.

#### 5. Copy formats

**File**: `src/lib/copy-for-slack.ts` (new), `src/lib/share-text.ts` (new), their tests, `vitest.config.ts`

**Intent**: Port of the kit's `copyForSlack` onto markdown-it tokens (headings → bold, `**`→`*`, `_`, `~`, code kept and
escaped, http(s) links `<url|label>`, lists `•`/`N.`, quotes, `&<>` escaped so `<!channel>` is inert); `withSource(markdown,
source, language)` appends the same source line as the mail. Client-importable (no `src/core`).

**Contract**: `include` gains `src/lib/**/*.test.ts`.

### Success Criteria:

#### Automated Verification:

- New Vitest cases green against the in-process `smtp-server`: two typed recipients get one message; dedupe; 11 refused;
  subject with CR/LF refused; 11th send of the Warsaw day → `cap`; two concurrent `sendShare` → one mail; 550 reply →
  `failed`, row back to `draft`, not counted; reply lost after DATA → `uncertain`, a second send without
  `confirmUncertain` → `busy`/refused, with it → sent; missing `SMTP_HOST` → `smtp_unconfigured` names, nothing sent, row
  unchanged; absent `share.db` → `not_found`, no file created; a `sending` row older than 10 min is settled to `uncertain`
  by the next `sendShare` (not back to `draft`, no automatic resend); HTML escapes `<script>` and drops `javascript:` links;
  captured log lines contain no test address, subject or body; Slack kit cases + mention escaping; actions refuse
  without a session
- Deliberate breaks, each red then restored: drop the status guard in `beginSend` → the concurrent-send case red (meta-check:
  two calls on one real file, so it proves the database transition, not an in-memory flag); drop the CR/LF check → the
  header case red; remove `src/lib/**` from `include` → `node_modules/.bin/vitest run src/lib` finds no test files
  (proves the new tests run at all)
- Gate counts: baseline + delta; local gate green (E2E skipped)

#### Manual Verification:

- [reviewer] Recipients come only from the request body (or a clicked chip of the owner's sent rows); never from model output, item or thread; source title/URL read server-side
- [human] Owner accepts the product values: ≤ 10 recipients per send, ≤ 10 sends per Warsaw day, subject ≤ 200, body ≤ 32 000, EN default, generations count in the 30 per day, only complete answers summarised

**Implementation Note**: phase commit only on the full local gate.

---

## Phase 5: Share page, entry link, real 404 and seam sweep

Driver: impl
Driver why: the page composes actions and the route built in Phases 3–4; its browser behaviour is proven by Phase 6 and the visual gate.
Full e2e in phase gate: yes

### Overview

The view, its entry from the chat, the proxy's real 404 for it, and the documentation seam for the whole slice.

### Changes Required:

#### 1. Page and composer

**File**: `src/app/items/[id]/share/page.tsx` (new), `share-composer.tsx` (new, client), `use-share-stream.ts` (new,
client), `types.ts` (new)

**Intent**: Server page (`requireSession`, `AppShell active="/items"`, `?thread=`) reads item, thread, latest share,
availability (`chatMode` + guards), SMTP config presence (names only) and recent recipients; any `share.db`/`chat.db`
error degrades to an „unavailable” card with a `share_db=`/`chat_db=` line. The composer follows SCREENS „Summarise and
send”: subject `Input`, language `FilterSelect` (EN/PL), recipients `Input` + „Ostatnio:” chips (added on click only),
monospace editor | preview `iframe sandbox srcdoc` (refresh ~300 ms after typing, request sequence so a late answer never
wins), buttons; generating view with live text and Stop (`stopTurnAction`); autosave 1 s after typing; regenerate and
language change confirm when `edited`; sent confirmation „Przekazano do wysyłki” + „Serwer SMTP przyjął wiadomość. Nie jest
to potwierdzenie dostarczenia.”; `uncertain` warning with „Wyślij ponownie” behind a confirm; clipboard success/failure
copy from the kit. With no share row and availability `ok`, the composer starts one generation on mount.

**Contract**: reuse `Card`, `Button`, `Input`, `FilterSelect`, `EmptyState`, tokens of `globals.css`; refusal copy
reused from the chat pane; DESIGN-GAP comments for every value the board lacks; no `src/core` import in client files.

#### 2. Entry link

**File**: `src/app/items/[id]/chat/chat-pane.tsx`, `src/app/items/[id]/chat-props.ts`

**Intent**: „Podsumuj i wyślij” on a thread with at least one complete answer, linking to the share page; absent when
availability is `disabled` or `unavailable`.

**Contract**: `ChatPaneProps` gains `shareable: boolean` for the open thread.

#### 3. Real 404

**File**: `src/core/status/item-route.ts`, its test

**Intent**: `/items/<id>/share` with an unknown or malformed id answers 404 like `/items/<id>`.

**Contract**: pattern `^/items/([^/]+)(/share)?/?$`; `ITEM_MISSING_PATH` still never matches.

#### 4. DESIGN-GAP record

**File**: `context/changes/team-summary-share/change.md`

**Intent**: One row per gap: layout values, per-address error, SMTP failure/uncertain, caps, no complete answer,
unavailable, disabled on the share page, generating/sending labels, regenerate confirm, SMTP unconfigured, PL eyebrow,
dropped „Adresy z ustawień…” sentence, chat-pane unavailable line (Phase 1).

#### 5. Seam sweep

**File**: `AGENTS.md`, `deploy/README.md` (§§ 15, 16, 17), `context/changes/team-summary-share/follow-ups/review-fixes.md`
(new), `context/changes/team-summary-share/change.md`

**Intent**: AGENTS.md names `share.db`, its track and store, `src/core/share/`, `src/core/chat/share.ts`, the route, the
page, `src/lib/` and the five journal words; runbook § 15 lists the new `runs` words among the reinstall effects, § 16
names `share.db` as a portal write in `root/data` and the share mail as a second portal sender, § 17 restores
`data/share.db` (remove `-wal`/`-shm` first; `share_db=absent` means never used) and repeats „copy the pull script before
the token”. Follow-ups with `Trigger:` lines: `runBackup` fails the whole snapshot on a newer optional `chat.db`/`share.db`
(Trigger: first `chat-migrations/0002` or `share-migrations/0002`); chat answers as Markdown (Trigger: S-04 row 5.7 or a
chat UI slice); FR-009 archive/resend (Trigger: an FR-009 slice). `change.md` marks F5–F8 closed with their commits.

### Success Criteria:

#### Automated Verification:

- `item-route` share cases green; `scripts/ui-literals.test.ts` green over the new files; `rg -n "core/" src/app/items/\[id\]/share/share-composer.tsx src/app/items/\[id\]/share/use-share-stream.ts` empty; `rg -n 'share\.db' AGENTS.md deploy/README.md` hits §§ 16–17 and the repository map
- Deliberate breaks, each red then restored: a literal colour in `share-composer.tsx` → `ui-literals` red; revert the
  `item-route` pattern → the share 404 case red
- Gate counts: baseline + delta; local gate green incl. full E2E and smoke 3100; ports free

#### Manual Verification:

- [reviewer] DESIGN-GAP comments match `change.md` rows; `requireSession` first in the page and every action; no `src/core` import in `"use client"` files
- [reviewer] Seam sweep: AGENTS.md and runbook §§ 15–17 match the code; follow-ups carry `Trigger:` lines; F5–F8 closed in `change.md`
- [visual] States: entry link in the chat pane, generating (live text, Stop), draft (editor + preview), edited + regenerate confirm, invalid address, cap reached, SMTP unconfigured (send disabled, copy works), sent confirmation, uncertain warning, refusal disabled, no complete answer, unavailable (bad `share.db`) — light and dark, 1280 and 400 px
- [human] Owner accepts the DESIGN-GAP copy, the route `/items/[id]/share`, the auto-start on open and the layout
- [human] After the reinstall row (Phase 2) and S-04 rows 3.8/5.6: one live generation in production, send to the owner's own address; the mail arrives with the source line; next backup `meta` has `share_shares=`; pull `ok`; `ssh ad-ops runs` shows `share_generate=` and `share_send=` lines and no `request_error`

**Implementation Note**: phase commit only on the full local gate; this is the last impl/tdd phase (seam sweep row).

---

## Phase 6: E2E — generate, edit, send to the sink, copy, boundary

Driver: e2e
Driver why: streaming generation, autosave across reload, clipboard and the mail reaching the sink cross the browser, the route and SMTP; built in Phases 3–5, E2E=on.
Full e2e in phase gate: yes

### Overview

Browser proofs with the accepted fake `query` and the test-only sink; no real Claude, no real SMTP host.

### Changes Required:

#### 1. Seed

**File**: `tests/e2e/support/engine-seed.ts`

**Intent**: Remove `data/share.db`, `-wal`, `-shm` left by an earlier run in a reused `AI_DIGEST_E2E_DIR` (item-chat
impl-review F9 class).

**Contract**: other seeded files unchanged.

#### 2. Specs

**File**: `tests/e2e/team-summary-share.spec.ts` (new), `tests/e2e/team-summary-share.anon.spec.ts` (new)

**Intent**: Signed in, `beforeAll` requires `chat=fake` on `/api/health/ready` (a reused server must not carry a token):
no entry link before a complete answer; ask (fake answer) → „Podsumuj i wyślij” → generation auto-starts and ends in a
draft with the fake subject; edit the body, reload → edit kept (autosave); one invalid address → per-address error, draft
kept; two valid addresses → „Przekazano do wysyłki”; the sink holds one message to both with the subject, escaped
Markdown and the source line; „Kopiuj Markdown” / „Kopiuj dla Slacka” put the expected text on the clipboard (Chromium
clipboard permissions). Anonymous: `/items/<id>/share` → `/login?next=…`; POST to the share route → 401.

**Contract**: titles carry `team-summary-share`; assertions inside page regions; mail read only through `support/mailbox.ts`.

### Success Criteria:

#### Automated Verification:

- Deliberate breaks, each red then restored (quoted in handoff §3): send only the first recipient → the sink assertion red;
  make autosave a no-op → the reload case red (meta-check: proves persistence in `share.db`, not client state); show the
  entry link on any thread → the „no link before a complete answer” case red
- Full suite: `pnpm exec playwright test` = baseline 41 + the new tests passed; local gate green; ports 3102, 3103 free

#### Manual Verification:

- [reviewer] Specs assert inside page regions; the seed change leaves other specs intact; no spec reaches Claude, a real SMTP host or the network

---

## Testing Strategy

### Unit Tests:

- Phase 1: chat props degrade, turn degrade/deadline/log line, route cap, action item tie, status copy, `ad-ops` filter.
- Phase 2: share store (fresh, absent, too new, send transition, settle), budget sum, backup ± `share.db`, both scripts.
- Phase 3: input builder and reply parser, generation operation with a fake agent, route, fake reply.
- Phase 4: rules, share mail, operations against the in-process `smtp-server`, actions, Slack converter.
- Edge cases: disabled creates no file, double submit, lost reply after DATA, 550, CR/LF subject, 11 recipients,
  11th send, mention escaping, stopped answers excluded, newer `chat.db`/`share.db`.

### Integration Tests:

- `runBackup` snapshot of a root with `share.db` fed to the wrapper and pull harnesses (Phase 2).
- Image smoke: share track and prompt traced into the standalone portal; engine backup with `share.db` (Phases 2–3).

### Manual Testing Steps:

1. Visual gate (Phase 5 `[visual]`).
2. After the merge: reinstall + pull script before the token, owner decisions, first live generation and send.

## Performance Considerations

A generation is one model call in the portal process, exclusive with chat turns (same slot, same 5 min limit); the share
page adds one small `share.db` read; preview renders server-side per debounced edit (≤ 32 000 chars). Memory is the
S-04 row's measured concern, unchanged in shape.

## Migration Notes

New file `<root>/data/share.db`, track `src/core/db/share-migrations/` 0001, created by the first generation only. The
previous image (`6f421de`) never opens it: a rollback leaves it on disk, the old portal shows no share entry, the old
`runBackup` snapshots without it (snapshots taken during a rollback lack shares; restore an older or newer snapshot per
§ 17). Roll-forward finds the rows again. The engine track, `portal.db`, `runs.db` and `chat.db` 0001 are unchanged.
Server: the reinstall (§ 15) brings the regexes and the journal words; it must precede the chat token (Phase 2 `[human]`).

## References

- Research: `context/changes/team-summary-share/research.md`; change identity `change.md`
- Pattern plans: `context/archive/2026-11-15-item-chat/plan.md`, `context/archive/2026-11-16-portal-sources/plan.md`
  (+ both `reviews/`: vitest include, disabled feature creates no file, image smoke in the gate of ops/readiness phases)
- Code: `src/core/chat/turn.ts` `runChatTurn`; `src/core/chat/guards.ts` `chatAvailability`; `src/core/db/chat.ts`;
  `src/core/run-backup.ts` `runBackup`; `deploy/systemd/ai-digest-run.sh` `publish_backup`;
  `deploy/home/ai-digest-pull.sh`; `src/core/mail/smtp.ts`; `src/core/mail/compose.ts` `htmlShell`;
  `src/app/api/items/[id]/chat/route.ts`; `src/core/status/item-route.ts`
- Kit (read-only): `designs/docs/SCREENS.md` „Summarise and send”; `designs/src/lib/copy-for-slack.ts`;
  `designs/src/email/render.ts` `renderShare`

## Open Risks & Assumptions

- Plan-review (2026-11-16) F5: a newer `share.db` (a later track run forward then rolled back to this slice) makes
  `chatAvailability` throw, so the chat pane and turns of every item show „niedostępne” until roll-forward (item page
  fine, Phase 1 degrade); `runBackup` fails the whole snapshot on it (follow-up filed in Phase 5).
- If the maintainer adds the chat token before reinstalling from this slice's tree, the first snapshot with `share.db`
  is refused by the installed publisher (backup alarm mail, loud, no data loss; the live file stays). The Phase 2
  `[human]` row orders the steps.
- `chat.db`/`share.db` broken → chat and share unavailable (item page fine); `budget` cannot be computed then.
- The cap values and the EN default are proposals (Phase 4 `[human]`).
- SMTP provider rate limits or reputation of `MAIL_FROM` toward third parties are outside the code; caps bound the volume.
- Phase 1 is the broadest `tdd` phase (five small fixes + ops filter). Its natural split is after §§ 1–2 (F6 + turn); if the
  phase agent nears its context limit there, it writes the handoff and returns `NEEDS_CONTINUATION` without a partial
  commit.

## Autonomous decisions

- **`share.db` is backed up** (chosen; orchestrator input verified) over research R1's „not backed up”. Evidence: only
  `runBackup`'s explicit list and the two regexes name snapshot files (`SNAP_FILE_RE`, both `SUMS_LINE_RE`); `meta` is
  never parsed; `ad-backup` checks the directory name only; `share.db` exists only after a generation, which needs the chat
  token; S-04 row 1.8 already orders the reinstall + pull copy before the token. Rejected: no backup (shares are the
  owner's work and the first portal data with send records; R1's cost was only the reinstall, which is already
  required). Would change: the token being added before any reinstall (then the Phase 2 `[human]` row turns into a
  blocker for the token, not for the deploy).
- **Own track `share.db`, not `chat.db` 0002** (research R1 kept). The previous image breaks item pages, the chat route and
  the nightly backup on a `chat.db` at version 2. Would change: the owner accepting that break.
- **SSE route for generation** over a Server Action: live text, Stop through the shared slot and the chat client pattern.
  Would change: generation needing no stream (then one action).
- **Auto-start on opening the share page** with no share for the thread: the literal „jednym przyciskiem zamienić wątek”.
  Rejected: a second „Generuj” button. Would change: owner row 5.7 preferring an explicit start.
- **Only `complete` answers** feed the note (SCREENS); stopped ones are excluded, not labelled. Would change: owner row 4.5.
- **Budget = chat turns + generations against the same 30** over a separate share budget (PRD: portal work never exhausts
  the limit the nightly summarise needs). Would change: owner wanting a separate count.
- **Caps 10 recipients / 10 sends per day, subject 200, body 32 000** (kit body cap; others proposed). Owner row 4.5.
- **One mail to all recipients** (visible `To:` list, team note) over one mail per recipient. Would change: owner wanting
  hidden recipients (then Bcc or per-recipient sends).
- **`uncertain` resend only behind a confirm** (mirrors `send <week>` explicit). Would change: provider supplying delivery status.
- **Drafts autosave + regenerate creates a new row**: edits never silently replaced (SCREENS). Would change: FR-009 history UI.
- **Copy-for-Slack on markdown-it in `src/lib`** (research R4), `vitest.config.ts` include grows. Would change: a fidelity gap.
- **Follow-ups F5–F8 in** (change.md D6); chat-answer Markdown out with a new trigger; F7 CLI pin and time helper out.
- **6 coarse phases** as research proposed; the journal filter for all five words lands in Phase 1 so one reinstall covers the slice.
- No decision taken against the PRD's literal text; the production outcome waits on S-04's token rows, not on this slice.
- **Impl-review addendum (2026-11-16): compose before the send lock, no in-process precheck** (Phase 4 as built).
  A compose error then never leaves a `sending` row, and the `BEGIN IMMEDIATE` transition in `beginSend` (row status
  checked first, then the cap, then the guarded `UPDATE`) is the only concurrency guard; the concurrent-send test goes
  red when that guard is dropped. Would change: compose becoming costly or stateful.
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run;
  answers from research, change.md and the step prompt.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Chat hardening — F6 degrade, F7 deadline and scoping, F8 copy, F5 journal words

#### Automated

- [x] 1.1 Chat-props degrade, turn degrade and deadline, route cap, action item tie, status copy, chat_turn lines and ad-ops filter cases green — 803996d
- [x] 1.2 Deliberate breaks: chatProps try removed, deadline race dropped, rename item check dropped — each red then restored — 803996d
- [x] 1.3 Image build + image-smoke ALL PASSED; install-ops container test ALL PASSED; shellcheck clean — 803996d
- [x] 1.4 Gate counts baseline + delta; local gate green incl. full E2E (41 baseline) and smoke 3100; ports free — 803996d

#### Manual

- [x] 1.5 [reviewer] No question, answer, address, subject or body in new portal lines; five words the only ad-ops-root change — e529cc8
- [x] 1.6 [reviewer] (CI at ship) ops-check log has ad-ops runs through the forced command line and ALL PASSED — CI ci-local@89acce5

### Phase 2: `share.db` track, store, budget and backup coverage

#### Automated

- [x] 2.1 Share store, send transition, settle, budget sum, backup with and without share.db, wrapper and pull harness cases green — 24fba59
- [x] 2.2 Deliberate breaks: runBackup always writes share.db, generations dropped from budget, reader without existence check — each red then restored — 24fba59
- [x] 2.3 Image build + image-smoke with the share-track and share.db backup lines and ALL PASSED; install-ops ALL PASSED; shellcheck clean — 24fba59
- [x] 2.4 Gate counts baseline + delta; local gate green (E2E skipped) — 24fba59

#### Manual

- [x] 2.5 [reviewer] 0001_shares.sql one transaction; no other track in the diff; 6f421de names no share.db — e529cc8
- [x] 2.6 [reviewer] (CI at ship) image log has backup in the image snapshot verified and ALL PASSED — CI ci-local@89acce5
- [x] 2.7 [human] Before the chat token: reinstall deploy/ from this merge or later and copy the pull script; next backup and pull ok — decyzja właściciela 2026-11-18: reinstalacja deploy/ i skrypt pull skopiowany

### Phase 3: Generation — prompt, operation, SSE route, journal line

#### Automated

- [x] 3.1 Share input, reply parser, generation operation, route, fake reply and share_generate line cases green (disabled creates no file) — b17a440
- [x] 3.2 Deliberate breaks: createShare before the guard, stopped answers included, route session check dropped — each red then restored — b17a440
- [x] 3.3 Image build + image-smoke share-track line with the prompt and ALL PASSED — b17a440
- [x] 3.4 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — b17a440

#### Manual

- [x] 3.5 [reviewer] Generation uses chatAvailability, beginTurn, childEnv, createChatAgent and withDeadline; no retry; API key only in refusal checks — e529cc8
- [x] 3.6 [reviewer] (CI at ship) image log has portal starts the bundled Claude CLI under the server flags and ALL PASSED — CI ci-local@89acce5

### Phase 4: Draft edits, e-mail send, preview and copy formats

#### Automated

- [x] 4.1 Rules, share mail, operations against the in-process smtp-server, actions and Slack converter cases green — c4c8d84
- [x] 4.2 Deliberate breaks: beginSend status guard dropped, CR/LF check dropped, src/lib include removed — each red then restored — c4c8d84
- [x] 4.3 Gate counts baseline + delta; local gate green (E2E skipped) — c4c8d84

#### Manual

- [x] 4.4 [reviewer] Recipients only from the request body or a clicked chip; never from model, item or thread; source read server-side — e529cc8
- [x] 4.5 [human] Owner accepts caps, lengths, EN default, generations in the daily 30 and complete answers only — decyzja właściciela 2026-11-18: akceptuję, zmiana w razie potrzeby jako follow-up lub /settings

### Phase 5: Share page, entry link, real 404 and seam sweep

#### Automated

- [x] 5.1 item-route share cases, ui-literals and seam-sweep greps green — b858e4d
- [x] 5.2 Deliberate breaks: literal colour in share-composer, item-route pattern reverted — each red then restored — b858e4d
- [x] 5.3 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — b858e4d

#### Manual

- [x] 5.4 [reviewer] DESIGN-GAP comments match change.md; requireSession first in page and actions; no src/core import in client files — e529cc8
- [x] 5.5 [reviewer] Seam sweep: AGENTS.md and runbook §§ 15–17 match the code; follow-ups carry Trigger lines; F5–F8 closed — e529cc8
- [x] 5.6 [visual] Entry link, generating, draft, regenerate confirm, invalid address, cap, SMTP unconfigured, sent, uncertain, disabled, no complete answer, unavailable — light and dark, 1280 and 400 px — 55ed15b (reviews/visual-review.md, 56 shots)
- [x] 5.7 [human] Owner accepts DESIGN-GAP copy, route /items/[id]/share, auto-start on open and the layout — decyzja właściciela 2026-11-18: akceptuję, zmiana w razie potrzeby jako follow-up lub /settings
- [x] 5.8 [human] After reinstall and S-04 rows 3.8/5.6: one live generation and send to own address; backup meta share_shares; pull ok; journal lines — decyzja właściciela 2026-11-18: meta backupu share_shares=1, pull potwierdzony (ack)

### Phase 6: E2E — generate, edit, send to the sink, copy, boundary

#### Automated

- [x] 6.1 Deliberate breaks: first recipient only, autosave no-op, entry link on any thread — each red then restored — af26f8c
- [x] 6.2 Full suite baseline 41 + new tests passed; local gate green; ports 3102, 3103 free — af26f8c

#### Manual

- [x] 6.3 [reviewer] Specs assert inside page regions; seed leaves other specs intact; no Claude, real SMTP or network — e529cc8
