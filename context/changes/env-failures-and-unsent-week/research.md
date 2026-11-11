---
date: 2026-11-11T18:12:52+01:00
researcher: Claude (autonomous run 2026-11-11-fix-env-unsent, /10x-research step)
git_commit: 239ca5d40879f7fcfd9c23e34c17ffcd9eb3a8d2
branch: feat/env-failures-and-unsent-week
repository: ai-digest
topic: "Environment failures never spend attempts (RT-1); automatic send catches up certainly-unsent older weeks (SE-1)"
tags: [research, transcripts, summarise, send, attempts, digests, agent-sdk]
status: complete
last_updated: 2026-11-11
last_updated_by: Claude (autonomous run 2026-11-11-fix-env-unsent)
---

# Research: environment failures and the unsent older week

**Date**: 2026-11-11T18:12:52+01:00
**Git Commit**: `239ca5d` (branch head; product code identical to `main` at `7acf013`)
**Branch**: `feat/env-failures-and-unsent-week`
**Repository**: ai-digest

Anchors are file + symbol (step prompt rule: never line numbers). No product code was changed; no command was
run against `data/`; no live experiment was needed (every question is answered by source and the existing tests).

## Research Question

From `change.md` (claims, D2–D5) and handoff §5:

1. Which `transcripts` and `summarise` failures are "environment" (owner decision 2026-11-11, row 4.12) and which
   are item-specific — in particular, does a network-type transcripts `error` count as environment, and how should
   summarise `retry` reasons be classified?
2. Which rule keeps "an environment failure never consumes an attempt" while still bounding a single stuck video
   (change.md D3, follow-up failed-item-retries #9: "a video that fails alone while others pass still counts")?
3. How does `send` separate certainly-unsent from uncertain older weeks, in which order does it send, and what
   happens on failure / when the current week is not built (SE-1, change.md D5)?
4. Is a migration needed? How should the plan be phased?

## Summary

- **Transcripts: the failure class cannot be read reliably from the stored status/detail.** `blocked` is a clean
  environment signal (HTTP 429/403, bot wall, `LOGIN_REQUIRED`, yt-dlp `RATE_LIMITED`), but `error` mixes network
  causes (timeouts, `fetch failed: <code>`, proxy failures, `yt-dlp could not start`), page-shape causes
  (`watch page without player response`) and item causes (`empty transcript`, yt-dlp `exit N`), and its `detail`
  is free text merged from two mechanisms by `runChain` `describe`. **Recommendation: do not parse details.**
  Treat every `blocked`/`error` outcome under one run-level rule (below); this answers the open question
  "is network `error` environment?" with *yes when the batch shows it, no when the video fails alone*.
- **Summarise: the outcome needs one new bit, `environment`.** `createAgentSummariser` `attempt` folds
  environment causes (`is_error` with `api_error_status` 5xx/529 or no status, `query failed`, `no result message`,
  `result error_during_execution`) and item causes (`invalid structured output`, `result error_max_turns`,
  `result error_max_structured_output_retries`) into one `kind: "retry"`. Recommendation: split it in `agent.ts`
  and let the outcome of the last in-call attempt decide; item-class failures keep counting at once.
- **The bounding rule ("rule R")**: a failing attempt of an environment-class outcome (transcripts `blocked`/`error`,
  summarise `environment: true`) is *pending*; pending failures are counted when a later video in the same batch
  passes; they are dropped (never counted) when the batch ends with a `stopped:` line (streak, usage/rate limit,
  auth); at the natural end of a batch they are counted only when the batch had at least one pass. This is the
  audit's own suggestion (RT-1 "Kierunek poprawki": not counting failures of a series ending in `stopped:`, or
  counting only when another video passed in the same run) and keeps follow-up #9's bound.
- **SE-1: `unsentOlder` must return the row state.** `createDigestStore` `unsentOlder` selects only
  `week < ? AND sent_at IS NULL`, so a certain week (`send_started_at` NULL) and an uncertain one
  (`send_started_at` set) are indistinguishable today (change.md claim 12, confirmed). The existing `refuse`
  helper in `run-send.ts` already produces the exact uncertain line, so the alarm can reuse it.
