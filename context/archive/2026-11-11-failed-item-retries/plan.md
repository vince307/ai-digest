# Failed-item retries with an attempt limit (S-08) Implementation Plan

## Overview

Roadmap slice S-08 (PRD FR-013 + its Socrates resolution, guardrail „Błąd pojedynczej pozycji nie zatrzymuje runu”,
Open Question 4): a video whose transcript or summary keeps failing is retried on later runs **up to 3 failed
attempts per stage**; once the limit is spent it stops being retried and lands **once** in the next digest under
„⚠️ Bez transkryptu”, which ends its handling. Account-wide failures (usage/rate limit, authentication) never spend
an item's attempts. Summary failures get a stored record (migration 0005) so the limit survives runs and the same
failing videos can no longer starve every batch (observability SU-3/SU-4). Reader-facing text is Polish; code and
comments English.

## Current State Analysis

From `research.md` (anchors are file + symbol):

- **Transcripts** count attempts already: `src/core/db/transcripts.ts` `createTranscriptStore` `upsert` inserts
  `attempts = 1` and increments on every non-`ok` re-attempt; `waiting` (`waitingVideos`) re-takes `blocked`/`error`
  rows forever, `ORDER BY i.published_at, i.id`. Nothing reads `attempts`.
- `src/core/run-transcripts.ts` `runTranscripts`: `BLOCKED_STREAK_LIMIT = 3` counts only `blocked` (an `error`
  outage has no stop — video-transcripts #10 open half); the batch `catch` (a throw outside `runChain`, e.g.
  `SQLITE_BUSY` from the store) prints `status=error` but writes no row, so such a failure never counts.
- **Summaries** store no failure: `src/core/run-summarise.ts` `runSummarise` `summariseOne` saves only on
  `outcome.ok`; `summaries.verdict` is `NOT NULL` (0003). `createSummaryStore` `waiting` (`waitingForSummary`) =
  `ok` transcript and no summary, `ORDER BY published_at, id`, so the oldest failing videos are retried first every
  batch and `FAILURE_STREAK_LIMIT = 3` can stop every batch on them. `save` is `INSERT OR REPLACE`.
- **429/auth**: `src/core/summarise/agent.ts` `createAgentSummariser` `attempt` classifies `limit`/`auth` and
  returns at once; the batch already stops on both (`stopped: usage or rate limit (…) not_tried=N`, exit 1;
  authentication → exit 2/1). In the batch, `failed`/`streak` are bumped before those checks.
- **Digest**: `src/core/db/digests.ts` `createDigestStore` `eligible` holds `blocked`/`error` (`held.blocked`,
  `held.error`) and ok-without-summary (`held.no_summary`) forever; `no_transcript` ready = `unavailable`,
  `age_restricted`, `no_captions` older than 48 h. Membership (`digest_items.item_id` PRIMARY KEY) already gives
  "once". `src/core/digest/render.ts` `renderDigest` prints the „⚠️ Bez transkryptu” section as `- ${link(e)}`.
- Migrations: `src/core/db/open.ts` `migrate` (one transaction per file, `user_version`), proof pattern
  `src/core/db/db.test.ts` `describe("migrations")` ("applies 0004 to a populated v3 database …"). Latest is 0004.
