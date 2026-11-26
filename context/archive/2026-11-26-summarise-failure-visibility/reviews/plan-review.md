<!-- PLAN-REVIEW-REPORT -->
# Plan Review: summarise-failure-visibility Implementation Plan

- **Plan**: context/changes/summarise-failure-visibility/plan.md
- **Mode**: Deep (code checked inline by the reviewer; no sub-agent)
- **Date**: 2026-11-26
- **Verdict**: SOUND (after the fixes below were applied to plan.md)
- **Findings**: 0 critical, 2 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F2, fixed) |
| Blind Spots | WARNING (F1 fixed; F3, F4 recorded) |
| Plan Completeness | PASS |

## Grounding

Grounding: 8/8 paths ✓ (`agent.test.ts`, `run-summarise.test.ts`, `render.test.ts`, `run-build-digest.test.ts`,
`ai-digest-run.test.ts`, `run-notify-failure.test.ts`, `pending-failures.ts`, `engine-line-fixtures.ts`; plus
`db/summaries.ts`, `db/digests.ts`, `status/items.ts`, `status/dashboard.ts`), symbols ✓ (`AUTH_ERRORS`,
`ITEM_TERMINAL_REASONS`, `ENVIRONMENT_SUBTYPES`, `oneLine`, `tailSuffix`, `summariseOne`, `databaseFailure`, `settle`,
`summaryLine`, `createPendingFailures`, `validateSummary`, `classifyVideo`/`classifyPost`, `weekEntries`, `verdictOf`,
`daily_alerts`, `friday_alerts`, `only_advisory_reasons`, `settings_alerts`, `ADVISORY_REASONS`/`ADVISORY_SENTENCE`/
`FRIDAY_SENTENCE`, `sanitizeDetail`, `describeError`, `ATTEMPT_LIMIT`, `STUCK_AFTER_MS`, record-run `TOKEN`),
brief↔plan ✓. Progress↔Phase: 5/5 phases, rows 1:1 with criteria (4/1, 5/1, 5/1, 3/1, 5/9), no checkboxes inside
phase blocks, every phase has `Driver:` and `Full e2e in phase gate:`.

## Specific checks (step prompt)

1. **Rule R interplay.** Code: `run-summarise.ts` `summariseOne` calls `store.recordFailure` for item class before the
   batch loop sees `streak` (OB-325 confirmed); `aged` is computed only for `environment`; `pending` holds environment
   entries only; `databaseFailure` adds to `pending`. The plan's second `createPendingFailures` instance (item:
   `end(true)`, environment: `end(hadPass)`, both `pass()`/`drop()`) composes cleanly; `counted=age` before the hold for
   both classes is coherent (stopped batch still counts aged items). Transcripts' rule R is untouched by construction
   (helper not edited; Phase 2 criterion 2.4 and Phase 5 sweep diff `pending-failures.ts`/`run-transcripts.ts`). OK.
2. **Parsers in step with producers.** Wrapper readers of the summarise output: `settings_alerts` (header only, the
   summary line carries no ` settings=`), `^stopped: ` (prefix kept with ` error=`), `(record|count)=failed` (spelling
   kept). New EREs, `only_advisory_reasons`, `ADVISORY_REASONS`, sentences and fixture union all land in Phase 5 with
   the existing seam tests (`ai-digest-run.test.ts` advisory-set and ERE-verbatim rows). Tokens `verdict-skew`,
   `summarise-exhausted`, `digest-skipped` fit `^(?!sk-)[a-z0-9-]{1,40}$` and `DAILY_ALERT_LINE_RE`/
   `FRIDAY_REASONS_LINE_RE`. Gap: no row proved the *engine* lines match the new EREs → F2 (fixed). `ad-ops-root`
   reads no engine line; `scripts/image-smoke.sh` greps only „No videos waiting for a summary”, which stays.
3. **168 h window and threshold.** `summaries.created_at` is always `toISOString()` (migration 0003 `TEXT NOT NULL`,
   `save` binds `createdAt` from `deps.now()`), so `created_at >= sinceIso` is a sound string comparison; `items.kind`
   filters posts out. Volume 11–14 per 7 nights vs `VERDICT_SKEW_MIN=8`: reached every week with margin. False-positive
   base rate and nightly repetition → F3 (Known risks; owner row 5.9).
4. **Reclaim cannot loop.** `validateSummary` (`db/digests.ts`) and the agent both use the same `summarySchema`
   (`summarise/schema.ts`), so a paid success is always valid on read; it is saved, `clearFailure`s and leaves the
   waiting set. A failed reclaim spends attempts through the normal paths and exhausts at `ATTEMPT_LIMIT` → claimed as
   `summary_failed`. Only unclaimed rows are reclaimed (`NOT EXISTS digest_items`). No nightly spend on a permanently
   invalid item beyond 3 counted failures (environment ones bounded by `STUCK_AFTER_MS`, see F4). OK.
5. **13 SDK words.** `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` (package 0.3.322) `SDKAssistantMessageError`
   = `authentication_failed | oauth_org_not_allowed | account_on_hold | verification_required | billing_error |
   rate_limit | overloaded | invalid_request | model_not_found | server_error | unknown | max_output_tokens |
   cloud_credential_error` — exactly the plan's 13. OK.

