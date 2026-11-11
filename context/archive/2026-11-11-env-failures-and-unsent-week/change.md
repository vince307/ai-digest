---
change_id: env-failures-and-unsent-week
title: Environment failures never spend attempts; send catches up unsent older weeks
status: archived
created: 2026-11-11
updated: 2026-11-11
archived_at: 2026-11-11T17:56:30Z
---

## Notes

Non-roadmap fix slice (no roadmap row; the 10x skills skip roadmap edits on no match). Must land before S-07
switches on the scheduled run.

### Source

- Observability audit `context/audits/observability/2026-11-11_1440-weekly-digest-failed-item-retries-digest-email.md`,
  findings **RT-1** (high) and **SE-1** (high, critical after S-07), with their rows in the "Ustalenia" tables and
  the recommended order (SE-1 first, then RT-1).
- Owner decisions of 2026-11-11 (PR #37, `decyzja właściciela 2026-11-11` rows):
  `context/archive/2026-11-11-failed-item-retries/plan.md` rows 4.11 (limit 3 stays, daily cadence) and 4.12
  (429 stops the batch; environment failures — IP block, 529/5xx — never spend attempts);
  `context/archive/2026-11-11-digest-email-delivery/plan.md` row 4.14 (product rules confirmed; older-week handling
  changed by SE-1). The rows in `2026-11-10-video-transcripts/plan.md` (5.10, 5.11) and
  `2026-11-10-video-verdict-summary/plan.md` (5.10–5.13) were read: none bears on this change.
- Follow-ups `failed-item-retries` #9 (RT-1) and `digest-email-delivery` #5 (SE-1), both
  `Trigger: fix:env-failures-and-unsent-week (przed S-07)`.
- Run contract `context/runs/2026-11-11-fix-env-unsent/agent-contract.md` § "Run-specific rules" restates both
  decisions:
  - **RT-1:** an ENVIRONMENT failure never consumes a video's attempt — `transcripts` (IP block of YouTube:
    `blocked`) and `summarise` (Claude overloaded 529 / 5xx / network). `ATTEMPT_LIMIT` stays 3; only
    item-specific failures count. Existing rules stay: usage/rate limit and auth never counted; three `blocked` in a
    row stop the batch. A video that fails alone while others pass still counts normally (follow-up #9).
  - **SE-1:** `send` without an argument sends every OLDER week that is certainly unsent (no marker,
    `sent_at` empty) BEFORE the current week, oldest first; an uncertain older week (`send_started_at` kept) is
    never auto-sent: it raises an alarm line, exit 1, that S-07's failure mail can carry. Explicit
    `send <week>` is unchanged.

### Scope

In: the attempt accounting of `transcripts` and `summarise` (environment vs item failure), the summarise
failure classification in `src/core/summarise/agent.ts`, the automatic `send` path in `src/core/run-send.ts`
and `src/core/db/digests.ts` (`unsentOlder`), tests, `AGENTS.md` command text for `transcripts`, `summarise`,
`send`.
Out: every other audit finding (DG-*, PL-*, …), S-07 scheduling/journald/failure mail, the explicit-send path,
`build-digest` membership, any UI.

UI: none (phase 1 CLI) — no design kit binding (profile § 6).

**Migration expected: no.** RT-1 can be expressed with the existing columns (`transcripts.attempts`,
`summary_failures.attempts`: an environment failure simply does not increment / does not record, as auth/limit
already do in `summariseOne`); SE-1 needs only `digests.sent_at` and `digests.send_started_at` (migration 0006).
If the plan chooses to persist a failure class (e.g. `env|item` on the row, audit suggestion "exhausted z powodem
env|item"), that is migration `0007_*.sql` under profile § 4 rules (forward-only, one transaction, proof test on a
populated table).

### Claims checked against the repo (2026-11-11, `main` at 7acf013)

| # | Claim (where made) | Repo now | Correction |
|---|---|---|---|
| 1 | `db/transcripts.ts` upsert does `attempts = transcripts.attempts + 1` for `blocked`/`error` (audit RT-1 table) | `createTranscriptStore` `upsert` increments `attempts` on EVERY non-`ok` re-record (`WHERE transcripts.status <> 'ok'`), whatever the status; a first insert sets 1 | Broader than stated: `no_captions`/`unavailable` also increment, but only `blocked`/`error` are ever compared with `ATTEMPT_LIMIT` (`waitingVideos`, `countExhausted`, `eligible`), so the effect is as the audit says |
| 2 | `waitingVideos` orders fewest attempts first (audit) | `ORDER BY COALESCE(t.attempts, 0), i.published_at, i.id`; waiting = no row, `blocked`/`error` with `attempts < @limit`, or young `no_captions` | Confirmed |
| 3 | Transcripts: an IP block (`blocked`) and no network (`error`) are counted per video (audit RT-1) | Both stored through `recordAttempt` → upsert +1. `blocked` = HTTP 429/403 or bot check (`primary.ts` classifier, `fallback.ts` `BLOCKED`/`RATE_LIMITED`); `error` mixes environment (timeouts, network, `yt-dlp could not start`) and item causes (`empty transcript`); a thrown `attempt` in the batch `catch` is also recorded as `error` | Confirmed. Owner decision names `blocked` only for transcripts; whether network-class `error` is environment is open (see decisions) |
| 4 | Transcripts batch stops after 3 failures in a row (audit, contract) | `runTranscripts`: `FAILURE_STREAK_LIMIT = 3`, streak counts `blocked` OR `error`, prints `stopped: 3 videos failed in a row (blocked=… error=…)`, exit 1 | Confirmed; the streak mixes both statuses (contract says "three `blocked` in a row") |
| 5 | Summarise: only auth and usage/rate limit are not counted (audit, S-08) | `summariseOne`: `outcome.auth \|\| outcome.limit ? 0 : store.recordFailure(…)` | Confirmed |
| 6 | 529/5xx and a thrown `query` are `kind: "retry"` (audit) | `createSummariser` `attempt`: `is_error` result → `auth` (401/403 or auth assistant error), `limit` (`rate_limit` or 429), else `retry`; the `catch` and "no result message" are `retry`; `invalid structured output` is also `retry`. `MAX_ATTEMPTS = 2` in-call retries before the outcome | Confirmed; `retry` mixes environment (529, 5xx, thrown network/CLI failure) and item (`invalid structured output`) causes |
| 7 | Summarise batch: auth and limit stop it; 3 failures in a row stop it (S-08) | `runSummarise`: `stopped: authentication failure not_tried=…`, `stopped: usage or rate limit (…) not_tried=…`, `stopped: 3 summaries failed in a row not_tried=…`; exit 1 (auth exit 2 with an id) | Confirmed |
| 8 | Exhausted items are claimed once into "⚠️ Bez transkryptu" and never return (audit RT-1) | `createDigestStore` `eligible`: `NOT EXISTS (… digest_items …)`; `tStatus` `blocked`/`error` with `tAttempts >= ATTEMPT_LIMIT` → `no_transcript`; `ok` transcript with `sAttempts >= ATTEMPT_LIMIT` → `no_transcript` | Confirmed |
| 9 | `ATTEMPT_LIMIT` is one constant for both stages (owner 4.11: stays 3) | `src/core/db/attempts.ts` `ATTEMPT_LIMIT = 3` | Confirmed; unchanged by this slice |
| 10 | After a certain SMTP failure the marker is cleared and the run exits 1 (audit SE-1) | `runSend` `catch` of `sendMail`: `isCertainlyUndelivered` (SMTP 4xx/5xx `responseCode` or a code in `CERTAIN_CODES`) → `restoreSendStarted(week, begun.previous)`, line `… marker=cleared`, exit 1; otherwise `marker=kept`, exit 1 | Confirmed. In auto mode `previous` is always null (auto refuses a started week), so "cleared" means `send_started_at = NULL` |
| 11 | The next automatic `send` only prints `send: unsent older week=<label>` on stdout and exits 0 (audit SE-1) | `if (mode === "auto") for (… store.unsentOlder(week)) deps.out(…)`; the exit code depends on the current week only (0 sent / already sent) | Confirmed. Also: when the current week is not built the run exits 1 (`not built`) after the same lines; older weeks are never sent in any branch |
| 12 | Older unsent weeks: certain vs uncertain are distinguishable (owner SE-1 decision presumes it) | `unsentOlder` = `SELECT week FROM digests WHERE week < ? AND sent_at IS NULL ORDER BY week` — ignores `send_started_at`, so an uncertain older week is listed exactly like a certain one | Correction: the store cannot yet tell them apart; the plan needs both lists (or the row) from `unsentOlder` |
| 13 | Marker states (audit, AGENTS.md `send`) | Row states: `sent_at` set = sent; `sent_at` NULL + `send_started_at` set = uncertain (auto refuses: `uncertain: … check the inbox, then run send <week>`, exit 1); both NULL = certainly unsent. Failure-line marker values: `none` (verify failed, no marker written), `cleared`, `kept` (lost connection/timeout, or `markSent` failed after delivery) | Confirmed; three row states, three line values |
| 14 | Explicit `send <week>` re-sends any week, also sent or uncertain (AGENTS.md) | `beginSend(week, at, "explicit")` always sets the marker and returns `fresh`; `refuse` runs only in auto mode | Confirmed; stays unchanged (contract) |
| 15 | Follow-up digest-email-delivery #4: weeks built before migration 0006 have no marker and show as `unsent older week` | True: such rows have `send_started_at` NULL and `sent_at` NULL | Consequence under SE-1: they become certainly unsent and WILL be auto-sent on the first automatic `send` — see decision D4 |

### Follow-ups whose `Trigger:` names this change

| Follow-up | Take |
|---|---|
| `2026-11-11-failed-item-retries` #9 (RT-1) | **In scope** — the core of the RT-1 half |
| `2026-11-11-digest-email-delivery` #5 (SE-1) | **In scope** — the core of the SE-1 half |

Follow-ups whose file trigger this change will likely fire (edits of the named files):

| Follow-up | Take |
|---|---|
| `failed-item-retries` #1 (429/env failure thrown as an exception counts as an item failure; `Trigger: next edit of agent.ts`) | **In scope** — #9 says it closes #1; the thrown-failure class is exactly RT-1 |
| `failed-item-retries` #6 (batch `catch` storing the 3rd attempt prints no `exhausted` line; `Trigger: next edit of the runTranscripts batch catch`) | **In scope if the plan edits that `catch`** (likely: a thrown attempt must follow the same env/item rule); small |
| `observability-fixes` #24 (`agent.ts` reason redaction/cap; `Trigger: … next edit of agent.ts`) | **Out of scope, carried with the reason** — redaction is not retry accounting; record it in this change's follow-ups so the trigger is not lost |
| `markdown-weekly-digest` #6 (still-open list; `Trigger: next edit of agent.ts or summaries.ts`) | **Out of scope, carried** — digest language / writer-side validation, not retry work |
| `observability-fixes` #22 (`Trigger: next edit of primary.ts observingFetch / fallback.ts`) | Out of scope unless the plan edits those functions (classification should stay in the run/store layer) |

Follow-ups triggered by S-07 — out of scope here (listed for completeness): failed-item-retries #2, #4, #8;
digest-email-delivery #2, #3 (its "catch up or report" question is now answered by #5; S-07 keeps the chaining and
the failure-mail mapping), #4 (S-07 first server run); and every `Trigger: S-07…` item in the follow-ups of observability-fixes,
video-transcripts, video-verdict-summary, transcript-home-proxy, gated-server-deploy, first-video-fetch and
first-video-fetch-review (`grep -n 'Trigger: .*S-07' context/archive/*/follow-ups/review-fixes.md`).

