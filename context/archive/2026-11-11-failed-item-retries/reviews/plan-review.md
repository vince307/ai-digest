<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Failed-item retries with an attempt limit (S-08)

- **Plan**: context/changes/failed-item-retries/plan.md
- **Mode**: Deep (claims checked inline against the code; no subagent — the files are small and every risky claim was read directly)
- **Date**: 2026-11-11
- **Verdict**: SOUND (after triage)
- **Findings**: 0 critical, 4 warnings, 3 observations

Autonomous run `2026-11-11-s05-s08-s06`; no human in the loop, so triage was decided in place (contract rule 1):
CRITICAL → fix, WARNING → fix if obvious, OBSERVATION → record. No `context/foundation/lessons.md` exists, so no lesson applied.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, F4 — fixed) |
| Plan Completeness | WARNING (F1, F3 — fixed) |

## Grounding

Paths 9/9 ✓ (`src/core/db/transcripts.ts`, `summaries.ts`, `digests.ts`, `open.ts`, `src/core/run-transcripts.ts`,
`run-summarise.ts`, `src/core/digest/render.ts`, `src/core/summarise/agent.ts`, all seven named test files; `attempts.ts`
and `0005_summary_failures.sql` correctly absent). Symbols 10/10 ✓ (`createTranscriptStore` `waiting` orders by
`published_at, id` with no attempts predicate; `BLOCKED_STREAK_LIMIT` counts `blocked` only; batch `catch` writes no
row; `summariseOne` saves only on `ok`; `failed`/`streak` bumped before the `auth`/`limit` checks; `save` is
`INSERT OR REPLACE`; `eligible` holds `blocked`/`error`/`no_summary`; render's „⚠️ Bez transkryptu” line is
`- ${link(e)}`; `migrate` one transaction per file; db.test "applies 0004 to a populated v3 database"). brief↔plan ✓.
Nothing of S-08 is implemented (`rg ATTEMPT_LIMIT|countExhausted|summary_failures|summaryFailed|recordFailure` empty),
so `Driver: tdd` is right for all four phases. Progress↔phase one-to-one (5/5/5/13), one `## Progress`, every phase has
`Full e2e in phase gate: no`.

Blast radius: header/stop lines are asserted only in `run-transcripts.test.ts` / `run-summarise.test.ts` (updated by the
plan); `scripts/image-smoke.sh` greps only „No videos waiting for a summary” (unchanged); nothing in `deploy/` parses
these lines. Floor count re-checked on a scratchpad copy of `data/ai-digest.db` (read-only use): `user_version` 3,
4 transcript rows, all `ok`, 0 at `attempts ≥ 3` — the first post-S-08 digest has no flood locally.

## Follow-ups whose Trigger names S-08 (checked)

| Item | Plan |
|---|---|
| observability-fixes #5 SU-3 storage + SU-4 | Phases 2–3 (table, record, exclude exhausted, attempts-first order) ✓ |
| observability-fixes #23 TR-4/TR-6 | Phase 1 (limit) ✓; TR-6 covered by the S-05 digest listing |
| observability-fixes `[human]` 6.14 | Phase 3 ordering + `[human]` 4.12 ✓ |
| markdown-weekly-digest #3 | Phase 4 `eligible` ✓ |
| markdown-weekly-digest #4 | analysed (0 rows at the limit); closed for its S-08 half only after F3 |
| markdown-weekly-digest #6 (fires on a `summaries.ts` edit) | was silent → carried with reasons after F3 |
| video-transcripts #1, #10 streak half | Phase 1 ✓ (per-run cap deferred to S-07, justified) |
| video-verdict-summary #4; #8 `save` half | Phases 2–3 ✓ |
| first-video-fetch-review #2 (FR-013) | deferred, justified (pending ≠ failed); now recorded as carried (F3) |

## Product decisions against the PRD

- **Limit 3** (Open Question 4): sensible; one constant; `[human]` 4.11. Upheld.
- **429 stops the batch, never counted** (6.14 vs „Błąd pojedynczej pozycji nie zatrzymuje runu; digest i tak
  wychodzi”): a quota limit is not one item's error and `build-digest` is a separate command, so the digest still goes
  out. Upheld; `[human]` 4.12.
- **Summary failures under „Bez transkryptu” with „— nie udało się streścić”**: avoids a `digest_items` rebuild, keeps
  FR-013's single section, and the suffix prevents a mislabel. Upheld; `[human]` 4.13.
- **429 raised as an exception counted as an item failure** (asked by the step prompt): acceptable, see O1.

