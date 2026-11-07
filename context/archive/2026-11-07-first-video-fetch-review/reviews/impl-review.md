<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: First Video Fetch Review Fixes

- **Plan**: context/changes/first-video-fetch-review/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-11-07
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence observed in this review

| Check | Result |
|---|---|
| Branch | `feat/first-video-fetch-review` |
| `pnpm lint` | OK |
| `pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 113 tests in 9 files = baseline 85 + 28 (p1 +12 → 97, p2 +10 → 107, p3 +6 → 113; 9th file is `paths.test.ts`) |
| `pnpm build` | OK |
| Deliberate break 1 | `lookupLengths` seeds `"unknown"` for every requested id again: 7 red (semantics table, dead-row, `removed: 1`, ghost, empty-lookup guard, 2 client tests), exactly the 7 the phase-2 handoff quoted; restored with `git checkout`, suite green |
| Deliberate break 2 | `deletePending` statement without `AND filter_status = 'pending'`: 1 red (`deletePending deletes a pending row and returns false for a decided or missing row`, `expected true to be false`); restored. Meta-check: `collectChannel` only passes ids from `pendingIds`, so the store test is the only guard of decided rows — and it holds |
| TDD RED evidence | p1, p2, p3 handoffs quote real assertions (`expected false to be true` on a stub `deletePending`, `expected '' to be '/srv/digest-root'` on a stub `resolveRoot`, etc.); break 1 re-executes the p2 RED and fails on assertions, not on missing symbols |
| Hook bypass | none: `.claude/settings.json` last modified 2026-10-10; hook scripts predate the branch; no `--no-verify` in history |
| Isolation | `grep loadEnvFile\|defaultRunFetchDeps` in tests: none; every `spawnSync` of `cli.ts` uses `childEnv(root)` (key deleted, `AI_DIGEST_ROOT` = temporary dir); in-process `runFetch` tests pass `root: dir` |
| Row 3.10 live run | from cwd `/`, `AI_DIGEST_ROOT` = new temporary dir holding a copy of `sources.yaml`, key exported from `.env` into the process only, only `www.googleapis.com` allowed: **exit 0**, `7/7 channels ok, 0 failed; 350 new (15 accepted)`, each channel `50 new, 0 resolved, 0 unavailable, 0 removed`; `$T/data/ai-digest.db` and `channels.json` created; temporary dir deleted |
| `data/` mtimes | `ai-digest.db` 1794016131, `-wal`/`-shm` 1794016149, `channels.json` 1794016130 — identical before and after the whole review |

## Data-safety walk (pending deletion and repo-root paths)

- **Premiere / live stream**: present in `videos.list` with `liveBroadcastContent` ≠ `none` → `lookupLengths` maps it to `"unknown"` → `decideByLength` keeps it `pending`; never deleted (test "a pending row whose id comes back absent is deleted, a pending premiere stays…").
- **Transient API answer**: an HTTP error throws before `inTransaction`; nothing written or deleted. A 200 with no items for ≥ 2 ids fails the channel (guard). A 200 with no items for exactly 1 pending id deletes it — plan Known risk 1, accepted, row 3.12. Batched variant: F1.
- **Video past the first page**: `pendingIds` come from the database per channel, not from the page, and are looked up by id; a pending row is deleted only when `videos.list` omits it, never because it scrolled off the page.
- **Decided rows**: `deletePending` SQL carries `AND filter_status = 'pending'` (break 2 proves the test guards it).
- **Repo `.env` / `data/`**: no test calls `process.loadEnvFile` or `defaultRunFetchDeps`; spawned children always get `AI_DIGEST_ROOT` on a temporary dir, and `AI_DIGEST_ROOT` is computed before `.env` is read, so a `.env` value cannot redirect it. The deliberate breaks of phase 3 never touched the override (plan Critical Implementation Details).

## Findings

### F1 — Empty-lookup guard is per call, not per batch

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/collect.ts `collectChannel` (guard `lookupIds.length >= 2 && lengths.size === 0`); src/core/youtube/client.ts `lookupLengths` (`BATCH`)
- **Detail**: `lookupIds` lists fresh ids first and pending ids last, and `lookupLengths` batches by 50. With more than 50 ids, a transient HTTP 200 with no items for the last batch leaves `lengths.size > 0` (the first batch answered), so the guard does not fire and every pending id in that batch is deleted. This is plan Known risk 1 extended to batches. It needs ≥ 51 ids in one channel run plus pending rows, i.e. about 50 new uploads in a week; not reachable at the current 7-channel weekly scale. Recovery is the same as Known risk 1 (re-entry while young, else `too_old`).
- **Fix**: In `lookupLengths`, throw `bad_response` when a batch of ≥ 2 ids returns no items (per-batch guard), keeping the collect guard.
  - Strength: closes the batched hole at its source with ~2 lines and one test.
  - Tradeoff: changes the client contract that the plan fixed; a real batch of ≥ 2 genuinely dead ids would fail the channel (same shape as Known risk 2).
  - Confidence: MED — the trigger was never observed and the plan reviewed the guard without batching.
  - Blind spot: whether YouTube ever returns a partial empty batch at all.
- **Decision**: DEFERRED — follow-up 4 in `follow-ups/review-fixes.md` (Trigger: a channel run looks up more than 50 ids while it has pending rows).

### F2 — Two absent fresh ids fail the channel while they stay young

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/collect.ts `collectChannel` (empty-lookup guard)
- **Detail**: Absent fresh ids are not stored, so they are looked up again every run. If a channel's only lookups are ≥ 2 fresh ids that `videos.list` never returns (e.g. private/placeholder entries in the uploads playlist) and it has no pending row, the guard fails the channel (exit 1) on every run until those ids are older than `max_age_days`. No data is lost and nothing is deleted; the run is red. Known risk 2 covers only the pending variant. Placeholder entries were not observed in research (Finding 1: 50/50 public), so the case is hypothetical. Narrowing the guard to `pendingIds.length > 0` would remove the red run but also the protection against a broken empty answer hiding a week's fresh uploads (test-plan Risk #4) — a real tradeoff, not a cheap fix.
- **Fix**: Keep as is; if seen, apply the guard only when pending rows are at stake and rely on the `unavailable` warn line for fresh ids.
- **Decision**: DEFERRED — follow-up 5 in `follow-ups/review-fixes.md` (Trigger: a run exits 1 with "videos.list returned no items" for a channel that has no pending rows).

### F3 — Phase 2 test edits do not weaken the S-01 assertions

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/collect.test.ts (semantics table, "keeps three pending rows…", "resolves a pending row 30 days later…", "still resolves a pending row after the channel's handle is renamed", "uploads come back empty…")
- **Detail**: Seeding `len(id, 0)` replaces "absent means pending", which is exactly the behaviour this change removes; each test's status assertions are unchanged. The removed `missing: "pending"` row is replaced by an exact `toEqual` (so `missing` must be absent) plus `unavailable: 1`. The empty-uploads test still asserts `failed` with `totalResults: 3`. No assertion was loosened.
- **Fix**: None.
- **Decision**: RECORDED

### F4 — Overlapping dead-row tests

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/collect.test.ts `describe("collect: dead ids and empty channels")`
- **Detail**: "reports removed: 1 when the dead pending row is deleted" repeats the setup of the first dead-row test; it adds the warn/info line assertions, so it is not redundant, only overlapping.
- **Fix**: None needed.
- **Decision**: RECORDED

### F5 — `RunFetchDeps.root` doc names `.env`, which `runFetch` never reads

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/core/run-fetch.ts `RunFetchDeps.root`
- **Detail**: `.env` is loaded by `cli.ts` `main` from the same root; the doc describes the root concept, not what `runFetch` reads. Harmless.
- **Fix**: None.
- **Decision**: RECORDED

### F6 — Live run used the tsx loader, not the tsx CLI

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan row 3.10
- **Detail**: Inside the sandbox the tsx CLI fails with `listen EPERM` on its IPC pipe (the known sandbox issue, not the product). The run used `node --import <repo>/node_modules/tsx/dist/loader.mjs <repo>/src/core/cli.ts fetch` — same entry point and loader, sandboxed to `www.googleapis.com` only. The key was exported into the process from `.env` instead of the plan's `.env` symlink, so no copy or link of the key existed in the temporary root.
- **Fix**: None.
- **Decision**: RECORDED

## Manual rows

- 3.10 [reviewer]: done in this review (above).
- 3.11 [human], 3.12 [human]: open, for the maintainer after merge.

MERGE: CLEAR — all three phases match the plan, gate green (113 = 85 + 28), two deliberate breaks red then restored, live run exit 0 with 7/7 channels, repo data/ untouched; the two warnings are deferred follow-ups with triggers.
