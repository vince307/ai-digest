---
date: 2026-11-17T16:49:02+01:00
researcher: Claude (autonomous run 2026-11-17-landing-obs-s07-s08, step /10x-research)
git_commit: 18feda2062d28617bc5a698f9e14b1d6f3e5c8be
branch: feat/usage-metering
repository: ai-digest
topic: "usage-metering: capture seams, usage.db store and backup, chat pool gate, pool settings, reports, phasing"
tags: [research, usage-metering, claude-agent-sdk, sqlite, chat-guards, settings, backup, deploy]
status: complete
last_updated: 2026-11-17
last_updated_by: Claude (autonomous run, /10x-research)
---

# Research: usage-metering

**Date**: 2026-11-17T16:49:02+01:00 · **Git Commit**: `18feda2` · **Branch**: `feat/usage-metering` · **Repository**: ai-digest

Line numbers below were read at `18feda2`; plans and code anchor on the **symbol** next to them. No `lessons.md` exists
in `context/foundation/` (checked), so no lesson is applied by name. Method: three read-only workers (capture seams;
store/backup/deploy; guards/settings/reports/E2E), then the decisive anchors re-read here (`run-backup.ts` optional
stores, `ai-digest-run.sh` `SNAP_FILE_RE`/`mode_backup`/step `docker run`, the timers, `guards.ts` `warsawMidnight`,
consumers of the `summarise:` line).

## Research Question

From the step prompt: (a) capture seams per adapter; (b) the `usage.db` store, concurrency and the backup decision against
the owner's "musimy mieć dane"; (c) where the pool gate sits relative to the existing guards; (d) pool settings keys;
(e) reports; (f) 5–6 phases with drivers, E2E flags and deliberate breaks, plus the deploy/reinstall order.

## Summary

- **Capture.** All four adapters see the SDK `result` message at one branch each; none passes its numbers on except
  summarise on success. The smallest seam that changes no classification is an **optional injected recorder callback
  called once at the top of the `result` branch, before any classification**, plus one "no result" call from the exit
  path (`finally`). The caller binds ids (item, thread, message/share/preview, turn) in a closure. Chat can record a
  `partial` sample from `stream_event` `message_start`/`message_delta`, because it already streams partial messages.
  Preview cannot: it does not stream. A Stop, a deadline or a rejected limit ends before any result. Such a call records
  `measured=partial` (chat) or `measured=none` (preview, summarise no-result paths), never a fake 0.
- **Store.** A new `usage.db` track (`src/core/db/usage-migrations/0001_usage.sql`) uses the `settings.ts`/`share.ts`
  lazy-store pattern: one cached read-write handle per path, and readers that answer empty when the file is absent.
  `openDatabase` already sets WAL and `busy_timeout = 5000`. Both containers run as uid 1000 on the same bind-mounted
  `root/data`, so both can create and write the file. This is the first file with real row writes from two processes;
  each write is one synchronous single-row INSERT.
- **Backup.** Recommendation: **(ii) in the backup when present, with one refinement: the installed wrapper opts in
  through an env var.** Plain (ii) has a ≤ ~22 h window. The first 05:00 `summarise` after an auto-deploy creates the
  file, and the next 03:30 backup is then refused by the old installed `SNAP_FILE_RE`. That stops every snapshot,
  `ai-digest.db` included. With the opt-in, the image adds `usage.db` only when the new wrapper passes
  `AI_DIGEST_BACKUP_USAGE=1`. An old wrapper never passes it, so the trap cannot fire. Reinstall order becomes "any
  time, wrapper and Pi script together", with no deadline. Option (i), out of the backup, would lose the data the owner
  says the improvements rest on.
- **Pool gate.** The day pool goes inside `restRefusal` after `budget` (word `pool_day`), so chat, share and preview get
  it at once and keep the fail-closed throw. The thread pool is a separate `threadPoolRefusal` (word `pool_thread`). It
  is called in `turn.ts` right after `readThread` succeeds, and in `chat-props.ts` for the selected thread. Both words
  are added to the three hard-coded "paused frame" sets (`turn.ts`, `share.ts`, `preview.ts`), to `AvailabilityView`,
  `stateBlock`, `pausedText` and `REFUSAL_TEXT`.
- **Settings.** Two new kv keys in `settings.db` `settings` need no migration, because `readSettingsState` ignores
  unknown keys. The previous image ignores them too. They are written by a `setPool` operation (the `setModel` shape plus
  the `FILTER_BOUNDS` refusal shape), the CLI `settings set-pool <thread> <day>` and a „Pula czatu” card on `/settings`.
