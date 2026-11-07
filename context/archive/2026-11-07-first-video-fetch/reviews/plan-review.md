<!-- PLAN-REVIEW-REPORT -->
# Plan Review: First Video Fetch

- **Plan**: `context/changes/first-video-fetch/plan.md`
- **Mode**: Deep, with the code checks done inline (no sub-agent: the repo is the untouched template, so they were a handful of reads)
- **Date**: 2026-11-07
- **Verdict**: REVISE before triage, SOUND after the fixes below
- **Findings**: 0 critical, 6 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | WARNING |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Paths: `package.json`, `pnpm-workspace.yaml`, `tsconfig.json`, `.gitignore`, `AGENTS.md`, `context/foundation/autonomous-run.md` and `autonomous-run.env` all exist; `src/core/` is absent as the plan says. Symbols: `GATE_UNIT`, `GATE_DB_TEST`, `POST_MIGRATION_CMD`, `DB_PROVIDER`, `DB_LOCAL_PROBE`, `DB_LOCAL_RESET`, `DB_MIGRATIONS_DIR`, `RULE_PATH_ALLOW` all exist in the env file. Brief and plan agree on phases, decisions and scope.

Claims checked against the repo and the registry:

| Claim | Result |
|---|---|
| `tsconfig.json` `include` covers `**/*.ts` | Confirmed; `esModuleInterop` is on and `module` is `esnext`, so the planned imports and `import.meta.url` type-check in principle |
| `data/` ignored, `.env.example` not ignored, `sources.yaml` not ignored | Confirmed with `git check-ignore -v` |
| `better-sqlite3` 13.0.3 exists and declares no `types` | Confirmed with `npm view`, so `@types/better-sqlite3` is needed; latest is 9.6.0, and whether it fits stays a Phase 1 check |
| `vitest` 5.1.0 exists | Confirmed; it needs Node `^22.12.0`, and research recorded v22.22.3 locally |
| `DB_LOCAL_RESET` cannot wipe data through `baseline.sh` | Confirmed: `settle_db` runs only with `GATE_DB_TEST` set, and the plan keeps that empty |
| `DB_LOCAL_PROBE` empty is safe for preflight | Confirmed: `preflight.sh` skips it |
| `sources.yaml` from plan §3 fits the config contract | Confirmed: all 7 handles match the pattern; only `youtube`, `blogs`, `filters` at top level |
| Semantics table arithmetic and duration literals | Confirmed by hand: `2026-10-28T06:00:00Z` is exactly 10 days before now; `P1DT2H3M4S` = 93784 |

Not run: installs and any code, because the plan-time scratch install was denied and that denial stands. No YouTube request and no Data API call was made.

## Mechanical checks

| Check | Result |
|---|---|
| Progress against phases | 4 of 4 phases matched; criteria to rows 5/5, 4/4, 6/6, 13/13; one `## Progress`, last in the file; no checkboxes in phase bodies |
| `Driver:` lines | `phases=4 drivers=4 fulle2e=4` after the fixes. All right: Phase 1 `impl` (the runner must exist first), Phases 2 and 3 `tdd` (nothing exists and failing tests can lead), Phase 4 `impl` (glue, docs, profile, seam sweep). No `e2e`, as `E2E=off`. No driver changed |
| `Full e2e in phase gate:` lines | All `no`, and right: no phase touches `src/app/` or a route |
| Follow-ups naming this slice | None. `context/archive/` holds no slice; `grep` over `context/` for `Trigger:` with `S-01` or `first-video-fetch` matches nothing |
| Lessons | `context/foundation/lessons.md` does not exist |
| YouTube access rules | Passed. The product calls only `googleapis.com/youtube/v3/`, with no custom headers, and a test enforces that. RSS, scraping and `yt-dlp` are out of scope. Live calls are `[human]` rows only |

## Product decision: Data API instead of RSS

Not overturned. It departs from plan §2 and §3, not from the PRD: FR-001 and FR-003 name only "new videos", and FR-001's note already expects an extra step per video. The free quota fits the no-recurring-cost guardrail on documented figures. The strongest argument is that length needs the key anyway, and a documented API is safer than an undocumented feed. The maintainer has not accepted a Google project or key, and row 4.10 names that with both departures. See F1 and F7 for what changed around it.

## Findings

### F1 — The slice can finish without ever collecting a video

- **Severity**: ⚠️ WARNING
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: End-State Alignment
- **Location**: Desired End State; Phase 4 Manual Verification
- **Detail**: The roadmap outcome is that the operator collects new videos. Every automated row can pass with no key, and the plan's own verify line ends at "exits non-zero". The key decision sat last in Phase 4 with no moment attached, so the slice could merge first. If refused, the YouTube client would be rework.
- **Fix**: Keep the approach. Row 4.10's body now says to decide before merging the PR, and `## Known risks` says the PR must state that the outcome is unproven live.
  - Strength: The maintainer decides with the code and the cost in front of them, and no phase waits for them.
  - Tradeoff: The client may be replaced if the key is refused; `collect` depends only on three methods, so the damage is limited.
  - Confidence: HIGH — the plan's offline proof is independent of the key.
  - Blind spot: API-key access to `playlistItems.list` is still undocumented on the page read; row 4.11 checks it.
- **Decision**: FIXED