## Autonomous decisions

- **D1 — next step is `/10x-research`, not `/10x-plan` or `/10x-frame`.** Chosen: research (the step prompt fixes
  it). Rejected: `/10x-frame` — the framing is an owner decision already made (PR #37), not a self-diagnosed fix;
  `/10x-plan` directly — the environment/item boundary needs a source-backed map of every failure string first
  (claims 3, 6). Would change: the owner reopening the decision → frame.
- **D2 — which failures are "environment".** Chosen as the working definition for research: transcripts `blocked`;
  summarise 529 / overloaded, other 5xx, and thrown network/CLI failures (`query failed`, no result message).
  Item failures keep counting: `invalid structured output`, transcripts `empty transcript`. Left to research:
  whether network-class transcripts `error` (timeouts, DNS, connection refused, `yt-dlp could not start`) is
  environment — the audit says yes, the owner decision names only `blocked`. Rejected: treating every `error` as
  environment (would bring back endless retries of a genuinely broken video). Would change: research showing
  `error` details cannot be split reliably (then only `blocked` + summarise classes), or the owner widening it.
- **D3 — guard against endless retries.** Chosen (tentative, plan decides): an environment-class failure does not
  count when it is part of an environment-wide failure; a video that fails alone while other items in the same run
  pass still counts (follow-up #9's last sentence, audit suggestion "liczyć tylko, gdy w tym samym runie inny film
  przeszedł"). Rejected: "`blocked` never counts, ever" — a mislabelled 403 on one video (observability-fixes #21)
  would then be retried forever and never reach the digest. Would change: the plan finding a simpler rule that still
  bounds a single stuck video.
- **D4 — markerless older weeks under SE-1.** Chosen: follow the decision literally — a week with `sent_at` and
  `send_started_at` both NULL is certainly unsent and is auto-sent, oldest first, including weeks built before
  migration 0006 (digest-email-delivery #4). Recorded as a risk for S-07's first server run (the server has run no
  automatic `send` yet, so no stale week is expected). Rejected: an age cap on catch-up — not in the owner decision.
  Would change: evidence of old built-but-unsent weeks on the server, or the owner asking for a cap.
- **D5 — open sequencing questions handed to the plan** (not decided here): whether an older-week catch-up runs
  when the current week is not built; whether a certain failure of an older week stops the current week's send;
  the exact alarm line for an uncertain older week (stderr, one line per week, naming `send <week>`), and the
  exit code when the current week is sent but an older week is uncertain (decision: 1). Would change: none — these
  are plan-level details within the owner decision.
- **D6 — no migration expected** (see Scope). Would change: the plan choosing to persist the failure class.