- **Reports.** A dashboard card reads `usage.db` and also reads `summaries.cost_usd`/`usage` through `digest_items` for
  the week. No migration is needed for history. The pane gets a thread meter; the `done` frame carries updated totals.
  The `summarise:` summary line gains ` tokens= cost_usd=`. No deploy parser reads that line. A read-only
  `pnpm run usage` CLI is added. Journal lines gain ` tokens=<n>` on existing heads; the `ad-ops-root` filter keeps them.
  A new head `usage_db=` is dropped until a reinstall adds it to the allow-list.
- **Phasing.** Six phases (below): 1 tdd store + extractor, 2 tdd capture in all adapters, 3 tdd pool gate + settings,
  4 impl surfaces (settings card, pane meter, dashboard, CLI), 5 impl backup + `deploy/` + docs, 6 e2e.

## Detailed Findings

### (a) Capture: where the result is, what ends before it, the seam

SDK 0.3.322 (`node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`):

- `SDKResultError` (:6028) and `SDKResultSuccess` (:6100) both carry `total_cost_usd`, `usage: NonNullableUsage`,
  `modelUsage: Record<string, ModelUsage>`, `num_turns`, `duration_ms`. The `SDKResultError` subtypes are
  `error_during_execution|error_max_turns|error_max_budget_usd|error_max_structured_output_retries`.
- Doc comments at :6037/:6045/:6183/:6191: `modelUsage` is the field for token/cost accounting, and values are
  cumulative **per `query()` call**. Every adapter runs one `query()` per call, so one result = one row.
- "Crash/startup-error results may carry zeroed values" (:6059). So a row stores `is_error` and the subtype, and a
  reader can tell a zeroed row apart.
- `ModelUsage` (:1506) has `inputTokens`, `outputTokens`, `cacheReadInputTokens`, `cacheCreationInputTokens`, `costUSD`,
  and other fields.
- Streaming (`@anthropic-ai/sdk` 1.7.0 beta messages types):
  - `BetaRawMessageStartEvent.message.usage` (:4863) carries input and cache tokens at start.
  - `BetaRawMessageDeltaEvent.usage` (:4796/:4616) carries cumulative `output_tokens` and nullable input and cache
    fields.
  - Stream events carry no cost, so a `partial` row has `cost_usd` NULL.

| Adapter | `result` seen at | Ends before any result | Seam |
|---|---|---|---|
| Summarise (`src/core/summarise/agent.ts` `createAgentSummariser` → `attempt`) | `m.type === "result"` (:89). Success keeps `usage: m.modelUsage`, `costUsd: m.total_cost_usd` (:111). `auth` (:99), `limit` (:101), `retry` (:107) and invalid output `retry` (:110) drop them | API-key init `auth` (:84); no result `retry` (:114); thrown error `retry` (:117). Retry loop `MAX_ATTEMPTS = 2` (:18, :121–133): only the last attempt's cost reaches `SummariseOutcome` | optional `onUsage` in the deps (:51), called at the top of the result branch (one per attempt) and with `measured=none` at :114/:117; wrapped in try/catch so a recorder fault never changes the outcome. Item id: bound by `run-summarise.ts` `summariseOne` (:84/:92) through a per-call field, since `defaultRunSummariseDeps` builds `summarise`/`summarisePost` once (:42/:44) |
| Chat (`src/core/chat/agent.ts` `createChatAgent`) | :257. Returns `auth` (:267), `limit` (:270), `error` (:271), `complete` (:274); `ChatOutcome` (:101) has no usage | abort check (:233), API-key init (:236), `rate_limit_event` rejected (:253), stream end after abort (:277), `rate_limit` assistant error (:278), no result (:279), throw (:281/:282); `finally` aborts the child (:291). `includePartialMessages: true` (:221); the `stream_event` branch (:243) reads only text deltas | a per-call `onUsage` field on `ChatAgentInput` (:114). Final sample at :257; partial sample (last `message_start`/`message_delta` usage, `maxTurns: 1` = one message) from the `finally` when no result was seen |
| Share (`src/core/chat/share.ts` `execute`, reuses `createChatAgent`) | same adapter; `shareId` from `createShare` (:150), agent call :180 under `withDeadline` | as chat | same field; caller binds `share_id`, `thread_id`, `item_id`, `turn.id` |
| Preview (`src/core/settings/preview-agent.ts` `createPreviewAgent`) | :110. `auth` (:117), `limit` (:119), `error` (:120/:123), `complete` (:124) | abort (:97), init (:100), rejected limit (:106), end after abort (:127), rate limit (:128), no result (:129), throw (:131/:132); **no partial messages**, no `stream_event` branch | `onUsage` called at :110 and `measured=none` from the `finally` (:137). Caller `src/core/settings/preview.ts` `execute` binds `previewId` (`beginPreview`, :202) and `item_id` |

