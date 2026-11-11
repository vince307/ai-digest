# Failed-item retries with an attempt limit (S-08) — Plan Brief

> Full plan: `context/changes/failed-item-retries/plan.md`
> Research: `context/changes/failed-item-retries/research.md`

## What & Why

FR-013: a failed item is retried on later runs, but only up to a limit; once the limit is spent it appears **once**
under „⚠️ Bez transkryptu” and its handling ends. Today `blocked`/`error` transcripts and failed summaries are
retried forever, never reach the digest, and the same failing summaries can stop every batch (SU-3/SU-4).

## Starting Point

`transcripts.attempts` already counts attempts but nothing reads it; summary failures leave no row at all;
`createDigestStore` `eligible` holds every failure; membership in `digest_items` already guarantees "once".

## Desired End State

Each stage (transcript, summary) gives up on an item after 3 failed attempts, says so in its log
(`exhausted`), and the next `build-digest` lists the item once under „Bez transkryptu” (summary failures with
„— nie udało się streścić”). Usage/rate limits and authentication failures stop the summarise batch but never spend
an item's attempts.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Limit | 3 failed attempts per item and per stage, one constant `ATTEMPT_LIMIT` | Two real retries, ~2 weeks at a weekly cadence; matches the existing streak limits | change.md / Plan (`[human]`) |
| What counts | transcript `blocked` and `error`; summary per-item failures; never `limit`/`auth` | Account-wide failures must not spend innocent items' attempts | Research |
| Summary failure storage | new table `summary_failures` (migration 0005), deleted on success | `summaries.verdict` is NOT NULL; no column can carry it | Research |
| 429 (6.14) | keep the batch stop, never counted | A quota limit is account-wide; deviates from the PRD guardrail's literal text | change.md / Plan (`[human]`) |
| Digest wording | reuse „Bez transkryptu”, suffix „— nie udało się streścić” for summary failures | No table rebuild, no new heading, one render line | Research / Plan (`[human]`) |
| Streak | one combined `blocked|error` streak of 3 in `transcripts` | A mixed outage would otherwise never stop | Plan |
| Throw in a transcript batch | stored as an `error` attempt (best effort) | Otherwise an always-throwing video retries forever | Plan |
| Ordering | waiting lists ordered by attempts first | Spreads an outage instead of exhausting the oldest three | Research |
| Manual override | `transcripts <id>` / `summarise <id>` still try an exhausted item | The author's manual retry path | Plan |

## Scope

**In scope:** limit + ordering in both waiting queries; combined streak and throw-path recording in
`runTranscripts`; migration 0005 + store; failure recording in `runSummarise`; exhausted → ready in
`eligible`; render suffix; AGENTS.md; closing triggered follow-ups in their archived files; live check on a copy.

**Out of scope:** per-run cap (S-07), `pending` premieres, T-6 403 labels, `agent.ts` edits (429-as-exception
risk), a new digest section, a first-digest floor.

## Architecture / Approach

Stores own the predicates (`waitingVideos`, `waitingForSummary`, `eligible`) and read one `ATTEMPT_LIMIT`;
runners own policy (streaks, what to record, log lines); the digest only widens what becomes `ready`, so "once"
stays a membership property.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Transcript limit and batch policy (tdd) | exhausted rows skipped, attempts-first order, combined streak, throw counted, `exhausted` lines | changing the `stopped:` line text |
| 2. Migration 0005 + summary failure store (tdd) | `summary_failures`, populated-v4 proof, record/clear/count/exclude | migration proof must run with foreign keys on |
| 3. Summarise batch policy (tdd) | per-item failures recorded, `limit`/`auth` never, `exhausted` lines | recording before the limit check (6.14) |
| 4. Digest + docs + live + seam sweep (tdd) | exhausted → listed once, suffix, AGENTS.md, follow-ups closed, live proof | S-06 overlap in `render.ts` |

**Prerequisites:** S-05 shipped (on `main` at `57c75ca`).
**Estimated effort:** 4 implement sessions plus review and ship.

## Open Risks & Assumptions

- A 429 thrown as an exception would count (no evidence; follow-up).
- The limit counts runs; S-07's cadence decides how fast it is spent.
- The server database's count of items already at the limit is unobserved (local copy: 0).

## Success Criteria (Summary)

- No video is retried more than 3 times per stage by the batch commands, and none is silently dropped.
- Each exhausted item appears in exactly one digest under „Bez transkryptu”.
- A usage/rate limit stops `summarise` without spending any item's attempts.