- **Recommended send sequence (auto mode)**: verify once → for each older week ascending: uncertain → alarm line,
  remember exit 1, continue; certain → send it with the existing per-week path (compose, `beginSend`, `sendMail`,
  `markSent`/`restoreSendStarted`); the first failure stops the run (exit 1, later weeks untried) so the oldest-first
  order is never inverted → then the current week as today. Catch-up runs also when the current week is not built.
- **No migration needed** (D6 confirmed): `transcripts.attempts` allows 0 (`CHECK (attempts >= 0)`, 0002);
  `summary_failures` needs no row for an uncounted failure (its `CHECK (attempts >= 1)`, 0005, forbids 0, so the
  recommendation is to defer the `recordFailure` call, not to store 0); SE-1 uses `sent_at` and `send_started_at`
  (0006) only.
- **Plan shape**: 4 coarse phases (transcripts, summarise, send, docs/bookkeeping), the first three `tdd`.

## Detailed Findings

### 1. Transcripts — where an attempt is counted

- `src/core/db/transcripts.ts` `createTranscriptStore` → `upsert`: first insert `attempts = 1`; on conflict
  `attempts = transcripts.attempts + 1` for every re-record while the row is not `ok` (`WHERE transcripts.status <> 'ok'`),
  whatever the new status (claim 1, confirmed). `ATTEMPT_LIMIT` is compared only for `blocked`/`error`
  (`waiting`, `exhausted` statements; `createDigestStore` `eligible`).