Ids and journal lines:

- Chat (`src/core/chat/turn.ts` `execute`, :120): `threadId` (:190) and `messageId` (`startAssistantMessage`, :193) are
  known before the agent call (:224). The journal line is `logTurn` → `portalLog("chat_turn=…")` (:95), and
  `words.extra` takes the extra fields (:87/:255/:262).
- Share: `logShare` → `share_generate=` (:65).
- Preview: `logPreview` → `settings_preview=` (`preview.ts` :144).

Deadline behaviour:

- `withDeadline` lets the agent promise outlive the turn (`turn.ts` :224, `share.ts` :180, `preview.ts` :219). The
  recorder can fire after the turn has already been logged.
- The recorder therefore writes the row itself, synchronously, the moment it is called. A late result is still
  recorded, since those tokens were spent. It is not added to the already-written journal line.
- The journal ` tokens=` field is the sample seen by the time the outcome is logged, and is absent when none was seen.

Unmetered calls:

- A call with no sample (preview stopped, summarise no-result, rejected limit before any stream) records
  `measured=none` with NULL tokens.
- The pool sums only known tokens, so such a call adds 0.
- `CHAT_DAILY_TURNS = 30` (`guards.ts` :15) keeps bounding those calls by count.

E2E fake (`src/core/chat/e2e-query.ts` `createE2eQuery`, :58):

- No result it yields has `usage`, `modelUsage` or `total_cost_usd` (:77/:81/:85/:96/:104/:108/:122).
- Its stream events are text deltas only.
- The known markers are `[e2e:limit]`, `[e2e:auth]`, `[e2e:error]` and `[e2e:warning]`.
- The fake gains:
  - a deterministic `modelUsage` on every result (model key `e2e-fake`);
  - `message_start`/`message_delta` usage events on the chat path;
  - one new marker `[e2e:heavy]` with a large token count, so a spec can cross a pool.
- `[e2e:heavy]` is documented in the comment at :53–57.

Tests with a fake `query` that new cases join: `summarise/agent.test.ts`, `chat/agent.test.ts`,
`settings/preview-agent.test.ts`, `chat/e2e-query.test.ts`, `chat/turn.test.ts`, `chat/share.test.ts`. With an optional
recorder, none of the existing cases needs changes.

### (b) Store: `usage.db`

Pattern (`src/core/db/settings.ts` :45–73, `share.ts` :52–74, `chat.ts` :61–83):

- `handles = new Map` gives one read-write handle per path per process.
- `readHandle` returns null when `!existsSync`, and the caller answers 0 or empty.
- `writeHandle` creates the file through `openDatabase(path, <track>)`.
- The track dir comes from `import.meta.url`.
- A `closeUsageDbs` matches the `closeSettingsDbs` and `closeShareDbs` test helpers.

`openDatabase` (`src/core/db/open.ts` :86–99):

- It runs `mkdirSync`, then sets WAL (:90), `busy_timeout = 5000` (:91) and `foreign_keys = ON` (:92).
- `migrate` throws `DB_TOO_NEW` when `user_version > files` (:73–75).

Read side:

- The portal's report readers may use the store's own `readHandle`: the portal is a writer of `usage.db`, unlike
  `ai-digest.db`.
- The read-only CLI `usage` and any non-writer path use `src/core/db/read-only.ts` `openReadOnly` (:60–82): readonly,
  `fileMustExist`, with the version check `versionFailure` (:53–57).
- The dashboard degrades like `src/core/status/runs.ts` `readRunStatus` (:35): `ok|none|busy|unavailable`, never
  throws.

Two writers:

- `Dockerfile` ends `USER node` (:54). The wrapper's `HARDEN` (`ai-digest-run.sh` :385–388) and `PORTAL_FLAGS`
  (:397–402) set no `--user`, so both containers run as uid 1000.
- Engine steps mount `root` read-write (:350). The portal mounts `root` read-only with `root/data` read-write on top
  (:646–648). So both can create `data/usage.db` and its `-wal`/`-shm`.
