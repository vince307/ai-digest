<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Markdown weekly digest (S-05) Implementation Plan

- **Plan**: context/changes/markdown-weekly-digest/plan.md
- **Mode**: Deep (claims checked inline against the code; no subagent: a handful of targeted reads covered the risky claims)
- **Date**: 2026-11-11
- **Verdict**: SOUND after triage (REVISE before: four warnings, all fixed in plan.md)
- **Findings**: 0 critical · 4 warnings · 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | WARNING (F4, fixed) |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, fixed; F5–F7 recorded) |
| Plan Completeness | WARNING (F1, F3, fixed; F8 recorded) |

## Grounding

Grounding: 7/7 paths ✓ (`src/core/db/open.ts`, `db.test.ts`, `transcripts.ts`, `summaries.ts`, `items.ts`, `fs-atomic.ts`, `scripts/image-smoke.sh`; `src/core/digest/` and `0004` absent as planned), 9/9 symbols ✓ (`migrate(db, dir)`, `openDatabase` sets `foreign_keys = ON` and `busy_timeout = 5000`, `NO_CAPTIONS_WINDOW_MS` unexported, `waitingVideos` predicate is the exact complement of the planned `no_transcript`/held split, `writeFileAtomic` synchronous, `channelLabels`/`labelFor`, `summarySchema` fields, `createSummaryStore` `INSERT OR REPLACE`, `insertItem` `ON CONFLICT DO NOTHING`), CI log lines ✓ (`.ci-local/6a6e1f7…/image.log` `ALL PASSED`; `gate.log` `Test Files  34 passed (34)`, with ANSI codes the regex `Test Files .*passed` still matches), brief↔plan ✓ (brief updated for the phase merge).

Checks the step prompt asked for:
- Follow-ups with `Trigger:` naming S-05: first-video-fetch (membership), first-video-fetch-review #2 (`seen_at`), verdict-summary #5 (labels), #8 (`get` validation half), observability-fixes #10/#23 — included; video-transcripts #6 and observability-fixes #24 deferred with a convincing reason (the digest prints no language and reads stored summaries, not `agent.ts` output); see F8.
- Product decisions vs PRD: header range = min–max publication date (FR-009 "faktyczny zakres dat" of the content — a fair reading), empty week writes a file, no floor (FR-009 literal), layout departures from plan § 5, `blocked`/`error` held until S-08 (FR-013 "raz, po wyczerpaniu limitu") — none clearly wrong; all named in `[human]` rows 4.13 / 4.14.
- Maintainer's rule: lost (L1–L4) and repeated (R1–R4) tests at the store level, two-build lost/repeated through real files, same-week rebuild, containment (one corrupt summary → file written, exit 1). Concurrency was missing → F2.
- Migration 0004: new tables only, forward-only, no `BEGIN/COMMIT` (the runner wraps each file), proof on a populated v3 database, one-item-per-digest (PK), CASCADE, CHECK, FK — covered; FK pragma gap → F1.
- Drivers: P1–P3 `tdd` correct (no `digests` table, no `src/core/digest/`, no runner exist; failing tests can lead); P4 `impl` correct (image, docs, live check). No `e2e`. Every phase has `Full e2e in phase gate: no`.

## Findings

### F1 — Populated-v3 proof runs FK/CASCADE cases with foreign keys off; 0003 proof counts not updated

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Tests, migrations bullet
- **Detail**: The existing proofs (`db.test.ts` "applies 0003 to a populated v2 database…") open the old database with a bare `new Database(...)`; SQLite's `foreign_keys` is off by default (only `openDatabase` turns it on). The plan runs the CASCADE and "claim for a week with no `digests` row → FOREIGN KEY constraint failed" cases "on that same database", so they would fail (or deliberate break (c) would behave differently) for a reason unrelated to the schema. Also the 0003 proof (`expect(migrate(old)).toBe(1)`, `user_version` 3) moves with 0004 too; the plan named only the 0002 proof.
- **Fix**: State `old.pragma("foreign_keys = ON")` before the constraint cases; name both proofs' new counts (0002: `migrate` → 3, v4; 0003: `migrate` → 2, v4).
- **Decision**: FIXED (Phase 1 contract edited)

