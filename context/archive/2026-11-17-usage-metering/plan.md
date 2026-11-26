# usage-metering Implementation Plan

## Overview

Non-roadmap change `fix:usage-metering` (ships before S-08). Every Claude call is measured: the nightly `summarise`
(videos and posts, **every attempt**), chat turns, team-summary generations and settings previews. Each call writes one
row to a new store `<root>/data/usage.db`: tokens (input, output, cache read, cache creation) and the SDK's
`total_cost_usd`. That USD figure is the SDK's API-price estimate, **not a bill**: the subscription charges nothing per
call, and every surface that shows USD says so. On top of the measurements, the chat gets a token pool, **per thread** and
**per Warsaw day**, sized in `/settings` with no deploy. The pool refuses a turn **before** the call, with a visible reason;
it never retries and never loops. Share generations and previews count against the day pool only. `CHAT_DAILY_TURNS`
(30) stays as an extra guard. The nightly `summarise` is never gated by the pool. `build-digest` and `send` call no
model; the digest's cost is the sum of the week's summaries.

Owner decisions (2026-11-17, binding): tokens + USD; a pool per thread and per day, editable in `/settings`; measure
first and start cautiously; `CHAT_DAILY_TURNS` kept; the USD is the SDK's API-price estimate.

## Current State Analysis

Grounded in `research.md` (a)–(f) at `18feda2`. Re-checked for this plan on `0860c12`:

- **Capture.** Each of the four adapters sees the SDK `result` message in one branch:
  - `src/core/summarise/agent.ts` `createAgentSummariser` → `attempt`: keeps `modelUsage`/`total_cost_usd` on success
    only. `MAX_ATTEMPTS` 2, so the first attempt's numbers are lost.
  - `src/core/chat/agent.ts` `createChatAgent`: drops usage. Share reuses this adapter.
  - `src/core/settings/preview-agent.ts` `createPreviewAgent`: drops usage.
  - Stop, deadline and a rejected `rate_limit_event` all end before any result.
  - Chat streams `includePartialMessages: true`, so `message_start`/`message_delta` usage is visible. Preview does not
    stream partial messages.
  - The E2E fake `src/core/chat/e2e-query.ts` `createE2eQuery` yields results without usage.
- **Guards.** `src/core/chat/guards.ts`:
  - `restRefusal` checks `run_active` → `window` (skipped for the fake) → `paused` → `budget` (turns + generations +
    previews ≥ `CHAT_DAILY_TURNS` since `warsawMidnight`).
  - `chatAvailability` (chat, share) and `runAvailability` (preview) both end in `restRefusal`.
  - A store fault throws, and each caller refuses `unavailable`.
  - Three `refuse()` functions hard-code the four `paused` words: `turn.ts`, `share.ts`, `settings/preview.ts`.
- **Settings.** `src/core/db/settings.ts` `settings` is a key/value table. `readSettingsState` picks known keys and
  ignores the rest, and so does the previous image. `setModel` in `src/core/settings/operations.ts` is the operation
  shape. `src/core/sources/operations.ts` `FILTER_BOUNDS`/`setFilters` is the bounds shape. `src/core/run-settings.ts`
  `show`/`set-filters` is the CLI shape.
- **ARTIFACT GAP closed (read for this plan).**
  - `src/app/items/[id]/chat/use-chat-stream.ts` reads the `done` frame as a bare end (`end = "done"`, no data). The
    pane's `onEnd` in `chat-pane.tsx` `ChatPane` calls `router.refresh()` after **every** end. A meter rendered from
    server props therefore updates without any frame change, and the `done` frame stays as it is (decision 2).
  - `src/core/db/settings.ts` `finishPreview` only sets `status`/`ended_at` on the `previews` row. The preview's usage row
    goes to `usage.db` keyed by `preview_id`, so `finishPreview` is not changed.
- **Backup chain.**
  - `src/core/run-backup.ts` snapshots each optional store only `if (existsSync(path))`.
  - The installed `deploy/systemd/ai-digest-run.sh` `SNAP_FILE_RE`/`SUMS_LINE_RE` and `deploy/home/ai-digest-pull.sh`
    `SUMS_LINE_RE` accept only `data/(ai-digest|chat|share|settings)\.db`. An unknown staged file is
    `publish_fail "unexpected staged file"` (exit 3).
  - Timers: backup at 03:30, daily at 05:00. The first nightly `summarise` after a deploy creates `usage.db` with no
    owner action.
- **Journal.** `deploy/ops/ad-ops-root` keeps whole allow-listed `portal:` lines. ` tokens=<n>` on `chat_turn=`,
  `share_generate=` and `settings_preview=` passes the installed filter. A new head `usage_db=` is dropped until a
  reinstall.
- **E2E.** `tests/e2e/support/engine-seed.ts` `seedEngineRoot` deletes `share.db`/`settings.db` (not `chat.db`).
  `playwright.config.ts` chains the projects `chromium` → `share` → `settings`.

## Desired End State

- `usage.db` (track `src/core/db/usage-migrations/0001_usage.sql`) holds one row per Claude call.
  - It is created lazily by the first writer (the engine's `summarise` or the portal's chat, share or preview).
  - Readers answer empty when the file is absent.
  - It holds no prompt, transcript, question or answer text.
- `pnpm run summarise`:
  - writes one row per attempt, including failures, retries and `--force`, with `prompt_sha256` and `model`;
  - gains ` tokens=<n|-> cost_usd=<x|-> usage=<ok|record_failed>` at the end of its summary line;
  - keeps its exit code whatever the store does.
- Chat, share and preview record their call:
  - `measured=full` from the result;
  - `measured=partial` for a chat turn that ended before a result, taken from the last stream usage;
  - `measured=none` otherwise, with NULL tokens, never 0.
  - Their journal lines gain ` tokens=<n>` when a sample was seen before the line was logged.