- These are the same host files, so WAL locking works across the containers.
- No existing file has row writes from both:
  - `settings.db` is opened read-write by the engine (`settings/effective.ts` :36) but only read there.
  - `runs.db` is written by the engine only.
  - `chat.db` and `share.db` are written by the portal only.
- Rule for the plan:
  - Every write is one synchronous `INSERT` of one row; better-sqlite3 is synchronous, so no transaction spans an await.
  - The engine catches a `SQLITE_BUSY` after the 5 s timeout and prints `usage=record_failed` once per batch, and the
    exit code is unchanged (change.md decision 6).
  - The portal logs `usage_db=<word>` and the turn result is unchanged.

Row shape (`0001_usage.sql`, table `calls`; proposal for the plan):

- `id INTEGER PRIMARY KEY`, `at TEXT` (ISO UTC).
- `source TEXT CHECK (source IN ('summarise','summarise_post','chat','share','preview'))`.
- `item_id TEXT`, plus `thread_id`, `message_id`, `share_id`, `preview_id` (each nullable).
- `turn_id TEXT`, `attempt INTEGER`.
- `model TEXT`.
- `outcome TEXT`: a fixed word from the adapter's branch: `ok|error_result|auth|limit|invalid|no_result|aborted|thrown`.
- `subtype TEXT`, `is_error INTEGER`.
- `measured TEXT CHECK (measured IN ('full','partial','none'))`.
- `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_creation_tokens`: INTEGER, nullable.
- `cost_usd REAL` (nullable), `num_turns INTEGER`, `duration_ms INTEGER`.
- `prompt_sha256 TEXT`: summarise only, for prompt-version comparison.
- Indexes on `(at)`, `(thread_id)` and `(source, at)`.
- Text columns hold ids, model ids and fixed words only. They never hold a prompt, transcript, question or answer.

Rollback safety:

- The previous image has no `usage-migrations` dir and never opens `usage.db`. It ignores unknown `settings` keys
  (`readSettingsState` :101–129 picks only `model`, `active_summarise`, `active_summarise_post`).
- After a rollback, chat falls back to `CHAT_DAILY_TURNS` only.
- A later `usage-migrations/0002` would hit the open follow-up "runBackup fails the whole snapshot on a newer optional
  database" (`context/archive/2026-11-16-team-summary-share/follow-ups/review-fixes.md`, re-armed by S-07). The plan
  re-defers it with that trigger.

Tracing:

- `next.config.ts` (:8–9) lists every track in `outputFileTracingIncludes["/*"]`. Add `src/core/db/usage-migrations/*.sql`.
- The image copies all of `src/core` (`Dockerfile` :47).
- `scripts/image-smoke.sh` gets a usage-track PASS line, as S-07 added for settings.

**Backup decision (re-checked against "musimy mieć dane"):**

Evidence:

- `src/core/run-backup.ts` adds each optional store only `if (existsSync(path))` (:58/:66/:74), with
  `<x>_db=absent|<x>_user_version=…` meta lines.
- The publisher's allow-list `SNAP_FILE_RE` (`deploy/systemd/ai-digest-run.sh` :540) and both `SUMS_LINE_RE` (:541,
  `deploy/home/ai-digest-pull.sh` :18) live in the **installed** `deploy/`, not in the image.
- An unknown staged file makes the publish fail: `publish_fail "unexpected staged file"` (:557–559), exit 3.
- The timers: backup at 03:30 (`ai-digest-backup.timer`), daily at 05:00 (`ai-digest-daily.timer`).
- S-07 order and failure mode (`context/archive/2026-11-17-filters-prompts-model/plan.md` :143–154, decision 3):
  - Reinstall before the first save. Otherwise an alert mail every night, the `backup-stamp` Friday alarm after 48 h,
    and no data loss.
  - With the server reinstalled but an old Pi script, `pull-stamp` alarms after 72 h.
  - S-07 row 2.7 (reinstall) is still an open `[human]` row.