- Floor count (research, on a `cp` copy of the author's database): 0 rows at `attempts ≥ 3`, so the first post-S-08
  digest gets no flood from the limit (markdown-weekly-digest #4 not triggered by this slice; the server database
  was not observed).
- No `context/foundation/lessons.md` exists (nothing to apply). E2E off, no UI, no DESIGN-GAP. Every touched test
  file already exists, so the Vitest file count stays at baseline; deltas are in tests.

## Desired End State

- `pnpm run transcripts` (batch) skips videos whose `blocked`/`error` row has `attempts ≥ 3`; never-tried and
  less-tried videos go first; any 3 consecutive `blocked`/`error` results stop the batch; a throw inside one video
  is stored as an `error` attempt when the store can still write; a video reaching the limit prints
  `video=<id> exhausted attempts=3 status=<s>`; the header carries `exhausted=<N>` and the summary line
  `exhausted=<new this batch>`.
- `pnpm run summarise` (batch and single id) stores each per-item failure in `summary_failures` (attempts, last
  time, capped reason), never a `limit` or `auth` outcome; videos with 3 stored failures leave `waitingForSummary`;
  a later success deletes the failure row in the same transaction as the save; the stop on 429 stays (6.14).
- `pnpm run build-digest` claims exhausted transcript failures and exhausted summary failures into
  `no_transcript` once; an exhausted summary failure renders `- [Tytuł](url) — nie udało się streścić`. Under-limit
  failures stay held as today.
- Single-id commands (`transcripts <id>`, `summarise <id>`) still try an exhausted video (manual override).
- Verify: Vitest green (baseline + 0 files, + new tests); live check on a copied database quotes the exhausted
  header counts, the manual-override call (≤ 2 real summarise calls in total) and the digest lines.

### Key Discoveries:

- The limit for transcripts is a predicate + ordering change only; `transcripts.attempts` already counts both
  `blocked` and `error` (and earlier `no_captions` attempts of the same row — bounded, accepted).
- No existing column can carry a summary failure (`summaries`, `transcripts`, `items` checked), so 0005 is a new
  additive table; no existing table is altered, so no rebuild.
- "Once in the digest" is membership: S-08 only widens what becomes `ready`.
- The `[human]` 6.14 behaviour needs only an ordering fix in `runSummarise`: write the failure after the
  `auth`/`limit` checks.

## What We're NOT Doing

- No new `digest_items.section` value and no `digest_items` rebuild (exhausted summary failures reuse
  `no_transcript` + a suffix; `[human]` row).
- No per-run cap on videos (S-07 cron sizing); no change to the 48 h `no_captions` rule.
- No change to `pending` premieres (first-video-fetch-review #2 stays open: a pending item is held, not failed).
- No edit to `src/core/summarise/agent.ts`: the 429-as-exception gap stays a risk; observability #24 (reason
  scrubbing/total cap in `agent.ts`) stays open — the store caps what it keeps.
- No T-6 403 labelling change (observability #21, own trigger), no floor (`--since`) for the first digest.
- From verdict-summary #8 (triggered by editing `summaries.ts`) only `save` → `ON CONFLICT DO UPDATE` is taken;
  `get` validation, `buildUserMessage` whitespace, JSON-schema target and SDK `env` stay open.
- No PRD, roadmap-outcome or `ai-digest-2-PLAN.md` edit.

## Implementation Approach

Transcripts first (store limit + ordering, then batch policy) because it needs no schema; then migration 0005 with
the summary failure store; then the summarise batch policy over that store; then the digest predicate and render
suffix, closed by docs, follow-ups bookkeeping, the live check and the seam sweep. Each phase is test-first and
green on its own; the shared limit constant is created in Phase 1 and imported by the later phases.

## Critical Implementation Details

- **One limit, one home**: `ATTEMPT_LIMIT = 3` exported from a new `src/core/db/attempts.ts`, imported by
  `transcripts.ts`, `summaries.ts`, `digests.ts` and the runners' log lines. Never a literal `3` in a predicate.
- **Exhausted** (transcripts) = row status in (`blocked`,`error`) AND `attempts >= ATTEMPT_LIMIT`.
  **Exhausted** (summaries) = `ok` transcript, no summary, `summary_failures.attempts >= ATTEMPT_LIMIT`.
  Same predicates in the waiting queries (excluded), the exhausted counts and `eligible` (ready).
- **Counting order in `runSummarise`**: classify `auth` → stop, `limit` → stop, otherwise record the failure, then
  streak. A `limit`/`auth` outcome writes nothing to `summary_failures`.
- **Save clears the failure**: `createSummaryStore` `save` runs the upsert and `DELETE FROM summary_failures WHERE
  item_id = ?` in one `db.transaction`, so "row exists ⇔ unresolved failure".
- **Reason cap**: stored `reason` is one line, ≤ 500 characters (cut with `…`), passed through `scrubUserinfo`.

## Phase 1: Transcript attempt limit and batch policy, test-first

Driver: tdd
Driver why: no limit, ordering by attempts, combined failure streak, exhausted lines or error-row-on-throw exist; store and runner tests with temporary SQLite and fake mechanisms can fail first.
Full e2e in phase gate: no

### Overview

Bound transcript retries: exclude exhausted rows, spread retries by attempts, stop on any 3 failures in a row,
make thrown failures count, and say when a video is exhausted (TR-4, video-transcripts #1, #10 streak half).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/db/transcripts.test.ts`, `src/core/run-transcripts.test.ts`

**Intent**: Pin the limit boundary and the batch policy before writing them.

**Contract**: cases —
- store: a `blocked` row at attempts 2 is waiting, at 3 not; same for `error`; an `ok`/`unavailable` row never
  waiting (unchanged); order = attempts ascending (no row = 0), then `published_at`, `id` (a newer never-tried video
  precedes an older video at attempts 1); `countExhausted()` counts accepted videos with `blocked`/`error` at ≥ 3
  and ignores non-accepted ones;
- batch: 3 consecutive results mixing `blocked` and `error` stop the batch (`stopped: 3 videos failed in a row
  (blocked=B error=E)`), 4th untouched, exit 1; an `ok` between failures resets the streak; the existing all-blocked
  streak test now expects the new line; a video whose attempt makes it reach 3 prints `video=<id> exhausted
  attempts=3 status=<s>`; header `transcripts: N videos waiting exhausted=M proxy=…`; summary line ends
  `exhausted=K`; a throw inside one video (the `SQLITE_BUSY` case in `describe("per-video failures")`) stores an
  `error` row with the scrubbed detail, attempts +1; when the store write in the catch throws too, the line carries
  `record=failed` and the batch goes on; a throw **after** `attempt`'s own `recordAttempt` succeeded (e.g. from
  `store.get`) records nothing more — a `blocked` row stays `blocked` with attempts +1, not +2 (plan review F2:
  the catch records only when a flag set right after `recordAttempt` is still false);
- single id: an exhausted video is still attempted (manual override) and its attempts grow to 4.

#### 2. Store and runner

**Files**: `src/core/db/attempts.ts` (new), `src/core/db/transcripts.ts`, `src/core/run-transcripts.ts`

**Intent**: Predicate + ordering in `waiting`; a counting statement; the runner keeps its shape (per-item catch,
exit codes) with one streak over failing statuses.

**Contract**: `export const ATTEMPT_LIMIT = 3`; `TranscriptStore.countExhausted(): number`; `waiting` adds `AND
t.attempts < ATTEMPT_LIMIT` to the `blocked`/`error` branch and orders by `COALESCE(t.attempts, 0), i.published_at,
i.id`; `BLOCKED_STREAK_LIMIT` becomes `FAILURE_STREAK_LIMIT = 3` over `failing(status)`; exit codes unchanged
(0 / 1 / 2).

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/db/transcripts.test.ts src/core/run-transcripts.test.ts` fails on the new cases; every other test file passes
- Green: the same command passes
- Deliberate break + meta-check: (a) `attempts <= ATTEMPT_LIMIT` in `waiting` → the attempts-3 boundary case red (meta-check: the boundary, not just "has a limit", is pinned); (b) reset the streak on `error` (old `blocked`-only streak) → the mixed-streak case red; (c) drop the `recordAttempt` in the batch `catch` → the throw-counts case red while the existing "summary still prints" case stays green (meta-check: the new case tests the stored row, not the log line); (d) order by `published_at` only → the ordering case red. Each restored
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline + 0 files, + new tests); `pnpm build`

#### Manual Verification:

- [reviewer] The limit is read from `ATTEMPT_LIMIT` only (no literal 3 in a predicate); exit codes and the single-id override unchanged; no test opens `data/ai-digest.db`

---

## Phase 2: Migration 0005 and summary failure store, test-first

Driver: tdd
Driver why: no `summary_failures` table or store methods exist; the populated-v4 proof and store cases on temporary files can fail first.
Full e2e in phase gate: no

### Overview

Additive migration with its proof on a populated v4 database (profile § 4), and the store methods that record,
clear, count and exclude summary failures (SU-3 persistence).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/db/db.test.ts` (`describe("migrations")`), `src/core/db/summaries.test.ts`

**Intent**: Pin schema, constraints and the store's failure lifecycle.

**Contract**: cases —
- migrations: "fresh open reaches user_version 5" replaces the 4 case; earlier proofs' final `user_version`
  assertions move to 5; new "applies 0005 to a populated v4 database, keeps every row and leaves summary_failures
  empty": a v4 database (via `migrate` with a directory holding only 0001–0004; `old.pragma("foreign_keys = ON")`
  set right after opening, before populating and before the real `migrate`, the order `openDatabase` uses — plan
  review F4) with an accepted video, its `ok`
  transcript, its summary, a digest row and a claim, plus a `pending` item → real `migrate` applies 1,
  `user_version` 5, every row of `items`, `transcripts`, `summaries`, `digests`, `digest_items` intact,
  `summary_failures` count 0; then, with foreign keys still on: a failure row for the video inserts;
  `attempts = 0` → `CHECK constraint failed`; a second row for the same `item_id` → PRIMARY KEY error; a row for an
  unknown item → `FOREIGN KEY constraint failed`; `DELETE FROM items` of the video removes its failure row (and its
  summary, transcript, claim — CASCADE); `PRAGMA foreign_key_check` empty; "throws on a database newer than the
  code" still uses a version above 5;
- store: `recordFailure(id, reason, at)` inserts attempts 1, then increments and moves `last_attempt_at` and
  `reason`; returns the new attempts; a reason with newlines/`user:pass@` URL/600 characters is stored one-lined,
  scrubbed and ≤ 500 characters; `failure(id)` returns the row or `undefined`; `save` deletes the failure row (and a
  `save` whose upsert throws leaves it — one transaction); `save` twice keeps one row (`ON CONFLICT DO UPDATE`);
  `waitingForSummary` excludes failures ≥ 3, keeps 2, orders by failures ascending then `published_at`, `id`;
  `countExhausted()` counts ok-without-summary with failures ≥ 3.

#### 2. Migration and store

**Files**: `src/core/db/migrations/0005_summary_failures.sql` (new), `src/core/db/summaries.ts`

**Intent**: Research's schema; store methods mirror `createTranscriptStore` (prepared statements, plain rows).

**Contract**: `0005_summary_failures.sql` (forward-only, no `BEGIN`/`COMMIT`, alters no existing table):
`CREATE TABLE summary_failures (item_id TEXT PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE, attempts INTEGER
NOT NULL CHECK (attempts >= 1), last_attempt_at TEXT NOT NULL, reason TEXT NOT NULL)`.
`SummaryStore` gains `recordFailure(itemId: string, reason: string, at: string): number`, `failure(itemId: string):
{ attempts: number; lastAttemptAt: string; reason: string } | undefined`, `countExhausted(): number`; `save` becomes
upsert (`ON CONFLICT(item_id) DO UPDATE`) + failure delete in one transaction; `waiting` joins `summary_failures`
with `COALESCE(f.attempts, 0) < ATTEMPT_LIMIT` and the new order.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/db` fails on the new cases; every other test file passes
- Green: `node_modules/.bin/vitest run src/core/db` passes
- Deliberate break + meta-check: (a) append `INSERT INTO summary_failures SELECT id, 1, seen_at, 'x' FROM items LIMIT 1;` to 0005 → the populated-v4 proof red while fresh open stays green (meta-check: the proof sees data, not only schema); (b) drop `ON DELETE CASCADE` → the cascade case red; (c) `CHECK (attempts >= 0)` → the attempts-0 case red; (d) delete the failure outside the save transaction (after it) → the throwing-upsert case red; (e) `< ATTEMPT_LIMIT` → `<= ATTEMPT_LIMIT` in `waiting` → the failures-3 case red. Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + 0 files, + Phase 1–2 tests); `pnpm build`

#### Manual Verification:

- [reviewer] `0005_summary_failures.sql`: forward-only, no `BEGIN`/`COMMIT`, numbered without a gap, alters no existing table; the proof runs on a populated v4 database with `foreign_keys = ON`; no test opens `data/ai-digest.db`

---

## Phase 3: Summarise batch policy over stored failures, test-first

Driver: tdd
Driver why: `runSummarise` records no failure and has no exhausted lines; runner tests with a fake summariser and temporary SQLite can fail first.
Full e2e in phase gate: no

### Overview

Record per-item failures (never `limit`/`auth`), report exhaustion, keep the 429 stop (`[human]` 6.14) — SU-3, SU-4,
verdict-summary #4.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/run-summarise.test.ts`

**Intent**: Pin what counts, what is printed and that 6.14 holds.

**Contract**: cases —
- a `retry`-class failure (`ok:false, auth:false, limit:false`) in the batch → `summary_failures` attempts 1 with the
  reason; three batches failing the same video → attempts 3, the third prints `video=<id> exhausted failures=3`, a
  fourth batch does not call the summariser for it (`0 videos waiting`), header `summarise: N videos waiting
  no_transcript=X exhausted=1`;
- a `limit` outcome → `stopped: usage or rate limit (…) not_tried=N`, exit 1, **no** `summary_failures` row for
  that video (6.14 pinned); an `auth` outcome → existing stop and exit, no row;
- streak: 3 per-item failures in a row still stop with `stopped: 3 summaries failed in a row not_tried=N`, each
  recorded; with an exhausted oldest video and a never-tried newer one, the newer one is tried first;
- success after 2 failures → summary saved, failure row gone;
- `findInput` "skipped reason" in the batch records nothing;
- single id: a failing call records a failure (exit 1); an exhausted video with an id is still summarised (manual
  override) and its failure row disappears on success; a `limit` outcome with an id records nothing.

#### 2. Runner

**File**: `src/core/run-summarise.ts`

**Intent**: Move the failure write after the `auth`/`limit` checks; print exhaustion; keep exit codes.

**Contract**: per-item failure → `store.recordFailure(id, outcome.reason, now)`; when the returned attempts reach
`ATTEMPT_LIMIT`, print `video=<id> exhausted failures=<n>`; header gains `exhausted=<store.countExhausted()>`;
summary line `summarise: ok=… failed=… exhausted=<new this batch>`; exit codes unchanged (0 / 1 / 2).

### Success Criteria:

#### Automated Verification:

- Red first: with only the test changed, `node_modules/.bin/vitest run src/core/run-summarise.test.ts` fails on the new cases
- Green: the same command passes (sandbox disabled: the entry-point case spawns `tsx`)
- Deliberate break + meta-check: (a) record the failure before the `limit` check → the 6.14 case red (meta-check: the test reads the table, not the stop line, so it proves "never counted", not "stopped"); (b) skip `recordFailure` in single-id mode → the single-id failure case red; (c) print the exhausted line at `> ATTEMPT_LIMIT` → the third-batch case red. Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + 0 files, + Phase 1–3 tests); `pnpm build`

