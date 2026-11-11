---
change_id: failed-item-retries
title: Ponawianie nieudanych pozycji z limitem prób
status: archived
created: 2026-11-11
updated: 2026-11-11
archived_at: 2026-11-11T12:19:55Z
---

## Notes

Roadmap slice **S-08** (`context/foundation/roadmap.md` `### S-08`). Outcome: the author can rely on failed items
being retried in the next run up to an attempt limit; once the limit is spent the item lands **once** in the digest
section „Bez transkryptu” and its handling ends. PRD ref: FR-013 (+ its Socrates resolution), guardrail
„Błąd pojedynczej pozycji nie zatrzymuje runu; digest i tak wychodzi”, Open Question 4 (the limit value).

Created by autonomous run `2026-11-11-s05-s08-s06` (step `/10x-new`). Next: `/10x-research failed-item-retries`.

### What "failed item" means in the repo today (main at `57c75ca`)

Two places fail per item, and they store failures differently:

- **Transcripts** (`src/core/db/transcripts.ts` `createTranscriptStore`): every attempt is a `transcripts` row with
  `attempts` (incremented by `recordAttempt`, `ON CONFLICT … attempts + 1`) and `last_attempt_at`. `waitingVideos`
  re-takes `blocked`/`error` rows **forever** and `no_captions` for 48 h after publication
  (`NO_CAPTIONS_WINDOW_MS`). The counter exists; nothing reads it.
- **Summaries** (`src/core/run-summarise.ts` `runSummarise`, `src/core/db/summaries.ts`): a failed call leaves **no
  row** (`summaries.verdict` is `NOT NULL`), so `waitingForSummary` re-takes the same oldest failing videos first on
  every batch; with `FAILURE_STREAK_LIMIT = 3` they can stop every batch (starvation, observability SU-3/SU-4) and
  nothing records why.
- **Digest** (`src/core/db/digests.ts` `createDigestStore` `eligible`): `blocked`/`error` transcripts and
  `ok`-transcript-without-summary are only **held** (counted in `held.blocked`, `held.error`, `held.no_summary`) and
  never reach the digest; `no_captions` older than 48 h, `unavailable`, `age_restricted` are claimed into section
  `no_transcript` (rendered as `## ⚠️ Bez transkryptu` by `src/core/digest/render.ts`). Membership (`digest_items`)
  already guarantees "once".

### Roadmap claims checked against the repo (2026-11-11, main at `57c75ca`; S-03, S-04, S-05 and observability-fixes shipped)

| Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|
| Prerequisite S-05 | S-05 `markdown-weekly-digest` archived (`context/archive/2026-11-11-markdown-weekly-digest/`): `pnpm run build-digest`, tables `digests`/`digest_items` (migration 0004), section `no_transcript` | Holds. |
| Outcome: retried "w kolejnym runie" | Transcripts retry `blocked`/`error` on every batch; summaries retry every failure on every batch; there is no scheduled run yet (S-07) — a "run" is any manual `transcripts`/`summarise` invocation | "Run" = one batch invocation. The attempt count therefore depends on how often the commands run (cron cadence is S-07's call); the limit counts attempts, not weeks. |
| Outcome: after the limit the item goes once to „Bez transkryptu” | True for transcript failures. A **summary** failure has an `ok` transcript: listing it under „Bez transkryptu” is a mislabel, and `digest_items.section` has a `CHECK (section IN ('summary','no_transcript','post'))` | Research/plan decide where an exhausted summary failure is listed (reuse `no_transcript` vs a new section value, which needs a table rebuild for the `CHECK`). Flag the reader-facing wording as a `[human]` row if it deviates from the roadmap. |
| Unknown: the limit value, owner autor, Block: no | Still open in PRD Open Question 4 and roadmap Open Roadmap Question 4 | Decided autonomously below (3) with a `[human]` row in the plan. |
| Risk: without a limit a video without captions returns forever | `no_captions` already stops after 48 h (S-03); the forever-retry is `blocked`/`error` (transcripts) and every summary failure. Nothing **returns to the digest** twice (membership); the risk is that such items **never** reach it and burn quota every run | Risk restated: endless retry and starvation, not repetition. |
| Parallel with F-02, S-02, S-06, S-07, S-09 | F-02, S-02 done; S-06 next in this run (touches `digests.sent_at`, render HTML); S-07, S-09 not started | Overlap with S-06 only in `render.ts`/`digests.ts`; keep S-08's render change small. |
| Blockers: — | None found | Holds. |
| PRD refs: FR-013 only | The PRD guardrail „Błąd pojedynczej pozycji nie zatrzymuje runu” also binds (observability `[human]` 6.14) | Add the guardrail to the slice's checks. |

### Design source

Phase 1 has no UI and no design kit (`context/foundation/autonomous-run.md` § 6). The only reader-facing output is
the digest Markdown (`ai-digest-2-PLAN.md` § 5) and CLI log lines. No `DESIGN-GAP` applies.

### Migration expected?

**Yes, one additive migration: `src/core/db/migrations/0005_<name>.sql`** (forward-only, one transaction; profile
§ 4). Transcripts need none (`transcripts.attempts` exists). Summaries need somewhere to keep a failure, since
`summaries.verdict` is `NOT NULL`: proposed for research to confirm, a new table (e.g. `summary_failures(item_id
PK → items ON DELETE CASCADE, attempts, last_attempt_at, reason)`), cleared or ignored once a summary is saved.
If the plan also adds a section value to `digest_items.section`, that alters an existing table (SQLite rebuilds it
to change a `CHECK`) and the profile's "proof test on a populated table" rule applies.

### Open follow-ups whose `Trigger:` names this slice (S-08 / failed-item-retries / FR-013)

| Source | Item | Take on scope |
|---|---|---|
| `2026-11-11-observability-fixes` #5 (SU-3 persistence + SU-4) | Summary failures leave no row; the same oldest failing videos stop every batch; no record of why | **In scope (core).** Store the failure (migration 0005) with attempts and a capped reason; skip exhausted items in `waitingForSummary`, so they cannot starve the batch. |
| `2026-11-11-observability-fixes` #23 (TR-4, TR-6) | `blocked`/`error` retried forever; `no_captions` becomes permanent after 48 h with no line | **In scope**: the attempt limit in `waitingVideos`; a log line when an item becomes exhausted/terminal. The `no_captions` 48 h rule stays as is (already ends in the digest). |
| `2026-11-11-observability-fixes` `[human]` 6.14 | Summarise batch stops on a usage/rate limit (429) vs PRD „Błąd pojedynczej pozycji nie zatrzymuje runu” | **In scope as a decision**, see Autonomous decisions 4: keep the stop (account-wide, not per item), and a limit/auth failure must **not** count as an item attempt. Carry a `[human]` row into this plan to confirm. |
| `2026-11-11-markdown-weekly-digest` #3 | Extend the `no_transcript` predicate in `createDigestStore` `eligible` with the attempt limit | **In scope (core).** Exhausted `blocked`/`error` (and exhausted summary failures, wherever listed) become `ready` instead of `held`. |
| `2026-11-11-markdown-weekly-digest` #4 | One-time floor (`--since`) if the first real digest is unreadably long | **Out of scope for code; in scope for analysis.** S-08 itself can flood one digest: rows already at `attempts ≥ limit` on deployment all become ready at once. Research counts them on a **copy** of the database (never `data/`); the plan states what the first post-S-08 digest lists. `[human]` 4.13 stays with the maintainer. |
| `2026-11-10-video-transcripts` #1 | Attempt limit over `transcripts.attempts` | **In scope (core)**; same item as #23. |
| `2026-11-10-video-transcripts` #10 (open half) | No streak stop for a run of `error` results (yt-dlp missing, network down); no per-run cap | **Streak half in scope**: with a limit, an environment outage would spend one attempt on every waiting video — an `error` streak stop bounds that to a few. **Per-run cap out** (S-07, cron sizing). |
| `2026-11-10-video-verdict-summary` #4 | Retry limit over summaries that keep failing | **In scope (core)**; same item as SU-3/SU-4. |
| `2026-11-07-first-video-fetch-review` #2 (Trigger: "FR-013 for the attempt limit") | An abandoned premiere stays `pending` forever | **Out of scope**: a `pending` item is not a failed fetch, it is held (`held.pending`), its only recurring cost is a share of one batched video lookup in `fetch`, and it never repeats in the digest. Note in plan; reopen if `held.pending` grows in real logs. |

Seen but not triggered here: observability #21 (T-6, any 403 labelled `blocked`) matters because a mislabelled
`blocked` now spends attempts; its trigger stays its own.

### Maintainer's run rules for S-08

- Include every S-08 follow-up of the observability-fixes archive (SU-3 storage, SU-4) and `[human]` 6.14.
- The retry limit is a product choice: chosen below, plus a `[human]` row in the plan.
- One item's error never stops the run; reader-facing text in Polish, code and comments in English.
- Never write to `data/`; live checks only on a temporary absolute `AI_DIGEST_ROOT` under the scratchpad with a
  copied database.

## Autonomous decisions

1. **Retry limit: 3 failed attempts per item and per stage** (transcript: rows ending `blocked`/`error`; summary:
   per-item failures). After the 3rd failure the item is exhausted: no more retries, listed once in the next digest.
   Rejected: **1** (no retry at all, contradicts FR-013); **2** (one retry only; a single transient outage such as a
   proxy restart plus a YouTube hiccup would already exhaust a video); **5 or more** (with a weekly cadence a stuck
   video would wait over a month before the reader learns of it; more quota per stuck item); **a time window**
   instead of a count (e.g. 7 days, like the 48 h `no_captions` rule) — it does not depend on cadence, but it does
   not bound attempts if runs are frequent, and FR-013 speaks of „limit prób”. Why 3: matches the existing streak
   limits (`BLOCKED_STREAK_LIMIT`, `FAILURE_STREAK_LIMIT`), gives two real retries, and bounds the delay to ~2 weeks
   on a weekly cadence. Account-wide failures (usage/rate limit, authentication) do not count. Needs a `[human]` row
   in the plan. Would change it: S-07 choosing a cadence other than weekly (daily runs → raise the count or add a
   minimum age), real logs showing `blocked`/`error` that clear on the 4th+ try, or the maintainer's answer.
2. **`blocked` counts toward the limit (lean, for research to confirm).** Rejected: counting only `error`. Why:
   `transcripts.attempts` already counts both, and the 3-in-a-row `BLOCKED_STREAK_LIMIT` stop already bounds how
   many items one blocked run can spend. Would change it: research showing that a blocked run (proxy down) spends
   attempts on more than the streak's 3 items, or that `blocked` is mostly IP-wide rather than per video — then
   count only attempts not inside a stopping streak, or exclude `blocked`.
3. **Migration expected: yes (0005, additive table for summary failures).** Rejected: a sentinel row in
   `summaries` (breaks `verdict NOT NULL` and every reader); an in-memory skip per batch (does not survive runs, so
   no limit). Would change it: research finding an existing column that can carry summary attempts.
4. **`[human]` 6.14: keep the summarise stop on a usage/rate limit, and never count it as an item attempt.**
   Rejected: continuing the batch on 429 (every further call fails the same way and, with a limit, would spend
   attempts of innocent items). Why: the PRD guardrail is about per-item errors; a quota limit is account-wide, and
   the digest step still runs. Would change it: the maintainer reversing 6.14, or live evidence that a 429 clears in
   seconds (then a short backoff retry instead of a stop).
5. **Next step: `/10x-research`, not the skill's default `/10x-plan`.** The step prompt fixes it, and real
   codebase questions remain: where an exhausted summary failure is listed, how many existing rows are already past
   the limit (flood), how `blocked` attempts accumulate. Rejected: `/10x-frame` (framing settled by FR-013's
   Socrates note). Would change it: research already on disk.
6. **Title in Polish, matching the roadmap heading.** Would change it: a repo convention for English titles.
7. **Roadmap not edited** (the skill does not own it; status stays `proposed` until the ship/archive steps).
