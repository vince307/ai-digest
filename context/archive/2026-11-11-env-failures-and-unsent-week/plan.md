# Environment failures never spend attempts; send catches up unsent older weeks — Implementation Plan

## Overview

Non-roadmap fix slice `fix:env-failures-and-unsent-week`, due before S-07 switches on the scheduled run. Two owner
decisions of 2026-11-11 (PR #37), from the observability audit
`context/audits/observability/2026-11-11_1440-weekly-digest-failed-item-retries-digest-email.md`:

- **RT-1**: an ENVIRONMENT failure (YouTube IP block for `transcripts`; Claude 529 / 5xx / network for `summarise`)
  never consumes a video's attempt. `ATTEMPT_LIMIT` stays 3; item-specific failures keep counting; usage/rate limit
  and auth stay uncounted; three failures in a row still stop a batch. A video that fails alone while others pass
  still counts (failed-item-retries #9).
- **SE-1**: `send` without an argument sends every OLDER week that is certainly unsent (`sent_at` and
  `send_started_at` both empty) before the current week, oldest first; an uncertain older week (`send_started_at`
  kept) is never auto-sent: one alarm line, exit 1. Explicit `send <week>` is unchanged.

Code and comments English; reader-facing text untouched (no digest or e-mail wording changes).

## Current State Analysis

From `research.md` (anchors are file + symbol):

- `src/core/db/transcripts.ts` `createTranscriptStore` `upsert` inserts `attempts = 1` and adds 1 on every non-`ok`
  re-record; `waiting` takes `blocked`/`error` rows below `ATTEMPT_LIMIT`, fewest attempts first. Schema 0002 allows
  `attempts = 0` (`CHECK (attempts >= 0)`), and such a row stays waiting.
- `src/core/run-transcripts.ts` `runTranscripts`: `attempt()` records at once; the batch prints `exhausted` when a
  failing row reaches the limit; `FAILURE_STREAK_LIMIT = 3` over `blocked|error`; the batch `catch` records an
  unrecorded throw as `error` but never prints `exhausted` (failed-item-retries #6). `error` mixes environment
  causes (timeouts, proxy, `yt-dlp could not start`) and item causes (`empty transcript`) in free text merged from
  two mechanisms by `transcripts/chain.ts` `runChain` `describe`: the class cannot be read reliably from `detail`.
- `src/core/summarise/agent.ts` `createAgentSummariser` `attempt` returns `ok | retry | auth | limit`; `retry` mixes
  environment causes (`is_error` 5xx/529 or no status, `error_during_execution`, `error_max_budget_usd`, no result
  message, thrown `query failed`) and item causes (`invalid structured output`, `error_max_turns`,
  `error_max_structured_output_retries`, 4xx other than 401/403/429). The wrapper retries `retry` up to
  `MAX_ATTEMPTS = 2`.
- `src/core/run-summarise.ts` `runSummarise` `summariseOne`: `outcome.auth || outcome.limit ? 0 :
  store.recordFailure(…)`. `summary_failures.attempts` has `CHECK (attempts >= 1)` (0005), so an uncounted failure
  must leave no row (defer the call), not a 0 row.
- `src/core/db/digests.ts` `createDigestStore` `unsentOlder` = weeks `< current` with `sent_at IS NULL`, ignoring
  `send_started_at`: certain and uncertain older weeks are indistinguishable (change.md claim 12).
- `src/core/run-send.ts` `runSend` (auto) prints `send: unsent older week=<w>` per older week and never sends one;
  the rest of the body handles one week (`refuse`, compose, `verify`, `beginSend` in an immediate transaction,
  `sendMail`, `isCertainlyUndelivered` → `restoreSendStarted`, `markSent`, `failureLine`).
- **Orchestrator facts (2026-11-11)**: the production database was created by an image that already had migration
  0006; its only digest week is 2026-W46, sent (send exit 0). The maintainer's local `data/` is at `user_version` 3
  (no `digests` table). So no week built before migration 0006 exists anywhere: research's risk "pre-0006 weeks will
  be auto-sent" (digest-email-delivery #4, change.md D4) has no instance today.
- No `context/foundation/lessons.md` exists (nothing to apply). E2E off, no UI, no DESIGN-GAP. Every test file this
  plan touches exists; Vitest file count stays at baseline (41), deltas are in tests.

## Desired End State

- `pnpm run transcripts` (batch): a `blocked`/`error` result is stored at once (status, detail) without spending an
  attempt and is *pending*; a later passing video (any non-failing status) in the same batch counts every pending
  failure; a batch ending in `stopped:` drops them; a batch ending naturally counts them only if some video passed.
  A full outage (`stopped:` after 3, or nothing passing) spends no attempt. `exhausted` lines appear when a counted
  failure reaches the limit, including for a throw caught by the batch `catch` (#6). Summary line ends
  `exhausted=<K> uncounted=<U>`. Single id = a batch of one: a failing single-id attempt is never counted.
- `pnpm run summarise`: each failure carries a class; item-class failures are counted at once (as today);
  environment-class failures follow the same pending rule (counted on a later `ok`, dropped on any `stopped:`,
  counted at natural end only with ≥ 1 `ok`); usage/rate limit and auth never counted. Single id: item class
  counted, environment class never. Summary line ends `exhausted=<K> uncounted=<U>`.
- `pnpm run send` (automatic): older weeks ascending — certain → sent (`send: week=<w> sent`), uncertain → the
  existing uncertain line and exit ≥ 1, continue; the first send failure of an older week stops the run (exit 1,
  later weeks and the current week untried); an older week whose file cannot be composed → line, skipped, exit ≥ 2,
  continue; then the current week exactly as today. Final exit = worst code seen. `verify()` runs at most once per
  run, before the first mail. The `send: unsent older week=` line is gone. Explicit mode unchanged.
- `AGENTS.md` entries `transcripts`, `summarise`, `send` describe the new behaviour.
- Verify: Vitest green (baseline 41 files + 0, new tests); a dead-proxy live check on a copied database shows a
  `stopped:` batch spending no attempt.

### Key Discoveries:

- Pending failures are always exactly the trailing failure streak (any pass settles all of them), so the rule needs
  no persistent state and no migration.
- `waitingVideos` / `waitingForSummary` order fewest attempts first, so uncounted videos are retried first next run.
- `refuse` in `run-send.ts` already produces the uncertain line a per-older-week alarm needs.
- `beginSend(week, at, "auto")` already refuses `sent` and `uncertain` rows atomically, so the older-week loop can
  reuse it unchanged as the concurrency guard.

## What We're NOT Doing

- No classification of transcripts `detail` strings; no edit of `primary.ts`, `fallback.ts`, `chain.ts`
  (observability-fixes #22 stays open).
- No migration; no persisted `env|item` class on a row (audit suggestion "exhausted z powodem env|item").
- No immediate batch stop on a single 529/5xx (stop stays the 3-in-a-row streak; `[human]` row 4.8).
- No `agent.ts` reason redaction or cap change (observability-fixes #24, carried) and no digest-language work
  (markdown-weekly-digest #6, carried).
- No change to `ATTEMPT_LIMIT`, the 48 h `no_captions` rule, `build-digest` membership, the explicit-send path,
  e-mail wording, S-07 scheduling, journald or failure mail.
- No age cap on older-week catch-up (not in the owner decision; no pre-0006 week exists).
- No PRD, roadmap or `ai-digest-2-PLAN.md` edit (non-roadmap change; the skill's roadmap sync does not apply).

## Implementation Approach

Three test-first vertical phases, each with its `AGENTS.md` entry: transcripts (creates the shared pending-failure
helper), summarise (failure class in `agent.ts` + the same helper), send (older-week catch-up); then a short `impl`
Phase 4 for follow-ups bookkeeping, scope check and the seam sweep (split out by the plan review so every phase's
driver fits its work and Phase 3 stays sized for one agent). Research's docs-only phase stays folded: each phase
documents its own command.

## Critical Implementation Details

- **Rule R, one implementation**: Phase 1 adds `src/core/pending-failures.ts` with a tiny run-layer helper (no DB
  access): `add(entry)`, `pass()` → returns and clears the pending entries (to be counted), `drop()` → returns the
  count and clears (stopped), `end(hadPass)` → entries to count when `hadPass`, otherwise dropped. Both runners call
  it; the store only gets a "count / don't count" parameter. Phase 2 reuses it, never copies it.
- **Transcripts store contract**: `recordAttempt(itemId, attempt, at, opts?: { count?: boolean })`, default
  `count: true` (non-failing statuses keep today's behaviour). `count: false` inserts `attempts = 0` / leaves
  `attempts` unchanged on conflict, still writing status, detail and `last_attempt_at`. New
  `countAttempt(itemId): number | undefined` adds 1 only where the row is still `blocked`/`error` (`RETURNING
  attempts`), `undefined` otherwise.
- **Ordering in a batch iteration**: record the result → print the per-video line → if it passed, count the pending
  entries (print their `counted`/`exhausted` lines) → streak check. At `stopped:` drop pending before the summary
  line; at natural end call `end(hadPass)`.
- **Summarise class**: environment = `is_error` with `api_error_status` absent or ≥ 500 (unless `terminal_reason`
  is `prompt_too_long` or `structured_output_retry_exhausted`), `error_during_execution`, `error_max_budget_usd`,
  no result message, thrown `query`. Item = `invalid structured output`, `error_max_turns`,
  `error_max_structured_output_retries`, `is_error` with another 4xx, the two item terminal reasons. The last
  in-call attempt's class is returned.
- **Send exit precedence**: worst code seen wins (2 > 1 > 0); a stop after an older-week send failure returns at
  once with the worst so far (≥ 1).

## Phase 1: Transcripts — environment failures pending under rule R, test-first

Driver: tdd
Driver why: no uncounted record, pending/settle logic or `uncounted=` exists; store and runner tests with temporary SQLite and fake mechanisms can fail first.
Full e2e in phase gate: no

### Overview

A `blocked`/`error` transcript result no longer spends an attempt unless another video in the same batch passes;
a full outage spends nothing; #6 (no `exhausted` line from the batch `catch`) is fixed by the same path.

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/db/transcripts.test.ts`, `src/core/run-transcripts.test.ts`

**Intent**: Pin rule R for transcripts and the new store parameter before writing them.

**Contract**: cases —
- store: `recordAttempt(…, { count: false })` on a new video → row `blocked`, attempts 0, still waiting; on an
  existing `error` row at 2 → status/detail/`last_attempt_at` updated, attempts 2; default call unchanged (+1);
  `countAttempt` on a `blocked` row at 2 → returns 3 and the row leaves `waitingVideos`; on an `ok` row → `undefined`,
  row unchanged;
- batch: 3 failures in a row → `stopped: …`, every one of the 3 rows at its previous attempts, summary
  `uncounted=3`, exit 1 (outage spends nothing; the existing streak cases update their attempt expectations);
  fail, fail, ok → the two failures counted after the `ok` (`video=<id> counted attempts=<n>` lines), `uncounted=0`;
  ok, fail (natural end) → counted; fail only (single waiting video, natural end, no pass) → not counted,
  `uncounted=1`; a failing per-video line carries ` counted=pending`; a pending failure reaching the limit when
  counted prints `video=<id> exhausted attempts=3 status=<s>` and adds to `exhausted=`; a throw caught by the batch
  `catch` (stored as `error`, uncounted) followed by an `ok` is counted and, at attempts 2 before, prints the
  `exhausted` line (#6); the `record=failed` case still goes on and is not counted;
- single id: a failing single-id attempt stores status/detail and leaves attempts unchanged (the existing
  "attempts grow to 4" case becomes "attempts stay 3, still attempted"); exit codes unchanged.

#### 2. Helper, store and runner

**Files**: `src/core/pending-failures.ts` (new), `src/core/db/transcripts.ts`, `src/core/run-transcripts.ts`

**Intent**: Store gets the count switch and `countAttempt`; the runner records failing results uncounted, feeds the
helper, and counts / drops per rule R. Exit codes 0 / 1 / 2 and the stream split unchanged.

**Contract**: see Critical Implementation Details (helper, store contract, ordering). Summary line
`transcripts: ok=… error=… degraded=D exhausted=K uncounted=U`; per-video failing line suffix ` counted=pending`;
settle line `video=<id> counted attempts=<n>`. Doc comments of `recordAttempt`, `waitingVideos` and the
`runTranscripts` exit-code comment updated.

#### 3. Agent docs

**File**: `AGENTS.md` (`pnpm run transcripts` entry)

**Intent**: Say that a `blocked`/`error` result spends an attempt only when another video in the same batch passes
(never in a batch stopped after 3 failures in a row, never with an id), the `counted=pending` / `uncounted=` output,
and that the limit 3 still applies to counted failures.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/db/transcripts.test.ts src/core/run-transcripts.test.ts` fails on the new cases; every other test file passes
- Green: the same command passes
- Deliberate break + meta-check: (a) runner records failures with `count: true` → the outage case red (meta-check: the case reads `attempts` from the table, not the output line); (b) count pending on `stopped:` → the outage case red; (c) `end()` counts without a pass → the lone-failure case red; (d) skip the `exhausted` line in the settle path → the #6 throw case red. Each restored
- `AGENTS.md` transcripts entry: `rg -n "uncounted" AGENTS.md` prints the `transcripts` line
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 41 files + 0, + new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Live check on a copied database: `ROOT=<the implementing session's scratchpad, absolute literal>/env-live`, guard `[ -n "$ROOT" ]` and not the repo; `cp` `data/ai-digest.db` (+ `-wal`/`-shm` if present) into `$ROOT/data/`; record `stat` mtime of `data/ai-digest.db`; on the copy only ensure ≥ 3 waiting videos (delete up to 3 `transcripts` rows of accepted videos with `sqlite3` on the copy); run `AI_DIGEST_ROOT="$ROOT" HTTPS_PROXY=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 NODE_USE_ENV_PROXY=1 pnpm run transcripts` twice; quote both summaries (`stopped:` and `uncounted=3` expected) and `SELECT item_id, status, attempts` for the tried rows (attempts unchanged across both runs). If a video passes despite the dead proxy, quote it and say the check is inconclusive. `data/ai-digest.db` mtime unchanged; remove `$ROOT`
- [reviewer] No `detail` string classification added; `primary.ts`, `fallback.ts`, `chain.ts` untouched; `ATTEMPT_LIMIT` unchanged; no test opens `data/ai-digest.db`

---

## Phase 2: Summarise — failure class in agent.ts and rule R in the batch, test-first

Driver: tdd
Driver why: `SummariseOutcome` has no class and `runSummarise` counts every non-auth/limit failure at once; agent and runner tests with fake `query` and a fake summariser can fail first.
Full e2e in phase gate: no

### Overview

Split `retry` into environment and item; environment failures follow rule R through the Phase 1 helper; item
failures count at once (closes failed-item-retries #1: a thrown `query` is environment).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/summarise/agent.test.ts`, `src/core/run-summarise.test.ts`

**Intent**: Pin the class of every `retry` branch and rule R in the summarise batch.

**Contract**: cases —
- agent: 529 (`assistant("overloaded")`), 500, `is_error` without status, `error_during_execution`, no result
  message, a throw (both in-call attempts) → `environment: true`; `invalid structured output`, `error_max_turns`,
  `error_max_structured_output_retries`, `is_error` 400, `terminal_reason: prompt_too_long` with a 500 →
  `environment: false`; first attempt environment then second item → `false` (last attempt decides); auth/limit
  outcomes `environment: false`; reasons text unchanged (existing cases keep their strings);
- batch: env, env, env → `stopped: 3 summaries failed in a row not_tried=…`, no `summary_failures` row,
  `uncounted=3`; env, ok → the env failure counted after the `ok` (`video=<id> counted failures=1`); ok, env
  (natural end) → counted; env only (one waiting video) → not counted; env then a `limit` stop → env dropped,
  limit unrecorded (6.14 holds); item failure → counted at once as today; a pending env failure reaching
  `ATTEMPT_LIMIT` when counted prints `video=<id> exhausted failures=3`; the failed line carries
  ` class=environment|item`; summary line `summarise: ok=… failed=… exhausted=… uncounted=…`;
- single id: environment failure → no row, exit 1; item failure → row as today.

#### 2. Agent and runner

**Files**: `src/core/summarise/agent.ts`, `src/core/run-summarise.ts`

**Intent**: `Attempt` `retry` carries `environment`; the failure outcome exposes it; `summariseOne` stops recording
environment failures and the batch drives the shared helper. Exit codes and the auth/limit stops unchanged.

**Contract**: `SummariseOutcome` failure branch gains `environment: boolean`; classification per Critical
Implementation Details; `runSummarise` reuses `src/core/pending-failures.ts` (no second implementation);
`recordFailure` called for item failures at once and for pending env failures when counted. The `SummariseOutcome`
doc comment names the three uncounted kinds.

#### 3. Agent docs

**File**: `AGENTS.md` (`pnpm run summarise` entry)

**Intent**: Environment failures (Claude overloaded 529, 5xx, network/CLI failure) are stored only when another
video in the same batch succeeds; never in a stopped batch, never with an id; item failures count at once;
`class=` and `uncounted=` output.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/summarise/agent.test.ts src/core/run-summarise.test.ts` fails on the new cases
- Green: the same command passes (sandbox disabled: the entry-point case spawns `tsx`)
- Deliberate break + meta-check: (a) classify 529 as item → the agent 529 case and the batch outage case red; (b) classify `invalid structured output` as environment → its case red; (c) `recordFailure` for environment failures at once → the outage case red (meta-check: it reads `summary_failures`, not output); (d) count pending at a `limit` stop → the env-then-limit case red. Each restored
- `AGENTS.md` summarise entry: `rg -n "class=environment|uncounted" AGENTS.md` prints the `summarise` line
- Local gate green in contract order (sandbox disabled for Vitest; baseline 41 files + 0, + Phase 1–2 tests); `pnpm build`

#### Manual Verification:

- [reviewer] `limit`/`auth` never reach `recordFailure`; reason strings and their scrubbing unchanged (#24 not touched); `runSummarise` imports `pending-failures.ts` and holds no copy of rule R; no `ANTHROPIC_API_KEY` handling changed

---

## Phase 3: Send catches up certainly-unsent older weeks, test-first

Driver: tdd
Driver why: `unsentOlder` returns labels only and automatic `send` never sends an older week; store and `run-send` tests with the local `smtp-server` can fail first.
Full e2e in phase gate: no

### Overview

SE-1: automatic `send` sends certain older weeks oldest first before the current week, alarms on uncertain ones,
stops on the first older-week send failure; its `AGENTS.md` entry. (Bookkeeping and the seam sweep are Phase 4.)

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/db/digests.test.ts`, `src/core/run-send.test.ts`

**Intent**: Pin the row states, the order, the alarm, the stop and the exit codes; never a real SMTP host.

**Contract**: cases —
- store: `unsentOlder` returns `{ week, sendStartedAt }[]` ascending, excluding sent weeks and the current one
  (extends "unsentOlder lists earlier weeks without sent_at, ascending");
- automatic: W44, W45 certain + W46 current → three mails in order W44, W45, W46, each `sent_at` set, lines
  `send: week=<w> sent`, exit 0 (replaces "reports an older unsent week and does not send it");
  W45 uncertain + W46 → W45 uncertain line, W46 sent, W45 untouched, exit 1; W45 certain with RCPT 550 → W45
  `marker=cleared`, W46 not sent (no second mail), exit 1; W45 with a lost reply (timeout) → `marker=kept`, W46 not
  sent, exit 1, next automatic run prints the W45 uncertain line and sends W46 (exit 1); W45 file missing → compose
  line, W45 skipped (no marker), W46 sent, exit 2; W46 not built + W45 certain → W45 sent, `not built`, exit 1;
  W46 already sent + W45 certain → W45 sent, exit 0; `verify()` called once for a run sending two weeks (counted
  through a wrapping `deps.transport`); no line contains `unsent older week`;
- explicit: `send 2026-W46` with W45 certain → only W46 sent, W45 untouched.

#### 2. Store and runner

**Files**: `src/core/db/digests.ts`, `src/core/run-send.ts`

**Intent**: Widen `unsentOlder`; extract the per-week body of `runSend` into one function used for older weeks and
the current week; lazy one-time `verify()`; worst-code exit.

**Contract**: `DigestStore.unsentOlder(week): { week: string; sendStartedAt: string | null }[]`. Per older week:
`sendStartedAt` set → `refuse` line, code 1, continue; otherwise the per-week send with `beginSend(…, "auto")`;
its result 1 (verify, sendMail or markSent failure) → return worst at once; 2 (compose) → continue. Then the
current week unchanged. `runSend` exit-code doc comment rewritten (0 every attempted week sent or already sent;
1 a send failed, an uncertain week, or the current week not built; 2 usage, configuration, database, explicit
week without a row, or a digest file that cannot be composed).

#### 3. Agent docs

**File**: `AGENTS.md` (`pnpm run send` entry)

**Intent**: Replace "prints `send: unsent older week=<label>` … never sent automatically" with the catch-up rule:
certain older weeks sent oldest first before the current week; an uncertain one printed as `uncertain` (exit 1,
`send <week>` by hand), never auto-sent; the first older-week failure stops the run; exit-code list updated.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/db/digests.test.ts src/core/run-send.test.ts` fails on the new cases
- Green: the same command passes
- Deliberate break + meta-check: (a) send an uncertain older week (skip the `sendStartedAt` check) → the uncertain case red; (b) continue after an older-week send failure → the RCPT-550 case red (meta-check: it counts the server's received messages, not output lines); (c) `ORDER BY week DESC` → the order case red; (d) `verify()` per week → the verify-once case red. Each restored
- `AGENTS.md` send entry: `rg -n "never sent automatically|unsent older week" AGENTS.md src/core` prints nothing; `rg -n "oldest first" AGENTS.md` prints the `send` line
- Deliberate break (docs): put `unsent older week` back into `AGENTS.md` → the `rg` check prints it; restore
- Local gate green in contract order (sandbox disabled for Vitest; baseline 41 files + 0, + Phase 1–3 tests); `pnpm build`

#### Manual Verification:

- [reviewer] Explicit `send <week>` path unchanged (diff of its branch reviewed); no test uses a real SMTP host; no test opens `data/ai-digest.db`

---

## Phase 4: Follow-ups bookkeeping and seam sweep

Driver: impl
Driver why: follow-up files, a read-only sweep of Phases 1–3 and the scope check change no behaviour a failing test could lead; any stale comment found is fixed in place.
Full e2e in phase gate: no

### Overview

Close the follow-ups this change answers, carry the ones it fires but does not fix, and sweep the seams of all
three code phases before impl-review.

### Changes Required:

#### 1. Follow-ups bookkeeping

**Files**: `context/archive/2026-11-11-failed-item-retries/follow-ups/review-fixes.md`,
`context/archive/2026-11-11-digest-email-delivery/follow-ups/review-fixes.md`,
`context/changes/env-failures-and-unsent-week/follow-ups/review-fixes.md` (new)

**Intent**: Add a `Closed by env-failures-and-unsent-week, phase N: <one clause>` line under failed-item-retries #1
(phase 2), #6 (phase 1), #9 (phases 1–2) and digest-email-delivery #5 (phase 3), #4 (phase 3: such weeks are now
auto-sent; none exists — server W46 sent, local `data/` at v3), and a note under digest-email-delivery #3 (catch-up
half answered by #5; chaining and failure-mail mapping stay with S-07). The new file lists, each with a `Trigger:`
line: (1) observability-fixes #24 carried (trigger fired by the `agent.ts` edit; redaction is not retry
accounting) — `Trigger: S-05 first reader of summarise output, or the next edit of src/core/summarise/agent.ts`;
(2) markdown-weekly-digest #6 carried (digest language / writer-side validation) — `Trigger: next edit of
src/core/summarise/agent.ts or summaries.ts`; (3) residual risk: a queue holding only stuck videos is retried daily
without bound (`runTranscripts`, `runSummarise`) — `Trigger: S-07 logs showing the same video failing uncounted in
7 consecutive daily runs`; (4) S-07 must map the `send` exit 1 uncertain-older-week line to its failure mail —
`Trigger: S-07`; (5) an environment failure stops a batch after 3 in a row, not at once like 429 —
`Trigger: owner reversing [human] 4.8, or logs showing 529 bursts that waste calls`.

#### 2. Seam sweep (all phases)

**Intent**: One rule-R implementation (`pending-failures.ts`) used by both runners, no second copy; no stale comment
claiming every `blocked`/`error` or every non-auth/limit failure spends an attempt (`transcripts.ts`,
`run-transcripts.ts`, `run-summarise.ts`, `agent.ts` `SummariseOutcome`); no `unsent older week` text anywhere in
`src/core` or `AGENTS.md`; `runSend` comment and `AGENTS.md` exit codes agree; no unused export left by the
`unsentOlder` change.

### Success Criteria:

#### Automated Verification:

- Seam sweep: `rg -ln "pending-failures" src/core` lists both runners; `rg -n "attempts \+ 1" src/core/db/transcripts.ts` shows only the counted paths; the stale-comment and unused-export checks above pass by reading the named symbols
- Follow-ups: `rg -c "Closed by env-failures-and-unsent-week" context/archive` ≥ 5 lines across the two files; the new `follow-ups/review-fixes.md` has 5 `Trigger:` lines
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- Scope: `git diff main --stat` lists only `src/core/**`, `AGENTS.md`, the two archived follow-up files and the change dir
- Local gate green in contract order (sandbox disabled for Vitest; baseline 41 files + 0, + all new tests); `pnpm build`

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has a line matching `Test Files .*passed` and none matching `Test Files .*failed` — seen as `Test Files  41 passed (41)` (with ANSI colour codes) in `scripts/ci-local.sh --log 444cb8b2848d3410c6117ffee6ee438b9f8e4341 gate`
- [human] Accept the residual risk against PRD FR-013's literal text (a never-transcribable video is not retried without end): under rule R a queue holding only stuck videos, with no other video passing, is retried daily without spending attempts — accepted, bounded again as soon as any new video passes; or ask for a bound
- [human] Confirm: an environment failure stops the batch after 3 in a row (the existing streak, no attempt spent), not at once like a 429 — the reading of failed-item-retries #9 „partia staje jak przy 429”; or ask for an immediate stop on 529/5xx
- [human] Confirm the remaining product readings of the owner decisions, or reverse one: (a) rule R counts an environment-class failure (an IP block, an explicit 529/5xx) when another video in the same batch passes — so an intermittent block or overload spends attempts on the videos it hits, per #9 „film, który pada sam, gdy inne przechodzą, dalej liczy się normalnie” (alternative: never count an explicit 529/5xx/`overloaded` summarise failure, rule R only for status-less and thrown ones); (b) a single-id run never counts an environment failure (transcripts: no failure at all); (c) SE-1 order: an uncertain older week alarms (exit 1) and does not block later weeks, the first certain-send failure of an older week stops the run before the current week, an older week that cannot be composed is skipped with exit 2, worst exit code wins

**Implementation Note** (Phase 1): the live check needs the sandbox disabled for `pnpm`; the root is an absolute
literal path (profile § 8: `$TMPDIR` differs between sandboxed and unsandboxed calls).

---

## Testing Strategy

### Unit Tests:

- `agent.test.ts`: the class of every `retry` branch; last-attempt-decides.

### Integration Tests:

- `transcripts.test.ts`, `digests.test.ts`: uncounted record, `countAttempt`, `unsentOlder` row state (temporary
  SQLite files).
- `run-transcripts.test.ts`, `run-summarise.test.ts`: rule R (outage, pass after failures, natural end with and
  without a pass, stop drops, `exhausted` on settle, single id).
- `run-send.test.ts`: older-week catch-up with the in-process `smtp-server` (order, uncertain alarm, stop on
  failure, compose skip, not-built current week, verify once, explicit unchanged).

### Manual Testing Steps:

1. Reviewer: Phase 1 dead-proxy live check; CI row at ship.
2. Maintainer: the two `[human]` rows.

## Performance Considerations

One extra `UPDATE` per counted pending failure; send makes one `verify()` per run instead of one per send attempt.

## Migration Notes

None. 0002 already allows `transcripts.attempts = 0`; an uncounted summary failure leaves no `summary_failures`
row (0005 `CHECK (attempts >= 1)` respected); SE-1 reads `sent_at` and `send_started_at` (0006).

## References

- Change: `context/changes/env-failures-and-unsent-week/change.md`; research: `research.md` (same dir)
- Contract: `context/runs/2026-11-11-fix-env-unsent/agent-contract.md`; profile `context/foundation/autonomous-run.md` §§ 2, 4, 5, 7, 8
- Format example: `context/archive/2026-11-11-failed-item-retries/plan.md`
- Owner decisions: `context/archive/2026-11-11-failed-item-retries/plan.md` rows 4.11, 4.12;
  `context/archive/2026-11-11-digest-email-delivery/plan.md` row 4.14
- Audit: `context/audits/observability/2026-11-11_1440-weekly-digest-failed-item-retries-digest-email.md` RT-1, SE-1
- PRD: FR-011, FR-012, FR-013 (+ Socrates)
- Code: `src/core/db/transcripts.ts` `createTranscriptStore`; `src/core/run-transcripts.ts` `runTranscripts`;
  `src/core/summarise/agent.ts` `createAgentSummariser`, `SummariseOutcome`; `src/core/run-summarise.ts`
  `runSummarise`; `src/core/db/summaries.ts` `recordFailure`; `src/core/db/digests.ts` `createDigestStore`
  `unsentOlder`, `beginSend`; `src/core/run-send.ts` `runSend`, `refuse`, `failureLine`
- Follow-ups: failed-item-retries #1, #6, #9; digest-email-delivery #3, #4, #5; observability-fixes #24;
  markdown-weekly-digest #6

## Known risks

- **Stuck-only queue** (rule R residual): videos that always fail, with no other video passing in any run, are
  retried daily without bound. Bounded again as soon as a new video passes (new videos arrive most days). `[human]`
  row 4.7 and follow-up (3).
- **A video that fails alone among passing ones still counts**, so a mislabelled 403 on one video
  (failed-item-retries #3, observability-fixes #21) still spends attempts — intended (follow-up #9).
- **Item failures behind an env streak**: an item-class summarise failure counts at once even inside an outage;
  an item-like transcripts `error` (`empty transcript`) is pending like any other `error`.
- **Many old certain weeks** would all be mailed in one run; none exists today (orchestrator facts). An SMTP
  failure on the first stops the run, so an outage is hit once per run.
- **Partial outage spends attempts** (plan review F2): rule R counts an environment-class failure whenever another
  video in the same batch passes, so an intermittent YouTube block or an intermittent Claude 529 spends attempts on
  the videos it hits (a full outage spends none). Literal reading of #9's last sentence; `[human]` row 4.9 (a)
  names the alternative for explicit 529/5xx.
- **An older week that cannot be composed** (file missing) is skipped with exit 2 on every automatic run until fixed
  by hand; it never blocks later weeks. S-07's failure mail carries it.
- **529 classification** relies on the `is_error` result or a throw; whether the CLI reports a 529 as either is
  unproven at runtime, and both are environment, so the class holds either way.

## Autonomous decisions

- **Rule R for both stages** (research): environment-class failures are pending; counted when a later video passes,
  dropped on `stopped:`, counted at natural end only with a pass. Rejected: "`blocked`/env never counts, ever" (a
  single stuck video would retry forever, against #9's last sentence and FR-013); a regex classifier over transcripts
  `detail` (free text merged from two mechanisms; the ambiguous rows are the ones that matter). Would change it: the
  owner requiring network `error` never to count even when the video fails alone.
- **Residual risk (stuck-only queue) accepted, not bounded.** Why: the owner decided environment failures never
  consume attempts and limit 3 stays; every bound available without a migration (counting at a pass-less natural
  end, a time cap from `last_attempt_at`) would spend attempts during a real outage that ends without a pass,
  contradicting that decision; the queue gets a pass as soon as any new video arrives. Against PRD FR-013's literal
  text in that corner → `[human]` row 4.7, follow-up (3). Would change it: S-07 logs showing the same video
  uncounted in 7 consecutive daily runs, or the owner asking for a bound (then a persisted outage-run counter,
  migration 0007).
- **Stop on environment failures = the existing 3-in-a-row streak, not an immediate stop.** Rejected: 529/5xx as
  `limit` (one 529 after two in-call tries on one video would end the whole batch). Reading of #9 „partia staje
  jak przy 429” → `[human]` row 4.8. Would change it: the owner asking for an immediate stop, or logs showing 529
  bursts that waste calls before the streak trips.
- **Single id = a batch of one** (failing transcripts never counted; summarise environment never counted, item
  counted). Rejected: research's "keep counting" (a manual try during an outage would spend an attempt, against the
  owner rule). Why: one code path, owner rule holds literally. Would change it: the owner wanting manual tries to
  count.
- **Summarise class split in `agent.ts`** per Critical Implementation Details; last in-call attempt decides.
  Item failures (`invalid structured output`, max-turns, structured-output retries, other 4xx, item terminal
  reasons) count at once. "Pass" for summarise = `ok` only (an item failure does not settle pending env failures;
  conservative). Would change it: runtime evidence of another SDK error shape.
- **SE-1 sequence**: older weeks ascending; uncertain → existing `refuse` line on stdout, exit ≥ 1, continue;
  certain → sent through the extracted per-week body; first send failure stops the run (oldest-first never inverted,
  SMTP outage hit once); older compose failure → line, skip, exit 2 (same code as a current-week compose failure,
  worst-of), continue; catch-up runs also when the current week is not built; `verify()` once. Rejected: sending
  the current week after an older failure (inverts order). Would change it: the owner preferring the current week to
  go out regardless, or S-07 capturing stderr only (alarm stream).
- **Pre-0006 weeks**: followed literally (certain → auto-sent). No instance exists (orchestrator facts: server
  W46 sent and created on a 0006 image; local `data/` at v3). digest-email-delivery #4 closed with that note.
  Would change it: a built-but-unsent old week found on any database before S-07.
- **No migration** (research D6). Would change it: the owner asking for a stored `env|item` class or an outage
  counter.
- **Four phases** (research proposed four with a docs-only one; the plan had three; the plan review split
  bookkeeping and the seam sweep out of Phase 3 into an `impl` Phase 4): docs stay folded into each command's phase.
  Would change it: none expected.
- **No interview, no sub-agents**: research answered every codebase question; the skill's complexity/budget/structure
  questions are replaced by these decisions (unattended run; complexity MEDIUM). No live summarise check: a
  dead-proxy run could not guarantee zero real model calls if the CLI ignored the proxy; tests cover the class.
- **Roadmap sync skipped**: non-roadmap change (step prompt).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Transcripts — environment failures pending under rule R, test-first

#### Automated

- [x] 1.1 Red first: new transcript store and batch cases fail, other files pass — eb699ab
- [x] 1.2 Green: transcripts store and run-transcripts tests pass — eb699ab
- [x] 1.3 Deliberate breaks (count at once, count on stop, count at pass-less end, no exhausted on settle) go red and are restored — eb699ab
- [x] 1.4 AGENTS.md transcripts entry documents uncounted failures — eb699ab
- [x] 1.5 Local gate green (baseline + delta) — eb699ab

#### Manual

- [x] 1.6 [reviewer] Dead-proxy live check on a copied database: stopped batch, uncounted=3, attempts unchanged over two runs, data/ untouched — impl-review
- [x] 1.7 [reviewer] No detail classification; primary/fallback/chain untouched; ATTEMPT_LIMIT unchanged; no test opens data/ — impl-review

### Phase 2: Summarise — failure class in agent.ts and rule R in the batch, test-first

#### Automated

- [x] 2.1 Red first: agent class and run-summarise rule R cases fail — 5285b6e
- [x] 2.2 Green: agent and run-summarise tests pass, including the tsx entry point — 5285b6e
- [x] 2.3 Deliberate breaks (529 as item, invalid output as environment, record env at once, count on limit stop) go red and are restored (break (a) went red in the agent cases only: the batch tests use a fake summariser, so the batch outage case cannot see the classifier) — 5285b6e
- [x] 2.4 AGENTS.md summarise entry documents class and uncounted failures — 5285b6e
- [x] 2.5 Local gate green (baseline + delta) — 5285b6e

#### Manual

- [x] 2.6 [reviewer] limit/auth never recorded; reasons and scrubbing unchanged; one shared rule-R helper; API key handling unchanged — impl-review (5dee094)

### Phase 3: Send catches up certainly-unsent older weeks, test-first

#### Automated

- [x] 3.1 Red first: unsentOlder state and run-send catch-up cases fail — 7c142c7
- [x] 3.2 Green: digests and run-send tests pass — 7c142c7
- [x] 3.3 Deliberate breaks (send uncertain, continue after failure, newest first, verify per week) go red and are restored (break (a) as literally planned stays green because beginSend also refuses an uncertain week in auto mode; it went red by sending older weeks in explicit mode; break (b) needed a once-only RCPT rejection to go red) — 7c142c7
- [x] 3.4 AGENTS.md send entry: no "never sent automatically"/"unsent older week", catch-up rule present — 7c142c7
- [x] 3.5 Deliberate break (docs) is caught and restored — 7c142c7
- [x] 3.6 Local gate green (baseline + Phase 1–3 deltas) — 7c142c7

#### Manual

- [x] 3.7 [reviewer] Explicit send path unchanged; no real SMTP host; no test opens data/ — impl-review

### Phase 4: Follow-ups bookkeeping and seam sweep

#### Automated

- [x] 4.1 Seam sweep: one rule-R helper in both runners, no stale comments, no unused export — 433c1c6
- [x] 4.2 Follow-ups: Closed lines in the two archived files, new review-fixes.md with 5 Trigger lines — 433c1c6
- [x] 4.3 validate-rule-files.sh PASS — 433c1c6
- [x] 4.4 Scope: diff lists only the planned files — 433c1c6
- [x] 4.5 Local gate green (baseline + all deltas) — 433c1c6

#### Manual

- [x] 4.6 [reviewer] (CI at ship) gate log Test Files passed, none failed (`Test Files  41 passed (41)`, `Tests  881 passed (881)`) — CI ci-local@03c4ba3
- [x] 4.7 [human] Accept the stuck-only-queue residual risk against PRD FR-013's literal text, or ask for a bound — decyzja właściciela 2026-11-11: limit wieku — film, którego porażki nie są liczone od ~7 dni, ma porażkę liczoną mimo to (follow-up #9, Trigger S-07)
- [x] 4.8 [human] Confirm environment failures stop the batch after 3 in a row (not at once like 429), or ask for an immediate stop — decyzja właściciela 2026-11-11: zostaje stop po 3 z rzędu, nie od razu
- [x] 4.9 [human] Confirm rule R counting under partial outages, single id never counting env failures, and the SE-1 order, or reverse one — decyzja właściciela 2026-11-11: reguła R przy częściowej awarii zostaje (EF-3 zaakceptowane), pojedyncze id nie liczy awarii środowiska, kolejność SE-1 zostaje; dodać linię, że bieżący tydzień nie był próbowany po porażce starszego (follow-up #10)
