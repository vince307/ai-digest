<!-- PLAN-REVIEW-REPORT -->
# Plan Review: First Video Fetch Review Fixes Implementation Plan

- **Plan**: context/changes/first-video-fetch-review/plan.md
- **Mode**: Deep (claims checked directly against the code by this step, no sub-agent: the touched code is ~500 lines in 8 files)
- **Date**: 2026-11-07
- **Verdict**: SOUND after triage (REVISE before: two test-design warnings fixed in plan.md)
- **Findings**: 0 critical, 5 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Grounding: 8/8 paths ✓ (`collect.ts`, `filter.ts`, `db/items.ts`, `youtube/client.ts`, `youtube/doc-shaped-samples.ts`, `run-fetch.ts`, `cli.ts`, `run-fetch.test.ts`; `paths.ts` is new), 9/9 symbols ✓ (`lookupLengths`, `listUploads`, `playlistSchema`, `collectChannel`, `lengthOf`, `isTooOld`, `decideByLength`, `resolvePending`, `knownIds`, `defaultRunFetchDeps`, `childEnv`, `defaultMigrationsDir`), brief↔plan ✓. `z.iso.datetime()` (zod 4.6.7) re-checked here: accepts `…:00Z` and `…:00.123Z`, rejects `+01:00` and a missing seconds field.

