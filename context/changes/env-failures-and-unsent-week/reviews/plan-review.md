<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Environment failures never spend attempts; send catches up unsent older weeks

- **Plan**: context/changes/env-failures-and-unsent-week/plan.md
- **Mode**: Deep (codebase checks run inline by the reviewer, no sub-agent; see Autonomous decisions)
- **Date**: 2026-11-11
- **Verdict**: SOUND after triage (REVISE before: 1 critical, fixed in plan)
- **Findings**: 1 critical, 2 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | FAIL → PASS after F1 fix |

## Grounding

Grounding: 12/12 paths ✓ (`pending-failures.ts` new, as planned), symbols ✓ (`recordAttempt` with no count option,
`attempts = transcripts.attempts + 1`, 0002 `CHECK (attempts >= 0)`, 0005 `CHECK (attempts >= 1)`, agent `attempt`
`retry` branches, `api_error_status`, SDK `TerminalReason` has `prompt_too_long` and
`structured_output_retry_exhausted`, `unsentOlder`, `refuse`, `beginSend`, one `verify()` before each send),
brief↔plan ✓ (brief updated with the plan). CI row: `scripts/ci-local.sh --log 444cb8b2848d3410c6117ffee6ee438b9f8e4341 gate`
prints `Test Files  41 passed (41)` (ANSI) — observed in this step. Drivers: Phases 1–3 `tdd` correct (no count
switch, no failure class, `unsentOlder` returns labels only — failing tests can lead each).

## Checks asked by the step prompt

- **Rule R.** A real full outage never counts: all videos blocked → 3-in-a-row `stopped:` drops pending; fewer than
  3 waiting and none passing → natural end without a pass drops them; Claude 529 on every call → same via the
  summarise streak (env class, `ok` only settles). A single video's own failure still counts: it is settled by any
  other video passing (transcripts: any non-failing status; summarise: `ok`), and item-class summarise failures
  count at once. Gap: a *partial* outage counts (F2).
- **[human] 3.14 (now 4.8)** vs #9 „partia staje jak przy 429”: the deferral is justified — 529 as `limit` would
  end a batch on one video after its two in-call tries; with rule R the streak stop spends nothing, so the
  owner's "never spends attempts" holds either way; only the cost of up to 2 extra calls differs. Kept as `[human]`.
- **Single id = batch of one**: consistent with the owner's "never consumes"; an explicit id already overrides the
  limit, so not counting costs nothing. Not overturned; now named in `[human]` 4.9 (b).
- **SE-1 order**: matches the contract (certain older weeks oldest first before the current week; uncertain never
  auto-sent, exit 1 line on stdout — the existing `refuse` text, which S-07 can carry). Non-blocking uncertain,
  stop on first certain-send failure, compose skip exit 2 and worst-code-wins are plan readings beyond the contract;
  sound, now named in `[human]` 4.9 (c).
- **Follow-ups**: failed-item-retries #9 (Phases 1–2), digest-email-delivery #5 (Phase 3) included; #1 (Phase 2,
  thrown `query` = environment) and #6 (Phase 1, batch `catch` settles through the same path) included;
  observability-fixes #24 and markdown-weekly-digest #6 carried with reasons and `Trigger:` lines.

## Findings

### F1 — Phase 3 mixed a tdd send change with untestable bookkeeping; 14 rows

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3
- **Detail**: Phase 3 carried `Driver: tdd` while half its work (follow-up files in two archived changes, a new
  follow-ups file, the cross-phase seam sweep, validate-rule-files, scope check) cannot be led by a failing test,
  so the driver line was wrong for that half (contract rule 6: `tdd` only where a failing test can lead). With the
  `run-send` per-week extraction, 8+ new send cases and 4 deliberate breaks, it was also the largest phase for one
  fresh agent.
- **Fix**: Split: Phase 3 = send catch-up + `AGENTS.md` send entry (`Driver: tdd`, rows 3.1–3.7); new Phase 4 =
  follow-ups bookkeeping + seam sweep + validate + scope + ship/human rows (`Driver: impl`, rows 4.1–4.9).
  `[human]` 3.13/3.14 renumbered 4.7/4.8 in plan, brief and the follow-up (5) trigger text.
