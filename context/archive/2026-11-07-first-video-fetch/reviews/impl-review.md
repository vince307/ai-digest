<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: First Video Fetch

- **Plan**: `context/changes/first-video-fetch/plan.md`
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-07
- **Verdict**: REJECTED as found (2 CRITICAL), NEEDS ATTENTION after fix bbbcf92
- **Findings**: 2 critical (both fixed), 3 warnings (1 fixed, 2 open), 5 observations (1 fixed)

The code is not proven against the real source. No video has ever been collected, because no key exists, the maintainer has not accepted one, and YouTube was not probed. Read F3 before reading any green below as "the feature works".

## Verdicts

State after bbbcf92. Plan Adherence and Safety & Quality were FAIL as found.

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | WARNING (automated rows pass; 4.10 to 4.13 open for the maintainer) |

## Verification performed in this step

All commands were re-run here; nothing is inherited. The sandbox was disabled for them, as profile § 8 requires for `pnpm` and `git` writes.

### Suites

Main measures no tests (`unit OK ?`), so the slice's own count is the delta.

| Gate | Before the fix | After bbbcf92 |
|---|---|---|
| `pnpm lint` | PASS | PASS |
| `pnpm exec tsc --noEmit --pretty false` | PASS | PASS |
| `node_modules/.bin/vitest run --passWithNoTests` | 77 passed | 79 passed |
| `pnpm build` | PASS | PASS |
| E2E | off, none exists | off, none exists |

Arithmetic: 0 on main; p1 +12 = 12; p2 +25 (17 filter, 8 config) = 37; p3 +30 (14 client, 15 collect, 1 cache) = 67; p4 +10 (7 `runFetch`, 3 spawned) = 77, which matches the handoff. This review adds +2 in `collect.test.ts` = 79. Per file after the fix: 12 + 17 + 8 + 14 + 1 + 17 + 10 = 79.

Also: `pnpm install --frozen-lockfile` exit 0 with no `ERR_PNPM`; `validate-rule-files.sh` PASS; `tree-clean.sh` CLEAN at the start.

### Deliberate breaks, each restored

| Break | Red | Meta-check |
|---|---|---|
| `parseIsoDuration` returns -1 | `AssertionError: expected -1 to be 933` | Reproduces the p2 RED quoted in `c16a87b`'s handoff, so that evidence names a real assertion |
| `decideByLength` `>=` to `>` | 2: "exactly the minimum is accepted" and the `collect` table test | The boundary is pinned at both layers |
| `redact` made identity | 3: both redaction tests and the all-channels-fail scan | The fake's URL really carries the key, so the tests are not vacuous |
| `listUploads` returns an empty list on empty `items` | 2, including `expected 'ok' to be 'failed'` | Proves Risk #4's path at client and `collect` level. It rests on the assumed response shape (F3) |
| `runFetch` returns 0 on a failed channel | 1 (`expected +0 to be 1`) | The spawned tests stay green, so they do not cover this path; only the `runFetch` test does |
| `collect` writes outside `store.inTransaction` | 1: "a store failure mid-channel rolls back only that channel" | Stronger than p3's break, which changed the store: this one proves `collect` itself uses the transaction |
| `sourceId: "x" + handle` | 5, first `expected {} to deeply equal { atLimit: 'accepted', …(7) }` | Same assertion as p3's RED in `d0bda7a`. It went red because the tests queried by `"@a"`: they had pinned the F1 drift instead of catching it |
| Truncation `log.warn` removed, after F5's assertion | 1 | Before F5 no test held this contract |

TDD evidence: the RED assertions in the p2 and p3 handoffs are real and two were reproduced above. Both drivers stayed `tdd`, with no redirect. Tests and code landed in the same phase commit, as the contract prescribes, so git history cannot show the order independently; the proof is that the tests fail without the production code.

### Migration on a real temporary file

`data/` was not used; it does not exist in this checkout before or after this step.