- `src/core/run-transcripts.ts` `runTranscripts`: `attempt()` records immediately (`store.recordAttempt`) then
  re-reads the row; the batch prints `exhausted` when `failing(row.status) && row.attempts >= ATTEMPT_LIMIT`;
  `FAILURE_STREAK_LIMIT = 3` counts `blocked` or `error`, any other status resets the streak; the batch `catch`
  records a thrown attempt as `error` unless `state.recorded` and prints no `exhausted` line (follow-up
  failed-item-retries #6). The single-id path calls `attempt()` for a non-`ok` row and never checks the limit.
- Schema: `0002_transcripts.sql` `attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0)` — a row with status
  `blocked`/`error` and `attempts = 0` is valid and stays waiting (`t.attempts < @limit`).

### 2. Transcripts — failure strings, environment vs item (D2)

| Source (symbol) | Status | Detail shape | Class |
|---|---|---|---|
| `primary.ts` `classify` (LOGIN_REQUIRED, `BLOCK_REASON`, HTTP 429/403, captcha) | `blocked` | `player LOGIN_REQUIRED: …; HTTP 429 on …` | environment |
| `fallback.ts` `classifyFailure` (`BLOCKED`, `RATE_LIMITED` regex) | `blocked` | first matching stderr line | environment |
| `primary.ts` `classify` → `obs.timedOut` | `error` | `timeout after N ms on <paths>` | environment (network) |
| `primary.ts` `classify` → `errorDetail` (`fetch failed: <code>`, `proxy: …`) | `error` | cause code / deepest message | mostly environment |
| `primary.ts` `classify` → `YoutubeTranscriptVideoUnavailableError` | `error` | `watch page without player response (status=…, host=…)` | ambiguous (consent/bot page or a broken video) |
| `primary.ts` `fetchPrimary` (zero chars) | `error` | `empty transcript` | item |
| `fallback.ts` `fetchFallback` spawn failure | `error` | `yt-dlp could not start: …` | environment (host) |
| `fallback.ts` `classifyFailure` timeout | `error` | `<last line>; timeout after N ms` | environment |
| `fallback.ts` `classifyFailure` default | `error` | last `ERROR:` line or `exit N` / `signal S` | ambiguous |
| `chain.ts` `guarded` (mechanism throws) | `error` | `describeError` | ambiguous |
| `run-transcripts.ts` `runTranscripts` batch `catch` | `error` | `describeError` | ambiguous (incl. DB errors) |

`runChain` keeps the higher `RANK` of the two mechanisms and writes `primary: …; fallback: …` as detail, each half
capped at 150 characters (`describe`), so one stored `error` row carries two causes. Conclusion (inference): a
classifier over `detail` would need regexes over free text from two sources, and the ambiguous rows above are
exactly the ones that matter for a stuck video. Rule R (§4) does not need a class for transcripts: whether an
`error` is environment is decided by what the other videos in the same batch did.

### 3. Summarise — where an attempt is counted, and the `retry` reasons

- `src/core/run-summarise.ts` `runSummarise` → `summariseOne`: `outcome.auth || outcome.limit ? 0 :
  store.recordFailure(…)` (claim 5, confirmed). The batch: `streak` resets only on `ok`; `stopped:` on auth
  (exit 2 if `ok === 0`, else 1), on limit (exit 1), on `FAILURE_STREAK_LIMIT = 3` (exit 1); `not_tried=` printed.
- `src/core/db/summaries.ts` `createSummaryStore` → `recordFailure` (INSERT attempts 1 / +1, `RETURNING attempts`);
  `save` clears the failure row in the same transaction; `waiting` orders by `COALESCE(f.attempts, 0)`.
  `0005_summary_failures.sql`: `attempts INTEGER NOT NULL CHECK (attempts >= 1)`.
- `src/core/summarise/agent.ts` `createAgentSummariser` → `attempt` returns one of `ok | retry | auth | limit`;
  the wrapper retries `retry` up to `MAX_ATTEMPTS = 2` and returns the last `reason`. The `retry` set, by source branch:

| Branch in `attempt` | Reason text | Proposed class |
|---|---|---|
| `m.is_error`, `api_error_status` 5xx incl. 529 (`assistant("overloaded")`), not auth/limit | `api error status=529 …` | environment |
| `m.is_error`, no status | `api error status=- …` | environment |
| `subtype` `error_during_execution` | `result error_during_execution …` | environment |
| `subtype` `error_max_turns`, `error_max_structured_output_retries` (SDK `SDKResultError`) | `result error_max_… …` | item |
| `subtype` `error_max_budget_usd` | `result error_max_budget_usd` | environment (no budget is set in `options`; unexpected) |
| `summarySchema.safeParse` fails | `invalid structured output: …` | item |
| loop ends without a `result` | `no result message …` | environment |
| `catch` | `query failed: … (stderr: …)` | environment |

  SDK evidence: `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` `SDKResultError.subtype` lists exactly
  `error_during_execution | error_max_turns | error_max_budget_usd | error_max_structured_output_retries`;
  `TerminalReason` includes `prompt_too_long` and `structured_output_retry_exhausted` (item-like) and `api_error`,
  `model_error` (environment-like). Whether the CLI reports a 529 as an `is_error` result or as a thrown process
  failure is not proven at runtime (audit § 8 "Nieudowodnione"); both land in the environment class above, so the
  classification does not depend on it. Existing tests pin the 529 and 500 branches
  (`agent.test.ts` "overloaded (529) is retried once and the reason names 529", "a 500 is_error reports the status…").
- Follow-up failed-item-retries #1 (an exception-thrown 429/env failure counted as an item failure;
  `Trigger: the next edit of agent.ts`) is closed by the same split: `query failed` becomes environment.

### 4. The bounding rule (D3) — rule R

