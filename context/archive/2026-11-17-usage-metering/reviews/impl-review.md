<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: usage-metering — token and cost metering of every Claude call, plus the chat token pool

- **Plan**: context/changes/usage-metering/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-17
- **Verdict**: APPROVED
- **Findings**: 0 critical, 3 warnings, 7 observations

Method: two parallel read-only passes over `git diff main...HEAD` (96 files), one checking plan drift and one checking safety and patterns. The load-bearing claims were re-checked by hand against the code (see `## Reviewer rows`). No lessons file exists (`context/foundation/lessons.md` is absent).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (after F1) |
| Architecture | PASS (after F2) |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

## Checks against the code

- **Nightly safety.** Every recorder write is wrapped in try/catch twice: `record` inside `summarise/agent.ts` `attempt`, and `recorderFor` in `run-summarise.ts`.
  - `usage.db` is opened lazily inside `recordCall`. As a result `DB_TOO_NEW`, `SQLITE_BUSY` and migration failures all land inside those catches.
  - A store fault only sets `usage=record_failed` on the summary line. It never changes the exit code, retries, failure counting or the `stopped:` lines.
  - The one gap was the extractor itself, which ran outside the catches (F1, fixed).
- **Pool.**
  - Order: `restRefusal` runs `run_active` → `window` → `paused` → `budget` → `pool_day`. `CHAT_DAILY_TURNS` is still 30, and the budget line is unchanged apart from the preview count moving into a `StoreFault` wrapper.
  - Refusal comes before the call: `threadPoolRefusal` runs right after `readThread` and before `startAssistantMessage` or any agent is built.
  - Fail-closed: a reader fault raises `StoreFault`, which becomes `unavailable` plus `usage_db=error` or `settings_db=error`.
  - Thread vs day: `sumThreadTokens` counts `source='chat'` rows of that thread only, and share and preview never read it.
  - `pool_*` are in all three `refuse()` sets, so they arrive as `paused` frames, never as errors. Nothing retries them.
  - The engine never reads the pool. The only engine-side importer of `settings/pool` is the `run-settings` CLI (`set-pool`).
- **Concurrency.**
  - `openDatabase` gives WAL with `busy_timeout` 5000. Each write is one INSERT, and `setPoolRows` is a synchronous transaction, so no write transaction is held across an await.
  - Every statement in 0001 is `IF NOT EXISTS` and `user_version` is set to an absolute value, so a second first-writer re-applies it safely. F7 records the limit of this.
- **Rollout and rollback.**
  - `run-backup` copies `usage.db` only when the file exists and `AI_DIGEST_BACKUP_USAGE === "1"`.
  - The wrapper sets `STEP_EXTRA_ENV` only around `step backup`, and a test proves the other steps never get it.
  - Without the flag the file set is unchanged: the old wrapper and the old Pi script accept the snapshot. `meta` gains one line, which no script parses (F10).
  - The previous image's `readSettingsState` ignores unknown keys, and it ships no `usage-migrations`, so it never opens `usage.db`.
- **Journal.** Only ` tokens=<int>` and `usage_db=error` are added, with the `Name CODE` tail. The CLI lines are fixed words and numbers.
- **UI.**
  - Copy is Polish, and every USD figure carries the not-a-bill sentence: the meter line, the pool card and the dashboard note.
  - `scripts/ui-literals.test.ts` is green.
  - `pool-form.tsx` (the only new client leaf) imports no `src/core`. `usage-card.tsx` and `usage-meter.tsx` are server components with type-only core imports.
  - `savePoolAction` calls `requireSession` first.
- **Composer on a pool refusal (Phase 6 product note).** `chat-pane.tsx` passes `disabled={!available}` with `available = availability.state === "ok"`, and `composer.tsx` is not in this diff.
  - On `pool_thread` and `pool_day` the composer behaves exactly as it does on `budget`, `window`, `paused` and `run_active`: the draft stays editable and „Wyślij” is disabled. The refusal block is shown, regenerate is hidden, and „Nowa rozmowa” stays enabled.
  - Decision: **record, no fix**. The behaviour is consistent across refusals, and keeping the draft lets the owner start a new thread (`pool_thread`) with the question already typed. Changing it for the pool alone would make the pool the only refusal that blocks the field. The visual gate should show the disabled button (F8).

## Findings