Mechanical checks: one `## Progress` at the end; Phases 1–3 ↔ Progress 1–3; bullets ↔ rows 6/6, 8/8, 9+3/12; no checkboxes inside phase bodies. Every phase has `Driver: tdd` (right: no implementation of any contract exists yet; each phase has a failing test that can lead it, see F1 for Phase 3's) and `Full e2e in phase gate: no` (right: E2E=off, no UI).

Follow-ups (`context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md`): "first `upcoming`/`live` video, or S-02" — `publishedAt` part taken in (Phase 1), durations/`redact` left open with reasons (unobserved; maintainer's out-of-scope list); "adding a database gate…" — honoured as a constraint (no test resolves to the repo `data/`); "S-05" digest membership — untouched, deletion leaves `seen_at` of remaining rows alone, new follow-up for re-entry; "F-02" — new cron follow-up; S-02, S-03, S-04, `/10x-test-plan --refresh` — not touched. Deferrals justified.

Safety: Phases 1–2 touch only the fake transport, `:memory:`/temporary files and in-process `runFetch` with a temporary directory; their deliberate breaks are unit-level. Phase 3: every spawn gets `AI_DIGEST_ROOT` = temporary directory and `YOUTUBE_API_KEY` deleted; `process.loadEnvFile` never overrides a set variable but the key is unset, and the root's `.env` is the test's own. Both deliberate breaks keep `data/` on the temporary root (F2 tightens the second). The override is never broken. Mechanism holds.

## Findings

### F1 — Foreign-cwd test (a) is green before the fix and under its deliberate break

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 — Spawned tests (a); success criterion "Named spawned test … does not name `YOUTUBE_API_KEY`"
- **Detail**: Test (a)'s root held only `.env` and a `data` file. `runFetch` reads `sources.yaml` before the key, so without a root `sources.yaml` the child exits 2 on the missing file. Today (no anchor) the child also exits 2 on the cwd's missing `sources.yaml`, and under the deliberate break ("load `.env` with no path") the same happens — stderr never names the key, so the test is green before the fix and green under the break: not a `tdd` lead and no proof.
- **Fix**: root also holds a valid `sources.yaml`; assert stderr names the root's `data` path (`ENOTDIR` from `mkdirSync` in `openDatabase`) as the positive signal. Applied to plan.md (Phase 3 Contract and success criterion).
- **Decision**: FIXED

### F2 — Phase 3 second deliberate break could move `data/` to the repo

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 — Deliberate break, "make `runFetch` join `sources.yaml` onto `process.cwd()`"
- **Detail**: The in-process `runFetch` tests run inside Vitest, whose `process.cwd()` is the repo. If the implementer swaps `deps.root` for `process.cwd()` in every join, those tests write the repo's `data/ai-digest.db` and `data/channels.json`. Only the `sources.yaml` join is safe to break (reads a non-secret file).
- **Fix**: the break names the `sources.yaml` join only, never the `data/` joins. Applied to plan.md.
- **Decision**: FIXED

### F3 — A transient empty answer for a single pending id deletes it

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 — Collection, Guard; Autonomous decisions "Empty-lookup guard"
- **Detail**: The guard needs ≥ 2 ids. The commonest pending case is one waiting premiere with no new upload: one id looked up. A transient HTTP 200 with no `items` then deletes it. A live premiere is not at risk on a correct answer (`videos.list` returns it with `liveBroadcastContent: upcoming`, so it is present → `"unknown"` → kept). Recovery after a wrong answer: re-entry as fresh while on page 1 and younger than `max_age_days`, else `too_old`. Tightening needs a two-strike state (a column → migration), which the plan rejected on good grounds; HTTP 200 with silently empty `items` for a real id has not been observed.
- **Fix**: Accept; recorded in plan.md `## Known risks` 1 and named in the `[human]` row 3.12 bullet.
  - Strength: no migration, self-healing in most cases, exposed by the `warn` line.
  - Tradeoff: a premiere older than `max_age_days` can be lost on a wrong answer.
  - Confidence: MED — the transient shape is unobserved either way.
  - Blind spot: YouTube's behaviour under partial outages.
- **Decision**: ACCEPTED

### F4 — Two genuinely dead pending rows fail the channel until its next upload

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 — Collection, Guard
- **Detail**: ≥ 2 pending ids, all deleted by the creator, and no fresh id: `lengths.size === 0` → channel failed (exit 1) every run, nothing deleted, until a new upload is looked up in the same call. No data loss; the run is red meanwhile — a mild return of the "every run fails" class finding 2 removes. The alternative (guard → skip deletions, channel `ok` with a warn) is safer for data but reads a broken answer as "nothing to do" (Risk #4). Not clearly wrong; keep.
- **Fix**: Keep the guard; its message names `videos.list` and the number of ids asked (applied to plan.md) so the maintainer can tell it from an outage; `## Known risks` 2; row 3.12.
- **Decision**: ACCEPTED

### F5 — Seam-sweep grep would flag the `lengthOf` test fixture

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 — Seam sweep success criterion
- **Detail**: `grep -rn "process.cwd\|lengthOf" src/core --include=*.ts` matches the exported builder `lengthOf` in `src/core/youtube/doc-shaped-samples.ts` and its uses in `run-fetch.test.ts`; the criterion as written would fail or push the agent to delete a fixture.
- **Fix**: `process.cwd` grep outside `paths.ts` and tests; `lengthOf` grep limited to `src/core/collect.ts`. Applied to plan.md.
- **Decision**: FIXED

### F6 — Malformed date blocks its channel while on the first page

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Autonomous decisions "Malformed date"
- **Detail**: Checked against PRD line "Błąd pojedynczej pozycji nie zatrzymuje runu" and NFR "Jeden run z błędem pojedynczej pozycji nadal kończy się dostarczonym digestem": the run continues (other channels collected), so the letter holds; the cost is one channel blocked until ~50 newer uploads. Reasoning (machine dates, Risk #4) is sound; not overturned. Recorded in `## Known risks` 3, row 3.12.
- **Decision**: ACCEPTED

### F7 — mtime isolation check is a weak signal

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phases 1–3 — Isolation
- **Detail**: In WAL mode a write lands in `data/ai-digest.db-wal` first; a clean close checkpoints it into the main file (mtime changes), but a child killed before close leaves only the `-wal`, and `data/channels.json` is not checked at all. The grep and the `AI_DIGEST_ROOT`-on-every-spawn criterion carry the real guarantee; the mtime check is a backstop. Implementers may add `ls data/` before/after.
- **Decision**: RECORDED

VERDICT: PROCEED — approach sound and checked against the code; two test-design flaws in Phase 3 (F1, F2) and one bad grep (F5) fixed in plan.md, deletion and guard trade-offs (F3, F4, F6) recorded under `## Known risks` and named in the `[human]` row 3.12.