| Check | Result |
|---|---|
| Fresh `openDatabase` | `user_version` 1, `journal_mode` wal; `items` and `items_source_status` exist |
| Second open | `migrate` returns 0, `user_version` still 1 |
| Broken `0002` (a `CREATE TABLE` then a failing `INSERT`) | throws; `user_version` stays 1 and the new table is absent, so one transaction per file holds |
| Applying onto earlier data | Not applicable: `POST_MIGRATION_ON_DATA_CMD` is empty and this is the first migration, so there is no earlier data to apply it onto |

### Real entry point, offline

`cli.ts` ran under `tsx` in a temporary working directory with a throwaway fake key value, and a `--import` preload replaced `globalThis.fetch`. This exercises `defaultRunFetchDeps`, `.env` handling, the real `data/` path logic and exit codes. It is still simulated at the network boundary, with hand-written bodies.

| Run | Result |
|---|---|
| First | exit 0, `2/2 channels ok, 0 failed; 2 new (2 accepted)` |
| Second | exit 0, 0 new, `No new videos` |
| One channel throws an error holding the full URL | exit 1, `@two: failed: …&key=[redacted]`, no "No new videos" |
| Fake key searched in stdout, stderr, `data/ai-digest.db*`, `channels.json` | 0 occurrences |
| Requests logged by the preload | only `https://www.googleapis.com/youtube/v3/{channels,playlistItems,videos}`, `headers: null` |

The client calls `opts.fetch(...)` as a method. A separate check against a local `127.0.0.1` server confirmed real Node `fetch` accepts that call with a timeout signal.

### Hard rules and secrets

| Check | Result |
|---|---|
| Hook bypass | None found. `.claude/settings.json` holds the 3 hooks the contract names, with nothing muted; no active `.git/hooks`, no `core.hooksPath`. `--no-verify` leaves no trace, but no git hook exists for it to skip |
| Hooks in this step | `related-tests.sh` reported the intended RED of F1's new tests on 4 edits; green after the fix |
| No UI, no E2E | `git diff --stat main...HEAD -- src/app designs .claude CLAUDE.md .gitignore` is empty; `git ls-files .claude designs` lists nothing |
| Engine without Next.js | No `next` or `react` import in `src/core`; the CLI ran under `tsx` with no server |
| `ANTHROPIC_API_KEY` | Absent from `src/core` and the profile |
| Disguised requests | No `User-Agent`, browser header, varied request shape, RSS, `yt-dlp` or third-party fetcher in `src/core`; `client.test.ts` enforces host and no headers |
| Secrets | `.env` ignored and absent here (never read); `.env.example` has `YOUTUBE_API_KEY=` with no value; `git log -p main..HEAD` has 0 matches for a real key pattern (tests use labelled fake keys); `YouTubeError` has no `cause` |
| Tests and `data/` | No test wrote to `data/`: `sources.test.ts` reads the tracked `sources.yaml`, all others use temporary directories. The gate did touch it: see F2 |
| `[reviewer]` rows | None exist in `plan.md`. No `(CI at ship)` rows, as no CI exists |

### External identifiers

API paths, checked against Google's published documentation only, with no API request:

| Identifier | Documentation says |
|---|---|
| `GET …/youtube/v3/channels`, `forHandle`, `part=contentDetails` | Confirmed; `@` prefix accepted; 1 unit; `contentDetails.relatedPlaylists.uploads` and `id` on the Channels resource page |
| `GET …/youtube/v3/playlistItems`, `playlistId`, `part`, `maxResults` 0 to 50, `nextPageToken` | Confirmed; 1 unit. `contentDetails.videoId`, `videoPublishedAt`, `snippet.publishedAt` confirmed. API-key access not stated |
| `GET …/youtube/v3/videos`, `id`, `part=contentDetails,snippet` | Confirmed; 1 unit. A limit of 50 ids is not stated on the page read |
| `snippet.liveBroadcastContent`, `contentDetails.duration` | Values `live`, `none`, `upcoming` and the duration formats confirmed. `P0D` and duration for live or upcoming videos are not mentioned |

