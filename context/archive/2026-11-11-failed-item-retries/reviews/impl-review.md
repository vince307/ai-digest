<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Failed-item retries with an attempt limit (S-08)

- **Plan**: context/changes/failed-item-retries/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-11
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning (fixed in `5b98abc`), 4 observations

Reviewed by the `/10x-impl-review` step of autonomous run `2026-11-11-s05-s08-s06`. The diff is small (about 170
production lines in 9 files), so the drift and quality passes were done inline rather than by two subagents.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (F1 drift fixed) |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (re-run by the reviewer, not inherited)

| Check | Result |
|---|---|
| `pnpm lint` | OK (before and after the fix) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 38 files / 749 tests passed = baseline 38 files / 711 tests + 0 files / +38 tests (phases 1-4: 711 → 749, matching the phase handoffs). After the fix: 749 (one assertion added to an existing case) |
| `pnpm build` | exit 0 |
| E2E | off (E2E=off) |
| Break 1: `run-summarise.ts` `runSummarise` `summariseOne` always calls `store.recordFailure` (drop the `outcome.auth \|\| outcome.limit ? 0 :` guard) | red: `stored failures > never records a usage or rate limit or an auth failure` — `AssertionError: expected { attempts: 1, …(2) } to be undefined`; 1 failed / 22 passed; restored, `git diff` empty |
| Break 2: `transcripts.ts` `createTranscriptStore` `waiting` `t.attempts < @limit` → `<= @limit` | red: 3 failed (`a blocked row is waiting at attempts 2 and not at 3`, the `error` twin, `an exhausted video is not attempted by the batch…`); restored via `git checkout` |
| Meta-check | break 1 reads the stored `summary_failures` row, not the stop line, so it proves "never counted", not "stopped"; break 2 moves the boundary by one and is caught at the boundary, so the limit value (not just "a limit") is pinned |
| Migration 0005 on DATA (copy of `data/ai-digest.db` + `-wal`/`-shm`, root `/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/b4c467a0-db15-4bbb-a9d7-521890d5d0cf/scratchpad/s08-review`) | `user_version 3 -> 5`, `foreign_keys 1`; row counts before/after: items 350/350, transcripts 4/4, summaries 0/0 (digests, digest_items created by 0004, 0 rows); `summary_failures` 0; `foreign_key_check` empty, `integrity_check` ok; in a rolled-back transaction: valid row inserts, duplicate → `UNIQUE constraint failed: summary_failures.item_id`, attempts 0 → `CHECK constraint failed: attempts >= 1`, unknown item → `FOREIGN KEY constraint failed` |
| Unseeded live path on the same copy (fixed code) | `pnpm run transcripts`: `transcripts: 11 videos waiting exhausted=0 proxy=none` … `transcripts: ok=11 no_captions=0 unavailable=0 age_restricted=0 blocked=0 error=0 degraded=0 exhausted=0`, exit 0. Summarise header values read through the store (a batch would have made 15 real calls, over the cap of 2): `summarise: 15 videos waiting no_transcript=0 exhausted=0`. `pnpm run build-digest`: `added=0 listed=0 … no_transcript=0 held=15`, `held: … no_summary=15`, exit 0 — no limit-driven listing on real data. 0 real summarise calls in this step (phase 4 used 1; total 1 of ≤ 2) |
| `data/` untouched | `data/ai-digest.db` mtime `1794351681` before and after; repo `digest/` absent |
| Hooks | no `.claude/` path in `git diff main..HEAD --stat`; no `--no-verify` in the log; hooks fired on this step's test edit (PostToolUse `related-tests.sh` reported the expected red) |
| CI row evidence | `scripts/ci-local.sh --log 9de431985b68f6e330552607dbc052288fd4fe3d gate` prints `Test Files  38 passed (38)` / `Tests  711 passed (711)` (with ANSI colour codes between the words; the row's regex `Test Files .*passed` still matches) |

## Findings

### F1 — `transcripts` summary line counted all exhausted rows, not this batch's

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/core/run-transcripts.ts` `runTranscripts` (final summary line)
- **Detail**: Plan § Desired End State: "the header carries `exhausted=<N>` and the summary line `exhausted=<new this batch>`". The summary line printed `store.countExhausted()` (the database total), so it repeated the header plus new ones (phase-4 live check: header `exhausted=9`, summary `exhausted=9` with no video exhausted in that batch). `run-summarise.ts` counts new-this-batch, so the two commands disagreed on the same field name. The phase-1 test (`exhausted=1$` with header 0) could not tell the two apart.
- **Fix**: count videos that print the `exhausted attempts=` line and print that count; pin it with `out.at(-1)` matching ` exhausted=0$` in "an exhausted video is not attempted by the batch, and the header counts it" (red first: `received "... degraded=0 exhausted=1"`).
- **Decision**: FIXED in `5b98abc`

### F2 — a throw that brings a video to the limit prints no `exhausted` line

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/core/run-transcripts.ts` `runTranscripts` batch `catch`
- **Detail**: the catch stores an `error` attempt (`store.recordAttempt`) but does not read the row back, so a video whose 3rd attempt is a throw becomes exhausted silently (it is still counted by the next header and listed in the digest). Rare path (store throws, e.g. `SQLITE_BUSY`).
- **Fix**: recorded as follow-up 6 (Trigger: next edit of the `runTranscripts` catch).
- **Decision**: DEFERRED (follow-up 6)

### F3 — one constant, several copies of the limit predicate

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: `src/core/db/transcripts.ts` (`waiting`, `exhausted`), `src/core/db/summaries.ts` (`waiting`, `exhausted`), `src/core/db/digests.ts` (`eligible` twice, `weekEntries`)
- **Detail**: `ATTEMPT_LIMIT` has one definition (`src/core/db/attempts.ts`) and no literal `3` sits in a predicate (`FAILURE_STREAK_LIMIT = 3` in both runners is the separate streak rule). The comparison itself (`< limit` to wait, `>= limit` to be exhausted) is repeated in 7 SQL/JS sites, as the plan's "same predicates" rule chose. Each boundary is pinned by a test (breaks 2 here, phase breaks 1a, 2e, 4a), so drift between copies goes red.
- **Fix**: none now; a shared SQL fragment would cost readability for 7 one-line comparisons.
- **Decision**: ACCEPTED

### F4 — an exhausted summary failure later summarised by id re-renders without its suffix

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/core/db/digests.ts` `createDigestStore` `weekEntries` (`summaryFailed`); `src/core/digest/render.ts` `renderDigest`
- **Detail**: membership keeps the item in `no_transcript`; if the owner then runs `summarise <id>` (manual override), `save` clears the failure row, so a rebuild of that week renders it as a plain „Bez transkryptu” line although it has a transcript and a summary. Needs a manual override after the claim; no data is lost.
- **Fix**: recorded as follow-up 7 (Trigger: S-06, which touches `render.ts`, or a report of the mislabel).
- **Decision**: DEFERRED (follow-up 7)

### F5 — reviewer-step tooling note

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `scripts/ci-local.sh --log`
- **Detail**: the gate log keeps ANSI colour codes; the `[reviewer] (CI at ship)` row's regex matches through them, but a literal `grep "Test Files  38 passed"` would not.
- **Fix**: none; the ship step uses the row's regex.
- **Decision**: ACCEPTED

## `[reviewer]` rows

- 1.5 ticked: `ATTEMPT_LIMIT` only (see F3); exit codes unchanged (`return 0/1/2` lines untouched in both runners); single-id override pinned (`attempts grow to 4`); test databases are under temporary dirs (`rg ai-digest.db src/core/*.test.ts` hits only `join(<tmp>, "data", "ai-digest.db")`).
- 2.5 ticked: `0005_summary_failures.sql` is one `CREATE TABLE`, no `BEGIN`/`COMMIT`, 0001-0005 without a gap, alters no table; `db.test.ts` proof sets `foreign_keys = ON` before populating and before `migrate`; confirmed again on real data above.
- 3.5 ticked: `limit`/`auth` short-circuit before `recordFailure` (break 1); `recordFailure` passes `sanitizeDetail(reason, 500)` (`scrubUserinfo`, one line, ≤ 500 chars); no API-key line in the diff.
- 4.9 ticked: phase-4 seeded live check quoted in the phase-4 handoff, plus this step's unseeded run and the unchanged mtime.
- 4.10 left open for the ship step (job `gate`, line `Test Files .*passed`, seen in the `9de4319…` gate log).
- `[human]` 4.11 (limit 3), 4.12 (6.14: keep the 429 stop, never counted, vs the PRD guardrail), 4.13 (suffix „— nie udało się streścić”) exist and stay open for the maintainer; the reader-facing suffix is Polish.

MERGE: CLEAR — all suites green on re-run (38 files / 749 tests), the one warning fixed in 5b98abc, migration 0005 applied cleanly to a copy of real data, no hook bypass.