| | (i) out of backup | (ii) in backup when present | (ii′) = (ii) + wrapper opt-in (recommended) |
|---|---|---|---|
| Owner's "musimy mieć dane" | history lost on a server loss; the pool resets | kept (7 nights on the server, 30 on the Pi) | kept once the maintainer has reinstalled; before that, as (i) |
| Who creates the file | — | the **nightly engine** at 05:00 after an auto-deploy, not an owner action (unlike `settings.db`/`share.db`) | same |
| Reinstall order | none | deadline ≈ 22 h (first 05:00 summarise → next 03:30 backup); missed → the publish is refused every night, **no snapshot of `ai-digest.db` either**, alert mail, `backup-stamp` after 48 h | **no deadline**: the image includes `usage.db` only when the step environment has `AI_DIGEST_BACKUP_USAGE=1`, which only the new wrapper passes; wrapper and Pi script are reinstalled together whenever the maintainer does the pending reinstall |
| Rollback to the previous image with the new wrapper | — | old image omits the file; fine | old image ignores the env var; fine |
| Cost | § 17 note only | 3 regexes + harness cases + meta + § 17 | the same + one `-e AI_DIGEST_BACKUP_USAGE=1` for the backup step (`step` builds `envargs` locally at :325–330 from the secrets flag only, so it needs a small extension, e.g. an extra-env array set by `mode_backup`) + one test each side |
| Risk left | data loss | breaks the main backup if the window is missed | Pi script not copied with the wrapper → `pull-stamp` after 72 h (the S-07 case; same runbook step) |

Chosen: (ii′).

- Rejected (i): it discards the data the owner names as the basis for improvements, beyond the single last successful
  attempt kept in `summaries`.
- Rejected plain (ii): the trap fires automatically on the next night after an auto-deploy, and it takes the
  `ai-digest.db` snapshot down with it.
- Rejected splitting the rollout into a regex-only PR first: that is two PRs and a reinstall before the writer ships.
  (ii′) gets the same safety in one PR.
- Would change: the maintainer reinstalling `deploy/` before this change deploys. Then plain (ii) is equivalent and the
  flag is optional.

### (c) Pool gate placement

`src/core/chat/guards.ts`:

- `Refusal` (:41) is `disabled|no_context|run_active|window|paused|budget`.
- `restRefusal` (:141–152) checks `runActiveMarker` → `run_active`, `quietWindowEnd` → `window` (skipped with `fake`),
  `readPause` → `paused`, then the counts ≥ `CHAT_DAILY_TURNS` → `budget` (:150).
- `chatAvailability` (:155) runs config → `no_context` → rest. `runAvailability` (:171) runs config → rest, for the
  preview.
- `warsawMidnight` (:79) is a private function; export it, with no fourth Warsaw helper (item-chat F7).

Fail-closed behaviour:

- `countPreviewsSince` goes through `openDatabase`, which throws on `DB_TOO_NEW` or corruption.
- Every caller's catch then refuses `unavailable`: `turn.ts` :144 logs `chat_db=error`; `share.ts` :119;
  `settings/preview.ts` :189 logs `settings_db=error`.
- Test: `guards.test.ts` :315.
- The pool keeps that rule:
  - A `usage.db` fault throws, and the guard's caller logs `usage_db=error`.
  - A `settings.db` state of `too_new|unreadable` throws. `readSettingsState` itself never throws, so the pool-size
    reader converts those states to a throw. `absent` gives the defaults (S-07 F4 lesson: never a default on a fault).

Order:

- Day pool: `run_active → window → paused → budget → pool_day`, inside `restRefusal`. The sum is chat + share + preview
  tokens with `at >= warsawMidnight(now)`. That puts `pool_day` on chat, share and preview at once.
- Thread pool: an exported `threadPoolRefusal(env, threadId, limits)`, run only for chat turns, after the rest refusals:
  - in `turn.ts` after `readThread` succeeds (:152–160), before the question is built; a new thread has 0;
  - in `src/app/items/[id]/chat-props.ts` (`wanted`, :35), so the pane shows it before a turn.
- Share is day-pool only (change.md decision 7).

Client mapping:

- `refuse()` hard-codes `run_active|window|paused|budget` as a `paused` frame in three places: `turn.ts` :108,
  `share.ts` :78, `preview.ts` :157. `pool_day` and `pool_thread` are added there; otherwise they would become `error`
  frames.
- Frames: the chat route (`src/app/api/items/[id]/chat/route.ts` :66–82) sends `paused` as `{reason, until?}`. Its
  `until` for `pool_day` is the next Warsaw midnight; `pool_thread` has no `until`.
- Copy:
  - `AvailabilityView` (`chat/types.ts` :32–36) and `availabilityView` (`chat-props.ts` :13).
  - `stateBlock` (`chat/availability-copy.ts` :12, budget at :36–37).
  - `pausedText` (`chat/status-copy.ts` :40/:51–55; an unknown word returns null today).
  - `REFUSAL_TEXT` (`share/status-copy.ts` :6/:11).
  - `previewEndText` (tested in `src/app/settings/nav.test.ts` :19).
  - Wording proposals are change.md decision 10 (DESIGN-GAP).