## Findings

### F1 — CI-at-ship row cites a short sha the script rejects

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 Manual Verification, row 4.10
- **Detail**: The row said the line was seen in `scripts/ci-local.sh --log 9de4319 gate`. Run as written, the script
  prints its usage text and exits 0 (it needs a 40-hex sha), so a reviewer would see "no line". With the full sha
  `9de431985b68f6e330552607dbc052288fd4fe3d` the log does contain `Test Files  38 passed (38)` (observed here).
- **Fix**: Cite the full sha and require `<40-hex PR head sha>`.
- **Decision**: FIXED (plan.md Phase 4 manual row)

### F2 — Batch catch could count one attempt twice

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Tests contract (throw path)
- **Detail**: `runTranscripts` `attempt` = `runChain` → `store.recordAttempt` → `store.get`. If the throw comes after
  `recordAttempt` succeeded (from `store.get`), the new "record an `error` row in the catch" would add a second attempt
  and overwrite a `blocked` row with `error` (the upsert only spares `ok` rows).
- **Fix**: Record in the catch only when a flag set right after `recordAttempt` is still false; test pins attempts +1.
- **Decision**: FIXED (plan.md Phase 1 contract)

### F3 — Follow-up bookkeeping silent on triggered and deferred items

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 §4 Follow-ups bookkeeping
- **Detail**: markdown-weekly-digest #6 has `Trigger: next edit of … summaries.ts`, which Phase 2 fires; the plan's
  NOT-doing list explains #24/#8 but the bookkeeping never records the carry, so the next grep would find it still
  "triggered". markdown #4 was to be closed whole although its second trigger ("first real digest read") is not
  S-08's. first-video-fetch-review #2's deferral lived only in change.md/plan.
- **Fix**: Close #4's S-08 half only; list markdown #6 and first-video-fetch-review #2 as carried with reasons in the
  new `follow-ups/review-fixes.md`.
- **Decision**: FIXED (plan.md Phase 4 §4)

### F4 — Migration proof turned foreign keys on only after migrating

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 — migrations contract
- **Detail**: The plan copied the 0004 proof's order (bare connection, FK on after `migrate`). Production
  (`openDatabase`) sets `foreign_keys = ON` before `migrate`; the step requires the proof on a populated v4 database
  with FK on.
- **Fix**: `old.pragma("foreign_keys = ON")` right after opening, before populating and before the real `migrate`;
  keep the constraint cases and `PRAGMA foreign_key_check`.
- **Decision**: FIXED (plan.md Phase 2 contract)

### O1 — 429 or outage raised as an exception spends attempts

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Known risks; `src/core/summarise/agent.ts` `attempt` `catch`
- **Detail**: `attempt`'s `catch` returns `kind: "retry"` (`query failed: …`), so a thrown 429 — or any environment-wide
  throw such as network loss — counts. Bounded: the streak stops after 3 items per run, attempts-first ordering spreads
  it; but with ≤ 3 waiting items, 3 outage runs exhaust them. A cheap fix (regex on the exception text in `agent.ts`)
  would guess at an unobserved message shape and widen the slice into a file the plan deliberately leaves alone; an
  expired token is already `auth` (never counted). Kept as a known risk + follow-up (plan Known risks extended).
- **Decision**: ACCEPTED

### O2 — `summaryFailed` is a live join

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 4 `DigestEntry.summaryFailed`
- **Detail**: A manual `summarise <id>` success after exhaustion deletes the failure row, so a rebuild of the week that
  claimed it drops the suffix. Rare and harmless (only the current week is rebuilt); recorded in Known risks.
- **Decision**: ACCEPTED

### O3 — Phase sizing

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 4
- **Detail**: Phase 4 carries code + docs + bookkeeping + live check + sweep; it stays within one agent because the
  code part is two predicates and one render line. The plan already names the cut (digest code first) if the agent
  nears its context limit. Each phase is green alone (Phase 2 changes `waiting` but nothing records failures until
  Phase 3).
- **Decision**: ACCEPTED

## Triage summary

Fixed: F1, F2, F3, F4 (4) · Accepted: O1, O2, O3 (3). Verdict after fixes: SOUND. Final drivers: Phase 1 `tdd`,
Phase 2 `tdd`, Phase 3 `tdd`, Phase 4 `tdd`.

VERDICT: PROCEED — no critical findings; four warnings fixed in plan.md, product decisions upheld with `[human]` rows 4.11–4.13, all phases correctly `tdd`.
