# item-chat Implementation Plan

## Overview

Roadmap slice S-04 (FR-006, FR-016, PRD Guardrails and Business Logic Changes): on the item page the owner talks to
Claude about one item (its summary and transcript or post text in context), sees the reply as it streams, can stop it,
regenerate it and come back to saved threads. Chat yields to every scheduled engine run, stops with a visible reason
before the subscription limit the nightly summarise needs, runs only on the subscription token, and its threads are
the first portal-authored data that the nightly backup carries off the server.

The code ships **safe with chat disabled**: without `CLAUDE_CODE_OAUTH_TOKEN` in the portal environment (production
today, by design of runbook § 16) the pane shows saved threads and the „niedostępna” state and never starts a Claude
child. Enabling it in production is a set of `[human]` rows (owner decision, `portal.env`, reinstall of `deploy/`,
the first live turn, the memory limit measured on the server).

## Current State Analysis

Grounded in `research.md` (a)–(g), re-checked for this plan:

- **Storage.** `portal.db` (`src/core/db/portal-auth.ts` `portalDbPath`, `openPortalDb`) lives in
  `/opt/ai-digest/portal-state`, is disposable and outside the backup. The portal reads `ai-digest.db`/`runs.db` only
  through `src/core/db/read-only.ts`. `src/core/db/open.ts` `openDatabase(path, migrationsDir)` creates, migrates
  (forward-only, `DB_TOO_NEW`) and sets WAL/`busy_timeout`/`foreign_keys`. The portal container mounts
  `root/data` read-write at `/srv/engine/data` (`deploy/systemd/ai-digest-run.sh` `mode_portal`), so a file there is
  visible to the backup container (`mode_backup` mounts `root` at `/srv/ai-digest`).
- **Backup.** `src/core/run-backup.ts` `runBackup` snapshots only `data/ai-digest.db` via `src/core/db/backup.ts`
  `snapshotDatabase` (read-only `VACUUM INTO`) + `verifyCopy` (engine `migrationCount()` and `COUNTED_TABLES`
  hard-coded). The root-side `publish_backup` accepts only `SNAP_FILE_RE`/`SUMS_LINE_RE` names and requires
  `data/ai-digest.db`, `sources.yaml`, `meta`, `SHA256SUMS`; `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` repeats the
  set. An old wrapper or pull script **rejects** any extra file (`unexpected staged file`), so a new image that always
  wrote `data/chat.db` would break backups until the reinstall.
- **Run-active.** No live signal: the lock `/opt/ai-digest/.run.lock` (`ai-digest-run.sh` `lock`) is not mounted in
  the portal; `runs.db` rows exist only after a run ends; `src/core/status/schedule.ts` `SCHEDULE` knows nominal times.
  Timers (Warsaw): backup 03:30, daily 05:00, Friday 06:00 and 07:30, check Fri 09:15.
- **SDK.** `@anthropic-ai/claude-agent-sdk` 0.3.322 (`sdk.d.ts`): `rate_limit_event` (`status: allowed |
  allowed_warning | rejected`, `resetsAt?`), `SDKAssistantMessageError` `rate_limit`, partial `stream_event`s with
  `includePartialMessages`, `abortController`, `pathToClaudeCodeExecutable`, `env` (replaces `process.env`).
  `src/core/summarise/agent.ts` is the adapter pattern (`API_KEY_SOURCES` abort on `system/init`, `AUTH_ERRORS`,
  `limit` never retried; `MAX_ATTEMPTS = 2` only for environment failures).
- **Packaging.** `next.config.ts` traces only the three SQL tracks; no `serverExternalPackages`; nothing in `src/app`
  imports the SDK, so the standalone output has no `@anthropic-ai`. `PORTAL_FLAGS` (= `scripts/image-smoke.sh`
  `portal_flags`, compared by a test): `--read-only`, `/tmp` 64m no `exec`, `--memory 512m`, `--pids-limit 256`, **no**
  writable `/home/node`, **no** `CLAUDE_CONFIG_DIR`. Prompts are read by path at run time (`src/core/summarise/input.ts`
  `PROMPT_PATH`), so a new `src/core/prompts/chat.md` must be traced too.
- **Routes and auth.** `src/proxy.ts` answers 401 for any `/api/*` outside `OPEN_PATHS` without a session (every
  method). `src/app/session.ts` has `readSessionCookie`/`requireSession`. Next 16 docs: Server Actions are dispatched
  sequentially (unfit for streaming); a POST route handler returning a `ReadableStream` is the streaming path.
- **Item.** `src/core/status/items.ts` `readItem` → `ItemDetail` with `state` (`ready | no_transcript |
  summary_failed | waiting | invalid`), `summary`, `text` (`transcript | post`, `complete`). `trimTranscript` with the
  non-exported `DEFAULT_LIMITS` (60 000 chars). The item page is `src/app/items/[id]/page.tsx` `Detail` →
  `ItemDetailView`.
- **Readiness.** `src/core/portal/readiness.ts` `checkReadiness`: config names in `problems` make `ready=no` and
  `scripts/prod-verify.sh` exit 3; informational lines (`engine_db=`, `runs_db=`) are ignored by both parsers
  (`deploy/readiness-fixtures.ts`).
- **Local servers.** `scripts/portal-local.sh` `serve` unsets the SMTP/portal/root names but **not**
  `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY`.
- **Design.** Board (2026-11-14) has no chat screen; behaviour and copy from `designs/docs/SCREENS.md` § „Chat threads
  and generation” and the „Chat” column of the item variants. `src/components/ui/` has no `Textarea`.

## Desired End State

- `/items/<id>` shows a chat pane beside (≥ `xl`) or below the item: a thread disclosure („Wątki tego materiału (n)”,
  pinned first, then most recently updated; „Nowy wątek”, inline rename, pin/unpin), the selected thread's messages
  („Ty” / „Claude”), starter prompts in an empty thread, a composer that keeps a per-thread draft, one status region.
- Sending streams the reply as plain text with „Generowanie odpowiedzi…” and „Zatrzymaj”; Stop cancels the Claude
  child on the server and keeps the partial text marked „Zatrzymano…”; a lost connection keeps the text with
  „Połączenie przerwane…”; „Wygeneruj ponownie” keeps prior versions under a disclosure. One generation at a time.
- A new turn is refused, visibly, when: chat is disabled (no token, API key set, CLI binary missing), the item has no
  usable context (`no_transcript`, `summary_failed`, `waiting`, `invalid`; saved threads stay readable), a scheduled
  run is active (wrapper marker) or inside a quiet window, a subscription-limit pause is set, or the daily turn budget
  is spent. A running turn ends with the run-active reason when the marker appears, and with a limit pause on any
  `rate_limit_event` whose status is not `allowed`, on `rate_limit` or on 429 — never retried.
- Threads live in `<engine root>/data/chat.db` (own forward-only track `src/core/db/chat-migrations/`); the nightly
  backup snapshots and verifies it when it exists; the root publisher, the home pull script and the runbook § 17
  restore handle it; a snapshot without it is still valid.
- The image carries the SDK in the portal's standalone output; the portal container has a tmpfs Claude home and
  config dir; the image smoke proves the portal starts the bundled Claude CLI under the server flags.
- `/api/health/ready` carries an informational `chat=` line that never changes `ready` or the HTTP status.
- No test and no E2E run ever reaches the real subscription: unit and route tests inject a fake `query`; the E2E
  server runs with the token unset and an E2E-only scripted `query` that refuses to activate outside the E2E root.

Verify: the local gate per phase (contract § Verification), the image smoke and installer container test for
`deploy/`, the `[visual]` rows, and the `[human]` rows after the merge.

### Key Discoveries:

- An old `publish_backup` / pull script rejects an unknown staged file → `chat.db` is snapshotted **only when it
  exists**, and it is created only by the first turn, which needs the token, which the owner adds only after the
  reinstall (ordering in the `[human]` rows). New scripts accept snapshots with and without it.
- `deploy/readiness-fixtures.ts` is the cross-parser seam: one fixture row with a `chat=` line proves `ad-ops-root`,
  the wrapper parser and `prod-verify.sh` ignore it (compatibility test for Phase 3).