### (d) Pool settings

- Keys: `chat_pool_thread_tokens` (start 200 000) and `chat_pool_day_tokens` (start 1 000 000), as change.md decision 9.
- Bounds: thread 10 000–5 000 000, day 50 000–50 000 000, integers only. The template is
  `src/core/sources/operations.ts` `FILTER_BOUNDS` (:312) and `setFilters` (:318), which refuses `invalid_input` or
  `out_of_range`.
- The thread size must not exceed the day size; a larger thread size is refused `out_of_range`.
- Operation: `setPool` in `src/core/settings/operations.ts`, shaped like `setModel` (:84): validate → `guardStore` (:28)
  → upsert → catch → `failed`. It needs a pool setter beside `setModelRow` (`db/settings.ts` :154), since `upsert` (:132)
  is private.
- CLI: `src/core/run-settings.ts` gains `set-pool <thread> <day>`, copying `set-filters` (:71), and `show` (:50–69)
  gains a `pool thread=<n> day=<n>` line.
- Page: one `SECTIONS` entry and one `Card` in `src/app/settings/page.tsx` (:15/:49–62), and one form with min/max
  inputs like `filters-form.tsx`.
  - The form shows today's use beside the sizes.
  - `saveFiltersAction`'s pattern is copied into `savePoolAction`: `requireSession` first, journal
    `settings_save=… kind=pool`.
  - `Saved` in `actions.ts` :17 and `copy.ts` gain the pool states.
- Previous image: unknown keys are ignored.

### (e) Reports

- **Dashboard** (`src/app/page.tsx` `Dashboard`, :77): one „Zużycie Claude” `Card` (`primitives.tsx` :27) with
  `StatTile`s (:56; `muted` when unreadable). A reader `src/core/status/usage.ts` returns `ok|none|busy|unavailable`
  like `readRunStatus`. Totals:
  1. Today, Warsaw day: chat + share + preview tokens against the day pool, with USD.
  2. Last night's `summarise`, the calls since the newest run start: calls, failed calls, tokens, USD.
  3. This ISO week's digest cost, the sum of the summaries claimed for the week, with the sentence that
     `build-digest`/`send` call no model.
  4. Last 7 days per source.
  - The per-item top cost is a `[human]` candidate, not built.
- **Week cost without a migration**: `SELECT sum(s.cost_usd), count(s.cost_usd), count(*) FROM digest_items d LEFT JOIN
  summaries s ON s.item_id = d.item_id WHERE d.week = ?` (tables of `0004_digests.sql`, `0003_summaries.sql`).
  - Tokens come from `json_each(s.usage)`.
  - This history is the last successful attempt only: `--force` and retries overwrite the row.
  - From the deploy on, `usage.db` adds failed attempts. The card labels the two sources.
  - A NULL is shown as unknown, never as 0.
- **Chat pane** (`chat-pane.tsx` `ChatPane`, :43): a meter line between the refusal block (:123–128) and `Composer`
  (:129).
  - Its props go through `ChatPaneProps` (`chat/types.ts` :38), filled in `chatProps` (`chat-props.ts` :22).
  - The `done` frame gains `{threadTokens, dayTokens}` so the meter updates without a reload. `use-chat-stream.ts` reads
    it; that `done` handling was not read in this step, so the plan reads it first.
- **CLI**:
  - The `summarise:` summary line (`run-summarise.ts` `summaryLine`, :165) gains ` tokens=<n> cost_usd=<x>`. These are
    batch totals of measured attempts, failures included, with `-` when none was measured.
  - Its only consumer is `src/core/run-summarise.test.ts`. A grep of `deploy/` and `scripts/` for `summarise: ` found
    no parser.
  - Engine stdout is not shown by `ssh ad-ops runs`, which passes only `run: mode=` lines from the engine tag
    (`ad-ops-root` :351–357).
  - New read-only `pnpm run usage [--week <YYYY-Www>]`: a whitelist entry, usage text and a lazy block in
    `src/core/cli.ts` (:12–13, pattern `settings` :34–37), plus a `package.json` script. It opens through
    `read-only.ts`, and an absent file answers `usage: none`.
- **Journal**:
  - `ad-ops-root` `cmd_runs` (:362–370) keeps a whole allow-listed line and cuts only after ` |`. So ` tokens=<n>` on
    `chat_turn=`, `share_generate=` and `settings_preview=` passes without a reinstall.
  - A new head `usage_db=` is dropped until the allow-list gains it, which needs a reinstall.
  - `usage_db=` is also not in the status or Friday parsers (`ad-ops-root` :239–253, `ai-digest-run.sh` :838–843).
    Like S-07's `settings_db`, it stays out of them.
  - Readiness gains a `usage_db=absent|ok version=…|<word>` line in `src/core/portal/readiness.ts`
    `optionalStoreLines` (:99–135), informational only.