### F2 — Concurrent builds neither tested nor locked

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details "Order in one transaction"; Phase 3 tests
- **Detail**: A manual `build-digest` during the cron run (S-07) is realistic. `db.transaction(fn)()` is a DEFERRED transaction in WAL mode: the second process reads eligible on its snapshot and its first write then fails with `SQLITE_BUSY_SNAPSHOT` immediately (busy_timeout does not help), exiting 2. The PK prevents a repeat, so no data error, but the behaviour is untested and the step prompt asks for concurrency coverage.
- **Fix**: `db.transaction(fn).immediate()` (write lock before the eligible read, so the second build waits `busy_timeout` and then sees the first build's claims) plus two Phase 3 cases on two connections: lock held + `busy_timeout = 0` → exit 2, no file, no row, no claims; build B after A committed in the same week → `added=0`, A's items listed once.
  - Strength: turns a spurious exit 2 into a correct no-op rebuild; uses better-sqlite3's built-in API.
  - Tradeoff: a stuck writer makes the build wait up to 5 s before exit 2.
  - Confidence: HIGH — documented better-sqlite3 transaction variants; `openDatabase` already sets `busy_timeout`.
  - Blind spot: the stale-snapshot path itself is hard to reproduce synchronously, so no deliberate break distinguishes `.immediate()` from deferred; the PK remains the guarantee.
- **Decision**: FIXED (Critical Implementation Details + Phase 3 contract + Autonomous decisions)

### F3 — Deliberate break (d) claims R1 goes red under a `seen_at` boundary; it does not

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Success Criteria, deliberate break (d)
- **Detail**: R1 (claimed in A, re-saved with `--force`) has `seen_at` before build A, so `i.seen_at > last built_at` excludes it and R1 stays green. A `seen_at` boundary loses items (L1, L2 red) but never repeats them; the repeat failure mode needs a `summaries.created_at` boundary. An implementer following the plan would see an "unexpected green" and stall or weaken the test.
- **Fix**: (d) → L1, L2 red; new (d2) `s.created_at > last built_at` → R1 red; Progress 1.3 text updated.
- **Decision**: FIXED

### F4 — Phase 4 (image ICU) too thin for its own agent session

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phases 4 and 5
- **Detail**: Phase 4 is one edit to `scripts/image-smoke.sh` plus a Docker build and shellcheck. The plan rejected merging it with Phase 5 because "the image proof needs its own build and gate" — a merged phase runs the same build in its gate. It cannot fold into Phase 3 (tdd driver; the smoke is not test-led).
- **Fix**: Merged into the former Phase 5 → new Phase 4 "Image proof, docs, follow-ups, live check and seam sweep" (Driver impl); Progress renumbered 4.1–4.14 (29 rows, one duplicate local-gate row dropped); brief updated.
- **Decision**: FIXED

### F5 — File written but commit failed, across a week rollover

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details "Order in one transaction"
- **Detail**: The plan says the next build re-renders the same items; true only within the same week. After a rollover the orphan file (no `digests` row) and the next week's file would both list the items.
- **Fix**: Recorded in `## Known risks`; S-06 must send only weeks with a `digests` row.
- **Decision**: ACCEPTED (Known risks)

### F6 — `ON DELETE CASCADE` can drop a claim if accepted items are ever deleted

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — `0004_digests.sql`
- **Detail**: Today only `deletePending` deletes items (`WHERE filter_status = 'pending'`) and claims hold accepted items, so nothing removes a claim; `insertItem` is `ON CONFLICT DO NOTHING` (no REPLACE-delete). A future delete of accepted items would erase membership.
- **Fix**: Recorded in `## Known risks`.
- **Decision**: ACCEPTED (Known risks)

### F7 — CI smoke only proves the single-date header form

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 — Image smoke
- **Detail**: A fresh root has no items, so the smoke's header uses the fallback date; `formatRange` two-date output in the image is observed once, locally, by the direct `docker run … node -e` line.
- **Fix**: Recorded in `## Known risks`.
- **Decision**: ACCEPTED (Known risks)

### F8 — Deferred S-05 follow-ups not recorded as still open in the new follow-ups file

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 — Follow-ups
- **Detail**: `2026-11-10-video-transcripts` #6 and `2026-11-11-observability-fixes` #24 name S-05 in `Trigger:`; `change.md` justifies deferring them, but the plan's follow-ups file listed only the items it closes.
- **Fix**: Phase 4 follow-ups intent now records them (and #8's writer-side parts) as still open with the reason.
- **Decision**: FIXED

## Triage summary

Fixed: F1, F2, F3, F4, F8 · Accepted (Known risks): F5, F6, F7 · Final drivers: P1 tdd, P2 tdd, P3 tdd, P4 impl.

VERDICT: PROCEED — membership-by-claim is sound and the lost/repeated/containment tests are real; four plan-level warnings (FK pragma in the proof, concurrency, a wrong meta-check, a thin phase) are fixed in plan.md, no critical issue.
