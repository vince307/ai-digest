<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: plan-usage-meter Implementation Plan

- **Plan**: context/changes/plan-usage-meter/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-28
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning (fixed), 4 observations

Reviewed by the `/10x-impl-review` step of run `2026-11-28-m3` against `main` `1eecf49`, branch head `7e6cc6d` before the fix
commit `a0541e8`. The drift and pattern pass was done inline by this step over the whole diff (56 files, about 1 100 lines of
production and test code), not by two subagents: the diff fits one reading, and the contract asks this step to observe every
suite itself.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Suites (observed in this step, sandbox disabled, ports 3100–3103 free before and after)

Baseline (contract): main `1eecf49`, lint OK, typecheck OK, unit 207 files, build OK, smoke OK, e2e 113 passed.

| gate | result | delta |
|---|---|---|
| `pnpm lint && pnpm format:check` | OK | = |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK | = |
| `node_modules/.bin/vitest run --passWithNoTests` | 211 files, 4029 tests passed | 207 + 4 files (`db/plan`, `status/plan`, `usage/plan`, `usage/plan-record`; 211 − 207 = 4 = the four new test files) |
| `pnpm build` | OK | = |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` | = |
| `pnpm exec playwright test` | 115 passed | 113 + 2 (PU-E1, PU-E2) |
| shellcheck (AGENTS.md command, Docker) incl. `deploy/ops/ad-ops-root` | rc 0 | = |
| after the fix commit: lint, tsc, `plan-reading.spec.ts` (rebuilds), smoke 3100 | OK, 4 passed, `portal-local: ok` | comment-only fix |

## Deliberate breaks re-executed

1. `tdd` (phase 1): `planReadingsOf` with the `unifiedWindows` branch disabled (`if (false && isObject(unified))`) →
   `src/core/usage/plan.test.ts` 3 red („reads both windows of the recorded live event”, „falls back to the top-level fields
   only when unifiedWindows is absent”, „keeps a zero utilization as a real 0…”); restored by `git checkout`. Meta-check: the
   break removes the production branch the fixture depends on, so the rows prove the parser, not the fixture.
2. `e2e` (phase 5, the handoff's break): `onPlan: plan.onPlan` removed from the agent call in `src/core/chat/turn.ts` → PU-E2
   red (`data-plan-freshness` expected `fresh`, received `unknown`), PU-E1 green; restored; the spec then passed again on a
   rebuilt app. The spec does not survive the break: no CRITICAL.

## Migration and rollback proof (temporary files only, `data/` never written)

- Branch code, temp root: reader before any write `none`, no file created; first `recordPlanReadings` → 2 rows and the file;
  close + re-open + write → 2 rows, `user_version` 1; `0001_plan.sql` re-applied by hand → no error (IF NOT EXISTS); reader
  `ok fresh 0.23 0.31`; `user_version` set to 2 → reader `unavailable`, writer refuses („database version 2 is newer than the
  code (1 migrations)”).
- Previous image's code (`git archive 1eecf49`, scratchpad): `git grep` finds no `plan` store or `data/` directory scan; on one
  root, main's `checkReadiness`, `readEngineStatus`, `readUsageStatus` and `readRunStatus` give byte-identical JSON with and
  without `data/plan.db` (`cmp` IDENTICAL); main's `backup` with `plan.db` present: exit 0, snapshot `data/` holds only
  `ai-digest.db`, `meta` unchanged in shape (`usage_db=absent …`).

## Live call (profile § 8)

One `summarise 1v7ldJiyH-Y` on the temporary absolute root `…/scratchpad/roots/live` with a copied `ai-digest.db`, local
subscription login, `ANTHROPIC_API_KEY` unset. Stored readings (`plan.db` `readings`):
`2026-11-28T20:33:58.995Z|summarise|five_hour|0.37|2026-11-28T20:50:00.000Z|allowed|unified`,
`…|seven_day|0.33|2026-12-01T14:00:00.000Z|allowed|unified`, and a second event 5 s later (`five_hour` 0.38). `pnpm run usage`
on that root: `usage: plan window=five_hour state=fresh utilization=38 resets_at=2026-11-28T20:50:00.000Z age_min=0
source=summarise`, `usage: plan window=seven_day state=fresh utilization=33 …`, `usage: week=2026-W48 … known=0`. The live SDK
does carry `unifiedWindows` under the local login (the server's setup token stays `[human]` row 5.5). With an id the command
prints no closing `summarise:` line, so ` plan=` itself was proved by the unit rows only.

## Journal words

` plan=<n|record_failed>` closes the `summarise:` line after ` usage=`; `SUMMARISE_VERDICT_WINDOW_ERE` (ends `( |$)`) and
`SUMMARISE_EXHAUSTED_ERE` are position-free and have real-line rows in `run-summarise.test.ts`; `deploy/engine-line-fixtures.ts`
comment names the word as unparsed; `git diff main -- deploy/systemd/ai-digest-run.sh` empty. `usage: plan …` is a CLI line no
parser reads. `portal: plan_db=error | <Name CODE>` is in the `cmd_runs` alternation of `deploy/ops/ad-ops-root` with an
`ad-ops.test.ts` row; shellcheck green. No new write endpoint, no new route, no readiness line.

## Reviewer rows

- 4.8 seam sweep: performed and ticked. `planReadingsOf` and `classifyPlanReading` defined once (`src/core/usage/plan.ts`),
  `plan.db` named in source only by `src/core/db/plan.ts` `planDbPath` and the E2E seed; no stale comment in `usage-card.tsx`
  (DESIGN-GAP 18 text still true), `extract.ts`, `record.ts`, `e2e-query.ts`; AGENTS.md summarise/usage entries and the
  `ad-ops runs` word list match the code; `follow-ups/review-fixes.md` exists. Two stale texts found and fixed (F1).
- 1.6 `[reviewer] (CI at ship)`: stays open; names the ci-local job `image` and the regex `^PASS: plan track in the image$`
  (the line `scripts/image-smoke.sh` prints, read on the branch).
- 3.8 `[reviewer] (CI at ship)`: stays open; names the ci-local job `ops-check` and the regex `^ALL PASSED$`.
- 5.4 `[reviewer] (CI at ship)`: stays open; names the ci-local job `e2e` and `^\s+[0-9]+ passed`; the row's quoted `112
  passed` is the older reference log, the expectation is baseline + 2 = 115 (observed here).

## Findings

### F1 — Stale texts left by the phase-by-phase build

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `next.config.ts` (comment above `outputFileTracingIncludes`), `AGENTS.md` (the „Plan reading” bullet)
- **Detail**: the comment said „name the six tracks and the chat prompt” while the list now names eight tracks and four
  prompts; the AGENTS.md bullet still opened „phase 1 of S-01” after all five phases had extended it.
- **Fix**: „name every track and the prompts”; „S-01 of M-3”.
- **Decision**: FIXED in `a0541e8`

### F2 — A live call emits more than one rate-limit event

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `plan.md` Key Discoveries („the first response of each call emits one event”); `src/core/run-summarise.ts` `planFor`
- **Detail**: the live call stored two events 5 s apart (5 h 0.37 then 0.38), so one call writes 4 rows and the nightly
  ` plan=` counts rows, not calls. The code is right (latest by `observed_at` wins; AGENTS.md says „rows written”); only the
  plan's assumption is off. The `[human]` row 5.5 („` plan=` above 0”) is unaffected.
- **Fix**: none in code; recorded in `follow-ups/review-fixes.md` #10 for S-03 (a guest gate must not read ` plan=` as a call count).
- **Decision**: RECORDED

### F3 — The seconds/milliseconds rule exists twice

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `src/core/usage/plan.ts` `toDate`; `src/core/chat/agent.ts` `parseResetsAt`
- **Detail**: both apply `< 1e12` = seconds. The plan asked for „the same rule”, and `parseResetsAt` adds a fallback to now + 5 h
  that the parser must not have (no guessed value), so sharing would need a split helper. Tiny, cross-referenced in a comment.
- **Fix**: none now.
- **Decision**: RECORDED

### F4 — `pnpm run usage` prints no plan lines when `usage.db` is busy or unreadable

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `src/core/run-usage.ts` `runUsage` (`usage: <state>` on stderr, exit 2)
- **Detail**: the plan named the plan lines „after the source lines and after `usage: none`”; a usage-store fault keeps its
  pre-existing early exit 2, so the plan view is missing exactly then. As planned; the card shows the tiles in that branch.
- **Fix**: none now.
- **Decision**: RECORDED

### F5 — PU-E1's „never 0 %” assertion leans on whitespace normalisation

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `tests/e2e/plan-reading.spec.ts` PU-E1 (`not.toContainText("0 %")`)
- **Detail**: `formatPercent` uses a no-break space; the assertion holds only because Playwright normalises whitespace in a
  string match. The same test's `data-plan-freshness="unknown"` and „brak odczytu” rows carry the proof, so nothing is lost.
- **Fix**: none now.
- **Decision**: RECORDED

MERGE: CLEAR — every suite green on the branch (unit 207 + 4 files, e2e 113 + 2), both breaks re-executed red, migration and rollback proved on temporary files, one live call stored both windows; one warning fixed, no critical.