Channel handles: the 7 in `sources.yaml` match `ai-digest-2-PLAN.md` §3 exactly. `research.md`'s table lists all 7 without contradicting any. None is known wrong from the repo's sources, and none was verified in this run (F4).

## Findings

### F1 — `source_id` stores the handle instead of the channel id

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/core/collect.ts`, `collectChannel` (`insertItem`, `store.pendingIds`)
- **Detail**: Phase 1's contract says `source_id` is the "channel id, stable across handle renames", and `db.test.ts` uses `UC1`. Phase 3 passed `handle` to `sourceId` and `pendingIds`, and `collect.test.ts` queried by `"@a"`, so the suite pinned the drift. `ChannelEntry.channelId` was resolved and cached, then never used. No handoff mentioned this. Proven by a failing test: after a rename, `expected +0 to be 1` resolved rows. A `pending` row stays `pending` forever and that video is silently lost (test-plan Risk #2). The first live run would also have written the wrong identity into a lasting column. No database exists yet, so no migration is needed today.
- **Fix**: `collectChannel` uses `entry.channelId` for both; two new tests cover the stored value and the rename; test helpers now query by channel id.
- **Decision**: FIXED in bbbcf92

### F2 — The run's baseline deletes the collected database

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: `context/foundation/autonomous-run.env` `DB_LOCAL_RESET`; `context/foundation/autonomous-run.md` § 4; `.claude/skills/10x-autonomous-run/scripts/baseline.sh` `settle_db`
- **Detail**: The command itself is narrow: on a temporary directory it removed only `ai-digest.db`, `-wal` and `-shm`, leaving `channels.json` and a neighbouring file. But `baseline.sh` also calls `settle_db` unconditionally at its end, not only under `GATE_DB_TEST`, and the orchestrator runs it at preflight and after every ship. Reproduced from the script's own function on a temporary directory with `GATE_DB_TEST` empty: the database was deleted. So a gate touches `data/`. Row 4.11 allows the first live run locally, and the next baseline would then erase those items, the dedupe memory, and later the archive FR-014 keeps. `plan-review.md`'s "Confirmed: `settle_db` runs only with `GATE_DB_TEST` set" is wrong. Nothing is lost today, because `data/` does not exist here.
- **Fix**: `DB_LOCAL_RESET=""` in the `.env`, and § 4 records the reason and keeps the `rm -f` as a by-hand command. The skill's scripts were not edited, as `CLAUDE.md` forbids it.
  - Strength: Removes the destructive path at the only place this project owns, in the safe direction.
  - Tradeoff: Departs from the value Phase 4's contract named; both profile files still agree, so row 4.7 holds. A future gate writing to `data/` must clean up itself.
  - Confidence: HIGH — `DB_LOCAL_RESET` is read only by `baseline.sh`, and empty is its documented no-op.
  - Blind spot: The orchestrator's own expectations of a non-empty reset were not visible beyond `gates.md`; the maintainer should see this change in the PR.
- **Decision**: FIXED in bbbcf92; skill behaviour carried as a follow-up

### F3 — The outcome is unproven against the real source

- **Severity**: ⚠️ WARNING
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Success Criteria
- **Location**: `plan.md` rows 4.10, 4.11, 4.12; `src/core/youtube/doc-shaped-samples.ts`
- **Detail**: The real source is out of reach in this run: no key exists, the maintainer has not accepted one, and YouTube is not probed. These claims rest only on `doc-shaped-samples.ts`, written by hand from documentation: that real responses pass the `zod` schemas in `client.ts`; the `error.errors[].reason` mapping; that an empty uploads playlist looks like `items: []`; and that `collect` handles real data end to end, including this review's offline CLI run. Two have no evidence at all: that an API key is accepted for `playlistItems.list`, and that the first page is newest first, which `truncated` assumes. Behaviour of `upcoming` and `live` durations is also unobserved. Independent of the samples, and proven: migrations, store, dedupe, rollback, filter rules, config validation, exit codes, redaction of strings given to it, and that the code sends no disguised request.
- **Fix**: Not fixable in this run. The maintainer works through rows 4.10 to 4.12, and the PR states the outcome is unproven live. If the key is refused, `client.ts` is replaced.
  - Strength: Keeps the unknown visible at the moment of the merge decision.
  - Tradeoff: The merge can happen before any video is collected.
  - Confidence: HIGH — the gap is plain; what the live run will show is not.
  - Blind spot: How much of `client.ts` survives real responses.
- **Decision**: OPEN — does not block the merge line, by the step's rule

### F4 — The 7 channel handles are unverified

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `sources.yaml`, `youtube`
- **Detail**: Handles match plan §3 and nothing in the repo contradicts them, but this run verified none. A wrong handle fails loudly by name through `handle_not_found`.
- **Fix**: Row 4.11, first live run: all 7 channels must report ok.
- **Decision**: OPEN — pointer to row 4.11

### F5 — No test held the truncation warning

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `src/core/collect.test.ts`, "a full page of new videos with hasMore sets truncated"
- **Detail**: Phase 4 requires "A truncated channel prints a warning"; tests checked only the `truncated` flag.
- **Fix**: The test now asserts the warning; removing `log.warn` goes red.
- **Decision**: FIXED in bbbcf92

### F6 — Documentation does not settle three things the code assumes

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/core/youtube/client.ts`, `BATCH`, `lookupLengths`
- **Detail**: The pages read do not state a limit of 50 ids for `videos.list`, API-key access for `playlistItems.list`, or `P0D` for live and upcoming videos. An over-limit answer would fail that channel visibly, and `liveBroadcastContent` handles the rest independently of the duration.
- **Fix**: Check on the first live run; recorded in `follow-ups/review-fixes.md`.
- **Decision**: RECORDED