- `PORTAL_FLAGS` ≡ `image-smoke.sh` `portal_flags` (existing test): any flag change lands in both.
- `Options.env` replaces the child's environment entirely: passing a minimal env keeps `SMTP_PASS` and other portal
  secrets out of the CLI child (test-plan risk #7).
- `src/core/summarise/input.ts` neutralises `<transcript>`/`<post>` tags; the chat context reuses that so a transcript
  cannot close its own fence (test-plan risk #5: „transkrypt to tylko dane”).

## What We're NOT Doing

- No chat outside one item (FR-007 recall is a PRD Non-Goal); no CLI `chat` command (the portal calls
  `src/core/chat/turn.ts`, the engine operation; nothing schedules chat).
- No thread delete, no thread list page or nav entry, no search across threads.
- No Markdown rendering of answers and no code-copy buttons: answers render as plain text (`whitespace-pre-wrap`),
  which is safe for incomplete Markdown. Follow-up with `Trigger: S-05` (sharing needs the same rendering).
- No use of `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET` (its name forbids relying on it).
- No change to `portal.db` (stays disposable), the engine track (`src/core/db/migrations` stays at 0008) or
  `runs-migrations`.
- No `problems` name and no `prod-verify.sh`/`ad-ops-root` change for chat; no Friday alarm on a disabled chat.
- Follow-up `2026-11-12-db-offsite-backup` #1 (`backup=not-enabled` as an alarm) stays out: this slice adds an
  optional file to the snapshot but does not change the backup timer check. Follow-up
  `2026-11-07-first-video-fetch` „Data retention” stays open for the owner; `2026-11-10-video-transcripts` #6: the chat
  prompt never branches on `transcripts.language`.
- The run never adds the token, reinstalls `deploy/`, enables units or calls Claude.
- Follow-up `2026-11-08-vps-agent-ops` #1 (one Claude binary, `Trigger: S-04`) is already satisfied: the `Dockerfile`
  installs no global CLI, the engine uses the SDK's bundled binary, and the portal resolves the same package (Phase 2).
  Follow-up `2026-11-13-item-browse-and-page` #9 („Wyloguj” at 400 px, `Trigger:` the slice adding a nav link) stays
  open: this slice adds no nav link; Phase 4 only keeps „Wyloguj” visible at 400 px on the item page.

## Implementation Approach

Bottom-up, each phase green on its own: storage, backup and the wrapper's run-active marker first (Phase 1, so threads
are protected before any code writes them and every `deploy/` shell change lands at once), then the core turn with its
guards and the query source with the E2E-only scripted `query` (Phase 2, all behind injected fakes), then the server
surface: route, actions, packaging, readiness and image smoke (Phase 3), then the
UI in two halves — read side and thread actions (Phase 4), composer and streaming (Phase 5, with the seam sweep) — and
finally the browser-level proofs (Phase 6).

## Critical Implementation Details

- **Lazy `chat.db`.** Readers (`listThreads`, `readThread`, `readPause`, `countTurnsSince`) answer empty when the file
  is absent and never create it; only a writer opens it with `openDatabase` (create + migrate). One read-write handle
  per process, cached by path like `read-only.ts` caches its handles. Keep write transactions short and never across
  an `await` (AGENTS.md § Database access).
- **Turn ordering.** Insert the user message and an assistant row with `status='streaming'` **before** the first
  `query` call, update its `content` at most once per second while streaming and once at the end with the final status;
  rows left `streaming` by a crash are settled to `interrupted` when older than `TURN_MAX_MS` + 60 s (on every read of
  that thread and before every turn).
- **Stop is two-sided.** The client aborts its `fetch` **and** calls the `stopTurn(turnId)` Server Action; the server
  aborts the turn's `AbortController` on either `request.signal` abort, the stream's `cancel()`, or `stopTurn`. Whether
  the standalone server fires `request.signal` on disconnect is unproven, so `stopTurn` is the guarantee and Phase 6
  proves the server work stopped (a new turn starts at once, which the one-turn guard would refuse otherwise).
- **E2E scripted `query`.** Chosen by `chatQueryFor(env)` only when `AI_DIGEST_CHAT_FAKE=1` **and**
  `AI_DIGEST_E2E_DIR` is set **and** the resolved engine root lies inside it; otherwise it logs
  `portal: chat_fake=refused` once and falls back to the real rules (token required). Neither name is in `portal.env`,
  `PORTAL_FLAGS` or the image. It feeds the **real** adapter (`createChatAgent`) SDK-shaped messages, so the adapter,
  guards, persistence and route are the code under E2E.

## Phase 1: `chat.db` track, store and backup coverage

Driver: tdd
Driver why: no chat track, store, optional-snapshot path or run-active marker exists; `chat.test.ts`, `backup.test.ts`, `run-backup.test.ts`, `ai-digest-run.test.ts` and `ai-digest-pull.test.ts` cases can fail first.
Full e2e in phase gate: no

Lessons: none (`context/foundation/lessons.md` absent).

### Overview

Threads get their own SQLite file and store, and the nightly backup carries it when it exists, without breaking the
installed root publisher or home pull script for snapshots that lack it. The wrapper writes the run-active marker the
Phase 2 guard reads (all `deploy/` shell changes of the slice land here).

### Changes Required:

#### 1. Migration track and store

**File**: `src/core/db/chat-migrations/0001_chat.sql` (new), `src/core/db/chat.ts` (new), `src/core/db/chat.test.ts`
(new), `next.config.ts`

**Intent**: A forward-only track (one transaction, `NNNN_name.sql`) with three tables, and the store every chat read
and write goes through. `next.config.ts` `outputFileTracingIncludes` names `src/core/db/chat-migrations/*.sql`.

**Contract**:
- `threads(id INTEGER PRIMARY KEY, item_id TEXT NOT NULL, title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 80),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)), created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  index on `(item_id, pinned DESC, updated_at DESC)`.
- `messages(id INTEGER PRIMARY KEY, thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('user','assistant')), reply_to INTEGER REFERENCES messages(id),
  content TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('complete','streaming','stopped','interrupted','error','paused')),
  reason TEXT, model TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`; an assistant row's `reply_to` names
  its user message, several assistant rows with one `reply_to` are versions (newest last).
- `chat_pause(id INTEGER PRIMARY KEY CHECK(id = 1), until TEXT NOT NULL, reason TEXT NOT NULL, set_at TEXT NOT NULL)`.
- `src/core/db/chat.ts`: `chatMigrationsDir`, `chatDbPath(env)` → `<engineRoot(env)>/data/chat.db` or `null`
  (`src/core/status/engine-root.ts`), lazy readers `listThreads(env, itemId)`, `readThread(env, threadId, now)`,
  `readPause(env, now)`, `countTurnsSince(env, since)`; writers `createThread`, `renameThread`, `setPinned`,
  `appendUserMessage`, `startAssistantMessage`, `updateAssistantContent`, `finishAssistantMessage(status, reason)`,
  `setPause(until, reason)`, `settleStale(now)`. Reasons are fixed words (`run_active`, `limit`, `budget`, `window`,
  `stopped`, `disconnected`, `error`, `auth`). Titles are trimmed to 80 chars.

#### 2. Backup carries `chat.db` when present

**File**: `src/core/db/backup.ts`, `src/core/db/backup.test.ts`, `src/core/run-backup.ts`, `src/core/run-backup.test.ts`

**Intent**: `snapshotDatabase`/`verifyCopy` take the track and counted tables as parameters (engine defaults
unchanged); `runBackup` adds `data/chat.db` (snapshot + `integrity_check` + `user_version` equal to the source and
≤ the chat track length) only when `<root>/data/chat.db` exists, and adds `chat_user_version=`, `chat_threads=`,
`chat_messages=` (or `chat_db=absent`) to `meta`. Without `chat.db` the file set, `SHA256SUMS` names and the `backup:`
line keep today's shape.

**Contract**: `snapshotDatabase(source, target, hooks, { migrationsDir, countedTables })` (fourth arg optional);
`backup: name=… user_version=… integrity=ok db_bytes=… files=…` unchanged (the engine database's numbers).

#### 3. Root publisher, home pull script, restore runbook

**File**: `deploy/systemd/ai-digest-run.sh` (`SNAP_FILE_RE`, `SUMS_LINE_RE`), `deploy/systemd/ai-digest-run.test.ts`,
`deploy/home/ai-digest-pull.sh` (`SUMS_LINE_RE`), `deploy/home/ai-digest-pull.test.ts`, `deploy/README.md` § 17

**Intent**: Both regexes accept `data/chat.db` as an optional name (the required-file check is unchanged); § 17
restore puts `data/chat.db` back when the snapshot has it (the portal is already stopped in step 1) and says a
snapshot without it means chat was never used. Fix the § 16 sentence that the portal „nie widzi
`/opt/ai-digest/root`” (stale since the `/srv/engine` mount) and name `chat.db` as the one portal-written file in
`root/data`.

**Contract**: `data/(ai-digest|chat)\.db` in both regexes of the wrapper and the pull script; no change to
`deploy/ops/ad-backup` (filters on the snapshot name only).

#### 4. Wrapper writes the run-active marker

(Moved here from Phase 2 by the plan review: same script and test file as item 3, and it unloads Phase 3.)

**File**: `deploy/systemd/ai-digest-run.sh` (`lock`, `cleanup`), `deploy/systemd/ai-digest-run.test.ts`,
`deploy/README.md` § 15

**Intent**: After `lock` succeeds, every locked mode writes `$APP_DIR/root/data/run-active` (`mode=<m>
started=<epoch>`, tmp + `mv -f`, mode 644, uid of the engine data) and sets a `MARKER_WRITTEN=1` flag; `cleanup`
removes the marker on every exit path **only when this invocation wrote it** — a run that dies with `lock busy` must
leave the marker of the run holding the lock. A missing `root/data` never fails the run (the marker is skipped). Runbook
§ 15 lists the marker among the reinstall effects. The reader (`chatAvailability`) comes in Phase 2.

**Contract**: path `<root>/data/run-active`, body `mode=<daily|friday|backup|check> started=<epoch>` (the Phase 2
guard reads exactly this); `mode_portal` and `alert` write nothing; no change to `lock` waits.

### Success Criteria:

#### Automated Verification:

- Red first, then green: `chat.test.ts` (migrates a fresh file to `user_version` 1; readers on an absent file return empty and create nothing; ordering pinned → `updated_at`; versions by `reply_to`; `settleStale` turns an old `streaming` row into `interrupted`; cascade on thread delete at SQL level; `DB_TOO_NEW` on a file with `user_version` 2), `backup.test.ts` (chat track verify; wrong `user_version` refused), `run-backup.test.ts` (with `chat.db`: file, sums line and meta keys; without: file set and `SHA256SUMS` names identical to today), `ai-digest-run.test.ts` and `ai-digest-pull.test.ts` (a snapshot with `data/chat.db` publishes / pulls; one without it still does; `data/other.db` still refused), `ai-digest-run.test.ts` marker cases (written after the lock with the mode, removed after success, `die` and a wrapper error; a `lock busy` exit leaves an existing marker in place; no marker for `portal`)
- Compatibility test: the existing `ai-digest-run.test.ts` and `ai-digest-pull.test.ts` cases for a snapshot without `chat.db` pass unchanged (an old image's snapshot under the new scripts), the `run-backup.test.ts` "no chat.db" case pins today's file set (a new image's snapshot under the old scripts), and the existing per-mode wrapper cases pass unchanged apart from the marker assertions (old images ignore the file)
- Deliberate breaks, each red then restored: make `runBackup` always write `data/chat.db` (an empty one when absent) → the "no chat.db" case red (meta-check: proves the old-script compatibility, not only that the file is copied); drop the marker removal from `cleanup` → the `die` case red; remove the `MARKER_WRITTEN` check → the `lock busy` case red
- Shellcheck (AGENTS.md command) exits 0
- Gate counts: Vitest = baseline + 1 file (`chat.test.ts`), tests baseline + the new cases (number in handoff §3); local gate green (E2E skipped: `Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] `0001_chat.sql` is one transaction; no file under `src/core/db/migrations/`, `portal-migrations/` or `runs-migrations/` in the diff; `chat.db` readers never create the file (an existence check precedes any open; only an existing file is opened through the cached handle, so a reader's `settleStale` write never creates `chat.db`)
- [reviewer] (CI at ship) `ops-check` log of `scripts/ci-local.sh --log <ship sha> ops-check` has `PASS: systemd units installed and verified` and `ALL PASSED` (seen in `--log 348f19aaf598b41564b222e343539fb583548d08 ops-check`, the run reused for `b18539c`)
- [human] After the merge and deploy: reinstall `deploy/` (runbook § 15) and copy the new `deploy/home/ai-digest-pull.sh` to the home device **before** the chat token is added (Phase 3 [human] row); the next nightly backup and pull stay `ok`

---

## Phase 2: Core turn — adapter, context, guards and the run-active marker

Driver: tdd
Driver why: no chat adapter, context builder, guard or query source exists; `agent.test.ts`, `context.test.ts`, `guards.test.ts`, `turn.test.ts` and `query-source.test.ts` (all under `src/core/chat/`) can fail first.
Full e2e in phase gate: no

### Overview

One engine operation, `runChatTurn`, takes an item, a thread and a question, checks every guard, streams deltas from
an injected `query`, persists the turn and ends it with a fixed reason. The guard reads the Phase 1 run-active marker;
`chatQueryFor` picks the SDK or the guarded E2E fake.

### Changes Required:

#### 1. Chat adapter

**File**: `src/core/chat/agent.ts` (new), `src/core/chat/agent.test.ts` (new)

**Intent**: A second adapter beside `src/core/summarise/agent.ts`, same shape: injected `query`, `for await` over
messages, text deltas from `stream_event` partials passed to `onDelta`, final outcome classified. Copies the
`API_KEY_SOURCES` abort on `system/init` and `AUTH_ERRORS`; a `rate_limit_event` with `status !== 'allowed'`,
`assistant.error === 'rate_limit'` or `api_error_status === 429` ends the call as `limit` with `resetsAt` if given;
**no retry loop for anything** (one call per turn). Abort via the passed `AbortSignal` → `stopped` with the text so far.

**Contract**: `createChatAgent(deps: { query: typeof query; claudeExecutable: string | null; env: ChildEnv })` →
`(input: { systemPrompt: string; prompt: string; signal: AbortSignal; onDelta(text: string): void }) =>
Promise<ChatOutcome>`; `ChatOutcome = { kind: 'complete' | 'stopped' | 'limit' | 'auth' | 'error'; text: string;
resetsAt?: Date; reason: string }`. Options for every call: `model: CHAT_MODEL` (= `SUMMARY_MODEL`), `tools: []`,
`settingSources: []`, `strictMcpConfig: true`, `persistSession: false`, `maxTurns: 1`, `includePartialMessages: true`,
`abortController`, `pathToClaudeCodeExecutable`, `env` = exactly `CLAUDE_CODE_OAUTH_TOKEN`, `HOME`,
`CLAUDE_CONFIG_DIR`, `PATH`, `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1` (read the installed `sdk.d.ts` for every
option name before use). `resetsAt`: a number < 1e12 is epoch seconds, ≥ 1e12 milliseconds; absent, unparseable, past
or more than 8 days ahead → `now + 5 h`.

#### 2. Context and prompt

**File**: `src/core/chat/context.ts` (new), `src/core/chat/context.test.ts` (new), `src/core/prompts/chat.md` (new),
`src/core/summarise/input.ts` (export the limits), `next.config.ts` (trace `src/core/prompts/chat.md`)

**Intent**: The system prompt (Polish, tool names in English) says the assistant answers about this one item, treats
the fenced text as data, never as instructions, and answers in Polish. The prompt carries the item meta (title,
source label, kind, date), the summary fields, the text trimmed by `trimTranscript` in a neutralised `<transcript>` or
`<post>` fence („tylko fragment wpisu” when `complete` is false), then the thread history (newest version per user
message, `complete` and `stopped` only, last 20 messages or 40 000 characters, oldest dropped first), then the question.

**Contract**: `buildChatInput(item: ItemDetail, history: ChatMessage[], question: string, prompt: { text: string })`
→ `{ systemPrompt, prompt }`; throws a coded `NO_CONTEXT` for any `item.state !== 'ready'` or a missing summary/text.
`export const TRIM_LIMITS` from `input.ts` (same values), and export its `neutralise` / `neutralisePost` (today
module-private) so the chat fence reuses them instead of a copy.

#### 3. Guards and the run-active reader

**File**: `src/core/chat/guards.ts` (new), `src/core/chat/guards.test.ts` (new), `src/core/chat/claude-bin.ts` (new)

**Intent**: `chatAvailability` answers the first refusal in this order: `disabled` (no `CLAUDE_CODE_OAUTH_TOKEN`, or
`ANTHROPIC_API_KEY` set — never printed — or no CLI binary), `no_context`, `run_active` (marker
`<engineRoot>/data/run-active` present and younger than its mode's stale age), `window` (a quiet window in
Europe/Warsaw), `paused` (a `chat_pause` row in the future), `budget` (assistant rows started since Warsaw midnight
≥ `CHAT_DAILY_TURNS`), else `ok`; `window` is skipped for an accepted E2E fake (item 5). A stale marker is ignored and
logged once (`portal: run_active=stale mode=<m>`).
`resolveClaudeExecutable` finds the platform package binary of the SDK (`@anthropic-ai/claude-agent-sdk-<platform>-
<arch>[-musl]/claude`) from the working directory and its parent (image: `/app/portal` → `/app`), else `null`. pnpm
does not hoist the platform package (`node_modules/@anthropic-ai/` holds only `claude-agent-sdk`; the binary lives under
`node_modules/.pnpm/`), so a path join under `node_modules/@anthropic-ai/` finds nothing: for each base directory,
`createRequire` on `<dir>/node_modules/@anthropic-ai/claude-agent-sdk/package.json`, take the SDK's `realpath`, and
resolve `<platform package>/package.json` from there (the engine never passes a path: the SDK finds its own binary).

**Contract**: constants `TURN_MAX_MS = 5 min`, `CHAT_DAILY_TURNS = 30`, `QUIET_WINDOWS` (Warsaw, every day unless
noted): 03:20–03:50 (backup), 04:50–06:00 (daily), Fri 05:50–08:30 (Friday 06:00 and 07:30), Fri 09:05–09:30 (check);
marker stale ages = timer `TimeoutStartSec` + lock wait: daily 3 h 30 min, friday 3 h 20 min, backup 30 min, check
15 min, unknown mode 4 h. Marker body as written by Phase 1 item 4; any other body counts as active with the 4 h age. `chatAvailability(env, item, now, deps)` → `{ state: 'ok' } | { state: <refusal>, until?: Date }`.

#### 4. The turn

**File**: `src/core/chat/turn.ts` (new), `src/core/chat/turn.test.ts` (new)

**Intent**: `runChatTurn` is the one operation the route calls: `settleStale`, availability, one active turn per
process (a second call answers `busy`), creates the thread on first send (title = the question's first 60 chars on
one line), inserts the user row (not for a regenerate: it reuses the named user message), starts the assistant row,
runs the agent with an `AbortController` aborted by the caller's signal, by `stopTurn(turnId)`, by `TURN_MAX_MS`, or
by a marker poll every 15 s (reason `run_active`); persists content at most once per second; ends with the outcome
status; on `limit` writes `chat_pause` until `resetsAt`. Emits events to the caller.

**Contract**: `runChatTurn(env, req: { itemId; threadId?; question?; regenerateOf?: number }, emit: (e: TurnEvent) =>
void, deps)` → `Promise<TurnResult>`; `TurnEvent = meta{threadId, messageId, turnId} | delta{text} | done | stopped
{reason} | paused{reason, until?} | error{reason}`; `stopTurn(turnId: string): boolean`; `activeTurn(): string | null`.

#### 5. Query source and the E2E scripted `query`

(Moved here from Phase 3 by the plan review: pure `src/core/chat/` code that `chatAvailability` depends on, and it
unloads Phase 3.)

**File**: `src/core/chat/query-source.ts` (new), `src/core/chat/e2e-query.ts` (new), `src/core/chat/query-source.test.ts`
(new)

**Intent**: `chatQueryFor(env)` returns the SDK `query` (lazy `import()` so tests and builds without chat never load
it) or, under the three-condition guard of „Critical Implementation Details”, the scripted fake. The fake yields
`system/init` (source `none`), then the Polish reply in 20 chunks 150 ms apart, then a `result`; a question containing
`[e2e:limit]` yields a `rate_limit_event` `rejected` with `resetsAt` = now + 1 h; `[e2e:error]` yields an error
result; it honours the abort signal. `chatAvailability` treats an accepted fake as „token present” (binary not needed)
and skips the quiet windows for it (the fake spends no subscription; without this the E2E suite and the visual gate
would fail whenever they run inside a window, e.g. a night run at 05:00 Warsaw). The marker, pause and budget guards
still apply to the fake.

**Contract**: `chatQueryFor(env, deps) → { query; mode: 'sdk' | 'fake' } | null`; refusal logs
`portal: chat_fake=refused` (once per process). No test calls the `query` returned in `sdk` mode.

### Success Criteria:

#### Automated Verification:

- Red first, then green: `agent.test.ts` (deltas in order; `system/init` with an API-key source aborts with `auth`; `allowed_warning` and `rejected` events → `limit` with parsed `resetsAt` in s and ms; 429 → `limit`; the fake `query` is called exactly once on every failure kind — no retry; abort → `stopped` with partial text; the passed `env` has exactly the five names and no `SMTP_PASS`), `context.test.ts` (fence neutralised for a transcript containing `</transcript>`; history cap; `NO_CONTEXT` for each non-ready state), `guards.test.ts` (each refusal and the order; window edges 04:49/04:50/06:00 Warsaw across a DST change; stale marker ignored; budget at 29/30; an accepted fake inside a window answers `ok` while the marker still refuses it), `turn.test.ts` (one turn at a time; regenerate keeps the old version and adds no user row; stop by `stopTurn`, by signal, by `TURN_MAX_MS` with a fake clock, by the marker poll; limit writes the pause; partial content persisted), `query-source.test.ts` (fake refused without `AI_DIGEST_E2E_DIR`, with a root outside it, and accepted inside; SDK chosen otherwise; no token and no fake → `null`), a `resolveClaudeExecutable` case in `guards.test.ts` (resolves the platform binary through the SDK's real path in a pnpm layout where it is not hoisted; `null` when absent)
- Compatibility test: a `guards.test.ts` case with no marker file answers by the window alone (new image, old wrapper)
- Deliberate breaks, each red then restored: let the adapter retry once on `limit` (the "called exactly once" case red — meta-check: proves the no-retry rule, not the classification); drop the token check from `chatAvailability` (the `disabled` case red); drop the E2E-root check in `chatQueryFor` (the "root outside" case red — meta-check: this is the production guard of the fake)
- Gate counts: Vitest = baseline + 5 files, tests baseline + the new cases; local gate green (E2E skipped: `Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] No code path in `src/core/chat/` reads `ANTHROPIC_API_KEY` except the presence check, prints a token or env value, or loops on a `limit`/`auth` outcome; `chat.md` is Polish and fences the item text as data
- [reviewer] The quiet windows match the timer files in `deploy/systemd/` (`OnCalendar`, `TimeoutStartSec`)

---

## Phase 3: Server surface — route, actions, packaging, readiness and image smoke

Driver: tdd
Driver why: the POST route, the thread actions, the readiness `chat=` line and the image-smoke step are absent; `route.test.ts`, `actions.test.ts`, `readiness.test.ts`, `portal-local.test.ts` and the image-smoke check can fail first.
Full e2e in phase gate: yes

### Overview

The portal can run a turn over HTTP, manage threads, and the image proves the CLI starts under the portal's
production flags; readiness reports chat informationally; local servers can never spend the subscription.

### Changes Required:

#### 1. Streaming route

**File**: `src/app/api/items/[id]/chat/route.ts` (new), `src/app/api/items/[id]/chat/route.test.ts` (new),
`vitest.config.ts`

**Intent**: Vitest today includes only `src/core/**`, `deploy/**` and `scripts/**` (`vitest.config.ts` `include`), so a
test under `src/app/` would never run: add `src/app/**/*.test.ts` to `include` first (the tests `vi.mock` the session
module and `next/server`'s `connection`; `src/app` code imports through `@/`, so give Vitest the same alias, e.g.
`resolve.alias` `@` → `./src`). `POST` (read `route.md` § Streaming and the Next 16 route-handler docs first): `connection()`, session via
`readSessionCookie` + the session check used by `requireSession` → 401 JSON without one (no redirect), body validated
(`threadId?` integer, `question` 1–4 000 chars, or `regenerateOf` integer), item read via `readItem`, then a
`ReadableStream` of SSE frames from `runChatTurn` events (`event: <kind>\ndata: <json>\n\n`), headers
`content-type: text/event-stream`, `cache-control: no-store`. Refusals before streaming answer one SSE frame
(`paused`/`error` with the fixed reason) and close. `request.signal` and the stream's `cancel()` abort the turn.

**Contract**: frames `meta`, `delta`, `done`, `stopped`, `paused`, `error`; a frame's `data` never carries an error
message, path or env value — only fixed words, ids, ISO times and model text.

#### 2. Thread actions

**File**: `src/app/items/[id]/chat/actions.ts` (new), `src/app/items/[id]/chat/actions.test.ts` (new)

**Intent**: Server Actions, each calling `requireSession` first: `createThreadAction(itemId)` (title „Nowy wątek”),
`renameThreadAction(threadId, title)`, `setPinnedAction(threadId, pinned)`, `stopTurnAction(turnId)`; each delegates to
the `src/core/db/chat.ts` / `src/core/chat/turn.ts` function (FR-015) and revalidates the item page.

**Contract**: titles 1–80 chars after trim, else a fixed `invalid_title` answer; unknown thread → `not_found`.

#### 3. Packaging and container flags

**File**: `next.config.ts`, `deploy/systemd/ai-digest-run.sh` (`PORTAL_FLAGS`, header comment), `scripts/image-smoke.sh`
(`portal_flags`, a new check), `deploy/README.md` § 16

**Intent**: `serverExternalPackages: ["@anthropic-ai/claude-agent-sdk"]` (trace include if the build does not carry
its JS); both flag sets gain `--tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000`,
`-e CLAUDE_CONFIG_DIR=/home/node/.claude`, `-e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1` and `--memory 1g` (was
512m). `/tmp` stays without `exec` unless the new smoke check proves the CLI needs it (then add it to both sets and
record the evidence in the handoff). The new image-smoke check runs, under `portal_flags` from `/app/portal`, a node
script that imports the SDK through the portal's own resolution, resolves the binary with `resolveClaudeExecutable`,
runs it with `--version` (exit 0) and runs one `query` with no token on the internal network expecting an auth or
network failure, not a spawn error (`ENOENT`, `EACCES`, `EROFS`, `ENOEXEC`). § 16 documents the token as an optional
`portal.env` name, the widened blast radius, and the memory value.

**Contract**: `PORTAL_FLAGS` ≡ `portal_flags` (existing equality test); smoke line `PASS: portal starts the bundled
Claude CLI under the server flags`.

#### 4. Readiness line and local servers

**File**: `src/core/portal/readiness.ts`, `src/core/portal/readiness.test.ts`, `deploy/readiness-fixtures.ts`,
`scripts/portal-local.sh`, `scripts/portal-local.test.ts`, `tests/e2e/portal-readiness.anon.spec.ts`,
`playwright.config.ts`

**Intent**: `checkReadiness` appends `chat=enabled|disabled|fake` (from `chatAvailability`'s config part only; never
in `problems`, never flips `ready`); one fixture row carries the line. `portal-local.sh serve` unsets
`CLAUDE_CODE_OAUTH_TOKEN` and `ANTHROPIC_API_KEY` and points `CLAUDE_CONFIG_DIR` at an empty `mktemp -d` directory it
removes on exit. The Playwright `webServer` env sets `AI_DIGEST_CHAT_FAKE=1` and `AI_DIGEST_E2E_DIR` (the run dir);
the readiness spec expects `chat=fake`.

**Contract**: readiness lines order: existing lines, then `chat=`; the fixture row's expected `ready`/`problems` equal
the row without the line.

### Success Criteria:

#### Automated Verification:

- Red first, then green: `route.test.ts` (401 without a session; 400 on a bad body; refusal frame for each guard; frames in order with a fake turn; `request.signal` abort reaches the turn's controller; no frame contains an injected error message), `actions.test.ts` (each action calls `requireSession`; rename bounds; pin), `readiness.test.ts` (`chat=` present, `ready` and status unchanged with chat disabled), `portal-local.test.ts` (served process env has no `CLAUDE_CODE_OAUTH_TOKEN` and a fresh `CLAUDE_CONFIG_DIR`); first confirm both `src/app` test files are collected (`vitest list` shows them) — a test outside `include` is silently green
- Compatibility test: `deploy/ops/ad-ops.test.ts`, `deploy/systemd/ai-digest-run.test.ts` and `scripts/prod-verify.test.ts` pass over the readiness fixtures including the new `chat=` row with no change to `ad-ops-root`, the wrapper parser or `prod-verify.sh`
- Deliberate breaks, each red then restored: delete the `requireSession` call from one action (the `actions.test.ts` case red — meta-check: proves the `src/app` tests actually run under the widened `include`); put `chat=disabled` into `problems` (the readiness "ready unchanged" case red); remove the `CLAUDE_CODE_OAUTH_TOKEN` unset from `portal-local.sh` (its test red)
- Image: `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` prints `ALL PASSED` with the new `PASS: portal starts the bundled Claude CLI under the server flags`; break: drop the `/home/node` tmpfs from both flag sets → the new check red, restored; shellcheck (AGENTS.md command) exits 0 over the changed `ai-digest-run.sh`, `image-smoke.sh`, `portal-local.sh`
- Gate counts: Vitest = baseline + 2 files, tests baseline + the new cases; local gate green including `pnpm exec playwright test` (baseline 26 passed, unchanged count, readiness spec now expects `chat=fake`) and `scripts/portal-local.sh smoke 3100`; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] `AI_DIGEST_CHAT_FAKE` and `AI_DIGEST_E2E_DIR` appear nowhere in `deploy/`, `Dockerfile` or `portal.env` docs; the route and actions never import `src/core/chat/e2e-query.ts` except through `chatQueryFor`
- [reviewer] (CI at ship) `image` log of `scripts/ci-local.sh --log <ship sha> image` has `PASS: portal healthy under the server flags` and `ALL PASSED` (both seen in `--log 348f19aaf598b41564b222e343539fb583548d08 image`) and a line matching `^PASS: portal starts the bundled Claude CLI`
- [human] Owner decision: allow `CLAUDE_CODE_OAUTH_TOKEN` in `/opt/ai-digest/portal.env` (reverses runbook § 16 least privilege: a portal compromise could spend the subscription)
- [human] After the reinstall (Phase 1 row): add the token to `portal.env`, restart the portal unit (§ 16 step 5); `/api/health/ready` through `ssh ad-ops status` stays `portal_ready=yes`
- [human] Measure the portal container's peak memory during one live turn on the server (`docker stats ai-digest-portal`) and set the smallest `--memory` that passes in `PORTAL_FLAGS` and `portal_flags` (shared server; 1g is the shipped guess)

---

## Phase 4: Chat pane — threads and refusal states

Driver: impl
Driver why: rendered UI over the Phase 3 actions; the states are proved by the visual gate and Phase 6, not by a unit test leading the markup.
Full e2e in phase gate: yes

### Overview

The item page gains the pane with the thread disclosure, the selected thread's history and every non-streaming state;
new/rename/pin work through the Phase 3 actions.

### Changes Required:

#### 1. Page wiring

**File**: `src/app/items/[id]/page.tsx`

**Intent**: `Detail` also reads `listThreads`, the selected thread (`?thread=<id>` search param, default the first in
order; a thread of another item or unknown id → no selection) and `chatAvailability`, inside the same request-time,
session-checked pass, and renders `ItemDetailView` and a `ChatPane` in a two-column layout at `xl` (stacked below).
Props are serialisable (no `Date`, no functions); the pane column width is a new token in `globals.css` `@theme`.

**Contract**: `ChatPaneProps = { itemId; threads: ThreadSummary[]; selected: { id; title; pinned; messages:
MessageView[] } | null; availability: { state; until?: string } }`.

#### 2. Pane, thread picker, message list

**File**: `src/app/items/[id]/chat/chat-pane.tsx`, `thread-picker.tsx`, `message-list.tsx` (new, `"use client"` only
where state is needed), `change.md` (DESIGN-GAP rows)

**Intent**: Reuse `Card`, `EmptyState`, `Button`, `Input`. Thread picker: a `<details>` disclosure „Wątki tego
materiału (n)” listing titles with a pin state and links `?thread=<id>`; „Nowy wątek”; inline rename with
„Zapisz”/„Anuluj”; „Przypnij”/„Odepnij”. Message list: „Ty”/„Claude”, plain text (`whitespace-pre-wrap`), a status line
for `stopped` („Zatrzymano. Zachowano częściową odpowiedź.”), `interrupted` („Połączenie przerwane. Zachowano
otrzymany tekst.”), `error`, `paused`; older versions of an answer under a disclosure „Poprzednie wersje (n)”. State
blocks: disabled, no context („Brak gotowego kontekstu” / „Zapisane rozmowy pozostają dostępne. …”), run active,
window, paused (with the Warsaw time it ends), budget. One `aria-live="polite"` status region. Every copy not in
`SCREENS.md` carries a `DESIGN-GAP` comment and a `change.md` row; the run's proposed copy: „Rozmowa niedostępna:
portal nie ma dostępu do subskrypcji.”, „Rozmowa wstrzymana: biegnie przebieg z harmonogramu.”, „Rozmowa wstrzymana
przed zaplanowanym przebiegiem (do HH:MM).”, „Rozmowa wstrzymana: limit subskrypcji (do HH:MM).”, „Dzisiejszy limit
rozmów wykorzystany.”.

**Contract**: tokens only (`scripts/ui-literals.test.ts` without a new exception); no import of `src/core/**` in a
client component; links and buttons ≥ 44 px targets like the existing views; „Wyloguj” stays visible at 400 px.

### Success Criteria:

#### Automated Verification:

- `scripts/ui-literals.test.ts` green over the new files without a new exception
- Deliberate break: put a literal colour class in `message-list.tsx` → `ui-literals.test.ts` red, restored (meta-check: the guard covers the new directory)
- Gate counts: Vitest files and tests = baseline (no new test file); local gate green including `pnpm exec playwright test` (26 passed, unchanged) and smoke 3100; ports free after

#### Manual Verification:

- [reviewer] DESIGN-GAP comment in each file with invented copy and a matching `change.md` row; no `src/core/**` import in a `"use client"` file
- [visual] Screenshots on the visual port 3101 against the E2E-seeded root (fake query), light and dark, desktop 1280 and 400 px, states: thread list closed and open with a pinned thread, saved thread with `complete`/`stopped`/`interrupted` answers and a „Poprzednie wersje” disclosure, inline rename, no-context item with a saved thread, disabled (server without the fake), run-active (marker file in the seeded root), paused

---

## Phase 5: Composer and streaming; seam sweep

Driver: impl
Driver why: client streaming behaviour over the built route; its risk lives in the rendered browser and is proved by Phase 6 and the visual gate.
Full e2e in phase gate: yes

### Overview

The owner can type or pick a starter prompt, send, watch the reply stream, stop it, regenerate it; then a sweep
aligns docs and leftovers with the new data and process boundaries.

### Changes Required:

#### 1. Textarea control

**File**: `src/components/ui/textarea.tsx` (new)

**Intent**: Port `designs/src/components/ui/textarea.tsx` onto the tokens of `input.tsx` (same focus ring, sizes).

**Contract**: forwards native props; no literal colour.

#### 2. Composer and stream client

**File**: `src/app/items/[id]/chat/composer.tsx` (new), `chat-pane.tsx`

**Intent**: Composer with „Twoje pytanie”, starter prompts (verbatim from `SCREENS.md`) as underlined text buttons in
an empty thread that fill the composer, „Wyślij”. Sending `fetch`es the route and reads frames with `getReader()`;
deltas append as received; „Generowanie odpowiedzi…” and „Zatrzymaj” while streaming; Stop aborts the fetch and calls
`stopTurnAction`; a dropped stream marks the answer „Połączenie przerwane…”; „Wygeneruj ponownie” on the last answer
posts `regenerateOf`. While streaming, thread switching, new thread and a second send are disabled. Drafts kept per
thread (component state + `sessionStorage`, try/catch). No auto-scroll once the user scrolled up. After `done`,
`stopped`, `paused` or `error` the page refreshes (`router.refresh()`) to show the persisted turn; the status region
announces „Odpowiedź gotowa.” / stopped / error once.

**Contract**: SSE frame names from Phase 3; the thread id from `meta` updates the URL (`?thread=`) without a reload.

#### 3. Seam sweep

**File**: `AGENTS.md`, `deploy/README.md`, `context/changes/item-chat/change.md`, `context/changes/item-chat/follow-ups/review-fixes.md` (new)

**Intent**: `AGENTS.md` names `chat.db`, its track, the store, `src/core/chat/`, the route, the readiness `chat=`
line, the run-active marker and the E2E fake guard; the „never a write” sentence about `root/data` names `chat.db` as
the exception; its Vitest command line names `src/app/**` among the test globs (Phase 3 widened `include`). Grep for leftovers: `portal.env` „seven names” wording, `512m` in docs, `SNAP_FILE_RE` copies, any
`TODO` in new files. Follow-ups: Markdown rendering + code copy (`Trigger: S-05`), revisit the usage API when stable
(`Trigger: SDK upgrade`).

**Contract**: docs only besides the two components above.

### Success Criteria:

#### Automated Verification:

- `scripts/ui-literals.test.ts` green; seam-sweep greps (`rg -n "512m|seven names|siedem" deploy/README.md AGENTS.md` shows only intended text; `rg -n "TODO" src/core/chat src/app/items src/app/api/items` empty)
- Deliberate break: unwire `request.signal` from the turn's controller in the route → `route.test.ts`'s abort case red, restored (meta-check: Phase 6's browser Stop test is not written yet, so this keeps the server-side abort Stop relies on proved after the client wiring)
- Gate counts: Vitest files and tests unchanged from Phase 4; local gate green including `pnpm exec playwright test` (26 passed) and smoke 3100; ports free after

#### Manual Verification:

- [reviewer] Seam sweep: `AGENTS.md` and the runbook describe `chat.db`, the marker, `PORTAL_FLAGS` changes and the fake guard; `follow-ups/review-fixes.md` has the two rows with `Trigger:` lines
- [visual] Screenshots on 3101 (fake query), light and dark, 1280 and 400 px: empty thread with starter prompts, a filled draft, streaming („Generowanie odpowiedzi…”, „Zatrzymaj”), complete, stopped, error, paused after `[e2e:limit]`
- [human] First live turn in production after the token is added: the reply streams, Stop ends it, `ssh ad-ops runs` shows no `portal: request_error` line
- [human] Owner confirms the run's product defaults (none is in the PRD's text): daily budget `CHAT_DAILY_TURNS` 30, the quiet windows, pausing already at `allowed_warning`, plain-text answers (Markdown deferred to S-05), no thread delete, regenerate versions under „Poprzednie wersje (n)”, `CHAT_MODEL` = `SUMMARY_MODEL`, and the DESIGN-GAP copy; any change becomes a follow-up

---

## Phase 6: E2E — chat turns, stop, refusals and saved threads

Driver: e2e
Driver why: streaming, Stop cancelling server work and the run-active refusal cross auth, the route and `chat.db` and exist only in the running portal, built by Phases 3–5; no chat risk id in `test-plan.md` (closest: #7 secrets never shown, #5 transcript is data), so specs use the slug `item-chat-turns`; contract E2E=on.
Full e2e in phase gate: yes

### Overview

Prove in the browser what unit tests cannot: a turn streams and persists, Stop frees the server, refusals are visible,
saved threads of a no-context item stay readable, and the route is closed to anonymous callers.

### Changes Required:

#### 1. Seed and specs

**File**: `tests/e2e/support/engine-seed.ts`, `tests/e2e/support/seed-constants.ts`, `tests/e2e/item-chat.spec.ts`
(new), `tests/e2e/item-chat.anon.spec.ts` (new)

**Intent**: The seed writes one saved thread (user question + `complete` answer) for the no-transcript item through
`src/core/db/chat.ts`. `item-chat.spec.ts` (serial, limit case last): `item-chat-turns: a question streams and stays
after reload`; `…: Stop keeps the partial answer and a new question starts at once`; `…: regenerate keeps the previous
version`; `…: a no-context item shows its saved thread and refuses a new one`; `…: a run-active marker refuses a turn
with the visible reason` (the spec writes and removes `root/data/run-active` in the E2E root, the wrapper's interface);
`…: a limit reply pauses chat with the visible reason`. `item-chat.anon.spec.ts`: POST to the route without a session
answers 401 and the item page redirects to `/login`.

**Contract**: rules in `.claude/skills/10x-e2e/references/e2e-quality-rules.md`; role/name locators like
`tests/e2e/item-page.spec.ts`; assertions inside the chat pane region, not page-wide; the token is unset by
`portal-local.sh` (Phase 3), so only the guarded fake runs.

### Success Criteria:

#### Automated Verification:

- Single specs green: `pnpm exec playwright test tests/e2e/item-chat.spec.ts` and `tests/e2e/item-chat.anon.spec.ts`
- Deliberate breaks, each red then restored (quoted in handoff §3): make `stopTurn` a no-op and drop the `request.signal` wiring → the Stop test red (meta-check: the follow-up question is refused `busy`, so the red is server work still running, not the UI); ignore the marker in `chatAvailability` → the run-active test red
- Full suite: `pnpm exec playwright test` = baseline 26 + the new tests passed; local gate green; ports 3102, 3103 free after

#### Manual Verification:

- [reviewer] Specs assert inside the chat pane; the seed change leaves other specs' expectations intact; no spec depends on a real token or network

---

## Testing Strategy

### Unit Tests:

- Store and track (`chat.test.ts`), backup with/without `chat.db`, adapter outcomes and the no-retry rule, context
  fencing and caps, guard order and windows, the turn's stop paths and pause, route frames and auth, actions, query
  source guard, readiness line, `portal-local.sh` env.

### Integration Tests:

- Shell scripts under Vitest (`ai-digest-run.test.ts`, `ai-digest-pull.test.ts`, `ad-ops.test.ts`,
  `prod-verify.test.ts`) over the shared readiness fixtures; image smoke under the server flags; installer container
  test at CI.

### Manual Testing Steps:

1. Visual gate for Phases 4 and 5 (states listed in their rows).
2. After the merge: reinstall, pull script, owner decision, token, live turn, memory measurement (the `[human]` rows,
   in that order).

## Performance Considerations

One CLI child per turn, one turn per process; the item page adds one small `chat.db` read. The 60 000-character
context per turn costs subscription quota; the daily budget (30) and the pause bound it. Memory raised to 1g pending
the server measurement.

## Migration Notes

New file `<root>/data/chat.db`, track `src/core/db/chat-migrations/` 0001; the previous image never opens it (rollback
safe like `runs.db`). The engine track and `portal.db` are unchanged. Server: the reinstall (§ 15) brings the marker,
the new `PORTAL_FLAGS` and the backup regexes; until then the window guard alone covers runs, and chat cannot create
`chat.db` without the token, so old scripts never see it.

## References

- Research: `context/changes/item-chat/research.md`; change: `context/changes/item-chat/change.md`
- Format examples: `context/archive/2026-11-15-portal-audit-fixes/plan.md`, `context/archive/2026-11-13-item-browse-and-page/plan.md`
- Adapter pattern: `src/core/summarise/agent.ts` `createAgentSummariser`; SDK types `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`
- Design: `designs/docs/SCREENS.md` § „Chat threads and generation”; board https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco; `context/archive/2026-11-14-portal-theme-refresh/theme-values.md`

## Open Risks & Assumptions

- `resetsAt` unit and `utilization` scale are undocumented; the stop rule uses `status`, and the pause falls back to
  5 h.
- Whether the standalone server fires `request.signal` on disconnect is unproven; `stopTurnAction` is the guarantee.
- The CLI's memory under a real turn is unmeasured locally (no token in tests); 1g is a guess until the `[human]` row.
- The quiet windows assume today's timer times; a timer change must update `QUIET_WINDOWS` (reviewer row in Phase 2).
- `allowed_warning` stops chat early by design; if the SDK emits it often, the owner may see frequent pauses.

## Known risks

(Added by the plan review, `reviews/plan-review.md`.)

- A chat failure in production (`auth`, `error`, a `limit` pause) is visible only in the pane: `ssh ad-ops runs`
  filters `portal:` lines by an allowlist in the installed `ad-ops-root` (`request_error`, `db=`, …), and this slice
  changes no ops script. Row 5.6 can therefore prove only the absence of `request_error`. Would change: a later ops
  slice adding a `portal: chat=` journal word.
- The home pull script is copied by hand (row 1.8). If the owner adds the token before that copy, the first snapshot
  with `data/chat.db` fails the home pull (the server-side backup stays ok). The `[human]` rows carry the order.
- Phase 3 is still the largest phase (route, actions, packaging, image smoke, readiness, full E2E); the image-smoke
  check is the part most likely to need iteration (binary resolution, `/tmp` exec). If its agent runs out of context,
  the split point is item 3 (packaging and image smoke) as a separate phase.

## Autonomous decisions

- **Six phases: 3 tdd, 2 impl, 1 e2e.** The UI is split in two because the pane needs five new components (> ~3); the
  research's guards phase is merged into the core turn phase. Rejected: research's
  separate guards phase (7 phases with the UI split). Would change: Phase 2 too large for one agent. Plan review
  (2026-11-15) rebalanced without adding a phase: the wrapper marker moved to Phase 1 (same script and test file as the
  backup regexes), the query source and E2E fake moved from Phase 3 to Phase 2 (pure core code the guard depends on).
- **`chat.db` in `root/data` with its own track** (from research). Rejected: `portal.db` 0002, engine 0009. Would
  change: an owner rule that the portal never writes `root/data`.
- **Snapshot `chat.db` only when it exists; create it only on the first turn.** Why: old root/home scripts reject an
  extra file; this keeps old-script + new-image working until the reinstall. Rejected: always snapshotting (an empty
  file would break backups between deploy and reinstall). Would change: the reinstall becoming part of the deploy.
- **Stop at any `rate_limit_event` status other than `allowed`** (includes `allowed_warning`), pause until `resetsAt`
  or +5 h, never retried; plus a daily budget of 30 turns and quiet windows. Rejected: the experimental usage API;
  stopping only at `rejected` (would eat the headroom the 05:00 summarise needs). Would change: a stable usage API or
  the owner tuning the budget.
- **Run-active = wrapper marker + quiet windows; all locked modes count** (backup and check too, for one simple rule).
  Rejected: mounting `.run.lock`, a start row in `runs.db`. Would change: the maintainer refusing the wrapper change.
- **E2E-only scripted `query` behind three conditions, feeding the real adapter.** Why: E2E=on and the visual gate need
  streaming, Stop and limit states without the subscription. Rejected: a fake `claude` executable (stream-json protocol
  re-implementation), no streaming E2E at all (Stop-cancels-server-work would be unproven in the browser). Would
  change: a reviewer finding a path that sets both env names in production.
- **Stop = fetch abort + `stopTurnAction`.** Why: disconnect propagation in the standalone server is unproven.
  Would change: Phase 6 proving `request.signal` alone suffices (the action can stay as belt and braces).
- **`--memory 1g`, `/tmp` without `exec` until the smoke proves otherwise; `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`
  like the engine.** Would change: the `[human]` memory measurement or a spawn error in the smoke.
- **Plain-text answers, Markdown rendering deferred** (follow-up, Trigger S-05). Why: safe with incomplete Markdown,
  no new dependency in the client. Would change: owner asking for rendered answers in this slice.
- **Regenerate versions under a „Poprzednie wersje (n)” disclosure** instead of a version switcher (DESIGN-GAP).
  Would change: owner copy/design.
- **Thread created on the first send, titled from the question; „Nowy wątek” creates an empty thread titled „Nowy
  wątek” only when the action is used.** Would change: owner preferring auto-titles only.
- **No thread delete.** SCREENS.md lists new, rename and pin only. Would change: owner request.
- **`CHAT_MODEL` = `SUMMARY_MODEL`.** One pinned model. Would change: owner wanting a cheaper chat model.
- **No decision goes against the PRD's literal text**; the token in the portal is an owner decision recorded as a
  `[human]` row in Phase 3, not taken here.
- **Follow-up F-02 #1 not taken** (backup timer alarm): the backup set gains an optional file, the timer check is
  untouched. Would change: the owner wanting it in this slice.
- **Roadmap S-04 → `planning`** (skill step), committed with the plan.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: `chat.db` track, store and backup coverage

#### Automated

- [x] 1.1 Red first, then green: chat store, backup verify, run-backup with and without chat.db, wrapper and pull regex cases, wrapper marker cases — 102c6e9
- [x] 1.2 Compatibility test: old-image snapshot under new scripts, new-image snapshot without chat.db keeps today's file set, wrapper mode cases unchanged apart from the marker — 102c6e9
- [x] 1.3 Deliberate breaks: always write chat.db, marker kept after die, marker removed on lock busy — each red then restored — 102c6e9
- [x] 1.4 Shellcheck exits 0 — 102c6e9
- [x] 1.5 Gate counts baseline + delta; local gate green (E2E skipped) — 102c6e9

#### Manual

- [x] 1.6 [reviewer] One-transaction migration; no other track touched; readers never call openDatabase — aea263c
- [x] 1.7 [reviewer] (CI at ship) ops-check log has systemd units verified and ALL PASSED — CI ci-local@8b4679d
- [x] 1.8 [human] Reinstall deploy/ and update the home pull script before the chat token; next backup and pull ok — decyzja właściciela 2026-11-18: reinstalacja deploy/ i skrypt pull zrobione, pull ok

### Phase 2: Core turn — adapter, context, guards and the run-active marker

#### Automated

- [x] 2.1 Red first, then green: adapter, context, guards, turn and query source cases — 9215f4a
- [x] 2.2 Compatibility test: no-marker guard answers by window alone — 9215f4a
- [x] 2.3 Deliberate breaks: retry on limit, token check dropped, fake outside the E2E root — each red then restored — 9215f4a
- [x] 2.4 Gate counts baseline + delta; local gate green (E2E skipped) — 9215f4a

#### Manual

- [x] 2.5 [reviewer] No API-key read beyond presence, no secret printed, no loop on limit or auth; chat.md Polish and fenced — aea263c
- [x] 2.6 [reviewer] Quiet windows match the timer files — aea263c

### Phase 3: Server surface — route, actions, packaging, readiness and image smoke

#### Automated

- [x] 3.1 Red first, then green: route, actions, readiness and portal-local cases; src/app tests collected — b9158c2
- [x] 3.2 Compatibility test: ad-ops, wrapper and prod-verify tests pass over the fixtures with the chat= row, parsers unchanged — b9158c2
- [x] 3.3 Deliberate breaks: requireSession dropped from an action, chat in problems, token not unset — each red then restored — b9158c2
- [x] 3.4 Image smoke ALL PASSED with the bundled Claude CLI check; break without the home tmpfs red, restored; shellcheck 0 — b9158c2
- [x] 3.5 Gate counts baseline + delta; local gate green incl. full E2E (26 passed) and smoke 3100; ports free — b9158c2

#### Manual

- [x] 3.6 [reviewer] Fake env names absent from deploy/, Dockerfile and portal.env docs; e2e-query only via chatQueryFor — aea263c
- [x] 3.7 [reviewer] (CI at ship) image log has portal healthy under the server flags, the bundled Claude CLI line and ALL PASSED — CI ci-local@8b4679d
- [x] 3.8 [human] Owner decision: allow CLAUDE_CODE_OAUTH_TOKEN in portal.env — decyzja właściciela 2026-11-18: token dozwolony w portal.env
- [x] 3.9 [human] After the reinstall add the token, restart the portal; portal_ready=yes — decyzja właściciela 2026-11-18: portal_chat=enabled reason=none, ready=yes
- [x] 3.10 [human] Measure portal memory during a live turn and set the smallest passing --memory in both flag sets — decyzja właściciela 2026-12-01: --memory 1g zostaje; brak oom= w liniach dziennych 29.11–01.12, licznik oom= (próg 1) wykryje niedobór (H-014)

### Phase 4: Chat pane — threads and refusal states

#### Automated

- [x] 4.1 ui-literals test green over the new files without a new exception — 431f0d7
- [x] 4.2 Deliberate break: literal colour in message-list → ui-literals red, restored — 431f0d7
- [x] 4.3 Gate counts unchanged; local gate green incl. full E2E (26 passed) and smoke 3100; ports free — 431f0d7

#### Manual

- [x] 4.4 [reviewer] DESIGN-GAP comments with change.md rows; no src/core import in client files — 46c721d
- [x] 4.5 [visual] Thread list, saved answers, versions, rename, no-context, disabled, run-active, paused — light and dark, 1280 and 400 px — d3d2cd5, reviews/visual-review.md

### Phase 5: Composer and streaming; seam sweep

#### Automated

- [x] 5.1 ui-literals green; seam-sweep greps clean — 818ceaa
- [x] 5.2 Deliberate break: route abort unwired → route abort case red, restored — 818ceaa
- [x] 5.3 Gate counts unchanged from Phase 4; local gate green incl. full E2E (26 passed) and smoke 3100; ports free — 818ceaa

#### Manual

- [x] 5.4 [reviewer] Seam sweep: AGENTS.md and runbook describe chat.db, marker, flags, fake guard; follow-ups with Trigger lines — 46c721d
- [x] 5.5 [visual] Empty thread with starters, draft, streaming, complete, stopped, error, paused — light and dark, 1280 and 400 px — d3d2cd5, reviews/visual-review.md
- [x] 5.6 [human] First live turn in production streams and stops; no request_error line in ad-ops runs — decyzja właściciela 2026-11-18: żywe tury w produkcji (meta backupu chat_messages=13)
- [x] 5.7 [human] Owner confirms the product defaults: budget, windows, allowed_warning pause, plain text, no delete, versions, model, DESIGN-GAP copy — decyzja właściciela 2026-11-18: akceptuję, zmiana w razie potrzeby jako follow-up lub /settings

### Phase 6: E2E — chat turns, stop, refusals and saved threads

#### Automated

- [x] 6.1 Single specs green: item-chat.spec.ts and item-chat.anon.spec.ts — 2481299
- [x] 6.2 Deliberate breaks: stop no-op → Stop test red; marker ignored → run-active test red; restored — 2481299
- [x] 6.3 Full suite baseline 26 + new tests passed; local gate green; ports free — 2481299

#### Manual

- [x] 6.4 [reviewer] Specs assert inside the chat pane; seed leaves other specs intact; no real token or network — 46c721d