- Pool:
  - The keys are `chat_pool_thread_tokens` (default 200 000, 10 000–5 000 000) and `chat_pool_day_tokens` (default
    1 000 000, 50 000–50 000 000) in `settings.db` `settings`. A thread size above the day size is refused.
  - The refusals are `pool_thread` (chat turns: the thread's chat tokens ≥ the thread size) and `pool_day` (chat, share,
    preview: today's chat+share+preview tokens ≥ the day size). Both are checked before the call. The turn that crosses
    the line finishes.
  - Each refusal is a `paused` frame with copy. `pool_day` carries `until` = the next Warsaw midnight.
  - A fault in `usage.db` or `settings.db` refuses `unavailable` (fail-closed) and logs `usage_db=error` or
    `settings_db=error`.
- Surfaces:
  - `/settings` „Pula czatu” card with today's use.
  - Chat pane meter (this thread, today, ~USD with the not-a-bill note) and the refusal copy.
  - Dashboard „Zużycie Claude” card: today vs the day pool; last night's `summarise`; this ISO week's digest cost, with
    the sentence that `build-digest`/`send` call no model; 7 days per source.
  - `pnpm run usage [--week <YYYY-Www>]` (read-only).
  - `pnpm run settings set-pool <thread> <day>` and a `pool …` line in `settings show`.
  - Readiness `usage_db=absent|ok version=…|<word>` (informational).
- Backup: `usage.db` goes into the snapshot only when it exists **and** the step env has `AI_DIGEST_BACKUP_USAGE=1`.
  Only the new installed wrapper passes that. Meta: `usage_db=absent|not_requested` or `usage_user_version=`,
  `usage_calls=`. Both regexes accept `data/usage.db`.
- After a rollback to the previous image:
  - `usage.db` is untouched; the old image never opens it.
  - The pool keys are ignored, so chat is bounded by `CHAT_DAILY_TURNS` only.
  - The old image ignores the backup flag.

### Key Discoveries:

- One `query()` = one `result` = one row: every adapter runs `persistSession: false`, one query per call. The source of
  truth is `modelUsage` summed over models, with `usage` as the fallback. Crash results may be zeroed, so a row keeps
  `is_error` and `subtype` (`sdk.d.ts` `SDKResultError`).
- `withDeadline` lets an agent promise outlive the turn. The recorder therefore writes its row synchronously when called,
  and a late result is still recorded. The journal's ` tokens=` is what was seen by log time.
- The pane already refreshes server props after every end (`chat-pane.tsx` `onEnd` → `router.refresh()`). The meter
  needs no new frame data.
- `usage.db` is the first file with row writes from two containers. Both run as uid 1000 on the same bind-mounted
  `root/data`. WAL and `busy_timeout = 5000` come from `openDatabase`. Each write is one synchronous single-row INSERT.

## What We're NOT Doing

- No migration on any existing track: `ai-digest.db` stays at 8, and `chat.db`, `share.db`, `settings.db`, `runs.db` and
  `portal.db` are unchanged. The pool sizes are new kv keys.
- No change to the error classification or reason text of `src/core/summarise/agent.ts`. Its follow-ups are re-deferred
  (§ Follow-ups).
- No `Query.usage_EXPERIMENTAL…` API, no `maxBudgetUsd`, no estimate of the next turn's size, no mid-stream cut.
- No change to the `done` SSE frame, the chat route frames or `finishPreview`.
- No pool on the nightly `summarise`, and no pool word in the engine. The pool lives only in the portal guards.
- `CHAT_DAILY_TURNS` stays as it is (30, unchanged order before the pool).
- `[human]` candidates, not built: a cost line in the digest mail, per-item cost on the item page, a Friday cost alarm, a
  plan-utilisation gauge.
- No `usage_db=` word in the status or Friday parsers (`ad-ops-root` status, `ai-digest-run.sh` check). The readiness
  line is informational.
- The run never reinstalls `deploy/`, copies the pull script, adds the chat token or calls Claude live.

## Implementation Approach

The plan builds bottom-up, and each phase is green on its own:

1. The store and the pure extractor.
2. Capture in all four adapters, with the callers binding ids, plus the E2E fake and seed. From this phase on, the
   E2E portal writes `usage.db`.
3. The pool gate and the pool settings (core and CLI), plus the pool view states and refusal copy.
4. The visible surfaces: meter, cards, the `usage` CLI and readiness.
5. Backup (ii′), `deploy/` and the docs seam sweep.
6. Browser proofs and the visual gate.

The recorder is an optional injected callback, so no existing adapter test changes. A recorder fault is caught at the
call site and never reaches an outcome.

## Critical Implementation Details

- **Recorder isolation.** Every adapter wraps the recorder call in try/catch. The callers' recorder closures also catch,
  and they log once (`usage_db=error` in the portal; `usage=record_failed` on the engine summary line). An exception, a
  `SQLITE_BUSY` after 5 s or a `DB_TOO_NEW` must leave the outcome, the SSE frames, the journal status word and the exit
  code byte-identical to a run without a recorder.
- **Result branch first.** The recorder call is the first statement of each `m.type === "result"` branch, before any
  classification. Summarise calls it once per attempt, inside `attempt`. A `finally` records `none` (or `partial` for
  chat) exactly once when no result was seen. A per-call `seen` flag prevents a second row.
- **Pool check order.** `restRefusal` checks `run_active` → `window` → `paused` → `budget` → `pool_day`.
  `threadPoolRefusal` runs only for chat turns, after `chatAvailability` returns ok and `readThread` succeeds, before any
  message row is written. A new thread counts 0. The pool readers throw on a store fault; they never return 0 for one.
  `readSettingsState` `too_new|unreadable` becomes a throw, and `absent` gives the defaults.
- **Rollout (ii′) and the reinstall.**
  - Merge, then `scripts/prod-deploy-local.sh deploy <sha>`, then verify.
  - **Before the owner's reinstall:**
    - The engine and the portal write `usage.db` from the first nightly `summarise` or chat call.
    - The old installed wrapper never passes `AI_DIGEST_BACKUP_USAGE=1`, so `runBackup` leaves `usage.db` out. Meta has
      `usage_db=not_requested`, `SNAP_FILE_RE` never sees an unknown file, and `ai-digest.db`, `chat.db`, `share.db`
      and `settings.db` keep their nightly snapshots.
    - ` tokens=` fields reach `ssh ad-ops runs`; `usage_db=` lines are cut.
    - The data is not lost, but it is not yet off-server.
  - **After the reinstall** (runbook § 15 `rsync … deploy/` + `bash /root/ai-digest-deploy/ops/install-ops.sh`, `changed:`
    lists `ai-digest-run` and `ad-ops-root`) **and** the Pi copy in the same sitting (§ 17 `install -m 755
    ai-digest-pull.sh ~/ai-digest-pull.sh`):
    - the next 03:30 backup includes `data/usage.db` (meta `usage_user_version=1 usage_calls=<n>`);
    - the Pi verifies and acks it;
    - `usage_db=` lines reach `ssh ad-ops runs`.
  - **If the server is reinstalled but the Pi script is old:** each pull prints `pull: name=<n> rejected | SHA256SUMS
    line is not in the fixed shape`, exits 1 and acks nothing. The server's Friday check alarms `pull-stamp` after 72 h.
    Copying the script ends it at the next pull. There is no deadline otherwise.
- **Rollback (`scripts/prod-deploy-local.sh rollback <prev_sha>`, only after a verify exit 1).**
  - The previous image has no `usage-migrations` and never opens `usage.db`, so the file stays untouched.
  - It ignores `chat_pool_*` keys (`readSettingsState` picks known keys).
  - Chat, share and preview fall back to `CHAT_DAILY_TURNS` only.
  - The `summarise:` line loses ` tokens= cost_usd= usage=`.
  - With the new wrapper installed, the old image ignores `AI_DIGEST_BACKUP_USAGE`, so snapshots lack `usage.db` and
    still publish.
  - Roll-forward finds every row again.

## Phase 1: `usage.db` track, store and the usage extractor

Driver: tdd (no usage track, store or extractor exists; every case can fail first)
Full e2e in phase gate: no

### Overview

The store and the one definition of "the numbers of a call". Nothing writes it yet.

### Changes Required:

#### 1. Migration

**File**: `src/core/db/usage-migrations/0001_usage.sql` (new)

**Intent**: one forward-only transaction creating the call log.

**Contract**:
- Table `calls`:
  - `id INTEGER PRIMARY KEY`, `at TEXT NOT NULL` (ISO UTC).
  - `source TEXT NOT NULL CHECK (source IN ('summarise','summarise_post','chat','share','preview'))`.
  - Nullable ids: `item_id`, `thread_id INTEGER`, `message_id INTEGER`, `share_id INTEGER`, `preview_id INTEGER`,
    `turn_id TEXT`.
  - `attempt INTEGER`, `model TEXT`.
  - `outcome TEXT NOT NULL` (`ok|error_result|auth|limit|invalid|no_result|aborted|thrown`), `subtype TEXT`,
    `is_error INTEGER`.
  - `measured TEXT NOT NULL CHECK (measured IN ('full','partial','none'))`.
  - Nullable INTEGER `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_creation_tokens`.
  - `cost_usd REAL`, `num_turns INTEGER`, `duration_ms INTEGER`, `prompt_sha256 TEXT`.
- Indexes on `(at)`, `(thread_id)` and `(source, at)`.
- Every statement is `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` (plan-review F6). `migrate` in
  `src/core/db/open.ts` reads `user_version` outside the migration transaction, so two first writers (the engine and a
  portal turn whose `finally` straddles the wrapper's `run-active` marker) can both apply 0001; the second must not fail
  with "table calls already exists" (`MIGRATION_FAILED`).
- `at` is the row's write time (`now.toISOString()`, the call's end), compared as text with `since.toISOString()`. A call
  that straddles Warsaw midnight counts in the new day.

#### 2. Store

**File**: `src/core/db/usage.ts` (new)

**Intent**: the `db/settings.ts`/`db/share.ts` lazy-store pattern for the new file.

**Contract**:
- Handles and paths: `usageMigrationsDir` (the bundle-safe `join(dirname(fileURLToPath(import.meta.url)),
  "usage-migrations")` form), `usageDbPath(env)` under `engineRoot(env)`, one cached read-write handle per path,
  `readHandle` (null when absent), `writeHandle` (the only creator), `closeUsageDbs` (test helper).
- `recordCall(env, row, now)`: one synchronous INSERT.
- Readers: `sumTokensSince(env, since, sources)` and `sumThreadTokens(env, threadId)` (source `chat` only), each →
  `{ tokens, costUsd, calls, unmeasured }`. Tokens are the sum of the four counts over known values. An absent file gives
  zeros, and a fault throws.
- `usageReport(env, now)`: the totals Phase 4 needs, computed by the store.
- Engine CLI entries pass `{ AI_DIGEST_ROOT: root }`, never `process.env` (S-07 F2 rule).

#### 3. Extractor

**File**: `src/core/usage/extract.ts` (new; not in `chat/agent.ts`, so filters-prompts-model #12 does not fire)

**Intent**: one pure definition of a call's numbers for all adapters.

**Contract**:
- `usageOfResult(m)` → `{ measured: "full" | "none", model, input, output, cacheRead, cacheCreation, costUsd, numTurns,
  durationMs, isError, subtype }`.
  - It sums `modelUsage` over models. With no `modelUsage`, or an empty `{}` one, it falls back to `usage`. With neither
    it returns `measured: "none"` and all counts null, never 0.
  - A zeroed result is `measured: "none"` with null counts and null `costUsd` (plan-review F3): `is_error` true and all
    four counts 0 after the fallback. `sdk.d.ts` types both fields as required on `SDKResultSuccess` and `SDKResultError`
    and says crash/startup-error results "may carry zeroed values" (`startup_failure_reason` set). So "neither field" only
    happens with the E2E fake or an older producer. The real crash shape is "both present, all zero".
  - `model` is the single key of `modelUsage`, or the first key when there are several.
- `usageOfStream(sample)` → `measured: "partial"` with `costUsd` null. The sample is accumulated per message
  (plan-review F4): it starts from `message_start`'s `message.usage`, and each `message_delta` overlays only its non-null
  fields. `BetaMessageDeltaUsage` types `input_tokens`, `cache_read_input_tokens` and `cache_creation_input_tokens` as
  `number | null`, so "the last delta" alone can lose the input count. Chat runs `maxTurns: 1`, so there is one message.
- `poolTokens(u)` = input + output + cache read + cache creation over known values.
- `UsageRecorder` type: `(u: CallUsage & { outcome; attempt? }) => void`.

#### 4. Packaging

**File**: `next.config.ts`

**Intent**: trace the new track into the standalone build.

**Contract**: `src/core/db/usage-migrations/*.sql` is added to `outputFileTracingIncludes["/*"]`. The image-smoke line
moves to Phase 5 (plan-review F8), which is where the image is built and smoked.

### Success Criteria:

#### Automated Verification:

- Store and extractor cases green:
  - store: an absent file → readers answer zeros and the file is still absent; `recordCall` creates it; a thread sum
    counts only `chat` rows of that thread; a day sum respects `since` and the source list; a `too_new` file (user_version
    2) → readers throw; 0001 applied a second time to a file holding the table at `user_version` 0 succeeds (race);
  - extractor: two models summed; `usage` fallback, also for an empty `modelUsage`; a result with neither → `none` with
    null counts; a zeroed `error_during_execution` result (both fields present, all 0, `is_error`) → `none` with null
    cost; a stream sample → `partial` with null cost, keeping `message_start`'s input when the delta's input is null.
- Deliberate breaks, each red then restored:
  - `readHandle` without its existence check → the "absent creates nothing" case is red. Meta-check: the case asserts the
    file is absent after the read, not just the zeros.
  - The extractor returns 0 for an absent `modelUsage` → the "E2E fake / zeroed result reads `none`" case is red.
  - The day reader catches its error and returns 0 → the fail-closed `too_new` case is red.
- Gate counts baseline + delta; local gate green (E2E skipped: `Full e2e in phase gate: no`).

#### Manual Verification:

- [reviewer] `0001_usage.sql` is one transaction; no text column can hold prompt, transcript, question or answer text;
  only `recordCall` can create the file.

---

## Phase 2: Capture in all four adapters, callers, summary line, journal, E2E fake and seed

Driver: tdd (no adapter calls a recorder; fake-`query` cases for each seam fail first)
Full e2e in phase gate: yes (changes the E2E fake and the seed every spec runs on)

### Overview

Every Claude call records its row. The engine's batch line carries the totals. The portal's journal lines carry
` tokens=`. The E2E fake reports deterministic usage.

### Changes Required:

#### 1. Summarise adapter and engine

**File**: `src/core/summarise/agent.ts`, `src/core/run-summarise.ts`

**Intent**: record every attempt, not only the last, without touching classification or reason text.

**Contract**:
- Optional `onUsage` in the summariser deps, or per call. It is called first in `attempt`'s result branch with `attempt`
  (1 or 2), and once with `measured: "none"` (outcome `no_result`/`thrown`) on the no-result and throw paths. It is
  wrapped in try/catch.
- `run-summarise.ts` `summariseOne` binds `source` (`summarise|summarise_post`), `item_id`, `model` and `prompt_sha256`
  through a per-call field, since `defaultRunSummariseDeps` builds the summarisers once.
- `summaryLine` gains ` tokens=<n|-> cost_usd=<x.xxxx|-> usage=<ok|record_failed>` (batch totals over measured attempts,
  failures included). `record_failed` is set once when any write threw.
- The exit code is never changed by the store.

#### 2. Chat and share

**File**: `src/core/chat/agent.ts`, `src/core/chat/turn.ts`, `src/core/chat/share.ts`

**Intent**: record a chat turn or a share generation, with a `partial` sample when the turn ended before a result.

**Contract**:
- `ChatAgentInput` gains an optional `onUsage`. It is called first at the `result` branch (`full`). The `stream_event`
  branch also keeps the last `message_start`/`message_delta` usage. When no result was seen, the `finally` calls it once
  with that `partial` sample, or `none`.
- `turn.ts` `execute` binds `source: "chat"`, `item_id`, `thread_id`, `message_id`, `turn_id`. `share.ts` `execute` binds
  `source: "share"`, `share_id`, `thread_id`, `item_id`, `turn_id`.
- `logTurn`/`logShare` add ` tokens=<n>` through `words.extra` when a sample was seen.
- A recorder write fault → `portalLog("usage_db=error")` once, with the turn unchanged.

#### 3. Preview

**File**: `src/core/settings/preview-agent.ts`, `src/core/settings/preview.ts`

**Intent**: the same for the preview, which has no partial stream.

**Contract**: `onUsage` is called at the result branch, and with `none` from the `finally`. `preview.ts` `execute` binds
`source: "preview"`, `preview_id` (from `beginPreview`), `item_id`, `model`. `logPreview` gains ` tokens=<n>`.
`finishPreview` is unchanged.

#### 4. E2E fake and seed

**File**: `src/core/chat/e2e-query.ts`, `tests/e2e/support/engine-seed.ts`

**Intent**: deterministic numbers for the browser specs, and no leak between suite runs.

**Contract**:
- Every fake `result` carries `modelUsage: { "e2e-fake": { inputTokens: 1000, outputTokens: 200, cacheReadInputTokens:
  0, cacheCreationInputTokens: 0, costUSD: 0.01 } }` and `total_cost_usd: 0.01`.
- The chat path yields `message_start`/`message_delta` usage events.
- A new marker `[e2e:heavy]` reports 300 000 input tokens: above the default thread pool, below the default day pool.
  It is documented in the marker comment.
- `seedEngineRoot` deletes `usage.db`, `usage.db-wal` and `usage.db-shm`, as it does for `settings.db` (S-07 F1 rule).

### Success Criteria:

#### Automated Verification:

- Capture cases green (fake `query`, temporary root):
  - summarise: first attempt invalid, second ok → **two** rows (attempt 1, 2); a no-result or throw → one `none` row;
    `--force` adds a row; the summary line totals.
  - chat: complete → `full`; Stop, deadline or rejected limit after a `message_start` → one `partial` row; no stream →
    `none`; exactly one row per turn.
  - share and preview: one row each with their ids.
  - a late result after `withDeadline` is still recorded.
  - the E2E fake carries usage, and `[e2e:heavy]` carries 300 000.
- Recorder-fault cases green: for summarise, chat, share and preview, a throwing recorder (and a `too_new` `usage.db`
  for the real store) leaves the outcome, the frames, the journal status word and the `summarise` exit code identical to
  the no-recorder run. Summarise prints `usage=record_failed` once.
- Deliberate breaks, each red then restored:
  - Remove the try/catch around the recorder in `createChatAgent` → the chat recorder-fault case is red.
  - Remove it in `run-summarise.ts` → the "exit code unchanged" case is red. Meta-check: the case compares against the
    exit code of the same batch without a store fault, not a hard-coded 0.
  - Record only in the success branch of `attempt` → the "two rows for a retried item" case is red.
  - Drop the `partial` sample in the chat `finally` → the Stop case is red.
- Gate counts baseline + delta; local gate green including the full E2E suite (baseline 60 passed, unchanged); ports
  3102 and 3103 free.

#### Manual Verification:

- [reviewer] Classification and reason text in `summarise/agent.ts` are unchanged (diff shows only recorder calls); no row
  or journal field carries text; the recorder is the first statement of each result branch.

---

## Phase 3: Pool gate and pool settings (core and CLI)

Driver: tdd (no `pool_*` refusal, `threadPoolRefusal`, pool keys, `setPool` or pool copy exist)
Full e2e in phase gate: yes (plan-review F1: `restRefusal` feeds the rendered item page and share page through `chat-props.ts` `chatProps` and `share-props.ts`, and the pool words reach the pane's view type and copy)

### Overview

The token pool refuses before the call, fail-closed, with distinct thread and day pools. The sizes are editable through
one operation shared by the CLI and (Phase 4) the portal. The refusal reaches the rendered page as a view state with its
copy in this phase, so the phase is green on its own. Plan-review F1: `Availability` gaining two states breaks
`availabilityView` (`return { state: avail.state }` is typed `AvailabilityView`) and leaves `stateBlock` non-exhaustive
at typecheck time.

### Changes Required:

#### 1. Pool settings

**File**: `src/core/db/settings.ts`, `src/core/settings/operations.ts`, `src/core/settings/pool.ts` (new)

**Intent**: two kv keys, read fail-closed, written through one operation.

**Contract**:
- `POOL_DEFAULTS = { thread: 200_000, day: 1_000_000 }` and `POOL_BOUNDS` (thread 10 000–5 000 000, day 50 000–50 000 000,
  integers).
- `readPoolSizes(env)` → `{ thread, day, source: "data" | "default" }`. It throws on `too_new|unreadable` and gives the
  defaults on `absent`.
- `setPoolRow` sits beside `setModelRow`.
- `setPool(env, { thread, day })` → `ok | refused{ reason: "invalid_input" | "out_of_range" } | failed`. A thread size
  above the day size is `out_of_range`. Refusals come before any write, and the store is created only on `ok`.

#### 2. Guards

**File**: `src/core/chat/guards.ts`

**Intent**: the day pool for chat, share and preview, and the thread pool for chat turns only.

**Contract**:
- `Refusal` gains `pool_day | pool_thread`.
- `restRefusal` checks after `budget`: `sumTokensSince(env, warsawMidnight(now), ["chat","share","preview"]).tokens >=
  day` → `{ state: "pool_day", until }`.
  - No `nextWarsawMidnight` exists. `until = warsawMidnight(new Date(warsawMidnight(now).getTime() + 36 * 3_600_000))`
    (plan-review F5). A Warsaw day lasts 23–25 h, so 36 h after a day's start always falls inside the next day.
  - Cases at both DST switch days.
- Exported `threadPoolRefusal(env, threadId, now)` → `{ state: "ok" } | { state: "pool_thread" }`.
- `warsawMidnight` is exported; no new Warsaw helper (item-chat F7).
- Readers throw on a fault, and the callers' existing catches refuse `unavailable`.
- Error origin (plan-review F2). Today every catch site logs one fixed word whatever failed: `turn.ts`, `share.ts` and
  `chat-props.ts` log `chat_db=error`, and `preview.ts` logs `settings_db=error`.
  - The pool readers wrap their fault in a `StoreFault` (`src/core/chat/guards.ts`) with `store: "usage" | "settings"`
    and the original as `cause`.
  - One exported `faultWord(e, fallback)` returns `usage_db=error`, `settings_db=error` or the site's own fallback.
  - Every catch around `chatAvailability`/`runAvailability`/`threadPoolRefusal` uses it. Those are the three callers
    above, plus `chat-props.ts` and `share-props.ts`.
  - A case per word.

#### 3. Callers

**File**: `src/core/chat/turn.ts`, `src/core/chat/share.ts`, `src/core/settings/preview.ts`

**Intent**: map the new words to `paused`, and gate the thread before any write.

**Contract**:
- The three `refuse()` sets gain `pool_day` and `pool_thread`, so they are never `error` frames.
- `turn.ts` calls `threadPoolRefusal` right after `readThread` succeeds, before `startAssistantMessage` and before any
  agent is built.
- A refusal writes no message row and makes no `query` call.
- The journal is `chat_turn=refused reason=pool_thread|pool_day` (and the share and preview equivalents).

#### 4. CLI

**File**: `src/core/run-settings.ts`

**Intent**: FR-015 parity for the pool.

**Contract**: `settings set-pool <thread> <day>` (exit 0 ok, 1 `Refused: <reason>`, 2 usage, busy or failed). `settings
show` gains `pool thread=<n> day=<n> source=<data|default>`.

#### 5. View state and refusal copy (moved here from Phase 4, plan-review F1)

**File**: `src/app/items/[id]/chat/types.ts`, `src/app/items/[id]/chat-props.ts` (`availabilityView`, `chatProps`),
`chat/availability-copy.ts`, `chat/status-copy.ts`, `src/app/items/[id]/share/status-copy.ts`, `src/app/settings/copy.ts`
`previewEndText`/`pausedText`

**Intent**: the pool words render with their copy wherever a refusal is shown, so Phase 3 typechecks and the item page
stays correct.

**Contract**:
- `AvailabilityView` gains `{ state: "pool_thread" }` and `{ state: "pool_day"; until: string | null }`.
  `availabilityView` maps `pool_day`'s `until` like `paused`'s.
- `chatProps` runs `threadPoolRefusal` for the selected thread only when `chatAvailability` is ok, and folds a
  `pool_thread` into `availability`.
  - The composer and regenerate are disabled, as in any non-ok state.
  - „Nowy wątek” (`canCreate`) and „Podsumuj i wyślij” stay enabled, because they only block on
    `disabled`/`unavailable`. A new thread then counts 0 (UM-E2).
- `stateBlock`, `pausedText`, `REFUSAL_TEXT` and `previewEndText` gain `pool_thread`/`pool_day`.
  - The copy is change.md decision 10, a DESIGN-GAP comment.
  - Before the meter exists the `<n>` in the copy is the pool size from `readPoolSizes`, carried in the view state.

### Success Criteria:

#### Automated Verification:

- Pool cases green:
  - thread A over its pool → `pool_thread`, while thread B on the same day → ok (distinct pools);
  - day over → chat, share and preview refused `pool_day` with `until` = next Warsaw midnight;
  - share is never refused by the thread pool;
  - guard order with two refusals: `budget` and `pool_day` both true → `budget` (filters-prompts-model #10);
  - the crossing turn finishes and the next is refused;
  - a refused turn → zero `query` calls, no message row, a `paused` frame;
  - `usage.db` `too_new` → `unavailable` + `usage_db=error`;
  - `settings.db` `too_new` → `unavailable` + `settings_db=error`;
  - an absent `settings.db` → defaults;
  - `setPool` bounds, thread > day refused with nothing written; CLI exit codes 0/1/2;
  - the nightly `summarise` runs every item with `usage.db` holding today's tokens far above the day pool;
  - `until` at both DST switch days; `faultWord` gives `usage_db=error`/`settings_db=error`/fallback;
  - `availabilityView`, `chatProps` (pool_thread folded only over ok, new thread ok) and the copy modules map
    `pool_thread`/`pool_day` (with `until`).
- Deliberate breaks, each red then restored:
  - The pool reader catches and returns 0 → the fail-closed case is red. A fault must refuse, never run unpooled.
  - `pool_*` dropped from the `turn.ts` `refuse()` set → the "paused, not error" case is red.
  - The thread pool sums all chat rows of the day, ignoring `thread_id` → the "thread B ok" case is red.
  - `threadPoolRefusal` called after the agent call → the "zero `query` calls" case is red. Meta-check: the case counts
    fake `query` invocations, not just the frame.
  - `run-summarise.ts` consulting `restRefusal` → the "summarise never pooled" case is red.
- Gate counts baseline + delta; local gate green including the full E2E suite (baseline 60 passed, unchanged); ports
  3102 and 3103 free.

#### Manual Verification:

- [reviewer] `CHAT_DAILY_TURNS` and its order are unchanged; no retry or loop on any refusal; the engine imports no guard.

---

## Phase 4: Surfaces — `/settings` pool card, chat pane meter, dashboard card, `usage` CLI, readiness

Driver: impl (rendering over Phase 1–3 readers; the cases are written with the views)
Full e2e in phase gate: yes (dashboard, `/settings` and the item page change)

### Overview

The owner sees the numbers and sets the pool. Every USD figure carries the not-a-bill note.

### Changes Required:

#### 1. `/settings` „Pula czatu”

**File**: `src/app/settings/page.tsx`, `src/app/settings/pool-form.tsx` (new), `src/app/settings/actions.ts`,
`src/app/settings/copy.ts`

**Intent**: edit the two sizes and show today's use beside them.

**Contract**:
- One `SECTIONS` entry and one `Card`. The form is shaped like `filters-form.tsx`: two integer inputs with the bounds as
  min/max.
- `savePoolAction` calls `requireSession` first, then `setPool`. Journal `settings_save=<word> kind=pool`.
- `Saved` gains the pool states, with copy in `copy.ts`.
- A store fault shows „niedostępne”.
- DESIGN-GAP comment plus a note in `change.md`.

#### 2. Chat pane meter

**File**: `src/app/items/[id]/chat-props.ts`, `src/app/items/[id]/chat/types.ts`, `chat/chat-pane.tsx`, new
`chat/usage-meter.tsx`

**Intent**: the thread and day meter between the refusal block and the composer. The pool view states and refusal copy
already exist from Phase 3 (plan-review F1).

**Contract**:
- `ChatPaneProps` gains `usage: { thread: {tokens, pool} | null, day: {tokens, pool}, costUsd } | "unavailable"`.
- `chatProps` computes it beside the Phase 3 `threadPoolRefusal` call.
- „~<x> USD (równowartość ceny API, subskrypcja nie nalicza opłat za wywołanie)”.
- An unknown count shows „—”, never 0. The meter refreshes through the existing `router.refresh()` in `onEnd`, with no
  new frame data.
- A `usage.db` fault degrades the meter to „niedostępne” and never throws (item-chat F6).

#### 3. Dashboard „Zużycie Claude”

**File**: `src/core/status/usage.ts` (new), `src/app/dashboard/usage-card.tsx` (new), `src/app/page.tsx`

**Intent**: one card over the store and the week's summaries.

**Contract**:
- `readUsageStatus(env, now)` → `ok | none | busy | unavailable`, shaped like `readRunStatus`. It never throws.
- Totals:
  1. today's chat+share+preview tokens vs the day pool, with USD;
  2. last night's `summarise` (calls since the newest run start: calls, failed, tokens, USD);
  3. this ISO week's digest cost = `sum(summaries.cost_usd)` over `digest_items` of the week, through the read-only
     engine opener, labelled „ostatnia udana próba”, beside `usage.db`'s all-attempts total. A NULL is unknown.
  4. 7 days per source.
- The sentence that `build-digest` and `send` call no model.
- `StatTile` `muted` when unreadable.

#### 4. `usage` CLI and readiness

**File**: `src/core/run-usage.ts` (new), `src/core/cli.ts`, `package.json`, `src/core/portal/readiness.ts`

**Intent**: a read-only CLI and an informational readiness line.

**Contract**:
- `pnpm run usage [--week <YYYY-Www>]`:
  - opens the store through `src/core/db/read-only.ts` (`openReadOnly`);
  - prints one line per source `usage: source=<s> calls=<n> tokens=<n|-> cost_usd=<x|-> unmeasured=<n>`, then
    `usage: week=<label> digest_cost_usd=<x|-> summaries=<n>/<m>`;
  - an absent file prints `usage: none`;
  - exits 0 ok, 2 usage or open failure;
  - is lazy-imported like `settings`.
- `optionalStoreLines` gains `usage_db=absent|ok version=<v>/<t>|<word>`. It is never part of `ready`.

### Success Criteria:

#### Automated Verification:

- Surface cases green:
  - `readUsageStatus` answers absent → `none`, `too_new` → `unavailable`, busy → `busy`, and never throws;
  - week cost through `digest_items` with a NULL `cost_usd` counted as unknown;
  - `chatProps` usage (thread, day, unknown, `unavailable` on a store fault);
  - `savePoolAction` calls `requireSession` first;
  - the `usage` CLI lines and exits;
  - readiness emits `usage_db=`, and `deploy/readiness-fixtures.ts` parsers still read `ready=yes` with the extra line;
  - `scripts/ui-literals.test.ts` clean.
- Deliberate breaks, each red then restored:
  - `readUsageStatus` without its catch → the "never throws on `too_new`" case is red.
  - The meter rendering 0 for an unknown count → the „—” case is red.
  - `requireSession` removed from `savePoolAction` → the session case is red.
- Gate counts baseline + delta; local gate green including the full E2E suite; ports 3102 and 3103 free.

#### Manual Verification:

- [reviewer] No `src/core` import in client files; every USD figure has the not-a-bill note; DESIGN-GAP comments match
  `change.md`; no literal colour or arbitrary value.

---

## Phase 5: Backup (ii′), `deploy/`, packaging and the docs seam sweep

Driver: impl (shell and runbook edits with harness cases; the `run-backup.ts` cases are written with the change)
Full e2e in phase gate: no (no rendered UI, route, seed or fake changes; the seed moved to Phase 2)

### Overview

`usage.db` reaches the off-server copy only once the owner's reinstalled wrapper opts in. The journal and runbook name
the new words.

### Changes Required:

#### 1. Backup in the image

**File**: `src/core/run-backup.ts`, `scripts/image-smoke.sh` (moved here from Phase 1, plan-review F8)

**Intent**: include `usage.db` only when it exists **and** `AI_DIGEST_BACKUP_USAGE=1`. The image-smoke gains a
`PASS: usage track in the image` line, following the S-07 settings-track pattern.

**Contract**: meta is `usage_db=absent` (no file), `usage_db=not_requested` (file, no flag), or `usage_user_version=<n>
usage_calls=<n>`. `countedTables: ["calls"]`. Without the flag, the file set and `SHA256SUMS` are byte-identical to
today.

#### 2. Installed scripts

**File**: `deploy/systemd/ai-digest-run.sh`, `deploy/home/ai-digest-pull.sh`, `deploy/ops/ad-ops-root`, their tests

**Intent**: the new wrapper opts in, both regexes accept the file, and the journal keeps `usage_db=`.

**Contract**:
- `mode_backup` passes `-e AI_DIGEST_BACKUP_USAGE=1`, through an extra-env array that `step` appends to `envargs`. Only
  the backup step gets it.
- `SNAP_FILE_RE` and both `SUMS_LINE_RE` gain `usage`.
- The `ad-ops-root` `cmd_runs` allow-list gains `usage_db=`.
- No status or Friday parser word.

#### 3. Docs

**File**: `deploy/README.md` §§ 13, 15, 16, 17; `AGENTS.md`;
`context/changes/usage-metering/follow-ups/review-fixes.md` (new)

**Intent**: the seam sweep.

**Contract**:
- § 13: the rollback paragraph (old image ignores `usage.db`, the pool keys and the flag).
- § 15: the new ` tokens=` fields, `usage_db=` and the `summarise:` suffix.
- § 16: `usage.db` as one more portal write in `root/data`, and the pool in `/settings`.
- § 17: the opt-in, the reinstall and Pi copy, and the `pull-stamp` case.
- `AGENTS.md`: Project Structure and Commands (`usage`, `settings set-pool`, store, readiness line).
- Follow-ups with `Trigger:` lines:
  - re-defer filters-prompts-model #1–#5 to "the next edit of the error classification or reason text in
    `src/core/summarise/agent.ts`". The open rest of `2026-11-10-video-verdict-summary` #8 (its trigger "the next edit
    of `src/core/summarise/`" fires) is the same set and goes in the same entry (plan-review F10);
  - note that `2026-11-13-portal-backup-watch` #4 (trigger "the next edit of `cmd_runs`", fired by the `usage_db=`
    allow-list edit) is already met: the allow-list holds `run: mode=portal `;
  - the team-summary-share shared runner;
  - "a newer optional db fails the whole snapshot" (now also `usage.db`);
  - the `rate_limit_event` `utilization` candidate.

### Success Criteria:

#### Automated Verification:

- Backup and script cases green:
  - `runBackup` with the file and no flag → no `data/usage.db`, meta `not_requested`;
  - with the flag → snapshotted and verified;
  - no file → `absent`;
  - the wrapper harness: the backup step's docker args carry the flag, the other steps do not, and a staged
    `data/usage.db` publishes;
  - the pull harness accepts it;
  - the `ad-ops-root` runs case keeps a `usage_db=` line.
- Deliberate breaks, each red then restored:
  - `runBackup` including `usage.db` without the flag → the "old wrapper" case is red. This is the trap that would refuse
    every snapshot.
  - `usage` dropped from `SNAP_FILE_RE` → the harness publish case is red.
  - A missing path named in `AGENTS.md` → `validate-rule-files.sh` FAIL.
- Image build + `scripts/image-smoke.sh` with the usage-track line and `ALL PASSED`; install-ops container test `ALL
  PASSED`; shellcheck clean.
- Gate counts baseline + delta; local gate green (E2E skipped).

#### Manual Verification:

- [reviewer] Seam sweep: `AGENTS.md`, runbook §§ 13, 15–17 and the `ad-ops-root` words match the code; follow-ups carry
  `Trigger:` lines.
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <merge sha> image` has `PASS: usage track in the image` and `ALL
  PASSED`; `… ops-check` has `systemd units installed and verified` and `ALL PASSED`.

---

## Phase 6: E2E and visual gate

Driver: e2e (browser-level risks over the built Phases 2–4: the pool refuses in the pane from the gate, the pools are distinct, the day pool also stops share, the setting applies with no deploy)
Full e2e in phase gate: yes

### Overview

One reviewed serial spec on the E2E fake, run last so a lowered day pool cannot refuse another spec, then the visual gate.

### Changes Required:

#### 1. Spec and project

**File**: `tests/e2e/usage.spec.ts` (new), `playwright.config.ts` (a new project `usage` depending on `settings`)

**Intent**: run one serial spec covering four risks.

**Contract**:
- UM-E1: an `[e2e:heavy]` turn in a fresh thread A finishes and the meter shows it. The next turn in A is refused with the
  `pool_thread` copy, and there is no assistant answer.
- UM-E2: a new thread B on the same item is allowed. The pools are distinct.
- UM-E3: `/settings` lowers the day pool to 250 000 (thread 200 000 ≤ day). The next turn in B is refused with the
  `pool_day` copy, and „Podsumuj i wyślij” generation is refused with the same copy. The spec **restores** 1 000 000 in a
  `finally`.
- UM-E4: the dashboard „Zużycie Claude” card shows today's tokens and the not-a-bill sentence.
- Assertions sit inside page regions. No Claude, real SMTP or network is used.
- The project adds no `webServer` field.
- Under `fullyParallel: true` the file's tests would be spread over workers, so the spec opens with
  `test.describe.configure({ mode: "serial" })`. UM-E1 to UM-E4 depend on each other's state.
- `beforeAll` calls `clearChatPause()` (`tests/e2e/support/chat-state.ts`), as `team-summary-share.spec.ts` and
  `settings.spec.ts` do (plan-review F7). `item-chat.spec.ts`'s `[e2e:limit]` case leaves the chat-wide pause, and
  `paused` (like `budget`) comes before `pool_day` in the guard order, so the spec would otherwise read the wrong copy.
- No other project depends on `usage`. `anon` runs beside it but makes no turn.

#### 2. Visual gate

**File**: `context/changes/usage-metering/reviews/visual-review.md`, `…/screenshots/`

**Intent**: follow `visual-gate.md`: Claude-in-Chrome first, Playwright fallback with the `setup` storage state.

**Contract**: the states of the `[visual]` row, in light and dark, at 1280 and 400 px.

### Success Criteria:

#### Automated Verification:

- Deliberate breaks, each red then restored:
  - `threadPoolRefusal` returning ok → UM-E1 red. Meta-check: the refusal must come from the gate, since the fake
    `[e2e:heavy]` result itself is a success.
  - The day pool computed from chat rows only → the UM-E3 share assertion red.
  - `setPool` not saving the day size → UM-E3 red.
- Full suite baseline 60 + new tests passed; local gate green; ports 3102 and 3103 free.

#### Manual Verification:

- [reviewer] The spec restores the day pool in `finally`; the `usage` project runs after `settings`; the seed deletes
  `usage.db`; the spec is `mode: "serial"` and clears the chat pause first.
- [visual] Dashboard „Zużycie Claude” card (data, none, unavailable); chat pane meter (normal, unknown „—”, `pool_thread`
  refusal, `pool_day` refusal); `/settings` „Pula czatu” card (default, saved, out of range) — light and dark, 1280 and
  400 px.
- [human] After a week of metered data (`pnpm run usage` on the server or the dashboard card), the owner accepts or
  retunes the start pool values 200 000 / 1 000 000 in `/settings`, plus the DESIGN-GAP copy and layout.
- [human] Reinstall `deploy/` and copy the Pi script in the same sitting, after the verified deploy, with no deadline:
  - on the Mac: `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`;
  - on the server: `bash /root/ai-digest-deploy/ops/install-ops.sh` (`changed:` lists `ai-digest-run` and `ad-ops-root`),
    runbook § 15;
  - on the home device: `install -m 755 ai-digest-pull.sh ~/ai-digest-pull.sh`, runbook § 17.
  - Then the next backup's `meta` has `usage_user_version=1 usage_calls=<n>`, the Pi pull is acked, and `ssh ad-ops runs`
    keeps `usage_db=` lines.
- [human] Owner decides whether the weekly digest mail gets a cost line (a `[human]` candidate, not built).

---

## Testing Strategy

### Unit Tests:

- Extractor on recorded result shapes (two models, fallback, zeroed, none, stream sample). Store readers absent, ok and
  fault.
- Adapters with a fake `query`: result-first recording, exactly one row per call, and recorder faults with no effect.
- Guards: order, distinct pools, fail-closed, until.

### Integration Tests:

- `runSummarise` on a temporary root with a real `usage.db`, including a `too_new` store and an over-pool day.
- `executeTurn`/share/preview with the real store.
- `runBackup` with and without the flag.
- The wrapper and pull harnesses.

### Manual Testing Steps:

1. After deploy: `ssh ad-ops runs` shows `chat_turn=… tokens=<n>` once chat is on, and the `summarise:` line in the
   journal of the next daily run carries ` tokens=`.
2. The dashboard card after the first night shows last night's calls and USD with the note.
3. In `/settings`, set a small pool, see the pane refusal, and restore it.

## Performance Considerations

- One INSERT per call. The pool sums run over the indexes `(source, at)` and `(thread_id)`, a few hundred rows a day.
- WAL with `busy_timeout` 5 s. A busy write after that is a recorded failure, never a stall of the turn's outcome.

## Migration Notes

A new track only (`usage-migrations/0001`). The previous image never opens the file. No existing track changes.

## References

- Research: `context/changes/usage-metering/research.md`
- Change identity and owner decisions: `context/changes/usage-metering/change.md`
- Closest prior plan: `context/archive/2026-11-17-filters-prompts-model/plan.md` (store pattern, rollout window)
- Patterns:
  - `src/core/db/settings.ts` (lazy store);
  - `src/core/chat/guards.ts` `restRefusal`;
  - `src/core/settings/operations.ts` `setModel`;
  - `src/core/sources/operations.ts` `setFilters`;
  - `src/core/status/runs.ts` `readRunStatus`;
  - `src/core/run-backup.ts` optional stores.

## Autonomous decisions

1. **Six coarse phases as research proposed, with one move: the seed's `usage.db` delete goes from Phase 5 to Phase 2.**
   - Why: Phase 2 is when the E2E portal first writes `usage.db`. A leftover file from an earlier suite run the same day
     would then be in the root.
   - As a result, Phase 2 has `Full e2e: yes` (it changes the fake and the seed) and Phase 5 has `no`.
   - Rejected: keeping the delete in Phase 5. Phases 2–4 would then run on a leaking root.
   - Would change: a per-spec data root.
2. **The meter updates through the existing `router.refresh()`. The `done` frame is unchanged.** This reverses research
   (e), which proposed `{threadTokens, dayTokens}` in `done`.
   - Why: the ARTIFACT GAP read shows `chat-pane.tsx` `onEnd` refreshes server props after every end, so the frame data
     would be redundant. Leaving the frame alone also leaves the route, the hook and their tests untouched.
   - Would change: removing the refresh from `onEnd`.
3. **Chat-pane copy and `chatProps` wiring move to Phase 4.** Phase 3 stays core and CLI, with `Full e2e: no`.
   - Why: the contract's E2E flag rule. Until Phase 4 a pool word reaches the client only as a `paused` frame, and the
     copy shows the generic text. No E2E spec crosses a pool before Phase 6.
   - Would change: plan-review merging Phases 3 and 4.
   - **Partly reversed by plan-review F1.** The pool view states and refusal copy move to Phase 3, and Phase 3 is
     `Full e2e: yes`. The reason is that `chatProps`/`share-props.ts` render `chatAvailability`, and `availabilityView`
     does not typecheck with the new states. The meter, cards, CLI and readiness stay in Phase 4.
4. **The pool specs get their own Playwright project `usage`, after `settings`.** Research put them in `settings`.
   - Why: `fullyParallel` would let a lowered day pool refuse S-07's preview specs in the same project.
   - Would change: the `settings` project becoming serial.
5. **`[e2e:heavy]` = 300 000 input tokens, and the E2E day pool is lowered to 250 000.**
   - Why: 300 000 crosses the thread pool (200 000) and stays below the default day pool (1 000 000). 250 000 sits within
     the bounds, stays at or above the thread size, and is below the use after one heavy turn.
   - Would change: different default pool values.
6. **Backup (ii′), from research decision 1**, with meta word `not_requested` for a present file without the flag.
   - Why: the owner and a restore can tell "not opted in yet" from "no file".
   - Would change: the maintainer reinstalling before this deploy (then plain (ii)).
7. **Readiness `usage_db=` line kept (research (e)), and nothing added to the status or Friday parsers.**
   - Why: `chat_db=`/`share_db=` set the precedent, and an automated case proves the shared parsers ignore the extra
     line.
   - Would change: a parser that fails on an unknown line.
8. **The `summarise:` suffix carries ` usage=<ok|record_failed>`** in place of a separate line.
   - Why: a separate line would break "the summary line stays last". No deploy parser reads the line (research grep).
   - Would change: a consumer of that line appearing.
9. **No lessons file** exists (`context/foundation/lessons.md` absent), so none is applied.

## Known risks

From plan-review (`reviews/plan-review.md`). Each is accepted and needs no phase of its own.

- **Thread id reuse (F9).**
  - `chat.db` `threads.id` is `INTEGER PRIMARY KEY` without `AUTOINCREMENT`.
  - If `chat.db` is ever recreated while `usage.db` survives (a hand delete, or a restore of an older `chat.db`), a new
    thread can take an old id and inherit its sum.
  - No product path deletes threads.
  - Cheap guard, at the implementer's choice in Phase 3: `sumThreadTokens` counts only rows with `at >=` the thread's
    `created_at`.
- **Busy waits in the nightly batch (F10).**
  - Each `summarise` write can block up to `busy_timeout` 5 s.
  - A portal writer holds the lock for one INSERT only, and chat is refused during a scheduled run (`run-active`).
  - The worst case stays far below the step's 3600 s timeout.
  - Watch for ` usage=record_failed` in the first metered week.
- **E2E budget headroom (F7).**
  - `budget` (30 turns+generations+previews per run dir) comes before `pool_day`.
  - The `usage` project adds two counted turns. A refused turn writes no message and is not counted.
  - If the suite ever reaches 30, UM-E3 shows the budget copy and fails visibly, never silently.
- **`model` with several `modelUsage` keys** is the first key in insertion order. This is informational; the token sums
  cover all models.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: `usage.db` track, store and the usage extractor

#### Automated

- [x] 1.1 Store and extractor cases green (absent creates nothing, thread vs day sums, too_new throws, second 0001 apply succeeds, models summed, fallback incl. empty modelUsage, none, zeroed error result none, partial keeps message_start input) — 3004c90
- [x] 1.2 Deliberate breaks: readHandle without existence check, extractor 0 for absent modelUsage, day reader swallowing a fault — each red then restored — 3004c90
- [x] 1.3 Gate counts baseline + delta; local gate green (E2E skipped) — 3004c90

#### Manual

- [x] 1.4 [reviewer] 0001_usage.sql one transaction; no text column for prompt or answer; only recordCall creates the file — impl-review

### Phase 2: Capture in all four adapters, callers, summary line, journal, E2E fake and seed

#### Automated

- [x] 2.1 Capture cases green (two rows for a retried item, none rows, partial on Stop, one row per call, late result recorded, fake usage and heavy marker) — 39cebf4
- [x] 2.2 Recorder-fault cases green: outcome, frames, journal status and summarise exit identical; usage=record_failed once — 39cebf4
- [x] 2.3 Deliberate breaks: chat recorder try/catch removed, summarise recorder try/catch removed, success-only recording, partial sample dropped — each red then restored — 39cebf4
- [x] 2.4 Gate counts baseline + delta; local gate green including full E2E; ports 3102, 3103 free — 39cebf4

#### Manual

- [x] 2.5 [reviewer] summarise classification and reason text unchanged; no text in rows or journal; recorder first in each result branch — impl-review

### Phase 3: Pool gate and pool settings (core and CLI)

#### Automated

- [x] 3.1 Pool cases green (distinct pools, day refuses chat share preview with until, order budget before pool_day, crossing turn finishes, zero query calls on refusal, fail-closed on usage.db and settings.db, defaults, setPool bounds, CLI exits, summarise never pooled, until at DST days, faultWord, view states and copy for pool words) — eb9d9e2
- [x] 3.2 Deliberate breaks: pool reader returning 0 on fault, pool words dropped from refuse set, thread pool ignoring thread_id, thread check after the call, summarise consulting restRefusal — each red then restored — eb9d9e2
- [x] 3.3 Gate counts baseline + delta; local gate green including full E2E; ports 3102, 3103 free — eb9d9e2

#### Manual

- [x] 3.4 [reviewer] CHAT_DAILY_TURNS and its order unchanged; no retry or loop on any refusal; engine imports no guard — impl-review

### Phase 4: Surfaces — `/settings` pool card, chat pane meter, dashboard card, `usage` CLI, readiness

#### Automated

- [x] 4.1 Surface cases green (usage status never throws, week cost with unknown, chatProps usage, savePoolAction session first, usage CLI, readiness line ignored by parsers, ui-literals clean) — 3d85a4c
- [x] 4.2 Deliberate breaks: readUsageStatus without catch, meter rendering 0 for unknown, requireSession removed from savePoolAction — each red then restored — 3d85a4c
- [x] 4.3 Gate counts baseline + delta; local gate green including full E2E; ports 3102, 3103 free — 3d85a4c

#### Manual

- [x] 4.4 [reviewer] No src/core import in client files; not-a-bill note on every USD; DESIGN-GAP comments match change.md; no literal colour — impl-review

### Phase 5: Backup (ii′), `deploy/`, packaging and the docs seam sweep

#### Automated

- [x] 5.1 Backup and script cases green (no flag not_requested, flag snapshotted, absent, wrapper flag only on backup step, publish and pull accept usage.db, ad-ops-root keeps usage_db=) — fd4c396
- [x] 5.2 Deliberate breaks: runBackup including usage.db without the flag, usage dropped from SNAP_FILE_RE, missing path in AGENTS.md — each red then restored — fd4c396
- [x] 5.3 Image build + image-smoke with the usage-track line and ALL PASSED; install-ops ALL PASSED; shellcheck clean — fd4c396
- [x] 5.4 Gate counts baseline + delta; local gate green (E2E skipped) — fd4c396

#### Manual

- [x] 5.5 [reviewer] Seam sweep: AGENTS.md, runbook §§ 13, 15–17 and ad-ops-root words match the code; follow-ups carry Trigger lines — impl-review
- [x] 5.6 [reviewer] (CI at ship) image log has PASS usage track in the image and ALL PASSED; ops-check log has systemd units installed and verified and ALL PASSED — ci-local bddc390 (gate: 149 files, 2852 passed, 2 skipped; image: PASS usage track in the image, ALL PASSED; ops-check: PASS systemd units installed and verified, ALL PASSED)

### Phase 6: E2E and visual gate

#### Automated

- [x] 6.1 Deliberate breaks: threadPoolRefusal returning ok, day pool from chat rows only, setPool not saving the day size — each red then restored — 22cc4ad
- [x] 6.2 Full suite baseline 60 + new tests passed; local gate green; ports 3102, 3103 free — 22cc4ad

#### Manual

- [x] 6.3 [reviewer] Spec restores the day pool in finally; usage project after settings; seed deletes usage.db; serial mode, chat pause cleared first — impl-review
- [x] 6.4 [visual] Dashboard usage card (data, none, unavailable), pane meter (normal, unknown, pool_thread refusal, pool_day refusal), /settings pool card (default, saved, out of range) — light and dark, 1280 and 400 px — visual gate (44 shots, plural fix 5f5f829)
- [x] 6.5 [human] After a week of metered data the owner accepts or retunes the start pool values 200 000 / 1 000 000 and the DESIGN-GAP copy — decyzja właściciela 2026-11-25: czat nigdy nie odmówił z powodu puli; wartości 200 000 / 1 000 000 i tekst zostają (H-020)
- [x] 6.6 [human] Reinstall deploy/ (rsync + install-ops.sh, § 15) and copy ai-digest-pull.sh to the Pi (§ 17) in one sitting; next backup meta usage_user_version, pull acked, usage_db= in ssh ad-ops runs — zweryfikowane 2026-11-26: ~/ai-digest-pull.sh na urządzeniu domowym ma sha256 równe deploy/home/ai-digest-pull.sh; migawka 20261126T023004Z pobrana z usage.db (usage_calls=52), pull_ok=0h (H-021)
- [x] 6.7 [human] Owner decides whether the digest mail gets a cost line later — decyzja właściciela 2026-11-18: nie teraz; koszt na Przeglądzie i w pnpm run usage, wrócić po tygodniu danych