#### Manual Verification:

- [reviewer] A `limit`/`auth` outcome never reaches `recordFailure`; the stored reason goes through the store's cap and scrub; no API key handling changed

---

## Phase 4: Exhausted items in the digest, docs, live check and seam sweep

Driver: tdd
Driver why: `eligible` holds every failure and the renderer has no summary-failure suffix; digest store and render tests can fail first (docs, follow-ups and the live check ride on the same phase).
Full e2e in phase gate: no

### Overview

Exhausted failures become `ready` in `no_transcript` and are listed once (markdown-weekly-digest #3, FR-013); an
exhausted summary failure carries a Polish suffix. Then agent docs, follow-ups bookkeeping, the live check on a
copied database and the seam sweep.

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/db/digests.test.ts`, `src/core/digest/render.test.ts`, `src/core/run-build-digest.test.ts`

**Intent**: Pin the limit boundary in `eligible`, "once" across builds and the rendered line.

**Contract**: cases —
- `eligible`: `blocked` / `error` at attempts 2 → held (`blocked` / `error`), at 3 → ready `no_transcript`; ok
  transcript without summary and failures 2 → held `no_summary`, failures 3 → ready `no_transcript`; a summary
  present with a stale failure row (inserted directly) → `summary` section as before;
- `entries`: `summaryFailed` true for a claimed exhausted summary failure, false for transcript failures and for an
  item whose failure row was cleared by a later `save`;
- render: an entry with `summaryFailed` renders `- [Tytuł](url) — nie udało się streścić`; a transcript failure
  stays `- [Tytuł](url)`; the golden file is unchanged otherwise; `counts.noTranscript` counts both;
- build-digest: an exhausted transcript failure is listed in week A and absent from week B's file; same for an
  exhausted summary failure; an under-limit failure built in week A, exhausted later → listed in week B (not lost).

#### 2. Store and render

**Files**: `src/core/db/digests.ts`, `src/core/digest/render.ts`

**Intent**: Add `t.attempts` and `f.attempts` to `candidates`; exhausted → ready; the render change stays one line
in the „⚠️ Bez transkryptu” body (S-06 overlap).

**Contract**: `DigestEntry` gains `summaryFailed: boolean` (from `weekEntries` `LEFT JOIN summary_failures`);
`HeldReason` unchanged (its counts now mean under-limit only); suffix text exactly ` — nie udało się streścić`.

#### 3. Agent docs

**File**: `AGENTS.md`

**Intent**: `transcripts`: waiting set = no row, `blocked`/`error` under 3 attempts, young `no_captions`; order by
attempts; three `blocked`/`error` in a row stop; `exhausted` lines; single id overrides. `summarise`: per-item
failures stored in `summary_failures` (migration 0005), 3 → exhausted and not retried; usage/rate limit and
authentication never counted; single id overrides. `build-digest`: exhausted failures listed once under „Bez
transkryptu”, summary failures with the suffix; `held:` counts under-limit failures. Project Structure: `db/`
holds `attempts.ts` and the `summary_failures` store in `summaries.ts`.

#### 4. Follow-ups bookkeeping

**Files**: `context/changes/failed-item-retries/follow-ups/review-fixes.md` (new); the archived
`follow-ups/review-fixes.md` of `2026-11-11-observability-fixes`, `2026-11-10-video-transcripts`,
`2026-11-10-video-verdict-summary`, `2026-11-11-markdown-weekly-digest`

**Intent**: Close in their archived files (a `Closed by failed-item-retries (S-08), <phase>` line under the item):
observability #5 (SU-3/SU-4), #23 (TR-4; TR-6 half: `no_captions` 48 h rule unchanged, already listed);
video-transcripts #1, #10 (streak half; per-run cap stays with S-07); video-verdict-summary #4; markdown #3;
markdown #4 **S-08 half only** (floor: 0 rows at the limit on the copy; its "first real digest read" trigger and
that slice's `[human]` 4.13 stay open); verdict-summary #8 `save` half. New file records, each with `Trigger:`:
429 raised as an exception would count (next edit of `agent.ts`); the server database's exhausted count is
unobserved (S-07 first server run); `blocked` from a mislabelled 403 now spends attempts (observability #21); the
cadence vs limit (S-07). It also lists, as carried with the reason (plan review F3): markdown-weekly-digest #6
(its trigger "next edit of `summaries.ts`" fires here; observability #24 lives in `agent.ts`, not edited; #8's
`get` validation, `buildUserMessage` whitespace, JSON-schema target and SDK `env` are not retry work;
video-transcripts #6 is digest language) and first-video-fetch-review #2 (a `pending` premiere is held, not failed;
reopen if `held.pending` grows in real logs).

#### 5. Live check (temporary root, copied database)

**Intent**: `ROOT=/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/<session>/scratchpad/s08-live` (absolute
literal; guard `[ -n "$ROOT" ]` and not the repo); `cp` `data/ai-digest.db{,-wal,-shm}` and `data/channels.json`
into `$ROOT/data/`; record `stat` mtime of `data/ai-digest.db` before. On the copy only (sqlite3): mark every
waiting video but at most 2 as `blocked` with attempts 3, so the batch makes ≤ 2 network attempts. Run
`AI_DIGEST_ROOT="$ROOT" pnpm run transcripts` (quote header `exhausted=`, lines, summary); then (0005 now applied)
insert `summary_failures` attempts 3 for every video waiting for a summary; `pnpm run summarise` → `0 videos waiting
… exhausted=N`, no model call; `pnpm run summarise <one exhausted id>` → 1 real call (manual override), failure row
gone on success (≤ 2 real calls in total, never `ANTHROPIC_API_KEY`); `pnpm run build-digest` twice (second
`added=0`). Quote the „Bez transkryptu” lines (titles may be shown, no summary text) and exit codes. Confirm
`data/ai-digest.db` mtime unchanged and no repo `digest/`. Remove `$ROOT`.

#### 6. Seam sweep

**Intent**: One definition of `ATTEMPT_LIMIT` and no literal `3` in the limit predicates; no stale comment saying
`blocked`/`error` are retried forever or held until S-08 (`transcripts.ts` `waitingVideos` doc comment,
`digests.ts`, `run-transcripts.ts` exit-code comment); no `user_version` 4 assertion left; `AGENTS.md` lines above
and migration 0005; usage lines unchanged.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/db/digests.test.ts src/core/digest/render.test.ts src/core/run-build-digest.test.ts` fails on the new cases
- Green: the same command passes
- Deliberate break + meta-check: (a) `attempts > ATTEMPT_LIMIT` in `eligible` → the attempts-3 ready case red; (b) drop the `NOT EXISTS digest_items` guard → the week-B absence cases red (meta-check: "once" is proven by membership across two builds, not by the predicate); (c) render the suffix for every `no_transcript` entry → the transcript-failure line case red. Each restored
- Seam sweep: `rg -n "ATTEMPT_LIMIT =" src/core` one definition; `rg -n "0005|summary_failures" AGENTS.md` ≥ 1 line; `rg -n "held until S-08|retried forever" src/core AGENTS.md` nothing; `rg -n 'toBe\(4\)' src/core/db/db.test.ts` shows no `user_version` assertion; `rg -c "Closed by failed-item-retries" context/archive` ≥ 6 lines across the four files; the new `follow-ups/review-fixes.md` has ≥ 4 `Trigger:` lines
- Deliberate break + meta-check (docs): rename `summary_failures` to `summary_errors` in `AGENTS.md` → the `rg` check prints nothing; restore (meta-check: the check reads the table name, not just the file)
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- Scope: `git diff main --stat` lists only `src/core/**`, `AGENTS.md`, `context/foundation/roadmap.md`, the four archived follow-up files and the change dir
- Local gate green in contract order (sandbox disabled for Vitest; baseline + 0 files, + all new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Live check on a temporary absolute root with a copied database (never `data/`): transcripts header `exhausted=` quoted, summarise batch made no call, ≤ 2 real summarise calls in total, digest „Bez transkryptu” lines quoted, second build `added=0`; `data/ai-digest.db` mtime unchanged
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has a line matching `Test Files .*passed` and none matching `Test Files .*failed` — seen as `Test Files  38 passed (38)` in `scripts/ci-local.sh --log 9de431985b68f6e330552607dbc052288fd4fe3d gate` (the script rejects a short sha with its usage text and exit 0, so a short sha would read as "no line")
- [human] Retry limit 3 failed attempts per item and per stage (transcript, summary); usage/rate limit and authentication never count (PRD Open Question 4): confirm or pick another value (one constant, `ATTEMPT_LIMIT`)
- [human] Row 6.14 from observability-fixes: the summarise batch keeps stopping on a usage/rate limit (429), which is never counted as an item attempt — confirm or reverse against PRD „Błąd pojedynczej pozycji nie zatrzymuje runu” (decided against its literal text: a quota limit is account-wide, not one item's error)
- [human] Digest wording for exhausted summary failures: listed under „⚠️ Bez transkryptu” with the suffix „— nie udało się streścić” (PRD FR-013 names only „Bez transkryptu”; a separate section would need a table rebuild) — confirm or ask for a separate section

**Implementation Note**: The live check needs the sandbox disabled for `pnpm`/network; the root is an absolute
literal path (profile § 8: `$TMPDIR` differs between sandboxed and unsandboxed calls).

---

## Testing Strategy

### Unit Tests:

- `render.test.ts`: the suffix line and the unchanged golden file.

### Integration Tests:

- `transcripts.test.ts`, `summaries.test.ts`, `digests.test.ts`, `db.test.ts`: limit boundaries, ordering,
  exhausted counts, migration 0005 on a populated v4 database with foreign keys on, failure lifecycle.
- `run-transcripts.test.ts`, `run-summarise.test.ts`, `run-build-digest.test.ts`: batch policy (streaks, throw
  path, 6.14), exhausted lines, once-only listing across two builds.

### Manual Testing Steps:

1. Reviewer: Phase 4 live check; CI row at ship.
2. Maintainer: the three `[human]` rows.

## Performance Considerations

Two extra `LEFT JOIN`s on primary keys over hundreds of rows; one extra write per failed summary. Bounded retries
reduce quota spent on stuck items.

## Migration Notes

`0005_summary_failures.sql` applies when any command next opens the database (locally at the author's next
command; on the server with the next engine run). New table only; forward-only; rollback = restore the database
file from before the upgrade (the code refuses a database newer than itself). The populated-v4 proof test is the
data proof (profile § 2: no migration-on-data command).

## References

- Change: `context/changes/failed-item-retries/change.md`; research: `context/changes/failed-item-retries/research.md`
- Contract: `context/runs/2026-11-11-s05-s08-s06/agent-contract.md`; profile `context/foundation/autonomous-run.md` §§ 2, 4, 7, 8
- Format example: `context/archive/2026-11-11-markdown-weekly-digest/plan.md`
- PRD: FR-013 (+ Socrates), § guardrails („Błąd pojedynczej pozycji nie zatrzymuje runu”), Open Question 4
- Code: `src/core/db/transcripts.ts` `createTranscriptStore`; `src/core/run-transcripts.ts` `runTranscripts`;
  `src/core/db/summaries.ts` `createSummaryStore`; `src/core/run-summarise.ts` `runSummarise`;
  `src/core/summarise/agent.ts` `createAgentSummariser`; `src/core/db/digests.ts` `createDigestStore`;
  `src/core/digest/render.ts` `renderDigest`; `src/core/db/open.ts` `migrate`; `src/core/db/db.test.ts`
- Follow-ups: observability-fixes #5, #23, 6.14; video-transcripts #1, #10; video-verdict-summary #4, #8;
  markdown-weekly-digest #3, #4

## Known risks

- **429 thrown as an exception** lands in `attempt`'s `catch` as `kind: "retry"` and would count as an item failure;
  no evidence it happens in SDK 0.3.322. Bounded by `FAILURE_STREAK_LIMIT` (3 items per run). Follow-up. The same
  holds for any environment-wide thrown failure (network down, CLI crash: `query failed: …`): each outage run spends
  one attempt on up to 3 items; ordering by failures spreads it, but with ≤ 3 items waiting, 3 outage runs exhaust
  them all. Plan review O1 kept this (a message-pattern 429 classifier in `agent.ts` would be speculative without an
  observed message; `auth` — e.g. an expired token — is already never counted).
- **`blocked` counts**: an outage spends one attempt on up to 3 videos per run; ordering by attempts spreads it, so
  exhausting one video takes 3 outage runs that each reach it. A mislabelled 403 (T-6) now costs attempts.
- **Cadence**: the limit counts runs, not time; S-07's cron cadence decides how fast 3 attempts pass (daily runs ⇒
  3 days). Recorded for S-07.
- **Earlier `no_captions` attempts** count toward the same `transcripts.attempts` when a row later turns
  `blocked`/`error` (inherent to the existing counter); bounded, accepted.
- **Manual override after exhaustion**: an item claimed into `no_transcript` that later succeeds stays only in its
  claimed week (membership); the summary stays in the archive. Because `summaryFailed` comes from a live `LEFT JOIN
  summary_failures`, a rebuild of that same week after such a success drops the suffix (plan review O2; accepted).
- **Server database** counts unobserved; the first post-S-08 digest there may list several exhausted items at once.
- **S-06 overlap** in `render.ts` / `digests.ts` kept to one render line and one entry field.

## Autonomous decisions

- **Limit 3 failed attempts per item and per stage** (change.md decision 1). Rejected: 1 (no retry), 2 (one transient
  outage exhausts), ≥ 5 (a month of weekly runs before the reader learns), a time window (does not bound attempts).
  Would change it: S-07 picking daily runs, logs showing failures clearing on the 4th+ try, or the maintainer.
  `[human]` row 4.11.
- **`blocked` counts toward the limit**, mitigated by ordering waiting lists by attempts first. Rejected: excluding
  `blocked` (an IP-wide block would then retry forever). Would change it: logs showing `blocked` clearing after
  the 3rd try, or most `blocked` being IP-wide.
- **Record an `error` row when the batch `catch` fires** (best effort; if that write throws too, print
  `record=failed` and go on). Rejected: leave thrown failures uncounted (a video that always throws would retry
  forever). Would change it: throws turning out to be mostly environment-wide `SQLITE_BUSY` from concurrent runs
  — then count them in the streak only (S-07 adds a process lock).
- **One combined `blocked|error` streak of 3.** Rejected: two separate streaks (an alternating mixed outage — proxy
  half down — would never stop and spend an attempt on every waiting video). Would change it: a real run where an
  `error` streak hides a recovering proxy.
- **Exhausted summary failures listed under „⚠️ Bez transkryptu” with the suffix „— nie udało się streścić”.**
  Rejected: a new section value (needs a `digest_items` rebuild, a heading absent from PRD/plan § 5, more S-06
  overlap); a plain link (mislabels a video that has a transcript). `[human]` row. Would change it: the maintainer
  wanting a separate section.
- **`[human]` 6.14: keep the stop on 429 and never count it** — against the PRD guardrail's literal text („Błąd
  pojedynczej pozycji nie zatrzymuje runu”): a quota limit is account-wide, every further call would fail the same
  way and, with a limit, spend innocent items' attempts; the digest still builds. `[human]` row. Would change it:
  the maintainer reversing 6.14, or evidence a 429 clears in seconds (then backoff instead of stop).
- **Failures stored in a new table, cleared on success** (research). Rejected: sentinel `summaries` row (breaks
  `verdict NOT NULL`), in-memory skip (no limit across runs). Would change it: nothing in the current schema.
- **Single-id commands override the limit.** Why: the author's manual retry path. Would change it: a request to
  make exhaustion final even by hand.
- **`save` → `ON CONFLICT DO UPDATE`** (verdict-summary #8's `save` half, triggered by editing `summaries.ts`);
  the rest of #8 stays open. Would change it: a reviewer preferring to keep `INSERT OR REPLACE` (no behaviour
  difference today: nothing references `summaries`).
- **No `agent.ts` edit**: the 429-as-exception gap stays a follow-up. Would change it: one observed in a log.
- **Four phases, all `tdd`**: research's 5–6 merged (store limit + batch policy for transcripts in one phase; docs,
  follow-ups, live check and seam sweep into the digest phase). Rejected: a separate docs phase (no logic; thin).
  Would change it: Phase 4's agent nearing its context limit (cut: digest code first, docs/live second).