### F1 — `usageOfResult` could throw and turn a successful result into a failed attempt

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/usage/extract.ts `usageOfResult` (called from `summarise/agent.ts` `attempt`, `chat/agent.ts`, `settings/preview-agent.ts`)
- **Detail**: The adapters call the extractor at the head of the result branch, inside the attempt's try but outside the recorder's catch.
  - A `null` entry in `modelUsage` threw a `TypeError` (`u.inputTokens` read on null).
  - For `summarise`, that turned a successful result into a `query failed` environment retry: a second model call, plus rule R counting.
  - That breaks the plan's rule that a usage fault never changes an outcome. The SDK types make such an entry unlikely.
- **Fix**: The extractor is now total by construction. It skips non-object `modelUsage` entries and treats a non-object `usage` as absent.
- **Decision**: FIXED (test-first). The new case `usageOfResult never throws (impl-review F1)` in `src/core/usage/extract.test.ts` was red before the change (`TypeError`) and green after it.

### F2 — A second copy of `warsawMidnight` could let the pool's day and the meter's day drift apart

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/core/chat/guards.ts `warsawMidnight`, src/core/usage/warsaw-day.ts
- **Detail**: The plan says "no new Warsaw helper (item-chat F7)", but `warsaw-day.ts` duplicated the guard's function.
  - The guard (which refuses) and the meter, dashboard and `/settings` (which show today's use) each had their own copy.
  - `warsaw-day.ts` imports nothing, so the guard can use it without an import cycle.
- **Fix**: `guards.ts` now imports `warsawMidnight` from `usage/warsaw-day.ts` and re-exports it for its existing importers. Its own copy is gone.
- **Decision**: FIXED. The DST cases in `pool.test.ts` and the guard cases are green.

### F3 — The week's digest cost sums known values and gives no sign of a NULL among them

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: src/core/db/week-cost.ts `weekSummaryCost`, src/app/dashboard/usage-card.tsx, src/core/run-usage.ts
- **Detail**: The plan says "A NULL is unknown". Today only an all-NULL week gives null.
  - A week that mixes known costs with `cost_usd IS NULL` rows shows a partial sum.
  - The card prints `<summaries>/<items> streszczeń`, but that counts stored rows, not rows with a known cost.
  - Every row written by the current engine carries a cost, so this is a display gap for old rows.
- **Fix**: Add `known` (rows with a cost) to `WeekCost`, and show „(<known>/<summaries> z kosztem)” or a dash marker on the card and the CLI line.
  - Strength: the plan's rule then holds on every surface.
  - Tradeoff: a card and CLI format change, plus copy (DESIGN-GAP).
  - Confidence: MED — the gap only shows for rows from before migration 0003's `cost_usd` was filled.
  - Blind spot: production row counts with a NULL `cost_usd` are not checked.
- **Decision**: FOLLOW-UP (`follow-ups/review-fixes.md` #6, with a `Trigger:`). It is not small: it changes visible copy that the visual gate reviews.

### F4 — The pool refusal copy printed the size without digit grouping

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/items/[id]/chat/availability-copy.ts `stateBlock`
- **Detail**: The copy said „(200000 tokenów)” while the meter beside it said „200 000”.
- **Fix**: Format the size with `formatTokens` from `src/lib/usage-format.ts`, which is client-safe.
- **Decision**: FIXED. `status-copy.test.ts` expected the grouped text first: red, then green.

### F5 — The portal opens `usage.db` through two handles

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/db/usage.ts (`writeHandle` used by the guard and meter readers; `withUsageRead` read-only handle used by the dashboard, `/settings` and the `usage` CLI)
- **Detail**: This bends "one handle per path per process". It is harmless in WAL. The guards deliberately use the read-write opener so that a `too_new` file throws, which is the fail-closed path.
- **Fix**: none now.
- **Decision**: RECORDED.

### F6 — Leftovers: `usageReport` has no production caller, and `readRunStatus` runs twice per dashboard render

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/db/usage.ts `usageReport`; src/core/status/usage.ts `readUsageStatus` → `readRunStatus`
- **Detail**: `usageReport` is used only by tests. `page.tsx` already reads the run status, and the usage card reads it again (two small reads of `runs.db`).
- **Fix**: none now.
- **Decision**: RECORDED.

### F7 — `migrate` reads `user_version` outside a deferred transaction

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/db/open.ts `migrate`
- **Detail**: 0001 is idempotent (`IF NOT EXISTS`), so two concurrent first writers are safe today. A future non-idempotent `usage-migrations/0002`, such as `ALTER TABLE ADD COLUMN`, would fail with `MIGRATION_FAILED` in the second process.
- **Fix**: Re-read `user_version` inside the transaction (or use `BEGIN IMMEDIATE`) before any 0002.
- **Decision**: FOLLOW-UP (`follow-ups/review-fixes.md` #7). Its `Trigger:` is the same as #4 (`usage-migrations/0002`).

### F8 — The composer stays editable on a pool refusal

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/app/items/[id]/chat/chat-pane.tsx (`disabled={!available}`), composer.tsx (unchanged)
- **Detail**: The behaviour is identical to every other refusal. See `## Checks against the code`.
- **Fix**: none.
- **Decision**: RECORDED (consistent; `[human]` row 6.5 covers the owner's view of the copy and layout).

### F9 — Phase 6 break 2 was changed from the plan's wording

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: tests/e2e/usage.spec.ts UM-E3
- **Detail**: The plan's "day pool from chat rows only → share red" cannot go red, because about 301k chat tokens alone already exceed 250 000. The E2E step broke the other direction instead (chat dropped from the day sum) and recorded this in its handoff §3.
  - That break proves that chat rows feed the day pool the share page reads.
  - No E2E break proves that share rows count. The unit cases in `pool.test.ts` cover share and preview rows in the day sum.
  - Also fixed: a stale comment in `tests/e2e/item-chat.spec.ts` said the fake reports no numbers.
- **Fix**: none.
- **Decision**: RECORDED.

### F10 — Without the flag the snapshot's `meta` gains one line

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/run-backup.ts
- **Detail**: The plan says the file set and `SHA256SUMS` are "byte-identical" without the flag.
  - The file set is identical.
  - `meta` (and so its `SHA256SUMS` line) gains `usage_db=absent|not_requested`, which the plan's own meta contract requires.
  - No script parses `meta` beyond the name regexes, so the old wrapper and the old Pi script still accept the snapshot.
  - Also noted: `readPoolSizes` falls back to the default per key, so a corrupt `pool_day` next to a large stored `pool_thread` can give thread > day. That is harmless, since each pool is checked on its own.
- **Fix**: none.
- **Decision**: RECORDED.

## Reviewer rows

- 1.4: `0001_usage.sql` runs in one transaction (`applyMigration` `db.transaction`). Its text columns are fixed words, ids, `model` and `prompt_sha256` (a digest). `readHandle` returns null when the file is absent, and only `writeHandle` (via `recordCall`) creates it.
- 2.5: In the `summarise/agent.ts` diff, the only non-recorder changes are braces around two existing returns, with the same reason strings. Rows and journal lines carry no text. `usageOfResult(m)` precedes `record(...)` in each result branch: both run before the outcome return, and since F1 the extractor cannot throw.
- 3.4: `CHAT_DAILY_TURNS = 30` and the order run_active → window → paused → budget → pool_day are unchanged before the pool. No retry or loop on a refusal. No engine run command imports `chat/guards`; only the `settings` CLI imports `settings/pool`.
- 4.4: Client leaves import no `src/core`. The not-a-bill note sits beside every USD figure. DESIGN-GAP 17 comments match change.md decision 10. `ui-literals.test.ts` is green.
- 5.5: `AGENTS.md` (store, `usage` CLI, `set-pool`, readiness) and runbook §§ 13, 15–17 match the code. `ad-ops-root` allows `usage_db=`. All follow-ups carry `Trigger:` lines.
- 6.3: The spec runs in `mode: "serial"` and calls `clearChatPause()` in `beforeAll`. UM-E3 restores the pool in `finally`, and `afterAll` restores it again. Project `usage` depends on `settings`, `chromium` ignores the spec, and nothing depends on `usage`. The seed deletes `usage.db`, `-wal` and `-shm`.
- 5.6 is left to CI at ship.

## Verification after fixes

Fix commit `d83e31c` (F1, F2, F4 and the stale E2E comment). Gate observed after the fixes:

- lint and format:check: OK
- typecheck (typegen + tsc): OK
- unit (sandbox off): 149 files / 2852 tests (baseline 2850, +2: the two F1 cases)
- build: OK
- smoke 3100: OK
- full E2E: 66 passed (baseline 66 on this branch, +0); ports 3102 and 3103 free before and after

MERGE: CLEAR