Owner decision (archived `2026-11-11-failed-item-retries/plan.md` row 4.12): "awarie środowiska (blokada IP,
529/5xx) też nie zużywają prób"; row 4.11: limit 3 stays, daily cadence. PRD FR-013 (`context/foundation/prd.md`):
retries with an attempt limit so a video that never gets a transcript is not retried forever. The two conflict only
for a failure that looks like the environment but belongs to one video (observability-fixes #21: a mislabelled 403).

**Rule R** (recommended, both stages, batch mode):
1. Item-class failure (summarise `environment: false`) → counted at once, as today.
2. Environment-class failure (transcripts `blocked`/`error`; summarise `environment: true`) → recorded without
   counting and kept in a *pending* list for the current streak.
3. A later video in the batch passes (transcripts: any non-failing status; summarise: `ok`) → every pending failure
   is counted now (it failed while the environment worked) and the `exhausted` line is printed for those reaching
   `ATTEMPT_LIMIT`.
4. The batch ends with `stopped:` (streak of 3; summarise usage/rate limit or auth) → pending failures are dropped.
5. The batch ends naturally → pending failures are counted iff the batch had at least one pass.

Properties (inference from the code paths above): a full outage (every attempt fails, or the run ends in `stopped:`)
spends no attempt; a video failing alone among passing videos counts and is exhausted after 3 such runs; with the
fewest-attempts-first order (`waitingVideos`, `waitingForSummary`), uncounted videos are retried first next run.
Residual gap: a queue holding only stuck videos (no other video passes in any run) is retried daily without bound;
it is bounded again as soon as a new video arrives in the queue. Recorded as a risk, not solved here.

Single-id mode (`transcripts <id>`, `summarise <id>`): recommendation — keep today's counting (manual diagnosis;
the explicit id already overrides the limit, tests "the single-id command still attempts an exhausted video;
attempts grow to 4" and "a single-id failure is recorded…" stay). Would change: the owner wanting a manual retry
during an outage not to count.

Storage shape (no migration):
- transcripts: `recordAttempt(itemId, attempt, at, { counted })` with the increment as a parameter
  (`attempts = transcripts.attempts + @inc`, insert `@inc`), plus a `countFailures(ids)` /
  `countFailure(id)` that adds 1 only where the row is still `blocked`/`error`. The row's status/detail is stored
  immediately (the digest's `held:` counts stay right).
- summarise: keep the `(id, reason, at)` triple in memory and call `recordFailure` only when the failure is counted
  (an uncounted environment failure leaves no `summary_failures` row; its reason is on stdout). Alternative with a
  trace (a row with 0) needs a migration relaxing `CHECK (attempts >= 1)` — rejected (D6).
- Output: the per-video line could add `counted=pending` or similar; the summary line could add `uncounted=<n>`
  (plan decides wording; tests pin it).

### 5. SE-1 — send in automatic mode

- `src/core/run-send.ts` `runSend`: in auto mode prints `send: unsent older week=<w>` for each `store.unsentOlder(week)`
  and ignores them for the exit code (claim 11, confirmed). The rest of the body is one week: `store.digest`,
  `refuse` (auto only), `compose` (exit 2 on failure), `transport.verify()` (failure → `marker=none`, exit 1),
  `beginSend` in an immediate transaction, `sendMail` (failure → `isCertainlyUndelivered` →
  `restoreSendStarted` → `marker=cleared|kept`, exit 1), `markSent` (failure → `marker=kept`, exit 1).
- `src/core/db/digests.ts` `createDigestStore`: `olderUnsent` = `SELECT week FROM digests WHERE week < ? AND
  sent_at IS NULL ORDER BY week`; `beginSend(week, at, "auto")` already refuses `sent` and `uncertain` rows and
  marks a fresh one; `restoreSendStarted(week, previous)` with `previous = null` in auto mode clears the marker.
  Week labels sort lexically (`YYYY-Www`, zero-padded per `WEEK` regex) so `ORDER BY week` is oldest first.
- Row states (claim 13): sent (`sent_at` set) / uncertain (`sent_at` NULL, `send_started_at` set) / certain-unsent
  (both NULL). Weeks built before migration 0006 are certain-unsent and will be auto-sent (D4; follow-up
  digest-email-delivery #4). The local `data/` and the server database were not inspected (contract); how many
  such weeks exist is unobserved.
- PRD: FR-011/FR-012 — the automatic run never sends a week twice; a repeat needs an explicit command; a run error
  sends an e-mail (S-07). Sending a certain-unsent older week is a first send, so it does not contradict FR-011;
  never auto-sending an uncertain week follows it. The PRD does not mention older weeks; the owner decision (SE-1,
  archived digest-email-delivery row 4.14: "obsługa starszego tygodnia zmieniona decyzją SE-1") is the source.

Recommended sequence (answers D5):
1. Config and DB as today; `verify()` once before the first `sendMail` (one transport per run).
2. `older = store.olderUnsent(week)` returning `{ week, sendStartedAt }[]` ascending (rename or widen `unsentOlder`;
   `digests.test.ts` "unsentOlder lists earlier weeks without sent_at, ascending" is the test to extend).
3. For each older week: uncertain → print the `refuse` line for that week (the same text as a current uncertain
   week: `send: week=<w> uncertain: a send started at <ts> was not confirmed; check the inbox, then run send <w>`),
   exit code ≥ 1, continue; certain → the existing per-week send (extracted from `runSend` into one function),
   with `beginSend(…, "auto")` guarding a concurrent send.
4. A failure of an older week (verify, send, markSent) stops the run with exit 1: later weeks, including the
   current one, are not attempted, so the oldest-first order holds and an SMTP outage is not hit N times. A compose
   failure (file missing / no summary line) of an older week: recommendation — print the line, skip that week,
   continue, final exit 2 (a local defect that would otherwise block every later week forever). Plan decides.
5. Then the current week exactly as today (not built → exit 1; already sent → 0; uncertain → 1).
6. Final exit = the worst code seen (2 > 1 > 0). The `send: unsent older week=` line disappears (replaced by
   `send: week=<w> sent` / the uncertain line); `run-send.test.ts` asserts it once and must change.
7. Alarm destination: `refuse` writes to `deps.out` today; S-07's failure mail will carry the journal of the unit,
   which holds both streams. Recommendation: keep stdout for parity with the current-week line. Would change: S-07
   capturing stderr only.

### 6. Migration (D6)

None needed. Evidence: `0002_transcripts.sql` (`attempts >= 0`), `0005_summary_failures.sql` (`attempts >= 1` →
deferred call instead of a 0 row), `0006_send_started.sql` (`send_started_at`). Persisting an `env|item` class on the
row (audit suggestion "exhausted z powodem env|item") would be `0007_*.sql` with a populated-table proof test
(profile § 4); not recommended for this fix — the run lines carry the class.

## Code References

- `src/core/db/transcripts.ts` `createTranscriptStore` (`upsert`, `waiting`, `exhausted`) — attempt increment and limit.
- `src/core/run-transcripts.ts` `runTranscripts` (`attempt`, `failing`, streak, batch `catch`) — where rule R goes.
- `src/core/transcripts/chain.ts` `runChain`, `RANK`, `describe`, `guarded` — merged status/detail.
- `src/core/transcripts/primary.ts` `classify`, `errorDetail`, `fetchPrimary`; `src/core/transcripts/fallback.ts`
  `classifyFailure`, `fetchFallback`, `BLOCKED`, `RATE_LIMITED` — failure strings.
- `src/core/summarise/agent.ts` `createAgentSummariser` (`attempt`, wrapper loop), `SummariseOutcome` — the split.
- `src/core/run-summarise.ts` `runSummarise`, `summariseOne` — counting and the batch stops.
- `src/core/db/summaries.ts` `createSummaryStore` (`recordFailure`, `save`, `waiting`).
- `src/core/db/attempts.ts` `ATTEMPT_LIMIT` (3, unchanged).
- `src/core/db/digests.ts` `createDigestStore` (`unsentOlder`/`olderUnsent`, `beginSend`, `restoreSendStarted`, `eligible`).
- `src/core/run-send.ts` `runSend`, `refuse`, `failureLine`; `src/core/mail/smtp.ts` `isCertainlyUndelivered`.
- Tests to extend: `src/core/db/transcripts.test.ts`, `src/core/run-transcripts.test.ts` (streak/exhausted/catch
  cases), `src/core/summarise/agent.test.ts` (529/500/throw/max_turns cases), `src/core/run-summarise.test.ts`
  ("records each failed batch attempt…", "never records a usage or rate limit…"), `src/core/db/digests.test.ts`
  ("unsentOlder lists…"), `src/core/run-send.test.ts` (the `unsent older week` assertion; local `smtp-server`).
- `AGENTS.md` command entries `transcripts`, `summarise`, `send` — the `send` entry states "they are never sent
  automatically", which SE-1 reverses.

## Architecture Insights

- Every stage already isolates the account-wide failures (auth, limit) from item counting; rule R generalises that
  from "known account-wide reason" to "observed batch-wide failure", which is the only signal that does not depend
  on free-text classification.
- Stores are thin prepared-statement wrappers with tests on temporary files; the counting decision belongs to the
  run layer, the store only gets a "count / don't count" parameter (follow-up observability-fixes #22: keep
  classification out of `primary.ts`/`fallback.ts`).
- `runSend` is written for one week; SE-1 is cleanest as "extract the per-week body, loop over older weeks, then the
  current week", reusing `refuse` and `failureLine` unchanged.

## Historical Context (from prior changes)

- `context/archive/2026-11-11-failed-item-retries/plan.md` rows 4.11, 4.12 — owner decisions (supported: limit 3,
  429 stops, environment never counts).
- `context/archive/2026-11-11-digest-email-delivery/plan.md` row 4.14 — product rules confirmed; older-week rule
  replaced by SE-1 (supported).
- Audit `context/audits/observability/2026-11-11_1440-weekly-digest-failed-item-retries-digest-email.md` RT-1, SE-1:
  claims checked per row in `change.md` (14 confirmed, claim 12 corrected). Audit suggestion "529/5xx as `limit`"
  (stop the batch): partly adopted — rule R makes a 529 streak stop via the existing streak limit and spend nothing;
  turning 529 into an immediate stop is not recommended (one 529 after two in-call tries on one video would end the
  whole batch).
- Follow-ups: failed-item-retries #9 (core), #1 (closed by the agent split), #6 (fixed if the batch `catch` moves
  to rule R — it will); digest-email-delivery #5 (core), #4 (consequence, D4). Carried, out of scope:
  observability-fixes #24, markdown-weekly-digest #6 (both fire on the `agent.ts` edit).

## Related Research

- `context/archive/2026-11-11-failed-item-retries/research.md`, `context/archive/2026-11-11-digest-email-delivery/research.md`
  (prior design of the limit and the marker; not re-read in full — the archived plans' decision rows were the source).

## Open Questions (plan decides; recommendations above)

1. Exact output wording for uncounted failures (`counted=no`, `uncounted=` in the summary) — tests pin it.
2. Older-week compose failure: skip and exit 2 (recommended) vs stop.
3. Single-id mode stays counting (recommended) vs rule R.
4. Unbounded retry when only stuck videos are queued (residual risk; candidate follow-up with `Trigger: S-07`).

## Proposed plan phases (coarse; no UI, no routes)

| # | Phase | Driver | Content |
|---|---|---|---|
| 1 | Transcripts: environment failures do not spend attempts | tdd | store `recordAttempt` counted flag + settle; `runTranscripts` rule R incl. batch `catch` (#6) and `exhausted` on settle; tests in `db/transcripts.test.ts`, `run-transcripts.test.ts` |
| 2 | Summarise: environment class + rule R | tdd | `agent.ts` `environment` bit (closes #1); `runSummarise` deferred `recordFailure`; tests in `agent.test.ts`, `run-summarise.test.ts` |
| 3 | Send catches up certainly-unsent older weeks | tdd | `unsentOlder` with state; per-week send extracted; oldest-first loop, uncertain alarm, stop on failure, exit codes; tests with local `smtp-server` |
| 4 | Docs and bookkeeping | impl | `AGENTS.md` `transcripts`/`summarise`/`send`; carry observability-fixes #24 and markdown-weekly-digest #6 into this change's `follow-ups/review-fixes.md`; close #1/#5/#6/#9 references |