- **No interview, no subagents**: research answered every codebase question; the skill's complexity/budget/structure
  questions are replaced by these decisions (unattended run; complexity MEDIUM).
- **Roadmap S-08 → `planning` committed with this plan** (step prompt overrides the skill's "leave it uncommitted").

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Transcript attempt limit and batch policy, test-first

#### Automated

- [x] 1.1 Red first: new transcript store and batch cases fail, other files pass — dd81c5a
- [x] 1.2 Green: transcripts store and run-transcripts tests pass — dd81c5a
- [x] 1.3 Deliberate breaks (<= limit, blocked-only streak, no record in catch, published_at order) go red and are restored — dd81c5a
- [x] 1.4 Local gate green (baseline + delta) — dd81c5a

#### Manual

- [x] 1.5 [reviewer] Limit read from ATTEMPT_LIMIT only; exit codes and single-id override unchanged; no test opens data/ — impl-review

### Phase 2: Migration 0005 and summary failure store, test-first

#### Automated

- [x] 2.1 Red first: migration 0005 and summary failure store cases fail, other files pass — a47abc2
- [x] 2.2 Green: src/core/db passes — a47abc2
- [x] 2.3 Deliberate breaks (data statement in 0005, cascade, attempts CHECK, delete outside transaction, <= limit) go red and are restored — a47abc2
- [x] 2.4 Local gate green (baseline + delta) — a47abc2

#### Manual

- [x] 2.5 [reviewer] 0005 forward-only, no BEGIN/COMMIT, no gap, alters no table; proof on populated v4 with foreign_keys ON; no test opens data/ — impl-review

### Phase 3: Summarise batch policy over stored failures, test-first

#### Automated

- [x] 3.1 Red first: run-summarise failure cases fail — 6252f96
- [x] 3.2 Green: run-summarise tests pass, including the tsx entry point — 6252f96
- [x] 3.3 Deliberate breaks (record before limit check, no record in single-id, exhausted at > limit) go red and are restored — 6252f96
- [x] 3.4 Local gate green (baseline + delta) — 6252f96

#### Manual

- [x] 3.5 [reviewer] limit/auth never reach recordFailure; stored reason capped and scrubbed; API key handling unchanged — impl-review

### Phase 4: Exhausted items in the digest, docs, live check and seam sweep

#### Automated

- [x] 4.1 Red first: digest store, render and build-digest cases fail — bd31a03
- [x] 4.2 Green: the three digest test files pass — bd31a03
- [x] 4.3 Deliberate breaks (> limit in eligible, no membership guard, suffix on every no_transcript entry) go red and are restored — bd31a03
- [x] 4.4 Seam sweep: one ATTEMPT_LIMIT, AGENTS.md 0005/summary_failures, no stale comments, no user_version 4, Closed lines and Trigger lines — bd31a03
- [x] 4.5 Deliberate break (renamed table in AGENTS.md) is caught and restored — bd31a03
- [x] 4.6 validate-rule-files.sh PASS — bd31a03
- [x] 4.7 Scope: diff lists only the planned files — bd31a03
- [x] 4.8 Local gate green (baseline + all deltas) — bd31a03

#### Manual

- [x] 4.9 [reviewer] Live check on a temporary root with a copied database: exhausted counts quoted, no batch summarise call, ≤ 2 real calls, digest lines quoted, second build added=0, data/ untouched — impl-review
- [x] 4.10 [reviewer] (CI at ship) gate log Test Files passed, none failed — CI ci-local@9f1624d
- [x] 4.11 [human] Confirm or change the retry limit 3 per item and per stage (429/auth never count) — decyzja właściciela 2026-11-11: limit 3 zostaje przy codziennej kadencji (fetch → transcripts → summarise codziennie, build-digest i send w piątek), czyli ok. 3 dni na pozycję
- [x] 4.12 [human] Confirm or reverse 6.14: summarise keeps stopping on 429, never counted (vs PRD per-item guardrail) — decyzja właściciela 2026-11-11: zatrzymanie partii na 429 zgodne z PRD — to awaria środowiska, nie pozycji, a digest i tak wychodzi; awarie środowiska (blokada IP, 529/5xx) też nie zużywają prób (audyt RT-1, follow-up #9)
- [x] 4.13 [human] Confirm or change the digest wording for exhausted summary failures (suffix under Bez transkryptu) — decyzja właściciela 2026-11-11: dopisek „— nie udało się streścić” zostaje