### (f) Phasing (proposal for `/10x-plan`)

| # | Phase | Driver | Full e2e in phase gate | Deliberate break it protects |
|---|---|---|---|---|
| 1 | `usage.db` track + store (`src/core/db/usage.ts`: `recordCall`, `sumTokensSince`, `sumThreadTokens`, reports) + pure extractor `src/core/usage/extract.ts` (`modelUsage` summed over models, fallback `usage`, nullable fields, `measured`) + `next.config.ts` include | tdd | no | extractor returning 0 for absent fields (E2E fake/zeroed result must read `none`); reader creating the file when absent |
| 2 | Capture in the four adapters (optional recorder, result-branch first, `finally` no-result/partial) + callers binding ids (`summariseOne`, `turn.ts`, `share.ts`, `preview.ts`) + `summarise:` line totals + journal ` tokens=` + E2E fake usage and `[e2e:heavy]` | tdd | no | recorder fault changing the outcome or exit code; first retry attempt not recorded; chat Stop recording nothing instead of `partial` |
| 3 | Pool gate + settings keys: `pool_day` in `restRefusal`, `threadPoolRefusal`, fail-closed on `usage.db`/`settings.db` fault, `setPool` op + `settings set-pool`/`show`, refusal words in the three `refuse()` sets and copy modules | tdd | no | removing the fail-closed throw (a fault must refuse, not run unbudgeted); `pool_*` mapped to `error` instead of `paused`; guard order with two refusals (filters-prompts-model #10) |
| 4 | Surfaces: `/settings` „Pula czatu” card + action, pane meter + `done` totals, dashboard „Zużycie Claude” card + `src/core/status/usage.ts`, `pnpm run usage` CLI, readiness `usage_db=` line | impl | yes (dashboard, `/settings`, item page change) | dashboard throwing on an absent/broken `usage.db` (must degrade); pane meter showing 0 for unknown |
| 5 | Backup (ii′) + `deploy/` + docs: `run-backup.ts` include when present **and** `AI_DIGEST_BACKUP_USAGE=1`; `mode_backup` passes it; `SNAP_FILE_RE`/both `SUMS_LINE_RE` gain `usage`; `ad-ops-root` allow-list `usage_db=`; `engine-seed.ts` deletes `usage.db`; image-smoke PASS line; runbook §§ 13/15/16/17; `AGENTS.md` | impl | yes (changes the E2E seed every spec runs on, the S-07 F1 rule) | image including `usage.db` without the flag (the old-wrapper trap); harness case with a staged `usage.db` and an old regex |
| 6 | E2E: thread pool (`[e2e:heavy]` in a fresh thread crosses the thread pool, next turn refused with the copy), day pool (lower the day pool in `/settings` below today's use, assert chat + share refusal, **restore the setting in the same spec**), meter and dashboard card visible; visual gate | e2e | yes | spec passing with the pool check removed (the refusal must come from the gate, not from a fake error) |

E2E leak rule:

- Specs share one portal and one data root (`playwright.config.ts` :19/:24/:45–61; the `chromium` → `share` →
  `settings` chain).
- `engine-seed.ts` (:67–72) deletes `share.db`/`settings.db`, but not `chat.db`.
- The pool specs run in the last project (`settings`):
  - `[e2e:heavy]` stays below the day pool: about 300 000 tokens against thread 200 000 and day 1 000 000.
  - The day-pool spec restores the size it changed.
  - Phase 5 adds `usage.db` to the seed's delete list.

Deploy and reinstall order:

1. Merge → `scripts/prod-deploy-local.sh deploy <sha>` → verify.
   - The previous `deploy/` stays installed. Nothing breaks: no `usage.db` in the snapshot without the flag, and the
     ` tokens=` fields pass the filter. `usage_db=` lines are dropped from `ssh ad-ops runs` until step 2.
2. `[human]`: reinstall `deploy/` (`install-ops.sh`, runbook § 15) **and** copy `deploy/home/ai-digest-pull.sh` to the
   Pi in the same sitting, with no deadline. This also clears the S-07 row 2.7 if it is still pending. The next backup's
   meta shows `usage_db=…` and the Pi acks it.
3. `[human]`: after the first metered week, retune the pool in `/settings`.

## Code References

- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts:6028,6100,1506,5833`: result types, `ModelUsage`, stream event.
- `src/core/summarise/agent.ts:18,51,73,89,111,114,117,121`: `createAgentSummariser`, `attempt`, retry loop.
- `src/core/run-summarise.ts:42,44,84,92,110,145,165`: wiring, `summariseOne`, item line, `summaryLine`.
- `src/core/chat/agent.ts:101,114,179,221,233,243,253,257,288`: `ChatOutcome`, `ChatAgentInput`, `createChatAgent`.
- `src/core/chat/turn.ts:95,108,120,144,152,190,193,224`: journal, `refuse`, `execute`, guard, ids, deadline.
- `src/core/chat/share.ts:65,78,119,150,180`; `src/core/settings/preview.ts:144,157,189,202,219`;
  `src/core/settings/preview-agent.ts:44,97,110,137`.
- `src/core/chat/e2e-query.ts:53-58,67-122`: fake query and markers.
- `src/core/chat/guards.ts:15,41,79,141-152,155,171`: guards.
- `src/core/db/open.ts:69-99`; `src/core/db/settings.ts:45-73,101-129,132,154,194`; `src/core/db/read-only.ts:53-82,108-144`.
- `src/core/run-backup.ts:58,66,74`; `deploy/systemd/ai-digest-run.sh:350,540-559,608-628,646-648`;
  `deploy/home/ai-digest-pull.sh:18,51`; `deploy/ops/ad-ops-root:362-370`.
- `src/core/settings/operations.ts:28,84`; `src/core/sources/operations.ts:312,318`; `src/core/run-settings.ts:21,50-71`;
  `src/app/settings/page.tsx:15,49-62`.
- `src/app/page.tsx:77`; `src/components/reading-desk/primitives.tsx:27,56`; `src/core/status/runs.ts:35`;
  `src/app/items/[id]/chat/chat-pane.tsx:43,123-139`; `src/app/items/[id]/chat-props.ts:13,22,35`.
- `src/core/portal/readiness.ts:99-135`; `next.config.ts:8-9`; `src/core/cli.ts:12-13,34-37`.
- `tests/e2e/support/engine-seed.ts:67-72`; `playwright.config.ts:19,24,45-61`.

## Architecture Insights

- One SDK call = one `query()` = one `result` = one row. The recorder is the only new shared piece, so the full shared
  runner (team-summary-share follow-up) stays deferred.
- The pattern is the same for every optional store: a separate track, created lazily, read empty when absent, a
  fail-closed gate on a fault, and a degraded view on a fault.
- `deploy/` lives on the server apart from the image. Anything the installed scripts validate (snapshot file names,
  journal heads) needs either a reinstall-before-first-write order or an opt-in signal from the new script. (ii′)
  generalises the S-07 lesson: let the newer installed script, not the image, decide when a new file may appear.

## Historical Context (from prior changes)

- `context/archive/2026-11-17-filters-prompts-model/plan.md` (:143–154, decision 3): settings.db backup "only when
  present" plus owner order "reinstall before the first save". The order is supported; it holds here only for
  owner-created files. Row 2.7 is still open in that handoff.
- `context/archive/2026-11-16-team-summary-share/`: share.db joined the backup the same way. It was safe because chat was
  dark in production. Its follow-up "newer optional db fails the whole snapshot" is open and is re-deferred.
- `context/archive/2026-11-15-item-chat` F6/F7 (a degrade on a bad db; one Warsaw helper) apply to the new readers.
- change.md decision 4 (usage.db **not** backed up) is **reversed by this research** in favour of (ii′). Decisions 2, 3,
  5–12 stand.
- One correction to a worker's statement: "a pool needs 0002 migrations on chat/share/settings tracks" is **rejected**.
  Tokens live in `usage.db`, and the pool sizes are kv keys.

## Related Research

`context/archive/2026-11-17-filters-prompts-model/research.md` (settings.db, preview guards).

## Open Questions

- Whether error results carry real or zeroed `modelUsage` is not observed. No live call was made, since the
  subscription limit is the scarce resource. The rows keep `is_error`/`subtype`, so the first metered week answers it.
- Whether S-07 row 2.7 (reinstall) has happened on the server is unknown from the repo. (ii′) makes it irrelevant for
  `usage.db`.
- `use-chat-stream.ts` `done` handling and `preview.ts` `finishPreview` were not read. The plan reads them before cutting
  Phase 4 and Phase 2.
