<!-- PLAN-REVIEW-REPORT -->
# Plan Review: plan-usage-meter Implementation Plan

- **Plan**: context/changes/plan-usage-meter/plan.md
- **Mode**: Deep (claims checked inline against the code; no sub-agent)
- **Date**: 2026-11-28
- **Verdict**: REVISE → SOUND after the triage below (fixes applied in plan.md)
- **Findings**: 1 critical, 4 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → fixed (F1) |
| Plan Completeness | WARNING → fixed (F2–F5) |

## Grounding

Paths 12/12 ✓ (`src/core/summarise/agent.ts`, `src/core/chat/agent.ts`, `src/core/settings/preview-agent.ts`,
`src/core/chat/e2e-query.ts`, `src/core/run-summarise.ts`, `src/core/run-usage.ts`, `src/core/db/week-cost.ts`,
`src/app/dashboard/usage-card.tsx` + test, `src/app/usage-imports.test.ts`, `tests/e2e/support/engine-seed.ts`,
`deploy/ops/ad-ops-root`, `deploy/engine-line-fixtures.ts`; `src/core/usage/record.test.ts` absent — the plan already
allows a new `plan-record.test.ts`). Symbols ✓: `UsageSource` has the five sources, `Summariser` opts `onUsage`,
`recorderFor`/`usageWords`, `toLimitType`/`parseResetsAt`/`seenType`/`limitWarning`, `SUMMARISE_*_ERE`, the `runs` awk
alternation (`usage_db=` present at `ad-ops-root` `cmd_runs`), `StatTile` `muted`. Brief ↔ plan ✓ (one row updated for F1).

## Specific checks requested by the run

- **Rollback safety of `data/plan.db`** — PASS. The previous image 1eecf49 names no `plan.db` anywhere
  (`grep` over `src deploy scripts tests`); `src/core/run-backup.ts` snapshots an explicit file list (`chat.db`,
  `share.db`, `settings.db`, opt-in `usage.db`), the wrapper and Pi regexes are untouched, no `usage-migrations/0002`.
  A rollback leaves the file unopened; a roll-forward reopens it on the same one-file track.
- **Phase 3 `ad-ops-root` change vs profile § 5 `DEPLOY_CMD`** — PASS. `DEPLOY_CMD` is
  `prod-deploy-local.sh deploy {sha} && prod-reinstall-local.sh {sha}`, standing authorisation 2026-11-25; the plan's
  Migration Notes and handoff name the reinstall. Only the `cmd_runs` alternation gains `plan_db=`; no `status` key, so
  `prod-verify.sh` parsing is unaffected.
- **`onPlan` callback vs research's outcome field** — PASS. Research (§ ~180, phase table) proposed `planReading?` on
  the outcome; the chat adapter returns from ≥6 branches (`stopped`, `auth`, `limit`, result error, complete) and the
  summarise `attempt` is called up to twice per message with its own `record` closure — a callback beside `onUsage`
  (same shape, same fault rule) keeps a reading on every path, including the `rejected` return where the event is the
  last message. Deviation is justified and recorded in `## Autonomous decisions`.
- **Journal words vs parsers** — PASS. ` plan=` is appended after ` usage=` on the closing `summarise:` line;
  `SUMMARISE_VERDICT_WINDOW_ERE` ends `( |$)` after `recent_skip=`, `SUMMARISE_EXHAUSTED_ERE` is prefix-anchored, and no
  wrapper grep anchors on `usage=…$` (`grep usage=` over `ai-digest-run.sh`/`ad-ops-root` finds none).
  `usage: week= … known=` and `usage: plan …` are CLI-only (no parser). `portal: plan_db=` is added to the `runs`
  whitelist with a test row in the same phase. See F4 for the one wrong seam row.
- **Phase gates and drivers** — `Full e2e in phase gate`: P1–P3 `no` (no rendered UI, no route file; see F6),
  P4 `yes` (card), P5 `yes` (e2e) — all right. Drivers: P1–P3 `tdd` (no store, no summarise `rate_limit_event` branch,
  no windows in chat/preview — confirmed in code), P4 `impl`, P5 `e2e` after the seam sweep of P4, E2E=on — all right.
  Five coarse phases, each with its own gate; Phase 3 is the largest but bounded (two adapters, one binder, three
  one-line wirings, the fake, one awk word). Progress ↔ phase mapping intact (34 rows, Progress last).
- **Follow-ups whose trigger names this slice** — `usage-metering` #5 and #6 included; usage-API carried with a
  trigger; `summarise-failure-visibility` #1 and the summarise-agent follow-ups correctly not fired. Older triggers fired
  by file edits were missing (F5, fixed).

## Findings

### F1 — „No reading” browser case cannot hold where the spec is placed

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 5 — Spec
- **Detail**: The plan puts `tests/e2e/plan-usage.spec.ts` in project `chromium` and relies on `describe.serial` for
  PU-E1 („no reading”). But (a) `chromium` also runs `item-chat.spec.ts` (alphabetically earlier, and in any order
  locally with more workers), whose fake turns would write a fresh reading after Phase 3; (b) `playwright.config.ts`
  `chromium.testIgnore` and the `usage` project's `testMatch` use the unanchored `/usage\.spec\.ts/`, which matches
  `plan-usage.spec.ts`, so the file would actually run in project `usage`, after chat, share and settings turns;
  (c) deleting `plan.db` from the spec does not help: `readOnlyHandle` caches one handle per path and keeps reading the
  unlinked file. PU-E1 would fail deterministically.