### F7 — Two small asymmetries in response validation

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/core/youtube/client.ts` `playlistSchema`; `src/core/filter.ts` `isTooOld`
- **Detail**: `publishedAt` is any string, and an unparseable date makes `isTooOld` false, so the row is kept rather than dropped: failing toward keeping an item, which is the safer side. `snippet.resourceId.videoId` is required but unused, so a response without it fails the channel, visibly.
- **Fix**: Revisit when recorded samples exist.
- **Decision**: RECORDED

### F8 — Redaction covers two encodings of the key

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/core/youtube/client.ts`, `secrets`
- **Detail**: `redact` covers the raw value and `encodeURIComponent`, while the URL is built with `searchParams`, which encodes a few characters differently. This matters only for a key holding such characters; Google's key format, per the fake keys modelled on it, does not appear to, but no real key was seen.
- **Fix**: None now.
- **Decision**: RECORDED

### F9 — Earlier sign-offs that this review contradicts

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `plan.md` row 4.8; `reviews/plan-review.md` Grounding; `src/core/youtube/doc-shaped-samples.ts`
- **Detail**: Row 4.8's seam sweep reported nothing stale, yet it missed F1 and an unused `Length` re-export in the samples. The plan review confirmed the `settle_db` claim that F2 disproves. Both stay as written, as a record of what was claimed then; `plan.md` carries an addendum.
- **Fix**: Removed the re-export; addendum added.
- **Decision**: FIXED in bbbcf92 (re-export) and in this step's commit (addendum)

### F10 — The roadmap still says `planning`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: `context/foundation/roadmap.md`, `### S-01` Status and the slice table
- **Detail**: The branch's sanctioned status sync set `planning`, and later steps did not move it. Left for the owning step, not hand-edited here.
- **Fix**: The archive or ship step syncs it.
- **Decision**: RECORDED

## Triage summary

Fixed: F1, F2, F5, F9 (4). Open, not blocking: F3, F4 (2). Recorded: F6, F7, F8, F10 (4). Triage was decided in place because the run has no human in the loop; reasons and reversal conditions are in `handoff.md` §6.

MERGE: CLEAR — both CRITICALs fixed in bbbcf92, suites green (79 passed), every automated criterion met; the outcome stays unproven live (rows 4.10 to 4.12) and the PR must say so