Phase drivers / e2e lines: all five `tdd` are right — each has an absent behaviour and an existing harness that can fail
first (fake `query`; temp DB; render/build tests; the wrapper stub harness with `STUB_OUT_<step>` for Phase 5, whose docs
and sweep are ride-along to test-led wrapper/notify work). `Full e2e in phase gate: no` is right everywhere: Phase 3
changes the `ItemClass` the portal readers derive for one rare state (invalid + exhausted) without touching a component,
route or copy, and no E2E seed has an invalid summary (`grep tests/e2e`), so a phase-gate E2E run would exercise nothing
new; the status unit rows cover it and impl-review/CI run the full suite.

Follow-ups whose Trigger names this area (change.md table): verdict-skim #1 → Phase 4; verdict-skim #4 / filters-prompts
#5 `get` part → Phase 3; DG-2 → Phase 3; filters-prompts #1/#3 → Phase 1; EF-4/OB-326, digest language, draft-7
`cliJsonSchema`, SDK `env`, OB-9, by-id `weekEntries` suffix → carried with stated reasons (need SDK evidence, a live call,
a migration, or a different defect) — deferrals convincing. EF-3, failed-item-retries #5, engine-store-faults escalate
not fired. Product decisions vs PRD: FR-013 attempt limit kept; Non-Goal „Brak alertów w czasie rzeczywistym” untouched
(one more reason on the existing daily mail); every owner-facing choice has a `[human]` row (2.6, 5.9–5.12).

## Findings

### F1 — Classifier precedence between word, subtype and terminal unresolved

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1 — The word → class map
- **Detail**: Today `attempt` decides environment for a non-success subtype by `ENVIRONMENT_SUBTYPES` alone and treats
  every other subtype as item; the word only matters for auth/limit. The plan adds word classes and „item only on
  positive evidence” but never said which wins when a word and a subtype disagree (`error_max_turns` + `server_error`,
  `error_during_execution` + `max_output_tokens`), nor what an unknown future subtype becomes. `assistantError` is the
  last non-null word of the attempt and is never cleared, so a transient word can co-exist with an item terminal.
- **Fix**: Wrote an explicit first-match precedence into Phase 1 (API key → auth word/401/403 → limit → positive item
  evidence → environment, unknown subtype = environment) and three precedence rows into the criteria and Progress 1.1.
  - Strength: no guessing by the implementer; consistent with the plan's own „item only on positive evidence”.
  - Tradeoff: an unknown subtype is now held rather than spent (deliberate, stated).
  - Confidence: HIGH — read from `agent.ts` `attempt`.
  - Blind spot: the real word/subtype combinations the CLI emits are unproven (report § 8).
- **Decision**: FIXED (in plan.md)

### F2 — Engine↔fixture seam missing for the new EREs

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 5 — Seam rows
- **Detail**: Phase 5 asserted that the script contains each new fixture ERE verbatim, but nothing asserted that the
  lines Phases 2 and 4 actually print match those EREs. The existing pattern (`run-summarise.test.ts` matching
  `SUMMARISE_SETTINGS_WORD_ERE` from `deploy/engine-line-fixtures.ts`) closes both ends; without it a word-order slip in
  `summaryLine` would pass every test and never alarm.
- **Fix**: Added engine-side seam rows to Phase 5 (real `runSummarise` summary line matches the window ERE and the
  summary-exhausted ERE while the header does not; real `runBuildDigest` skipped line matches the build ERE) and to
  Progress 5.2.
- **Decision**: FIXED (in plan.md)

### F3 — `verdict-skew` base rate and nightly repetition

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Verdict-skew window
- **Detail**: With skip share 0.8, an all-`skip` window of 11–14 summaries has ≈ 4–9 % probability; a skewed 168 h
  window usually stays skewed several nights, so one episode can be several advisory mails in a row.
- **Fix**: Recorded under `## Known risks` with the reversal condition (edge-trigger stamp or higher minimum); the
  owner decides in row 5.9.
- **Decision**: ACCEPTED (Known risks)

### F4 — A reclaimed invalid row is „aged” at once

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 / Phase 2 `counted=age`
- **Detail**: `waiting` gives `waitingSince` = transcript `last_attempt_at` / post `fetched_at`, usually older than
  `STUCK_AFTER_MS` for an invalid stored row, so environment failures while reclaiming it are counted at once.
- **Fix**: Recorded under `## Known risks` (rare; accepted).
- **Decision**: ACCEPTED (Known risks)

### F5 — Exhausted invalid post on the dashboard relies on the validated `get`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 3 — Portal readers
- **Detail**: After Phase 3 an invalid + exhausted post becomes `ready` (section `post`), so `status/verdict.ts`
  `readyEntryVerdict` calls `summaries.get(id)?.summary`; only the validated `get` keeps it at `none` instead of the
  invalid row's parsed verdict. Both land in Phase 3, but no row proved it.
- **Fix**: Added to the Phase 3 portal-readers criterion and Progress 3.4.
- **Decision**: FIXED (in plan.md)

### F6 — Phase 3 e2e line and Phase 5 driver confirmed

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phases 3 and 5
- **Detail**: Judged as asked: Phase 3 `Full e2e in phase gate: no` is right (data-only class change for a state no
  E2E seed holds; no component, route or copy); Phase 5 `Driver: tdd` is right (wrapper reasons and sentences are led
  by the stub harness and seam tests; docs/follow-ups/sweep ride along). Five phases kept; none too thin to merge
  without mixing subsystems, none too large for one agent.
- **Fix**: none.
- **Decision**: DISMISSED (no change)

VERDICT: PROCEED — the approach is sound against the code; two warnings fixed in plan.md (classifier precedence, engine-side ERE seam), two risks recorded, drivers and e2e lines confirmed.
