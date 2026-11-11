---
date: 2026-11-11T12:32:16+0100
researcher: Claude (autonomous run 2026-11-11-s05-s08-s06, step /10x-research)
git_commit: fcf07b5
branch: feat/failed-item-retries
repository: ai-digest
topic: "S-08 failed-item-retries: attempt model for transcripts and summaries, terminal items in the digest, 429 handling, first-deploy floor"
tags: [research, transcripts, summarise, digest, sqlite, migrations, FR-013]
status: complete
last_updated: 2026-11-11
last_updated_by: Claude (autonomous run step /10x-research)
---

# Research: failed-item retries with an attempt limit (S-08)

**Date**: 2026-11-11T12:32:16+0100 · **Git Commit**: `fcf07b5` · **Branch**: `feat/failed-item-retries` · **Repository**: ai-digest

Anchors are file + symbol (agent contract: never line numbers). No lessons file exists in `context/foundation/`.

## Research Question

From `change.md` (Notes, roadmap corrections, triggered follow-ups, Autonomous decisions 1–4): where are attempts
counted for transcripts (existing `transcripts.attempts`) and for summaries (new storage, migration 0005); which
failures count (blocked? 429/auth never); when an item becomes terminal and how it reaches the digest exactly once
(section naming vs the `digest_items.section` CHECK); how the summarise batch stops on 429 without counting
attempts (`[human]` 6.14); how many rows are already at the limit (first-deploy flood); and a coarse phase shape.

## Summary

1. **Transcripts already count attempts; nothing reads them.** `createTranscriptStore` `recordAttempt` upserts with
   `attempts = transcripts.attempts + 1` for every non-`ok` row and inserts with `attempts = 1`; one attempt = one
   `runChain` call (primary, then fallback), whatever status it ends in. `waitingVideos` re-takes every
   `blocked`/`error` row with no bound. The limit is a predicate change in `waitingVideos` (and in
   `createDigestStore` `eligible`), no schema change.
2. **Summaries store no failure.** `runSummarise` saves only on `outcome.ok` (`summariseOne` → `store.save`), and
   `summaries.verdict` is `NOT NULL` (migration 0003). A new additive table in migration `0005` is the smallest
   shape: `summary_failures(item_id PK → items ON DELETE CASCADE, attempts ≥ 1, last_attempt_at, reason)`. No
   existing column can carry it (checked: `summaries`, `transcripts`, `items`).
3. **What counts.** Transcripts: a stored `blocked` or `error` row counts (the counter already increments on both).
   Summaries: an outcome with `ok:false, auth:false, limit:false` counts (the `retry` class after `MAX_ATTEMPTS = 2`
   inner tries in `createAgentSummariser`); `auth` and `limit` outcomes must not be recorded. The `findInput`
   "reason" skip in the batch is not a model call and should not count.
4. **429 is already a batch stop.** `agent.ts` `attempt` returns `kind: "limit"` on assistant `error ===
   "rate_limit"` or `api_error_status === 429`; `runSummarise` prints `stopped: usage or rate limit (…) not_tried=`
   and returns 1. S-08 only has to make sure the new failure write is skipped for `limit`/`auth`. Gap: a 429 that
   surfaces as a thrown exception lands in the `catch` of `attempt` as `kind: "retry"` (`query failed: …`) and would
   count as an item failure; no evidence that this happens in SDK 0.3.322 (archived research says API errors arrive
   as a `result` message), so carry it as a risk.
5. **Terminal items reach the digest once by membership.** `digest_items.item_id` is the PRIMARY KEY and
   `createDigestStore` `eligible` excludes claimed items (`NOT EXISTS … digest_items`). Changing `eligible` so that
   `blocked`/`error` with `attempts ≥ 3` and `ok`-without-summary with `summary_failures.attempts ≥ 3` are `ready`
   (section `no_transcript`) gives "once" for free.