- **Decision**: FIXED

### F2 — Rule R still spends attempts in a partial (intermittent) outage

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details (rule R); Phase 2 summarise class
- **Detail**: The owner decision says an environment failure (IP block, 529/5xx) *never* consumes an attempt; #9
  adds "a video failing alone while others pass still counts". Rule R reads the second sentence literally: a
  `blocked` or explicit 529 counts whenever any other video in the batch passes. An intermittent block (common
  with YouTube 429s) or intermittent Claude overload therefore spends attempts on the videos it hits, and three such
  days exhaust a good video. For transcripts the plan has no reliable class (`error` free text), so rule R is the
  only migration-free tool; for summarise an explicit 529/5xx/`overloaded` is unambiguous.
- **Fix A ⭐ Recommended**: Keep rule R (owner text supports it) and name the reading plus the alternative in a
  `[human]` row and Known risks.
  - Strength: no overturn of a literal owner sentence; one code path for both stages.
  - Tradeoff: an intermittent overload can still exhaust a video over 3 days.
  - Confidence: MED — real frequency of intermittent 529s on one video is unknown.
  - Blind spot: whether the CLI surfaces 529 as `is_error` with a status at all (plan Known risk).
- **Fix B**: Never count an explicit 529/5xx/`overloaded` summarise failure; rule R only for status-less and thrown
  ones.
  - Strength: matches "529/5xx never spends attempts" literally.
  - Tradeoff: a second rule beside rule R; deviates from #9's last sentence for those codes.
  - Confidence: MED.
  - Blind spot: a prompt that reliably triggers a 500 would retry forever.
- **Decision**: FIXED via Fix A (`[human]` row 4.9 (a), Known risk "Partial outage spends attempts")

### F3 — Plan-reading product decisions had no `[human]` row

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Autonomous decisions (single id; SE-1 sequence)
- **Detail**: "Single id = a batch of one" reverses research's "keep counting", and the SE-1 sequence (uncertain does
  not block, first certain failure stops before the current week, compose skip exit 2, worst code wins) goes beyond
  the contract's SE-1 text. Both are sound but were recorded only as autonomous decisions.
- **Fix**: `[human]` row 4.9 (b), (c) with the success-criterion bullet; Known risk for an uncomposable older week
  (exit 2 on every run until fixed by hand).
- **Decision**: FIXED

### F4 — `error_max_budget_usd` classified environment but unreachable

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Critical Implementation Details (summarise class)
- **Detail**: `agent.ts` options set `maxTurns: 5` and no `maxBudgetUsd`, so that subtype never occurs; its class is
  moot. No edit.
- **Decision**: ACCEPTED (recorded)

### F5 — Live check depends on enough accepted videos in the local copy

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, row 1.6
- **Detail**: Local `data/ai-digest.db` is at `user_version` 3 with 4 `transcripts` rows (read-only check); the
  copy will be migrated to 6 by the CLI (copy only), and the row already says "inconclusive" if a video passes.
  Fine as written.
- **Decision**: ACCEPTED (recorded)

### F6 — "Pending = trailing failure streak" is exact only for transcripts

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Key Discoveries
- **Detail**: In summarise an item failure (counted at once) can sit between pending env failures, so pending is the
  env failures since the last `ok`, not the whole trailing streak. The helper contract (`add`/`pass`/`drop`/`end`)
  handles it; the wording is loose, not wrong in behaviour. No edit.
- **Decision**: ACCEPTED (recorded)

## Autonomous decisions

- Codebase verification done inline (greps of the named symbols, SDK types, migrations, the CI log) instead of one
  sub-agent: the risky claims were few and the files known. Would change: claims spanning unfamiliar modules.
- Triage decided in place (no AskUserQuestion): F1 fixed (driver rule), F2 Fix A (not clearly wrong → `[human]`),
  F3 fixed, observations recorded.

VERDICT: PROCEED — approach is sound; Phase 3 split into a tdd send phase and an impl bookkeeping phase, and the plan's product readings (partial-outage counting, single id, SE-1 order) are now named in `[human]` row 4.9.
