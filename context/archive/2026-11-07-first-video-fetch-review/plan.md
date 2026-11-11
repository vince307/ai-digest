# First Video Fetch Review Fixes Implementation Plan

## Overview

Fix the seven code-review findings on the S-01 fetch engine (PR #4, merged at `e73e5a8`): dead video ids that stay `pending` forever, an empty uploads playlist that fails its channel, paths that resolve from the working directory, and four smaller defects in dates, counters, rule placement and a store query. Source and claim checks: `change.md`; evidence and options: `research.md`.

## Current State Analysis

- `lookupLengths` (`src/core/youtube/client.ts`) seeds every requested id with `"unknown"`, so an id that `videos.list` silently leaves out (observed: HTTP 200, id absent from `items`) looks the same as a premiere. `collectChannel` (`src/core/collect.ts`) stores it `pending`, and `pendingIds` (`src/core/db/items.ts`) re-selects it on every run without end.
- `listUploads` throws `empty_uploads` on any 2xx with no items, so a channel with no uploads fails every run (exit 1). The other channels are still collected.
- `defaultRunFetchDeps` (`src/core/run-fetch.ts`) uses `process.cwd()` for `sources.yaml` and `data/`; `main` (`src/core/cli.ts`) calls `process.loadEnvFile()` with no path. Started from another directory, the run exits 2. `defaultMigrationsDir` (`src/core/db/open.ts`) already anchors with `import.meta.url`.
- `isTooOld` (`src/core/filter.ts`) returns `false` for an unparseable date (`now - NaN > x` is `false`); `playlistSchema` accepts any string for `publishedAt` and `videoPublishedAt`.
- `resolvePending` returns `void`; `collectChannel` counts `report.resolved` even when the `UPDATE` changed no row.
- The zero-length rule is applied twice: `lookupLengths` skips `seconds === 0`, and `decideByLength` maps it to `pending`.
- `knownIds` prepares a statement inside the method and queries once per id.

## Desired End State

- A video `videos.list` does not return is never stored when fresh, and a `pending` row whose id comes back absent is deleted. Premieres and live streams (present, no usable length) stay `pending`. The per-channel log line shows both counts.
- A 2xx uploads page with `pageInfo.totalResults === 0` is an `ok` channel with 0 added; every other empty answer still fails the channel.
- `pnpm run fetch` (and `tsx src/core/cli.ts fetch`) reads `.env`, `sources.yaml` and `data/` from the repo root whatever the working directory, or from `AI_DIGEST_ROOT` when that variable is set in the process environment.
- Malformed dates fail the channel as `bad_response`; `isTooOld` throws on an unparseable date; `report.resolved` counts only rows that changed; the zero-length rule lives only in `decideByLength`; `knownIds` is one prepared statement and one query.
- Verify: the local gate green, Vitest = baseline (85) + the deltas below, and one live fetch run by impl-review on a temporary root.

### Key Discoveries:

- `videos.list` drops unknown ids with HTTP 200 (research, Finding 1, 2 live calls); no 404 was seen.
- A non-existent `UU…` playlist answers 404 `playlistNotFound`; a real zero-upload channel was not observable (research, Finding 2, `status: partial`).
- `process.loadEnvFile` fills variables that are not already set, so deleting `YOUTUBE_API_KEY` from a child's env does not keep the repo `.env` key out once `.env` is anchored (research, Finding 3). The spawned tests in `src/core/run-fetch.test.ts` (`describe("real entry point under tsx")`, `childEnv`) must set the root override.
- `pageInfo.totalResults` is present in `src/core/youtube/recordings/playlistItems.json`; the builder `playlistBody` (`src/core/youtube/doc-shaped-samples.ts`) does not emit it yet. `client.recorded.test.ts` fails if a builder invents a field the recordings lack, so adding `pageInfo` is allowed.
- `z.iso.datetime()` (zod 4.6.7) accepts the recorded `…Z` form and rejects `garbage`, `""` and `+01:00` offsets (research, Finding 4).
- `SELECT id FROM items WHERE id IN (SELECT value FROM json_each(?))` works on the bundled SQLite 3.53.4 (research, Finding 7).

## What We're NOT Doing

- No new `filter_status` value and no migration (see Autonomous decisions).
- No attempt limit for a premiere that stays `upcoming` forever: PRD FR-013 / Open Question 4 owns it.
- No `channels.list` `videoCount` check for a 404 `playlistNotFound`: only if a real empty channel is seen answering 404 (follow-up).
- Out of scope by the maintainer: ISO week/year durations, `redact` form-encoding, the English message of commit `c0beb12`.
- Not touched: handle cache expiry (S-02), digest membership via `seen_at` (S-05), data retention (S-04), `upcoming`/`live` duration observation (open archived follow-up).
- No profile change: the gate commands stay as they are, and the suite sets `AI_DIGEST_ROOT` itself.

## Implementation Approach

Three coarse `tdd` phases, each green on its own. Phase 1 fixes the small, local defects (4–7) and tightens the date schema that Phase 2 relies on. Phase 2 changes what `lookupLengths` reports (absence becomes a `Map` miss) and how `collectChannel` and `listUploads` treat dead ids and empty channels. Phase 3 anchors paths, moves the spawned tests onto the override, documents the variable, records follow-ups and runs the seam sweep. Phase 3 is last because it is the only one with a test-isolation hazard, and its deliberate break must be chosen so that no test can reach the repo's `.env` or `data/`.

Test isolation, every phase: `collect`, client, filter and store tests use the fake transport and temporary files or `:memory:`; the in-process `runFetch` tests inject a temporary `cwd`/`root`. No test calls `process.loadEnvFile` or `defaultRunFetchDeps`; the spawned tests set `AI_DIGEST_ROOT` to their temporary directory (Phase 3). Each phase proves it with a grep and an unchanged `data/ai-digest.db` modification time.

## Critical Implementation Details

- **Safe deliberate break in Phase 3.** Never break `resolveRoot`'s override: with the override ignored, a spawned test resolves to the repo root, reads the real `.env` (a real key), the real `sources.yaml`, may call YouTube and writes the real `data/`. Break the `.env` path or the `sources.yaml` join instead (Phase 3 success criteria); both keep every path inside temporary directories.
- **Delete inside the channel transaction.** The pending delete runs in the same `inTransaction` block as the inserts and resolves, after every network call for the channel succeeded, so a later failure in the channel writes and deletes nothing.

## Phase 1: Store and filter hygiene

Driver: tdd
Driver why: four small behaviour changes on pure functions and the store, each with a failing test that can lead it.
Full e2e in phase gate: no

### Overview

Findings 4, 5, 6 and 7, plus the `publishedAt` part of the archived follow-up "Check what the first live run did not show".

### Changes Required:

#### 1. Dates

**File**: `src/core/youtube/client.ts`, `src/core/filter.ts`

**Intent**: A malformed date is a format change (test-plan Risk #4): fail the channel loudly instead of treating the video as fresh. `isTooOld` throws on `NaN` as defence in depth, never returns a silent answer.

**Contract**: `playlistSchema` `snippet.publishedAt: z.iso.datetime()` and `contentDetails.videoPublishedAt: z.iso.datetime().optional()` (UTC `Z` only, no `offset: true`). A violation is the existing `bad_response` from `get`. `isTooOld(publishedAt, now, maxAgeDays): boolean` throws an `Error` naming the value when `Date.parse` gives `NaN`.

#### 2. Zero-length rule in one place

**File**: `src/core/youtube/client.ts`, `src/core/filter.ts`

**Intent**: The client reports API facts; `decideByLength` owns the product rule.

**Contract**: `lookupLengths` returns `{ seconds: 0 }` for a parsed zero duration of a `none` broadcast; it still returns `"unknown"` for `liveBroadcastContent !== "none"` (API vocabulary) and for an unparseable duration. `decideByLength` is unchanged and keeps its comment. Test "upcoming, live, PT0S and a missing id are unknown" changes for `zero` (`{ seconds: 0 }`) only; `gone` changes in Phase 2.

#### 3. `resolvePending` result and `report.resolved`

**File**: `src/core/db/items.ts`, `src/core/collect.ts`

**Intent**: The report says what really happened (Risk #2).

**Contract**: `resolvePending(id, durationSec, status): boolean`, `true` when `changes > 0`, like `insertItem`. `collectChannel` increments `resolved` only on `true`.

#### 4. `knownIds`

**File**: `src/core/db/items.ts`

**Intent**: Consistency with the other statements prepared once in `createItemStore`.

**Contract**: one statement prepared in `createItemStore`: `SELECT id FROM items WHERE id IN (SELECT value FROM json_each(?))`, bound to `JSON.stringify(ids)`; `knownIds([])` returns an empty set.

### Success Criteria:

#### Automated Verification:

- Vitest, baseline + at least 6 tests: the schema rejects `garbage`, `""` and a `+01:00` date in each of `publishedAt` and `videoPublishedAt` with `bad_response` and accepts the recorded `…Z` form; `isTooOld` throws on an unparseable date; `lookupLengths` returns `{ seconds: 0 }` for `PT0S` and `decideByLength` still makes it `pending`; `resolvePending` returns `false` for a non-pending row and for a missing id; `knownIds` returns the stored subset in one call and an empty set for `[]`
- Named `collect` test: a page with one malformed `publishedAt` fails that channel with reason containing `bad_response`, writes no row for it, and another channel in the same run is stored; a second named test: `report.resolved` stays 0 when the pending row was resolved between `pendingIds` and the transaction (simulated through the store)
- `client.recorded.test.ts` stays green: the recorded dates pass the tightened schema
- Deliberate break: loosen `publishedAt` back to `z.string()` and watch the malformed-date `collect` test go red, then make `resolvePending` return `true` always and watch the resolved-count test go red; restore both. Meta-check recorded in the handoff: the malformed-date test asserts the `bad_response` reason, so it goes red under the break even though `isTooOld` now throws (an assertion on "channel failed" alone would stay green and prove nothing about the schema)
- Isolation: `grep -rnE "loadEnvFile|defaultRunFetchDeps" src/core --include=*.test.ts` finds nothing, and `data/ai-digest.db`'s modification time (`stat -f %m`, if the file exists) is the same before and after the Vitest run
- Local gate green in contract order: `pnpm lint`, `pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests` (Bash sandbox disabled, contract run notes), `pnpm build`

---

## Phase 2: Dead ids and empty channels

Driver: tdd
Driver why: API-contract and collection behaviour with bug repros (a dead id re-queried forever, an empty channel failed) that failing tests on the fake transport and a real temporary database can lead.
Full e2e in phase gate: no

### Overview

Findings 1 and 2: absence from `videos.list` becomes a fact distinct from "present without a length", and an explicitly empty uploads playlist is no longer a failure.

### Changes Required:

#### 1. Absence in `lookupLengths`

**File**: `src/core/youtube/client.ts`

**Intent**: Stop conflating a dead id with a premiere.

**Contract**: `lookupLengths(ids): Promise<Map<string, Length>>` holds only ids present in some `items` response; an absent id is a `Map` miss. `"unknown"` keeps meaning "present, no usable length" (`upcoming`, `live`, unparseable duration). `Length` in `src/core/filter.ts` is unchanged. Test "upcoming, live, PT0S and a missing id are unknown" changes: `gone` is absent (`res.has("gone") === false`); rename the test to match.

#### 2. Store: delete a dead pending row

**File**: `src/core/db/items.ts`

**Intent**: Retire a pending row whose video is gone without a schema change.

**Contract**: `ItemStore.deletePending(id): boolean` — prepared once, `DELETE FROM items WHERE id = ? AND filter_status = 'pending'`, `true` when `changes > 0`. It never touches a decided row.

#### 3. Collection

**File**: `src/core/collect.ts`

**Intent**: Fresh absent ids are not stored (they are looked up again next run while still on the first page and younger than `max_age_days`, then stored `too_old`); pending absent ids are deleted. A lookup that asked for at least 2 ids and got no item back is treated as a broken answer.

**Contract**:
- `lengthOf` is replaced by an explicit `lengths.has(id)` check; a fresh, not-too-old id that is absent is skipped and counted in `unavailable`; a pending id that is absent is passed to `deletePending` inside the existing transaction and counted in `removed` only on `true`. `seen_at` of every remaining row is untouched.
- Guard: `lookupIds.length >= 2 && lengths.size === 0` throws before the transaction, failing the channel with a message naming `videos.list` and the number of ids asked (nothing written or deleted).
- `ChannelReport` `ok` gains `unavailable: number` and `removed: number`. The per-channel info line becomes `<handle>: <added> new, <resolved> resolved, <unavailable> unavailable, <removed> removed`; a `warn` line names the channel when `unavailable + removed > 0`.

#### 4. Empty uploads

**File**: `src/core/youtube/client.ts`, `src/core/youtube/doc-shaped-samples.ts`

**Intent**: Accept a legitimately empty channel on positive evidence only (Risk #4: an empty list is not read as "no news").

**Contract**: `playlistSchema` gains `pageInfo: z.object({ totalResults: z.number() }).optional()`. A 2xx with `items` absent or `[]` and `pageInfo.totalResults === 0` returns `{ videos: [], hasMore: false }`. Missing `pageInfo`, or `totalResults > 0` with no items, still throws `empty_uploads`. 404 `playlistNotFound` stays a failure. `playlistBody(videos, nextPageToken?, totalResults?)` emits `pageInfo` with `totalResults` (default: the number of videos) and `resultsPerPage: 50`, as the recording does.

### Success Criteria:

#### Automated Verification:

- Vitest, Phase 1 count + at least 7 tests: `lookupLengths` leaves an absent id out of the map and keeps `upcoming`/`live` as `"unknown"`; `deletePending` deletes a pending row and returns `false` for a decided or missing row; `listUploads` returns an empty list for `totalResults: 0`, throws `empty_uploads` for `items: []` with `totalResults > 0` and with no `pageInfo`; plus the integration tests below
- Named `collect` integration test on a real temporary database: a pending row whose id comes back absent is gone after one run, a pending `upcoming` row in the same channel stays `pending`, and every other row's `seen_at` is unchanged; the report shows `removed: 1`
- Named `collect` test: a fresh absent id is not stored and is looked up again on the next run; once older than `max_age_days` it is stored `too_old` without a lookup
- Named `collect` test: a lookup of 2 or more ids that returns no item fails the channel and leaves its pending rows in place
- Named tests: a channel with `totalResults: 0` is `ok` with 0 added and `runFetch` returns 0; the existing "uploads come back empty is failed and keeps its existing rows" test runs with `totalResults > 0` and still passes
- Deliberate break: make `lookupLengths` seed `"unknown"` for every requested id again and watch the dead-pending-row test go red, then make `listUploads` accept any empty `items` and watch the `totalResults > 0` test go red; restore both. Meta-check recorded in the handoff: the dead-row test reads the `items` table, not only the report counter, so it proves the row left the database
- Isolation: the grep and `data/ai-digest.db` modification-time check from Phase 1 hold
- Local gate green in contract order: `pnpm lint`, `pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled), `pnpm build`

---

## Phase 3: Repo-root anchor, docs and seam sweep

Driver: tdd
Driver why: the anchoring is absent and a spawned-CLI repro from a foreign working directory can fail first and lead it; the doc edits ride along.
Full e2e in phase gate: no

### Overview

Finding 3, plus the documentation for the new variable, the follow-ups this change leaves, and the sweep of seams the earlier phases left.

### Changes Required:

#### 1. Root resolution

**File**: `src/core/paths.ts` (new), `src/core/cli.ts`, `src/core/run-fetch.ts`

**Intent**: Cron can start the engine from any directory; tests and a future deployment layout can still point it elsewhere.

**Contract**:
- `resolveRoot(env: Record<string, string | undefined>, moduleUrl = import.meta.url): string` — `env.AI_DIGEST_ROOT`, trimmed, when non-empty (a relative value resolved against `process.cwd()`); otherwise `fileURLToPath(new URL("../../", moduleUrl))` from `src/core/paths.ts`, i.e. the repo root, matching the `defaultMigrationsDir` precedent.
- `cli.ts` `main`: check the command first (an unknown command returns 2 before any file is read), then compute `root = resolveRoot(process.env)` from the real process environment, then `process.loadEnvFile(join(root, ".env"))` ignoring only `ENOENT`, then `runFetch(defaultRunFetchDeps(root))`. `AI_DIGEST_ROOT` placed in `.env` has no effect, by construction.
- `RunFetchDeps.cwd` is renamed `root` (doc comment: directory holding `.env`, `sources.yaml` and `data/`); `defaultRunFetchDeps(root: string)`. The in-process `runFetch` tests pass their temporary directory as `root`.

#### 2. Spawned tests

**File**: `src/core/run-fetch.test.ts`

**Intent**: No spawned process may read the repo `.env`, `sources.yaml` or `data/`.

**Contract**: `childEnv(root)` deletes `YOUTUBE_API_KEY` and sets `AI_DIGEST_ROOT` to the test's temporary directory; every spawn uses it. New spawned tests run with `cwd` set to a second temporary directory: (a) the root holds a valid `sources.yaml`, `.env` with a fake key and a regular **file** named `data`, so `openDatabase` fails at directory creation: exit 2, stderr names the root's `data` path (the `ENOTDIR` from `mkdirSync`, a positive signal that the root's `.env` key passed the key check) and does not name `YOUTUBE_API_KEY`, no network is reached (the database opens before `collect`). Without the root `sources.yaml` and the positive `data` assertion the test is green before the anchor exists and under the deliberate break, proving nothing; (b) the root holds an invalid `sources.yaml`: exit 2, stderr names the root's `sources.yaml` path. Pure tests of `resolveRoot`: override, whitespace-only override ignored, relative override resolved, default equals `resolve(__dirname, "../..")`.

#### 3. Documentation and follow-ups

**File**: `AGENTS.md`, `.env.example`, `context/changes/first-video-fetch-review/follow-ups/review-fixes.md` (new)

**Intent**: Name the variable where `AGENTS.md` requires env variables to be listed, and carry what this change cannot close.

**Contract**:
- `.env.example`: a commented line naming `AI_DIGEST_ROOT`, saying it is read from the process environment before `.env` and has no effect inside `.env`; no value.
- `AGENTS.md`: `pnpm run fetch` works from any directory (paths resolve from the repo root or `AI_DIGEST_ROOT`); the `src/core/` list gains `paths.ts`; `.env.example` line names both variables. Leave the managed Next.js block untouched.
- Follow-ups, each with a `Trigger:` line: a real zero-upload channel answering 404 `playlistNotFound` → add a `channels.list` `videoCount` check (`Trigger: first channel with no uploads in sources.yaml`); a deleted pending row that reappears gets a new `seen_at`, and an abandoned premiere stays `pending` (`Trigger: S-05`, and FR-013 for the attempt limit); the cron line needs no `cd` (`Trigger: F-02`).
- No profile edit: gate commands unchanged; the suite sets `AI_DIGEST_ROOT` itself.

#### 4. Seam sweep

**File**: `src/core/**`

**Intent**: Remove what the earlier phases left behind.

**Contract**: no stale comment still describing old behaviour (e.g. "Paths resolve from the working directory", "a missing id is unknown", `lengthOf`, the `cwd` doc comment, the S-01 "Empty uploads" wording in comments); no duplicated root or date helper (`defaultMigrationsDir` may keep its own module-relative URL); no unused export left by the `Length`/`lengthOf` change.

### Success Criteria:

#### Automated Verification:

- Vitest, Phase 2 count + at least 6 tests: 4 pure `resolveRoot` tests and the 2 foreign-cwd spawned tests; the existing spawned tests still pass with the override
- Named spawned test from a foreign cwd: exit 2, stderr names the root's `data` path and does not name `YOUTUBE_API_KEY`, no `data/ai-digest.db` anywhere under either temporary directory; it is red before `resolveRoot` exists
- Named spawned test from a foreign cwd: exit 2, stderr names the root's `sources.yaml`
- Every `spawnSync` of `cli.ts` in `src/core/run-fetch.test.ts` passes an env with `AI_DIGEST_ROOT` set to a temporary directory (`grep -n "spawnSync" src/core/run-fetch.test.ts` matches only calls using `childEnv(`)
- Deliberate break (safe form only, see Critical Implementation Details): make `cli.ts` load `.env` with no path again and watch test (a) go red (key missing, stderr names it), then make `runFetch` join `sources.yaml` (only that join, never the `data/` joins: the in-process `runFetch` tests run with `process.cwd()` = the repo) onto `process.cwd()` and watch test (b) go red; restore both. Never break the override itself. Meta-check recorded in the handoff: under the first break the child's cwd is a temporary directory without `.env`, so the red proves the root `.env` was what supplied the key
- `.env.example` and `AGENTS.md` name `AI_DIGEST_ROOT`; `bash .claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` passes; `follow-ups/review-fixes.md` has 3 entries, each with a `Trigger:` line
- Seam sweep: no stale comment describing cwd-relative paths, a missing id as unknown or empty uploads as always failed; no duplicated root/date helper; no unused export (`grep -n "process.cwd" src/core/*.ts src/core/*/*.ts` finds no hit outside `src/core/paths.ts` and tests; `grep -n "lengthOf" src/core/collect.ts` finds nothing — the `lengthOf` builder in `src/core/youtube/doc-shaped-samples.ts` is a test fixture and stays)
- Isolation: the grep and `data/ai-digest.db` modification-time check from Phase 1 hold
- Local gate green in contract order: `pnpm lint`, `pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled), `pnpm build`

#### Manual Verification:

- [reviewer] One live fetch on a temporary root from a foreign cwd: `T=$(mktemp -d)`, copy `sources.yaml` into `$T`, symlink the repo `.env` as `$T/.env`, then from `/` run `AI_DIGEST_ROOT=$T <repo>/node_modules/.bin/tsx <repo>/src/core/cli.ts fetch` (sandbox disabled, network): exit 0, 7/7 channels ok, `$T/data/ai-digest.db` created, the repo `data/ai-digest.db` modification time unchanged; record the `unavailable`/`removed` counts; delete `$T`
- [human] After merge, drop any `cd` from the cron line and confirm the next scheduled run collects from the repo's `data/`
- [human] Confirm two decisions near the PRD's line: a dead `pending` row is deleted rather than kept with a terminal status (FR-014 archive), including the unguarded single-id case and the ≥ 2-dead-pending-rows channel failure (`## Known risks` 1–2), and a malformed date fails the whole channel rather than one video (NFR "błąd pojedynczej pozycji"; `## Known risks` 3); see Autonomous decisions

---

## Testing Strategy

### Unit Tests:

- `filter.ts`: `isTooOld` on `NaN`; `decideByLength` zero stays `pending`.
- Client on the fake transport: tightened dates, `{ seconds: 0 }`, absence as a `Map` miss, `totalResults` handling.
- Store on temporary files: `resolvePending` boolean, `deletePending`, `knownIds` single query.
- `resolveRoot` as a pure function.

### Integration Tests:

- `collect` on a real temporary database: dead pending row deleted, premiere kept, `seen_at` untouched, fresh absent id re-looked-up then aged into `too_old`, empty-lookup guard, empty channel `ok`, malformed date fails one channel only.
- Spawned `cli.ts` under `tsx` from a foreign cwd with `AI_DIGEST_ROOT` on a temporary directory.

### Manual Testing Steps:

1. Follow the `[reviewer]` row in Phase 3, then the `[human]` rows after merge.

## Performance Considerations

At most one extra `videos.list` call per channel per run while a dead fresh id is still on the first uploads page and younger than `max_age_days` (50 ids per call). `knownIds` drops from up to 50 queries to one.

## Migration Notes

None. `filter_status` keeps its four values; dead pending rows are deleted with the existing schema. If a later change needs a durable record of unavailable videos, it adds `0002_*.sql` rebuilding `items` with a populated-table proof test (profile § 4).

## Autonomous decisions

No decision below goes against the PRD's literal text. Two sit close to it and carry a `[human]` confirmation row (3.12).

- **Dead pending row: delete, not a terminal status.** Chosen: `deletePending` on a `pending` row whose id `videos.list` no longer returns (research option B). Rejected: a new `unavailable` status (option A) and an age bound on pending rows (option C). Why: FR-014 asks to keep "wszystkie streszczenia i transkrypty"; a `pending` row has neither — it was never accepted, summarised or transcribed — so deleting it loses nothing the archive requirement covers. Option A needs `0002_*.sql` rebuilding `items` (SQLite cannot alter the `CHECK` in `0001_items.sql`) with a populated-table proof test, teaches S-05 a fifth status, and retires an id for good if `videos.list` ever drops it wrongly; B is self-healing, because a deleted row still on the first page re-enters as fresh. Option C would retire an upcoming premiere whose date predates the limit (Risk #2) and contradicts S-01's "age on first sight only". Cost accepted: a wrongly dropped pending row that re-enters after `max_age_days` is stored `too_old`; the empty-lookup guard and the `removed` warning narrow and expose that case. Would change it: S-05 or FR-014 needing a durable record of videos that disappeared, or a real `videos.list` answer observed dropping live ids.
- **Malformed date: fail the channel, not one video.** Chosen: `z.iso.datetime()` in `playlistSchema` (a bad date is `bad_response` for the channel), plus `isTooOld` throwing on `NaN`. Rejected: skipping only the affected video with a warning, and a silent `true`/`false` from `isTooOld`. Why: YouTube's dates are machine-generated; one malformed date signals a format change that likely affects the whole page (Risk #4), and a per-video skip would turn that into warnings with exit 0 — the "run looks successful" failure Risk #4 names. A failed channel writes nothing, exits 1 and retries next run; the other channels are still collected, so the PRD NFR ("jeden run z błędem pojedynczej pozycji nadal kończy się dostarczonym digestem") holds at run level, though one item blocks its own channel. UTC `Z` only, no offsets: stored `published_at` strings stay comparable as text. Would change it: a real page observed with one bad date among good ones, or a channel blocked by one item for longer than `max_age_days`.
- **Absence signal.** Chosen: a `Map` miss in `lookupLengths`. Rejected: a third `Length` value `"missing"`. Why: `filter.ts` never needs to know about absence; only `collectChannel` acts on it. Would change it: a second caller of `lookupLengths` needing the distinction in a pure rule.
- **Empty-lookup guard.** Chosen: fail the channel when 2 or more ids were looked up and no item came back. Rejected: no guard (research: B is safe without it), and failing whenever every id is absent (a single dead id would then fail its channel every run). Why: an all-empty answer for several ids is more likely a broken response than several deletions at once, and it would delete pending rows. Would change it: a real channel losing several videos at once and failing on it.
- **Two counters.** Chosen: `unavailable` (fresh, not stored) and `removed` (pending, deleted), plus a warn line. Rejected: one combined counter. Why: they mean different things when debugging a mass drop. Would change it: nothing at this scale.
- **Empty uploads.** Chosen: only 2xx with `pageInfo.totalResults === 0` is "no uploads"; 404 `playlistNotFound` stays a failure. Rejected: any empty array as no news; 404 as empty. Why: Risk #4 wants positive evidence; 404 is indistinguishable from a stale cached playlist id. Reverses S-01's "Empty uploads" for that case only, on the maintainer's review. Would change it: a real zero-upload channel answering 404 (follow-up).
- **Root override.** Chosen: `AI_DIGEST_ROOT`, read from the real process environment before `.env`, with an `import.meta.url` default. Rejected: anchor alone (spawned tests would read the real `.env` and `data/`), `process.chdir`, a `cd` in cron (maintainer), a CLI flag (cron and tests both find an env var simpler). Would change it: the maintainer preferring a flag.
- **Rename `cwd` to `root`.** Chosen: rename in `RunFetchDeps`. Why: the field no longer means the working directory, and a stale name is exactly the seam the sweep is for. Would change it: nothing.
- **Phase shape.** Chosen: 3 phases, all `tdd`, as research proposed. Rejected: merging Phases 1 and 2 (Phase 2 needs Phase 1's schema and zero-length changes in place to keep its tests about absence only) and a separate `impl` docs phase (two doc lines ride with the code they describe). Would change it: Phase 2 proving too large for one agent.
- **Lessons file.** Absent in the foundation folder; nothing applied.

## Known risks

Recorded by `/10x-plan-review` (`reviews/plan-review.md`); accepted, not fixed, each confirmed by the `[human]` row 3.12.

1. **Single-id lookup is unguarded (F3).** The empty-lookup guard needs ≥ 2 ids. A run whose only lookup is one `pending` id (the common case: no new upload, one premiere waiting) and that gets a transient HTTP 200 with no `items` deletes that row. A still-upcoming premiere is present in `videos.list` (`liveBroadcastContent: upcoming`), so only a wrong answer deletes it. Recovery: the row re-enters as fresh while on the first uploads page and younger than `max_age_days`; otherwise it is stored `too_old` and lost to the digest. Exposure: the `warn` line naming the channel. Would change it: one observed transient empty answer → require absence on two runs (needs a column, i.e. a migration).
2. **Two dead pending rows and nothing else fail the channel until its next upload (F4).** With ≥ 2 pending ids all genuinely gone and no fresh id, the guard fails the channel (exit 1) on every run, deleting nothing, until a new upload makes `lengths.size > 0`. No data is lost; the run is red meanwhile. The guard's error message must name `videos.list` and the number of ids asked, so the maintainer can tell it from an outage.
3. **One malformed date blocks its channel while it stays on the first page (F5).** Up to 50 newer uploads later; the other channels still run. Accepted because YouTube dates are machine-generated (Risk #4). Would change it: a real page with one bad date among good ones.

## References

- Change and claim checks: `context/changes/first-video-fetch-review/change.md`
- Research: `context/changes/first-video-fetch-review/research.md`
- Format example and S-01 decisions: `context/archive/2026-11-07-first-video-fetch/plan.md`
- PRD: `context/foundation/prd.md` FR-001, FR-003, FR-013, FR-014, NFR, Open Question 4
- Test plan: `context/foundation/test-plan.md` §2 Risks #1, #2, #3, #4, #7
- Profile: `context/foundation/autonomous-run.md` §2, §4, §7, §8
- Code: `src/core/youtube/client.ts` (`playlistSchema`, `listUploads`, `lookupLengths`), `src/core/collect.ts` (`collectChannel`), `src/core/filter.ts` (`isTooOld`, `decideByLength`), `src/core/db/items.ts` (`createItemStore`), `src/core/run-fetch.ts` (`RunFetchDeps`, `defaultRunFetchDeps`, `runFetch`), `src/core/cli.ts` (`main`), `src/core/db/open.ts` (`defaultMigrationsDir`), `src/core/run-fetch.test.ts` (`childEnv`)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Store and filter hygiene

#### Automated

- [x] 1.1 Vitest baseline + at least 6 date, zero-length, `resolvePending` and `knownIds` tests — c5a2796
- [x] 1.2 Named `collect` tests: malformed date fails one channel as `bad_response`; `resolved` counts only real changes — c5a2796
- [x] 1.3 `client.recorded.test.ts` green under the tightened schema — c5a2796
- [x] 1.4 Deliberate break: loosened `publishedAt` and always-true `resolvePending` go red, restored, meta-check recorded — c5a2796
- [x] 1.5 Isolation: no `loadEnvFile`/`defaultRunFetchDeps` in tests, `data/ai-digest.db` mtime unchanged — c5a2796
- [x] 1.6 Local gate green in contract order — c5a2796

### Phase 2: Dead ids and empty channels

#### Automated

- [x] 2.1 Vitest Phase 1 count + at least 7 absence, `deletePending` and empty-uploads tests — dd5bd06
- [x] 2.2 Named integration: dead pending row deleted, premiere kept, others' `seen_at` unchanged — dd5bd06
- [x] 2.3 Named: fresh absent id not stored, looked up again, later stored `too_old` — dd5bd06
- [x] 2.4 Named: empty lookup of 2+ ids fails the channel and keeps pending rows — dd5bd06
- [x] 2.5 Named: `totalResults: 0` channel ok and exit 0; empty items with `totalResults > 0` still failed — dd5bd06
- [x] 2.6 Deliberate break: seeded `"unknown"` and any-empty-accepted go red, restored, meta-check recorded — dd5bd06
- [x] 2.7 Isolation: grep and `data/ai-digest.db` mtime check hold — dd5bd06
- [x] 2.8 Local gate green in contract order — dd5bd06

### Phase 3: Repo-root anchor, docs and seam sweep

#### Automated

- [x] 3.1 Vitest Phase 2 count + at least 6 `resolveRoot` and foreign-cwd spawned tests — 5208aa2
- [x] 3.2 Named spawned test: foreign cwd reads the root `.env`, exit 2, no database — 5208aa2
- [x] 3.3 Named spawned test: foreign cwd reads the root `sources.yaml`, exit 2 — 5208aa2
- [x] 3.4 Every `cli.ts` spawn sets `AI_DIGEST_ROOT` to a temporary directory — 5208aa2
- [x] 3.5 Deliberate break: cwd `.env` and cwd `sources.yaml` go red, override never broken, restored, meta-check recorded — 5208aa2
- [x] 3.6 `AGENTS.md` and `.env.example` name `AI_DIGEST_ROOT`, rule files valid, 3 follow-ups with `Trigger:` — 5208aa2
- [x] 3.7 Seam sweep: no stale comments, duplicated helpers or unused exports from earlier phases — 5208aa2
- [x] 3.8 Isolation: grep and `data/ai-digest.db` mtime check hold — 5208aa2
- [x] 3.9 Local gate green in contract order — 5208aa2

#### Manual

- [x] 3.10 [reviewer] Live fetch on a temporary root from a foreign cwd: 7/7 ok, repo `data/` untouched — impl-review (exit 0, 7/7, 350 new, 0 unavailable, 0 removed)
- [x] 3.11 [human] Drop `cd` from the cron line after merge and confirm the next run — decyzja właściciela 2026-11-11: zastąpione — harmonogram (i linię crona) robi S-07; follow-up #6 z triggerem S-07
- [x] 3.12 [human] Confirm: dead pending rows deleted (FR-014) and malformed date fails the channel (NFR) — decyzja właściciela 2026-11-11: potwierdzone