6. **Section naming.** PRD FR-013 Socrates resolution says literally that an exhausted item „trafia raz do sekcji
   „Bez transkryptu””; the PRD is silent on summary failures (it was written about transcripts). Recommendation:
   keep `section = 'no_transcript'` (no CHECK change, no rebuild) and add a Polish per-line suffix for exhausted
   summary failures in `renderDigest` (e.g. `- [Tytuł](url) — nie udało się streścić`), with a `[human]` row. A new
   section value (`no_summary`) is feasible — a rebuild of `digest_items` was prototyped on a populated v4 copy with
   `foreign_keys = ON` in one transaction: rows kept, FK still enforced — but it adds a heading not in the PRD or
   plan § 5 and widens the S-06 overlap in `render.ts`.
7. **Floor count on a copy: 0.** The copied database is at `user_version` 3 (S-05's 0004 not yet applied there):
   15 accepted videos, 4 `transcripts` rows (all `ok`, `attempts = 1`), 0 `summaries`, 11 accepted with no
   transcript row. Rows at `attempts ≥ 3`: **0**. The first post-S-08 digest therefore gets no flood from the
   limit; nothing to floor.

## Detailed Findings

### Transcripts: where attempts live and how they grow

- `src/core/db/migrations/0002_transcripts.sql`: `attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0)`,
  `last_attempt_at TEXT NOT NULL`, status CHECK set `ok, no_captions, unavailable, age_restricted, blocked, error`.
- `src/core/db/transcripts.ts` `createTranscriptStore` `upsert`: insert with `attempts = 1`; on conflict
  `attempts = transcripts.attempts + 1 … WHERE transcripts.status <> 'ok'`. So the counter includes earlier
  `no_captions` attempts inside the 48 h window when a row later turns `blocked`/`error` (inference from the SQL;
  bounded effect).
- `waitingVideos` (`waiting` statement): `t.item_id IS NULL OR t.status IN ('blocked','error') OR (no_captions and
  published inside NO_CAPTIONS_WINDOW_MS)`, `ORDER BY i.published_at, i.id`. Limit = add `AND t.attempts < LIMIT`
  to the `blocked`/`error` branch.
- `src/core/run-transcripts.ts` `runTranscripts`: the batch `catch` path (a throw inside `attempt`) prints
  `status=error` but writes no row, so such a failure does **not** increment `attempts`. With the limit, a video
  that throws every time is retried forever. Observed path only; the plan should either record an `error` row in
  that path or accept it (it is a code defect class, not a per-video one).
- `BLOCKED_STREAK_LIMIT = 3`: the streak resets on any non-`blocked` status; `error` has no streak stop (open half
  of video-transcripts #10).
- Single-id mode (`args.length === 1`) attempts any non-`ok` row; with the limit it should still try an exhausted
  video (manual override). If that later succeeds after the item was claimed into `no_transcript`, membership keeps
  it out of every later digest (accepted trade-off; note in plan).

**Does `blocked` count? (decision 2)** Yes, recommended. Evidence: the counter already counts it; a fully blocked
run (proxy down) stops after 3 `blocked` in a row, so one outage run spends exactly 3 attempts (on the 3 oldest
waiting videos, `ORDER BY published_at`). Weakness found: the order is stable, so 3 consecutive outage runs exhaust
the same 3 videos. Mitigation inside S-08's scope: order `waitingVideos` by `COALESCE(t.attempts, 0)` first, then
`published_at` — an outage then spreads one attempt over different videos per run instead of exhausting the oldest
three. The same reordering answers SU-3's "try never-tried videos first" for summaries.

### Summaries: storage and counting

- `src/core/db/migrations/0003_summaries.sql`: `verdict NOT NULL CHECK (…)`, `json NOT NULL` — a failure cannot be a
  sentinel row without breaking every reader (`createDigestStore` `validate`, `createSummaryStore` `get`).
- `src/core/db/summaries.ts` `createSummaryStore` `waitingForSummary` (`waiting`): `ok` transcript, no summary,
  `ORDER BY i.published_at, i.id`. Limit = `LEFT JOIN summary_failures f … AND COALESCE(f.attempts,0) < LIMIT`;
  ordering by `COALESCE(f.attempts,0), i.published_at, i.id` (SU-3).
- `countNoTranscript` feeds the batch header; a sibling `countExhausted` (or a field) gives TR-4/SU-4's visible
  `exhausted=N`.
- `src/core/run-summarise.ts` `runSummarise`: in the batch, a failed outcome does `failed += 1; streak += 1` before
  the `auth`/`limit` checks; the write of a failure must sit after those checks (or be guarded by `!auth && !limit`).
  `FAILURE_STREAK_LIMIT = 3` stays; with exhausted items leaving `waitingForSummary`, the SU-4 starvation is
  bounded to 3 runs per item.
- On a later success: `store.save` should delete the `summary_failures` row in the same transaction (row exists ⇔
  unresolved failure), or readers must ignore it when a summary exists. Recommend delete.
- `reason`: `outcome.reason` is already one-lined and capped per part by `oneLine` in `agent.ts`; the total is not
  capped (observability follow-up #24). Store it capped (e.g. 500 chars) at the store boundary.
- Single-id mode: record a failure as in the batch (it is a real attempt); `--force` on an item with a summary
  that fails changes nothing visible because a summary exists.

### Migration 0005 shape

- Pattern: `src/core/db/open.ts` `migrate` (one transaction per file, `user_version`, numbering without gaps) and
  `src/core/db/db.test.ts` `describe("migrations")` — each migration has a "applies 000N to a populated v(N-1)
  database, keeps every row…" test copying the earlier files into a temp dir; "fresh open reaches user_version 4"
  becomes 5.
- Recommended `0005_summary_failures.sql` (additive, no existing table touched):
  `CREATE TABLE summary_failures (item_id TEXT PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE, attempts INTEGER
  NOT NULL CHECK (attempts >= 1), last_attempt_at TEXT NOT NULL, reason TEXT NOT NULL)`. The profile § 4 rule
  (proof on a populated table) is still followed by the existing per-migration pattern.
- If the plan instead picks a new section value: `digest_items` must be rebuilt (create `_new` with the wider CHECK,
  copy, drop, rename, recreate `digest_items_week`). Prototyped on a copy (scratchpad, sqlite3 CLI) after applying
  0004 and inserting 2 `summary` + 1 `no_transcript` claims: inside one `BEGIN … COMMIT` with `foreign_keys = ON`,
  rows kept (2 + 1), `PRAGMA foreign_key_check` empty, the new value accepted by the CHECK and the FK to `items`
  still enforced afterwards. Nothing references `digest_items`, so the drop is safe with FKs on. The proof test must
  run on a populated v4 table and assert rows, PK uniqueness, FK cascade and both CHECKs.

### Digest: terminal → ready, once

- `src/core/db/digests.ts` `createDigestStore` `eligible`: today `blocked`/`error` → `held[status]++`, `ok` without
  summary → `held.no_summary++`. Add `t.attempts` and `f.attempts` to `candidates`; exhausted → `ready` with section
  `no_transcript`; under-limit stays `held` (keep the counters; optionally split `held` vs `exhausted` in the
  `build-digest` `held:` line).
- `entries` (`weekEntries`) returns no reason today; the suffix recommendation needs `t.status` and whether a
  `summary_failures` row exists (or `t.status = 'ok'`, which already implies "transcript fine, summary failed" for a
  `no_transcript` entry).
- `src/core/digest/render.ts` `renderDigest`: the „⚠️ Bez transkryptu” section renders `- ${link(e)}`. A suffix is
  a one-line change in that section's body; `counts.noTranscript` still counts the item.
- The LIMIT constant needs one home read by `transcripts.ts`, `summaries.ts`, `digests.ts` (precedent:
  `NO_CAPTIONS_WINDOW_MS` exported from `db/transcripts.ts` and imported by `db/digests.ts`).
- Log lines (TR-4/TR-6/SU-4): `runTranscripts` and `runSummarise` print `exhausted` when a row reaches the limit
  (`video=… exhausted attempts=3 status=…`) and `exhausted=N` in the batch header/summary.

### 429 / auth (`[human]` 6.14)

- `src/core/summarise/agent.ts` `createAgentSummariser` `attempt`: classification order = assistant `error`
  (`AUTH_ERRORS` → auth; `rate_limit` → limit), then `api_error_status` (401/403 → auth; 429 → limit), else retry.
  `limit` and `auth` return at once without the second inner try.
- `runSummarise` batch: `auth` → `stopped: authentication failure`, exit 2 if nothing saved else 1; `limit` →
  `stopped: usage or rate limit (…) not_tried=N`, exit 1. Both already stop; S-08 adds "do not record". Archived
  decision (observability-fixes plan, plan-review) upheld the stop: it ends only the `summarise` batch, not the
  digest. PRD § guardrails „Błąd pojedynczej pozycji nie zatrzymuje runu” is about per-item errors; a quota limit is
  account-wide — consistent with keeping the stop.

### Error streak (video-transcripts #10, open half)

- Recommended: count a streak of `error` like `blocked` (or one streak over `blocked|error`), limit 3. Without it,
  an environment outage (yt-dlp missing, network down) would spend one attempt on every waiting video per run; with
  it, 3 per run, and the reorder above spreads them.

### Floor count (copy of `data/ai-digest.db`)

Method: `cp` of `ai-digest.db`, `-wal` (0 bytes), `-shm` into an absolute scratchpad root
(`…/scratchpad/s08-root/data/`), then read-only `sqlite3` queries on the copy only; `data/` was never opened.

| Query on the copy | Result |
|---|---|
| `PRAGMA user_version` | 3 (no `digests`/`digest_items` yet) |
| items by kind/filter | video accepted 15, too_old 331, too_short 4 |
| transcripts by status/attempts | `ok` × attempts 1: 4 rows; no other rows |
| summaries | 0 |
| accepted videos without a transcript row | 11 |
| `blocked`/`error` with `attempts ≥ 3` | 0 |
| latest `last_attempt_at` | 2026-11-10T23:01:21Z |

Conclusion: on this copy the limit makes 0 items ready at once; markdown-weekly-digest #4 (floor) is not triggered
by S-08. Caveat: the production server database was not inspected (not reachable by the run's rules); its counts
may differ.

## Code References

- `src/core/db/transcripts.ts` — `createTranscriptStore` (`upsert`, `waiting`), `NO_CAPTIONS_WINDOW_MS`
- `src/core/run-transcripts.ts` — `runTranscripts`, `BLOCKED_STREAK_LIMIT`, `failing`, batch `catch`
- `src/core/db/summaries.ts` — `createSummaryStore` (`waiting`, `noTranscript`, `save`)
- `src/core/run-summarise.ts` — `runSummarise`, `summariseOne`, `FAILURE_STREAK_LIMIT`
- `src/core/summarise/agent.ts` — `createAgentSummariser`, `attempt`, `AUTH_ERRORS`, `MAX_ATTEMPTS`, `SummariseOutcome`
- `src/core/db/digests.ts` — `createDigestStore` (`candidates`, `eligible`, `weekEntries`), `HeldReason`, `Section`
- `src/core/digest/render.ts` — `renderDigest` („⚠️ Bez transkryptu” section)
- `src/core/run-build-digest.ts` — `runBuildDigest` (`held:` line)
- `src/core/db/open.ts` — `migrate`; `src/core/db/db.test.ts` — `describe("migrations")` proof tests
- `src/core/db/migrations/0002…0004` — schemas cited above

## Architecture Insights

- Stores own SQL; `run-*.ts` own batch policy (streaks, exit codes); all tests use temp SQLite files and injected
  deps (`RunTranscriptsDeps`, `RunSummariseDeps`, `RunBuildDigestDeps`) — S-08 fits this without new seams.
- "Once in the digest" is a membership property (`digest_items` PK), not a timestamp; S-08 only changes what becomes
  `ready`.

## Historical Context (from prior changes)

- `context/archive/2026-11-11-observability-fixes/follow-ups/review-fixes.md` #5 (SU-3/SU-4, Trigger S-08), #23
  (TR-4/TR-6), #24 (reason length, Trigger "next edit of agent.ts"); `plan.md` row 6.14 `[human]` (open).
  Supported: the stop-on-429 decision and the "S-08 owns the failed-item model" note still match the code.
- `context/archive/2026-11-10-video-transcripts/follow-ups/review-fixes.md` #1 (limit), #10 (error streak; the
  exception half closed by observability-fixes), #12 (already closed).
- `context/archive/2026-11-10-video-verdict-summary/follow-ups/review-fixes.md` #4 (summary retry limit).
- `context/archive/2026-11-11-markdown-weekly-digest/follow-ups/review-fixes.md` #3 (eligible predicate), #4 (floor;
  not triggered, count 0 on the copy).
- `context/archive/2026-11-07-first-video-fetch-review/follow-ups/review-fixes.md` #2 (pending premiere) — out of
  scope per `change.md`.
- Observability T-6 (#21): any non-player 403 is labelled `blocked`; with the limit a mislabel now spends attempts.
  Trigger stays its own.

## Related Research

- `context/archive/2026-11-11-observability-fixes/research.md` (SDK result/error shapes)
- `context/archive/2026-11-11-markdown-weekly-digest/research.md` (membership model)

## Proposed phase shape (for `/10x-plan`)

1. **Shared limit + transcript limit** (Driver: tdd) — `ATTEMPT_LIMIT = 3` constant; `waitingVideos` excludes
   exhausted rows and orders by attempts; store tests.
2. **Transcript batch policy** (Driver: tdd) — `runTranscripts`: error streak stop, `exhausted` log line and count,
   decide the throw path; runner tests with fake mechanisms.
3. **Migration 0005 + summary failure store** (Driver: tdd) — `summary_failures` table, populated-v4 proof test,
   `recordFailure` / clear-on-save / `waitingForSummary` limit + ordering / exhausted count.
4. **Summarise batch policy** (Driver: tdd) — record only per-item failures (never `auth`/`limit`), `exhausted`
   lines, 6.14 behaviour pinned by tests.
5. **Digest: exhausted → ready once** (Driver: tdd) — `eligible` predicate for both stages, `entries` reason,
   `renderDigest` suffix, `build-digest` held/exhausted line; once-only test across two builds.
6. (optional, docs) **AGENTS.md command notes** (Driver: impl) — exit/limit semantics for `transcripts`,
   `summarise`, `build-digest`.

None touches rendered UI or routes; every phase is `Full e2e in phase gate: no`.

## Open Questions

1. `[human]` limit value 3 (PRD Open Question 4) — confirm.
2. `[human]` 6.14 — keep the stop on 429, never counted as an attempt — confirm.
3. `[human]` wording for exhausted summary failures: same „⚠️ Bez transkryptu” section with a suffix
   (recommended) vs a new section (needs the `digest_items` rebuild). PRD is silent on summary failures.
4. Plan choice: record an `error` row when `attempt` throws in the `runTranscripts` batch (otherwise such videos
   never count).
5. Plan choice: one combined `blocked|error` streak vs two streaks.
6. Risk: a 429 surfaced as an exception is classified `retry` and would count; no evidence it happens.
7. The production database's counts were not observed; the floor count holds for the local copy only.
