# Handoff — `item-browse-and-page` (slice S-03)

Phase 1 (shared classification, extraction) is committed as `94b76bf`. The next agent must not get two things wrong:
- **Row 1.1 stays unticked**: the parity case was written and observed green on the UNMODIFIED code first, but the
  new classifier/verdict/channel-label cases were written together with the code, never seen red.
- **`eligible` output is unchanged** (parity case and every old digest test green after the move); phase 2 reuses
  `classifyVideo`/`classifyPost` with its own SQL `ncYoung` column (`julianday(i.published_at) > julianday(@cutoff)`).

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | `94b76bf` (phase 1), plus the docs commits before it and this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 41 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/digests.ts` | `classifyVideo`, `classifyPost`, `validateSummary`, types `ItemClass`, `ReadyCause`, `VideoStateRow`, `PostStateRow`; `eligible` calls them; `ncYoung` in the candidate SQL |
| `src/core/status/verdict.ts` (+test) | `itemVerdict`, `digestCounts`, `ItemVerdict` |
| `src/core/summarise/channel-label.ts` (+test) | `channelLabels`, `labelFor` (no `import.meta`); `input.ts` re-exports them |
| `src/core/status/dashboard.ts`, `tests/e2e/support/engine-expected.ts` | call `digestCounts` (no copied loop) |
| `src/core/db/digests.test.ts` | parity case `eligible parity (one item per branch, populated database)` + classifier cases |
| `context/archive/2026-11-13-run-and-source-status/follow-ups/review-fixes.md` | #7 marked closed |

## 3. Verification

| Command | Result |
|---|---|
| Parity case on UNMODIFIED `digests.ts` (`vitest run src/core/db/digests.test.ts`) | `Test Files  1 passed (1)`, `Tests  44 passed (44)` (43 old + the new parity case) |
| Same case after the extraction | green; `vitest run src/core`: 60 files, 1035 tests passed |
| Break 1: `r.ncYoung === 1` to `=== 0` in `classifyVideo` | 4 failed: the parity case, two old `eligibility` cases, the classifier case |
| Break 2: `itemVerdict` returns `skip` for an invalid item | 1 failed: `verdict.test.ts` "gives none for every other state" |
| Meta-check | Break 1 failed through `eligible` (parity and old eligibility cases), so `eligible` really calls `classifyVideo`; break 2 is caught only by the verdict unit case (no store path uses `itemVerdict` for invalid items yet; P2 will). Both restored, `cmp` identical |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 75 files, 1695 tests passed (baseline 73 / 1686: +2 files, +9 tests) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `pnpm exec playwright test` (cold, 3102/3103 free before and after) | 11 passed (baseline 11, unchanged) |
| `git grep 'counts\[verdict\]'` / `summarise/input` in app, status, e2e | no tracked leftovers; the only loop is in `verdict.ts` |

## 4. Next command

`/10x-tdd item-browse-and-page phase 2`

## 5. Open

- Row 1.1 (classifier/verdict/label cases red first) unticked, see above; row 1.6 is `[reviewer]`.
- Manual rows from the plan review stay as listed there: 5.9, 5.10, 5.11, 6.7 (human), 5.8 (visual), 6.6 (reviewer).
- Risks carried: the 404 rewrite under `cacheComponents` (P5 probe, else variant B); VPS cold-cache timing.
- `itemVerdict` carries `cause`, so P2 can show "bez werdyktu" for `transcript` and `summary_failed` causes.

## 6. Autonomous decisions

1. **Commit type `refactor`** (pure extraction, output unchanged). Would change: nothing.
2. **`digestCounts(eligible, verdictOf)` takes a per-entry verdict function**; dashboard and `engine-expected.ts` build a synthesized ready state for `itemVerdict` (no_transcript section: `transcript` cause, no summary). Rejected: giving `eligible.ready` a `cause` field (changes `eligible` output and its `toEqual` tests). Would change: P2 wanting `cause` on the ready entries.
3. **Row 1.1 left unticked** rather than claiming red-first for cases written with the code.
4. **`channelLabels`/`labelFor` tests duplicated** into `channel-label.test.ts`; the old `input.test.ts` case stays (it proves the re-export).