- **Fix ⭐ Recommended (applied)**: rename the spec `plan-reading.spec.ts`, give it its own project `plan-reading`
  (`dependencies: ["setup"]`), and make `chromium` depend on it and ignore it; PU-E2's turn uses an item/thread no later
  spec counts.
  - Strength: the „unknown” state is real at that point (seed deletes `plan.db*` before any request).
  - Tradeoff: one more project edge in `playwright.config.ts`.
  - Confidence: HIGH — the order of the existing `share → settings → usage → manual` chain is the same mechanism.
  - Blind spot: `anon` also depends on `setup` and may interleave locally; anon chat is refused, so no reading.
- **Decision**: FIXED (Phase 5 contract, criteria, Progress 5.1, brief row)

### F2 — `StatTile` cannot carry the `data-plan-*` attributes

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 — Card
- **Detail**: `StatTile` (`src/components/reading-desk/primitives.tsx`) takes `label, value, detail, muted, variant`
  only; the plan puts `data-plan-window`/`data-plan-freshness` „on each tile”.
- **Fix**: each tile inside a wrapper `<div>` with the attributes; `StatTile` props unchanged.
- **Decision**: FIXED

### F3 — `planDbPath` must use the engine-root resolver

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Store
- **Detail**: „`<root>/data/plan.db`” is ambiguous; the portal reads `AI_DIGEST_ENGINE_ROOT=/srv/engine`
  (`src/core/status/engine-root.ts`), and `usageDbPath` uses `engineRoot(env)`. A path built from `AI_DIGEST_ROOT`
  alone would make the portal write and read a different file in production.
- **Fix**: `join(engineRoot(env), "data", "plan.db")`, as `usageDbPath`.
- **Decision**: FIXED

### F4 — Blast radius and one wrong seam row

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phases 2 and 4
- **Detail**: `src/app/dashboard/dashboard-view.test.ts` builds `DashboardView` props (needs `plan`) and
  `src/core/status/usage.test.ts` compares `week` with `toEqual` (needs `known`) — neither was listed.
  `SUMMARISE_SETTINGS_WORD_ERE` reads the header line, which Phase 2 does not change; a seam row testing it against the
  closing line would be meaningless.
- **Fix**: both tests named in the phase file lists; the seam rows cover the two closing-line EREs only.
- **Decision**: FIXED (Progress 2.2 title adjusted)

### F5 — Older follow-ups fired by this slice's file edits not triaged

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 — Copy note, docs and the seam sweep
- **Detail**: The plan edits `scripts/image-smoke.sh`, `deploy/ops/ad-ops-root` `cmd_runs` (the `portal:` word list)
  and `tests/e2e/`+`playwright.config.ts`. Open triggers name those edits: `observability-fixes` #14,
  `markdown-weekly-digest` #7, `portal-backup-watch` § 4, `portal-audit-fixes` F4 (later handled by `daily-guardian`),
  `run-and-source-status` #8, `filters-prompts-model` #13, `signal-portal` „specs reach i.ytimg.com” (closed by
  `support/test.ts`). Most are already closed or stale; none needs code here, but each needs a status line.
- **Fix**: the Phase 4 follow-ups file gives one status line per item (closed earlier / here / carried with reason).
- **Decision**: FIXED

### F6 — Phase 3 changes what the browser suite runs through, gated without E2E

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 — E2E fake
- **Detail**: `Full e2e in phase gate: no` is right by the rule (no UI, no route file), but the fake's new `allowed`
  event runs under every chat/share/preview spec. Checked: an `allowed` event only sets `seenType`, which is read only
  by `limit()`, and `limitWarning` only on `allowed_warning`, so no journal word or frame changes.
- **Fix**: recorded in plan `## Known risks` (attribute a Phase 4 E2E red in chat/share/preview specs to Phase 3 first).
- **Decision**: ACCEPTED

### F7 — Two writers prune concurrently

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Store
- **Detail**: The engine and the portal both run the 35-day `DELETE` in their write transaction; idempotent, and a
  busy write is a fault word, never an outcome change.
- **Fix**: recorded in `## Known risks`.
- **Decision**: ACCEPTED

### F8 — Product decisions against the PRD

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Autonomous decisions
- **Detail**: FR-023 asks for the last known reading of both windows with its age; „unknown or too old blocks guests”
  belongs to S-03 (no guests exist). The freshness bounds (30 min / 6 h) and `plan.db` out of the backup are not PRD
  text and are already tagged `[human-review]` with `[human]` rows 5.6 (blocks S-03) and the backup decision; the copy
  has row 4.6. Nothing to overturn.
- **Decision**: DISMISSED (already covered)

VERDICT: PROCEED — approach (unifiedWindows via an `onPlan` callback into a separate optional `plan.db`) is sound and rollback-safe; the one critical (E2E placement) and four warnings are fixed in plan.md.
