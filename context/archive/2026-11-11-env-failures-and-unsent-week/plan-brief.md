# Environment failures never spend attempts; send catches up unsent older weeks — Plan Brief

> Full plan: `context/changes/env-failures-and-unsent-week/plan.md`
> Research: `context/changes/env-failures-and-unsent-week/research.md`

## What & Why

Two owner decisions of 2026-11-11 (audit RT-1, SE-1), due before S-07 schedules the engine. RT-1: an outage
(YouTube IP block, Claude 529/5xx/network) must not burn a video's 3 attempts and push it into „Bez transkryptu”.
SE-1: a week whose send certainly failed must go out on the next automatic `send`, not just be printed and lost.

## Starting Point

`transcripts` adds 1 to `attempts` on every `blocked`/`error`; `summarise` records every failure except auth and
usage limit; `agent.ts` folds 529, 5xx, throws and invalid output into one `retry`. Automatic `send` only prints
`send: unsent older week=<w>` and `unsentOlder` cannot tell a certain week from an uncertain one.

## Desired End State

An outage batch (stopped after 3 failures in a row, or nothing passing) spends no attempt; a video failing alone
while others pass still counts, so the limit 3 still bounds it. Automatic `send` mails certain older weeks oldest
first, then the current week; an uncertain older week gets an alarm line and exit 1; the first older-week failure
stops the run.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Which failures are environment | Transcripts: decided by the batch, not by `detail`; summarise: class bit in `agent.ts` | Transcripts `detail` is merged free text; the SDK result gives summarise a clean signal | Research |
| Counting rule (rule R) | Pending; counted on a later pass, dropped on `stopped:`, counted at natural end only with a pass | Keeps owner rule and #9's bound for a lone stuck video | Research |
| Stuck-only queue residual | Accepted, `[human]` row 4.7 | Every migration-free bound would spend attempts in a real outage | Plan |
| Stop on env failures | Existing 3-in-a-row streak, not immediate | One 529 on one video should not end the batch; `[human]` row 4.8 | Research / Plan |
| Single id | Batch of one: env never counted, item counted | Owner rule holds for manual tries too | Plan (against research) |
| SE-1 sequence | Oldest first; uncertain → alarm, continue; send failure → stop; compose failure → skip, exit 2 | Order never inverted, SMTP outage hit once | Research |
| Pre-0006 weeks | Auto-sent literally; none exists (server W46 sent, local v3) | Orchestrator facts | Plan |
| Migration | None | 0002 allows 0 attempts; uncounted summary failure leaves no row | Research |
| Phases | 4 (plan review split bookkeeping + sweep out of Phase 3) | Docs folded into each command's phase; Phase 4 is `impl` | Plan / plan review |

## Scope

**In scope:** `transcripts` and `summarise` attempt accounting, `agent.ts` failure class, automatic `send` older-week
catch-up, `unsentOlder` row state, tests, `AGENTS.md` entries, follow-ups #1/#6/#9 (failed-item-retries) and
#3/#4/#5 (digest-email-delivery).

**Out of scope:** `detail` classifiers, `primary.ts`/`fallback.ts`/`chain.ts`, `agent.ts` redaction (#24, carried),
digest language (markdown #6, carried), explicit send, `ATTEMPT_LIMIT`, S-07, any migration, UI.

## Architecture / Approach

A small run-layer helper `src/core/pending-failures.ts` holds the trailing failure streak; both runners feed it and
decide count/drop; stores only get a "count / don't count" switch (`recordAttempt(…, { count })`, `countAttempt`;
deferred `recordFailure`). `runSend`'s per-week body is extracted and reused for each older week and the current
week, with one lazy `verify()` and worst-code exit.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Transcripts rule R (tdd) | Outage spends no transcript attempt; #6 fixed; dead-proxy live check | Ordering of record → line → settle → streak |
| 2. Summarise class + rule R (tdd) | 529/5xx/throw uncounted unless others succeed; #1 closed | Misclassifying an SDK error branch |
| 3. Send catch-up + docs (tdd) | Older certain weeks sent oldest first, uncertain alarmed | Exit-code precedence across weeks |
| 4. Follow-ups + seam sweep (impl) | Closed/carried follow-ups, one rule-R helper, scope check | A stale comment left behind |

**Prerequisites:** branch `feat/env-failures-and-unsent-week` from `main` at `7acf013`; local `smtp-server` dev dependency (present).
**Estimated effort:** 4 implement sessions (the 4th short) plus review.

## Open Risks & Assumptions

- A queue of only stuck videos retries daily without bound until a new video passes (`[human]` 4.7).
- Whether the CLI reports a 529 as an `is_error` result or a throw is unproven; both are environment.
- Several old certain weeks would all be mailed in one run; none exists today.

## Success Criteria (Summary)

- A batch that ends in `stopped:` leaves every tried video's attempts unchanged; a lone failing video among passing
  ones still reaches the limit after 3 runs.
- Automatic `send` delivers a certainly-unsent older week before the current one and never auto-sends an uncertain one.
- Gate green at baseline 41 test files + new tests; `AGENTS.md` matches the three commands.