### F2 — An empty uploads answer would read as "no new videos"

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3, client and collection
- **Detail**: The client's intent says "anything unexpected is an error, never an empty list", but a 2xx with empty `items` passes shape validation and no test covers it. Test plan §2 Risk #4 names "an empty list means no news" as the assumption to challenge, and this is the one case the failure rules did not reach.
- **Fix**: `listUploads` throws `YouTubeError` with reason `empty_uploads`; client and `collect` tests cover it; the choice is in `## Autonomous decisions`.
  - Strength: Closes the silent path with one rule.
  - Tradeoff: A genuinely empty channel exits 1 until removed from the config.
  - Confidence: HIGH — all 7 configured channels have uploads, per research's pages.
  - Blind spot: What the API really returns for an empty uploads playlist; not observed.
- **Decision**: FIXED

### F3 — A later `pending` resolution breaks a `seen_at` digest boundary

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1 schema; `resolvePending`
- **Detail**: A premiere first seen before one digest and accepted after it keeps its old `seen_at`, so an S-05 boundary built on `seen_at` would lose it, which is Risk #2. `resolvePending` also leaves `title` and `published_at` as first seen, though `videos.list` is requested with `snippet`. S-01 has no reader of either, so nothing breaks here; the trap is for S-05.
- **Fix**: Record it in `## Known risks` and add a follow-up with `Trigger: S-05` to Phase 4's list, rather than adding a column now.
  - Strength: Keeps S-01 lean and tells S-05 at the moment it matters.
  - Tradeoff: S-05 may need an additive migration.
  - Confidence: MED — S-05's boundary is not designed yet.
  - Blind spot: How often premieres appear on these channels.
- **Decision**: ACCEPTED, as a known risk with a follow-up

### F4 — `cause` can carry the key past the redaction test

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, client; key redaction test
- **Detail**: Redacting messages is not enough if `YouTubeError` wraps the caught error: printing the object prints the `cause` with the raw URL, and a test on `.message` stays green. Test plan §2 Risk #7 challenges exactly "the error message is safe".
- **Fix**: `YouTubeError` carries no caught error in any property, and the test also asserts on `util.inspect(error)`.
- **Decision**: FIXED

### F5 — Importing `cli.ts` in tests and unspecified failure paths

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 4, CLI
- **Detail**: `runFetch` was exported from the entry point itself, so a test importing it would run the command unless the implementer added a main guard, which is fragile under `tsx` and Vitest. The contract also left two cases open: an empty `YOUTUBE_API_KEY=`, which is what copying `.env.example` produces, and `openDatabase` throwing. An uncaught error would also print a stack instead of a clean exit code.
- **Fix**: `runFetch` moves to `src/core/run-fetch.ts`, with tests in `src/core/run-fetch.test.ts`. Exit 2 now covers an empty key and a database that cannot be opened or migrated. `cli.ts` prints only the message of any error that reaches it.
- **Decision**: FIXED

### F6 — Small contract gaps

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phases 1, 3, 4
- **Detail**: `items.url` is `NOT NULL` with no format given; the store methods take no database, so their owner was left to guess; `git ls-files .env.example` fails before the phase commit, since the file is new in that phase; spawned `tsx` tests can flake on Vitest's default 5 s timeout.
- **Fix**: Named `url` and `kind` for new rows and `createItemStore(db)`; the `ls-files` check runs after `git add`; spawning tests set a timeout of at least 30 s.
- **Decision**: FIXED

### F7 — The RSS evidence is thinner than the wording suggested

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Autonomous decisions, "Listing source" and "Key refused"; plan brief
- **Detail**: "Failed on all 14 requests" is one probe from one machine, cause not established, and part of it sent a browser `User-Agent`. It should not read to the maintainer as proof that RSS is gone. The "Key refused" text also read as if `yt-dlp` were an approved fallback, while its terms check is still open.
- **Fix**: Reworded both, in the plan and the brief. The plan needs neither path to finish.
- **Decision**: FIXED

### F8 — Phases 1 to 3 are stacked rather than user-visible

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Implementation Approach
- **Detail**: Nothing is runnable by the operator until Phase 4. Each earlier phase still ends green with its own proof on a real database or real rules, and Phase 3 exercises the whole flow behind a fake transport. Reshaping would not lower any risk, since all the risk is live and needs the key. Phase 3 is the largest (client, cache, samples, `collect`, at least 16 tests, 3 breaks), but it stays one coherent risk that a fresh agent can finish; splitting it would add a seam, and the plan already records that reversal condition. Phase 2 is not thin enough to merge.
- **Fix**: None. Shape kept.
- **Decision**: ACCEPTED

### F9 — The handle cache never expires

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, channel cache
- **Detail**: A handle moved to another channel keeps following the old one, and a removed channel fails on every run. The failure is visible and deleting the file repairs it, so this is low cost at 7 channels.
- **Fix**: Recorded in `## Known risks`; S-02 owns any better answer.
- **Decision**: ACCEPTED

## Triage summary

Fixed: F1, F2, F4, F5, F6, F7 (6). Accepted: F3, F8, F9 (3). No severity CRITICAL was found, so no CRITICAL fix was needed. Verdict after fixes: SOUND.

Decided in place, as the run has no human in the loop; the reasons and reversal conditions are in `handoff.md` §6.

VERDICT: PROCEED — approach is sound; 6 warnings triaged into plan.md, and the Data API decision stays with the maintainer in row 4.10 before merge
