# First Video Fetch Implementation Plan

## Overview

Build the first working piece of the engine: the operator lists YouTube channels and filters in `sources.yaml`, runs `pnpm run fetch`, and new videos land in a local SQLite database, with no duplicates, no silent loss and no digest. This is roadmap S-01, covering the YouTube half of PRD FR-001 and the manual half of FR-003. It also settles PRD Open Question 3 (where video length comes from) and starts test-plan §3 Phase 1 (Risk #2).

## Current State Analysis

The repo is the untouched Next.js template: `src/app/` only, no `src/core/`, no CLI, no database, no test runner, no `.env.example`, no `sources.yaml`. `package.json` has only `next`, `react`, `react-dom` as dependencies. `context/foundation/lessons.md` does not exist and `context/archive/` holds no slice, so no lesson or prior pattern applies.

Research (`research.md`, status `partial`) observed no working feed and no Data API response. All 14 requests to the real channel feeds failed, and plan §3's handle regex found the wrong channel on 2 of 7 pages and nothing on the other 5. Everything said here about Data API behaviour comes from Google's published documentation.

## Desired End State

- `sources.yaml` at the repo root holds plan §3's channels and filters; a bad file fails with an error naming the field.
- `pnpm run fetch` collects each channel's new videos into `data/ai-digest.db`, records every video seen with a `filter_status`, and prints a per-channel summary.
- A second run adds zero rows. A failed channel keeps the other channels' rows, is named in the output, and makes the command exit non-zero. An empty result is never reported as "no news" when a channel failed.
- A video of unknown length stays `pending` and is decided on a later fetch.
- The key value never appears in logs or errors.
- All of this is proven offline. Live proof is a `[human]` row, because no key exists yet.

**Verify:** the local gate is green with new Vitest suites, and `pnpm run fetch` without a key exits non-zero and names `YOUTUBE_API_KEY`.

### Key Discoveries:

- `playlistItems.list` documentation: `maxResults` is 0 to 50, default 5, 1 quota unit. `snippet.publishedAt` is when the item was added to the playlist, and `contentDetails.videoPublishedAt` is when the video was published. Ordering beyond `snippet.position` is not documented, and API-key access for public playlists is not stated on that page. Both go to the live row.
- `pnpm fetch` is a built-in pnpm command, so the script must always be invoked as `pnpm run fetch`.
- `tsconfig.json` `include` covers `**/*.ts`, so `next build` type-checks `src/core/`, tests and `vitest.config.ts`. A type error in a test fails the build gate.
- `tsx` pulls `esbuild`, whose ignored build script makes `pnpm add` print `ERR_PNPM_IGNORED_BUILDS`. `allowBuilds: { esbuild: false }` clears it (research, observed).
- `process.loadEnvFile` is typed in the installed `@types/node` 20.19.43.
- `better-sqlite3` 13.0.3 has no install script and loaded on darwin (research). Not yet proven: running under Vitest, `ON CONFLICT`, WAL, rollback, and whether `@types/better-sqlite3` matches. Phase 1 proves them. A scratch check at plan time was denied by the permission layer, so they remain open until then.

## What We're NOT Doing

- Blogs: `blogs` is validated in the config and otherwise ignored until S-09.
- Daily or cron scheduling (S-07), `add-source` (S-02), transcripts (S-03), summaries (S-04), digests (S-05).
- `transcript_status`, `summaries`, `digests`: later slices add them with their own migrations.
- RSS, `rss-parser`, page scraping, `yt-dlp`, a browser `User-Agent`, varied request shapes, or third-party fetchers.
- Retries inside a run: the next fetch is the retry. S-08 owns retry limits for failed items.
- Paging past the first 50 uploads of a channel: overflow is reported, not followed.
- Expiring `pending` rows: a removed video stays `pending`, at negligible cost (1 unit per 50 ids).
- `pino`: plain stdout and stderr through an injected logger are enough for now.
- Hand edits to `context/foundation/test-plan.md` and `roadmap.md` content: their skills own them (the roadmap status sync is the sanctioned exception).

## Implementation Approach

Four vertical phases, each green alone: the store (`impl`), pure config and filter decisions (`tdd`), YouTube client plus collection on a real database (`tdd`), then the CLI, docs and profile (`impl`). Network, clock and logger are injected, so every test is offline and deterministic. `src/core/` uses relative imports and never imports Next.js, so it runs from cron without a server.

**Semantics fixed by this plan.** With `min_duration_sec: 180`, `max_age_days: 10` and now = `2026-11-07T06:00:00Z`:

| Case | Published | Length | `filter_status` |
|---|---|---|---|
| First sight, exactly at the age limit | `2026-10-28T06:00:00Z` | 600 s | `accepted` |
| First sight, one second older | `2026-10-28T05:59:59Z` | not looked up | `too_old` |
| First sight, exactly the minimum | recent | 180 s | `accepted` |
| First sight, one second short | recent | 179 s | `too_short` |
| First sight, zero length | recent | 0 s | `pending` |
| First sight, `upcoming` or `live` | any not too old, including future | any | `pending` |
| First sight, missing from `videos.list` | recent | none | `pending` |
| Later fetch of a `pending` row, now 30 days old | old | 600 s | `accepted`, never `too_old` |
| Later fetch of a `pending` row | any | 100 s | `too_short` |
| Later fetch of a `pending` row | any | still unknown | `pending` |
| Row already decided | any | any | unchanged, not looked up |

"New" means the video id has no row in `items`. Age is decided only on first sight.

## Critical Implementation Details

- **Network before the transaction.** One channel: resolve, list, look up lengths, then write everything in one synchronous transaction. Any failure before or during the write leaves that channel with no change and does not touch other channels.
- **Key leakage (Risk #7).** The Data API takes `key=` in the URL, so a raw `fetch` error may contain it. The client never lets a caught message through unredacted, and API error bodies are reduced to HTTP status plus the `error.errors[].reason` value.
- **Request shape.** Only `https://www.googleapis.com/youtube/v3/` is called, with no custom `User-Agent` or browser-like headers.

## Phase 1: Test runner and item store

Driver: impl
Driver why: scaffolding plus the first migration; the runner must exist before any test can lead.
Full e2e in phase gate: no

### Overview

Install Vitest and the SQLite driver, create the migration runner and `items`, and prove on a real temporary file that writes are idempotent and atomic. This creates the project's first gate suite. **Exact command: `node_modules/.bin/vitest run --passWithNoTests`**, unchanged from the contract's local gate but now measuring real tests. The orchestrator carries it; Phase 4 writes the profile.

### Changes Required:

#### 1. Dependencies and runner

**File**: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `vitest.config.ts`

**Intent**: Add the runner and driver, and only those. Pin what works.

**Contract**: `better-sqlite3` 13.0.3 in `dependencies`; `vitest` 5.1.0 (test plan §4) and `@types/better-sqlite3` in `devDependencies`. If that types package does not match the runtime under `tsc`, pin the nearest version that does and record it. Add `allowBuilds` entries only for what the install names, and check the install's exit code directly, not through a pipe. `vitest.config.ts`: node environment, `include: ["src/core/**/*.test.ts"]`.

#### 2. Migration runner

**File**: `src/core/db/open.ts`

**Intent**: One entry point that opens or creates a database file ready for use, so no caller can see an unmigrated schema.

**Contract**: `openDatabase(path: string): Database` creates parent directories, sets WAL and a 5000 ms busy timeout, applies pending migrations. `migrate(db, migrationsDir): number` returns how many were applied. Files match `NNNN_name.sql`, numbered from 0001 without gaps; each file and its `PRAGMA user_version` bump run in one transaction. It throws on a gap, a bad name, or a database newer than the code. The directory is resolved from the module (`fileURLToPath(new URL("./migrations/", import.meta.url))`), never from the working directory.

#### 3. Schema

**File**: `src/core/db/migrations/0001_items.sql`

**Intent**: The single record of what has been seen. Rejected videos are stored too, so they are not looked up again and the dedupe is visible.

**Contract**: `items` with `id TEXT PRIMARY KEY` (bare video id), `source_id TEXT NOT NULL` (channel id, stable across handle renames), `title`, `url`, `published_at`, `seen_at` all `TEXT NOT NULL`, `kind TEXT NOT NULL CHECK (kind IN ('video','post'))`, `duration_sec INTEGER` (NULL = unknown), `filter_status TEXT NOT NULL CHECK (filter_status IN ('pending','accepted','too_short','too_old'))`. Index on `(source_id, filter_status)`.

#### 4. Item store

**File**: `src/core/db/items.ts`

**Intent**: The only module with SQL for `items`.

**Contract**: `createItemStore(db)` returns the methods below, and this object is the `store` that `collect` receives. `insertItem(item): boolean` uses `ON CONFLICT(id) DO NOTHING` and returns whether a row was written; `knownIds(ids): Set<string>`; `pendingIds(sourceId): string[]`; `resolvePending(id, durationSec, status): void` updates only rows still `pending`; `inTransaction(fn)` wraps `db.transaction`.

### Success Criteria:

#### Automated Verification:

- `node_modules/.bin/vitest run --passWithNoTests`: baseline measures nothing (`unit OK ?`); + at least 7 tests in `src/core/db/`, all on a real temporary file: fresh migrate reaches `user_version` 1; a second migrate applies 0; a gap and a newer database both throw; the CHECK rejects a bad `filter_status`; a duplicate `insertItem` writes nothing and leaves the row unchanged; a throw inside `inTransaction` rolls back every write; WAL is on
- `resolvePending` on a row that is not `pending` changes nothing, covered by a named test
- Deliberate break: remove `ON CONFLICT(id) DO NOTHING` and watch the duplicate test go red, then remove the `user_version` bump and watch the second-migrate test go red; restore both. Meta-check recorded in the handoff: the first must fail on the conflict path, not on setup
- `pnpm install --frozen-lockfile` exits 0 with no `ERR_PNPM_IGNORED_BUILDS`, exit code read directly
- Local gate green in contract order: `pnpm lint`, `pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests`, `pnpm build`

---

## Phase 2: Config and filter decisions

Driver: tdd
Driver why: implementation is absent and these are pure rules with boundary cases a failing test can lead.
Full e2e in phase gate: no

### Overview

Load and validate `sources.yaml`, parse ISO 8601 durations, and decide `filter_status` per the semantics table. The handoff quotes the first RED assertion.

### Changes Required:

#### 1. Config contract (S-02 inherits it)

**File**: `src/core/config/sources.ts`, `sources.yaml`, `package.json`

**Intent**: Validate the operator's file once, with errors that name the field. Track plan §3's start list as the real config.

**Contract**: `loadSources(path): Sources`, using `yaml` and `zod` (both added to `dependencies`). `youtube: [{ handle }]` is required, each handle matches `^@[A-Za-z0-9._-]+$`, and duplicates are rejected. `filters: { min_duration_sec, max_age_days }` are required positive integers. `blogs: [{ url }]` is optional, validated, ignored. Unknown top-level keys are rejected. `sources.yaml` keeps plan §3's channels, blogs, filters and comments, except that the "skip Shorts" comment must not promise more than the filter does (see Autonomous decisions).

#### 2. Duration parser and filter

**File**: `src/core/filter.ts`

**Intent**: One pure place for the rules, so `collect` holds no decision logic.

**Contract**:

```ts
type Length = { seconds: number } | "unknown";
parseIsoDuration(value: string): number | null;
isTooOld(publishedAt: string, now: Date, maxAgeDays: number): boolean; // strictly older than the limit
decideByLength(length: Length, minDurationSec: number): "accepted" | "too_short" | "pending";
```

A zero length counts as unknown. `PT15M33S` = 933, `PT1H` = 3600, `P1DT2H3M4S` = 93784, `P0D` and `PT0S` = 0; `15:33`, `P`, `PT` and the empty string = `null`.

### Success Criteria:

#### Automated Verification:

- Vitest: Phase 1 count + at least 15 tests covering every filter case in the semantics table that does not need a database, every duration literal above, and config errors that name the offending field (missing `filters`, zero `min_duration_sec`, handle without `@`, duplicate handle, unknown top-level key, bad `blogs` url)
- A named test loads the tracked `sources.yaml` and finds plan §3's 7 handles and filters `180` and `10`
- Deliberate break: change `>=` to `>` in `decideByLength` and watch the 180 s case go red, then make `isTooOld` inclusive and watch the exact-limit case go red; restore both. Meta-check recorded in the handoff: expectations come from the semantics table, not copied from the code
- Local gate green in contract order: `pnpm lint`, `pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests`, `pnpm build`

---

## Phase 3: YouTube client and collection

Driver: tdd
Driver why: implementation is absent and the API contract and Risk #2 (test-plan) are provable by failing tests on a fake transport and a real database.
Full e2e in phase gate: no

### Overview

Call the three documented Data API endpoints behind an injected `fetch`, cache handle resolution, and compose client, filter and store into `collect`, proving no duplicates and no loss (test-plan Risk #2, S-01 share of Risks #4 and #7). "Exactly one digest" stays with S-05. The handoff quotes the first RED assertion.

### Changes Required:

#### 1. Client

**File**: `src/core/youtube/client.ts`

**Intent**: Turn three endpoints into typed results. Anything unexpected is an error, never an empty list.

**Contract**: `createYouTubeClient({ apiKey, fetch })`, with `fetch` required so no test can reach the network by accident.

- `resolveHandle(handle)`: `channels.list?part=contentDetails&forHandle=`; returns `{ channelId, uploadsPlaylistId }`; an empty result throws naming the handle.
- `listUploads(playlistId)`: `playlistItems.list?part=snippet,contentDetails&maxResults=50`, first page only; returns `{ videos: [{ id, title, publishedAt }], hasMore }`. `publishedAt` is `contentDetails.videoPublishedAt`, falling back to `snippet.publishedAt` when absent. A 2xx response with empty `items` throws `YouTubeError` with reason `empty_uploads`, so an empty answer is a channel failure and never "no new videos" (test-plan Risk #4).
- `lookupLengths(ids)`: `videos.list?part=contentDetails,snippet` in batches of 50; returns `Map<id, Length>`. `liveBroadcastContent` other than `none`, a zero or unparseable duration, or an id missing from the response are all `"unknown"`.

Responses are validated with `zod`. Non-2xx, network errors, timeouts (`AbortSignal.timeout(30000)`) and shape mismatches throw `YouTubeError` with an HTTP status and `reason`, and every message passes through redaction of the key value. `YouTubeError` never carries the caught error as `cause` or in any other property, because printing the error object would print the raw URL.

#### 2. Channel cache

**File**: `src/core/youtube/channel-cache.ts`

**Intent**: Resolve each handle once (plan §3), so the regular run spends no quota on it. S-02 reuses this.

**Contract**: `data/channels.json` maps handle to `{ channelId, uploadsPlaylistId }`, written atomically (temporary file, then rename). A missing file is an empty cache; a corrupt one logs a warning and is treated as empty.

#### 3. Samples

**File**: `src/core/youtube/doc-shaped-samples.ts`

**Intent**: Response bodies for tests. No key exists to record real ones, and test plan §2 lists hand-written samples as an anti-pattern for Risk #4, so they must say what they are.

**Contract**: The file header states they are shaped from Google's documentation and NOT recorded; a follow-up replaces them.

#### 4. Collection

**File**: `src/core/collect.ts`

**Intent**: Process every channel independently per the semantics table and report honestly.

**Contract**:

```ts
collect(deps: { sources; client; store; cache; now: () => Date; log }): Promise<CollectReport>;
type ChannelReport =
  | { handle: string; status: "ok"; added: number; accepted: number; tooShort: number; tooOld: number; pending: number; resolved: number; truncated: boolean }
  | { handle: string; status: "failed"; reason: string };
```

A new row has `kind: "video"` and `url: https://www.youtube.com/watch?v=<id>`. Lengths are looked up only for new videos that are not too old, plus that channel's existing `pending` rows, and `videos.list` is skipped when there are none. `truncated` is true when `hasMore` holds and every video on the page is new and not too old. Lookups run per channel, which keeps failures isolated.

### Success Criteria:

#### Automated Verification:

- Vitest, client, Phase 2 count + at least 8 tests: each endpoint's URL and parameters; only the `googleapis.com/youtube/v3/` host is called and no `User-Agent` is set; non-2xx, network error, shape mismatch and empty `items` each throw; an empty `forHandle` result names the handle; `videoPublishedAt` is preferred over `snippet.publishedAt`; 51 ids make 2 `videos.list` calls; `upcoming`, `live`, `PT0S` and a missing id are `"unknown"`
- Key redaction test: a fake transport throws an error containing the full URL and another returns an error body echoing the key; the key value appears in neither the thrown message, nor `util.inspect(error)`, nor anything logged
- Vitest, integration on a real temporary database with a fake transport, + at least 8 tests: every database case in the semantics table; a second identical run adds zero rows and leaves `seen_at` unchanged with the clock advanced; channel B returning 500 keeps channel A's rows, and the next run adds B's with no duplicates of A; a `videos.list` failure writes nothing for that channel; a store failure mid-channel rolls back only that channel; a `pending` row past the age limit resolves to `accepted`, never `too_old`; all channels failing reports each failure; a channel whose uploads come back empty is reported as failed and keeps its existing rows; a full page of new videos with `hasMore` sets `truncated`
- Cache test: a second run makes no `channels.list` call, and a corrupt cache file re-resolves with a warning
- Deliberate break: make `listUploads` return an empty list on non-2xx and watch the failed-channel test go red, then remove redaction and watch the key test go red, then drop the transaction and watch the rollback test go red; restore all. Meta-check recorded in the handoff: the fake's error really contains the key, otherwise the redaction test proves nothing
- Local gate green in contract order: `pnpm lint`, `pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests`, `pnpm build`

---

## Phase 4: `pnpm run fetch`, docs and profile

Driver: impl
Driver why: thin composition, config and documentation glue over logic already proven; includes the profile edit and the seam sweep.
Full e2e in phase gate: no

### Overview

Wire the command, make exit codes usable from cron, document the variable, and bring the rule files and the run profile in line with what now exists.

### Changes Required:

#### 1. CLI

**File**: `src/core/cli.ts`, `src/core/run-fetch.ts`, `package.json`

**Intent**: A thin entry point with no Next.js dependency. Validate config and key before touching the database, so a keyless run has no side effects.

**Contract**: Script `"fetch": "tsx src/core/cli.ts fetch"`, with `tsx` in `dependencies` because cron runs it on the server; add `allowBuilds.esbuild: false` if the install names it. `runFetch(deps): Promise<number>` lives in `src/core/run-fetch.ts`, so tests can import it without running the command; `cli.ts` only reads the command name, calls it and sets the exit code. Order: load `.env` (`process.loadEnvFile`, ignoring only `ENOENT`), load `sources.yaml`, check `YOUTUBE_API_KEY`, open `data/ai-digest.db`, collect, print. Paths resolve from the working directory, which `pnpm run` sets to the package root.

Exit codes: `0` all channels ok; `1` at least one channel failed; `2` nothing ran (bad config, missing or empty key, a database that cannot be opened or migrated, unknown command). Any error reaching `cli.ts` prints its message only, never the object or a stack trace, and exits 2. Output is English, one line per channel plus a summary. "No new videos" prints only when every channel succeeded. A truncated channel prints a warning.

#### 2. Environment and rule files

**File**: `.env.example`, `AGENTS.md`

**Intent**: Track the first variable as `AGENTS.md` requires, and stop the rule file from describing a repo that no longer exists.

**Contract**: `.env.example` lists `YOUTUBE_API_KEY=` with no value and a comment on what it is for. `AGENTS.md`: `src/core/` is the engine location and exists; add `pnpm run fetch` (warning that `pnpm fetch` is pnpm's own command) and the Vitest command; drop "No test runner"; add `sources.yaml`. Leave the managed Next.js block untouched.

#### 3. Profile change

**File**: `context/foundation/autonomous-run.md`, `context/foundation/autonomous-run.env` (kept in step, per the step prompt's exception to `AGENTS.md`'s foundation rule)

**Intent**: The next run must see the real gate and database.

**Contract**:

- § 2 and `GATE_UNIT`: `node_modules/.bin/vitest run --passWithNoTests`, dropping the not-installed branch and its comment. `GATE_DB_TEST` stays empty, because database tests live in Vitest.
- § 2 and `POST_MIGRATION_CMD`: none, because migrations apply when the CLI opens the database.
- § 4 and `DB_*`: `DB_PROVIDER="sqlite"`; `DB_LOCAL_PROBE` empty, because a file database has nothing to answer; `DB_LOCAL_RESET="rm -f data/ai-digest.db data/ai-digest.db-wal data/ai-digest.db-shm"`; `DB_MIGRATIONS_DIR="src/core/db/migrations"`; naming `NNNN_name.sql`; no hosted instance. Rules: forward-only, one transaction per file, and a migration altering an existing table needs a proof test on a populated table. Note that the reset deletes locally collected items and tests never touch that file.
- § 7: fixtures are `src/core/youtube/doc-shaped-samples.ts`, and `YOUTUBE_API_KEY` is an env name only.
- § 10 and `RULE_PATH_ALLOW`: remove `src/core`.

#### 4. Follow-ups

**File**: `context/changes/first-video-fetch/follow-ups/review-fixes.md`

**Intent**: Carry what this slice cannot finish to the moment it matters.

**Contract**: One entry each, with a `Trigger:` line: replace doc-shaped samples with recorded ones (`Trigger: first live run`); data retention against FR-014 (`Trigger: S-04`); confirm the server's `better-sqlite3` prebuild (`Trigger: F-02`); digest membership must not rely on `seen_at`, and a resolved `pending` row keeps the title and date of first sight (`Trigger: S-05`); update test-plan §3 Phase 1 status and §6 cookbook through the owning skill (`Trigger: /10x-test-plan --refresh`); assess YouTube's Terms of Service for `yt-dlp` and page access, which research could not read (`Trigger: S-03`).

### Success Criteria:

#### Automated Verification:

- Vitest, Phase 3 count + at least 5 tests in `src/core/run-fetch.test.ts`: `runFetch` returns `0`, `1` and `2` for the three outcomes, with `2` covering an empty `YOUTUBE_API_KEY=` and a failing `openDatabase`; "no new videos" is absent from the output when a channel failed
- Vitest spawns the real entry point with `tsx` from a temporary working directory holding a valid `sources.yaml`, with `YOUTUBE_API_KEY` removed from the child's environment: exit code 2, stderr names `YOUTUBE_API_KEY`, and no `data/ai-digest.db` appears there. The spawn makes no network call. Spawning tests set an explicit timeout of at least 30 s, because Vitest's default 5 s can flake under load
- Vitest spawns `tsx` to call `openDatabase` on a temporary path: `user_version` is 1, proving the module-relative migrations path outside Vitest's module loader
- Deliberate break: make `runFetch` return `0` when a channel failed and watch the exit-code test go red; restore. Meta-check recorded in the handoff: the spawned-process test proves the real script path, while `runFetch` tests alone would not
- `git diff --stat main -- src/app` is empty, and `grep -rEl "from ['\"](next|react)" src/core` finds no Next.js or React import in the engine
- After `git add` of the phase's files, `git ls-files .env.example sources.yaml` lists both, and `git check-ignore data/ai-digest.db data/channels.json` lists both
- `bash .claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` passes with `src/core` removed from `RULE_PATH_ALLOW`, and `autonomous-run.md` and `autonomous-run.env` agree on `GATE_UNIT`, `DB_PROVIDER`, `DB_LOCAL_RESET` and `DB_MIGRATIONS_DIR`
- Seam sweep: no duplicated helpers across `src/core/` (date, redaction, file writing), no stale comments or TODOs from earlier phases, no unused dependency in `package.json`, and `.env.example`, `AGENTS.md` and the profile name the same paths as the code
- Local gate green in contract order: `pnpm lint`, `pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests`, `pnpm build`

#### Manual Verification:

- [human] Before merging this slice's PR, decide whether to accept a Google Cloud project and `YOUTUBE_API_KEY` (free, default 10,000 units per day). This answers PRD Open Question 3 and departs from plan §2 (RSS) and plan §3 (page regex). Without the key: config validation, migrations and the whole offline test suite still work, and `pnpm run fetch` exits 2 naming the variable, but no videos are collected. If refused, see "Key refused" under Autonomous decisions
- [human] With the key in `.env`, run `pnpm run fetch` twice on the server or locally: the first run shows all 7 channels ok, the second adds 0 rows. Check that an API key is accepted for `playlistItems.list`, that the first page is newest first, and what `duration` returns for `upcoming` and `live` videos
- [human] Record real API responses (with the key removed) to replace `src/core/youtube/doc-shaped-samples.ts`, so that test plan §2's Risk #4 anti-pattern no longer applies
- [human] Decide before S-04 how YouTube Developer Policies III.E.4 (30 days, then delete or refresh) fits PRD FR-014's lasting archive, since `items.title` and `items.duration_sec` come from the API. S-01 stores them regardless

---

## Testing Strategy

### Unit Tests:

- `src/core/filter.ts`, config validation, and client response handling behind a fake transport.
- Key edge cases: the exact age and length boundaries, zero and unparseable durations, premieres.

### Integration Tests:

- `collect` with a fake transport on a real temporary SQLite file: re-fetch, partial failure, rollback, `pending` resolution. Cheapest real signal for Risk #2 per test plan §2.
- Real process spawns for the CLI's keyless path and migrations under `tsx`.

### Manual Testing Steps:

1. Follow the `[human]` rows in Phase 4 in order. Nothing else needs a person.

## Performance Considerations

Quota is not a constraint: about 14 units per daily fetch for 7 channels (one `playlistItems.list` and at most one normal `videos.list` each), plus 1 per uncached handle, against a default 10,000. This is above research's estimate of about 8, because lookups are per channel for failure isolation.

## Migration Notes

`0001_items.sql` is the first schema and creates a new table, so no populated-table proof applies yet. There is no hosted instance and no existing data. Later slices add columns and tables with additive migrations.

## Known risks

Recorded by the plan review. Each is accepted for this slice, and the implementer does not need to solve it.

- **The slice's outcome is not proven live.** Every automated row can be green while no video has ever been collected, because the maintainer has not accepted a key. The PR must say so, and rows 4.10 and 4.11 stay open. If the key is refused, `src/core/youtube/client.ts` is replaced and the rest stands.
- **A `pending` row resolved later (S-05).** `seen_at` stays at first sight, so a digest boundary based on `seen_at` would skip a premiere that became `accepted` after the previous digest (test-plan Risk #2). `resolvePending` also leaves `title` and `published_at` as first seen, so a premiere's digest line may show stale values. S-01 has no reader of either; the follow-up carries both to S-05.
- **Stale handle cache.** `data/channels.json` never expires. A handle moved to another channel keeps following the old one, and a removed channel fails on every run with a named reason. Deleting the file is the remedy. S-02 owns any better answer.
- **Install may be denied.** The plan-time scratch install was denied by the permission layer. If the Phase 1 install is denied too, the phase returns `STATUS: BLOCKED` and does not route around it.

## Autonomous decisions

No decision below goes against the PRD's literal text. FR-001 and FR-003 are delivered in part, as `change.md` records: blogs and the daily schedule belong to S-09 and S-07. The departures are from plan §2 and §3, and they are named in the first `[human]` row.

- **Length source (PRD Open Question 3).** Chosen: Data API `videos.list`. Rejected: watch-page scraping (undocumented, needs the behaviour the permission layer denied) and `yt-dlp` first (depends on F-01). Why: documented, free, batched. Would change it: the maintainer refusing a key (see below).
- **Listing source.** Chosen: `playlistItems.list`. Rejected: RSS from plan §2. Why: the key is needed anyway for length, RSS is undocumented and failed on all 14 requests to real channels in one probe from one machine, cause not established, and it adds a dependency this slice would use for nothing else. That probe does not show RSS is gone; the stronger reason is that the key is needed for length. Cost: without a key nothing is collected, whereas RSS would list videos without length, if the feed worked. Would change it: the maintainer refusing a key, or evidence that the feed is stable and `playlistItems` ordering is unusable.
- **Key refused.** Chosen for the plan: build with the key, and keep the swap cheap, because `collect` depends only on the client's three methods. Rejected: building both paths now. If refused, the maintainer chooses: RSS for listing with `yt-dlp` for length after F-01, or a change to FR-001's filter. This plan does not approve `yt-dlp` or page access; both wait for the terms check in the `Trigger: S-03` follow-up. Handles would also need another resolver, because plan §3's regex is wrong. Would change it: the first `[human]` row.
- **Handle resolution.** Chosen: `channels.list?forHandle=`. Rejected: plan §3's regex, which followed the wrong channel on 2 of 7 pages. Why: silently following another channel is the worst outcome here. Would change it: nothing short of the key being refused.
- **Failed channel.** Chosen: any failure, including `videos.list` after a successful listing, writes nothing for that channel and exits 1. Rejected: writing rows as `pending` on a lookup failure. Why: one simple rule, and the next fetch retries. Would change it: outages long enough to lose videos in practice.
- **Age on first sight only; long outage.** Chosen: a `pending` row never becomes `too_old`, but a channel failing for longer than `max_age_days` loses those videos by design (plan §3's "safety net"), visibly, because each failed run exits 1. Rejected: dropping the age filter for recovering channels. Would change it: such a loss happening in practice; test-plan Risk #2 extends at S-05.
- **Shorts.** Chosen: `duration >= min_duration_sec`, so a Short of exactly 180 s passes, and the documented 1-second variance blurs the boundary. Rejected: heuristics for detecting Shorts, because no documented field was found. Why: plan §3's filter is a length filter. Would change it: Shorts showing up in real digests.
- **Empty uploads.** Chosen: a 2xx response with no items is a channel failure. Rejected: treating it as no news. Why: all 7 configured channels have uploads, and test-plan Risk #4 names "an empty list means no news" as the assumption to challenge. Cost: a genuinely empty channel exits 1 until it is removed from `sources.yaml`. Would change it: S-02 needing to accept new empty channels.
- **Single page and overflow.** Chosen: the first 50 uploads, with a `truncated` warning. Rejected: following `nextPageToken` while items are young. Why: 50 uploads inside 10 days is unlikely for these channels, and ordering is not yet verified live. Would change it: a warning in real output, or the live ordering check failing.
- **Store rejected videos.** Chosen: every video seen gets a row with `filter_status`. Rejected: storing accepted videos only. Why: rejected videos are not looked up again and the dedupe is visible. Would change it: nothing at this scale.
- **Migrations at CLI start.** Chosen: `openDatabase` applies them, with no migrate command. Rejected: a separate command. Why: no step can run against a stale schema, and cron needs nothing extra. Would change it: a migration too slow to run at start.
- **Phase shape.** Chosen: 4 phases, 2 `tdd` and 2 `impl`. Rejected: research's Phase 1 as `tdd`, because the step prompt classes scaffolding and migrations as `impl` and no test can lead before the runner exists; and 5 phases with `collect` split out, because the client and `collect` prove the same risk together. Would change it: Phase 3 proving too large for one agent.
- **CLI language.** Chosen: English logs. Rejected: Polish. Why: `AGENTS.md` names digest, e-mail and prompts as Polish, and logs are operator output next to English code. Would change it: the maintainer asking otherwise.
- **Live proof.** Chosen: `[human]` rows only; no step calls YouTube. Why: no key exists, tests stay offline, and the step prompt forbids probing around a block. Would change it: a key being present in a later run.
- **Local reset (addendum from `/10x-impl-review`, bbbcf92).** Chosen: `DB_LOCAL_RESET` empty in both profile files, departing from Phase 4's contract, with the `rm -f` kept in § 4 as a by-hand command. Rejected: keeping the value. Why: `baseline.sh` runs `settle_db` on every measurement, not only with `GATE_DB_TEST`, so it would delete collected items; the plan review's contrary check was wrong. Would change it: `baseline.sh` running the reset only around a database gate, or the database moving off this machine for good.

## References

- Research: `context/changes/first-video-fetch/research.md`
- Change identity and roadmap corrections: `context/changes/first-video-fetch/change.md`
- PRD: `context/foundation/prd.md` FR-001, FR-003, FR-014, Open Question 3
- Test plan: `context/foundation/test-plan.md` §2 Risks #2, #4, #7; §3 Phase 1; §4
- Working plan: `ai-digest-2-PLAN.md` §2 modules and data model, §3 sources and regex, §6 daily fetch
- Profile: `context/foundation/autonomous-run.md` §2, §4, §7, §8, §10
- Google docs: [playlistItems.list](https://developers.google.com/youtube/v3/docs/playlistItems/list), [playlistItems resource](https://developers.google.com/youtube/v3/docs/playlistItems), [videos.list](https://developers.google.com/youtube/data/reference/rest/v3/videos/list), [channels.list](https://developers.google.com/youtube/v3/docs/channels/list), [Developer Policies](https://developers.google.com/youtube/terms/developer-policies)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Test runner and item store

#### Automated

- [x] 1.1 Vitest baseline + at least 7 store tests on a real temporary file — 8ba0bc1
- [x] 1.2 `resolvePending` leaves non-pending rows unchanged, named test — 8ba0bc1
- [x] 1.3 Deliberate break: `ON CONFLICT` and `user_version` removals go red, restored, meta-check recorded — 8ba0bc1
- [x] 1.4 `pnpm install --frozen-lockfile` exits 0 with no `ERR_PNPM_IGNORED_BUILDS` — 8ba0bc1
- [x] 1.5 Local gate green in contract order — 8ba0bc1

### Phase 2: Config and filter decisions

#### Automated

- [x] 2.1 Vitest Phase 1 count + at least 15 filter, duration and config tests — 1598930
- [x] 2.2 Named test loads the tracked `sources.yaml` with 7 handles and filters 180 and 10 — 1598930
- [x] 2.3 Deliberate break: `decideByLength` and `isTooOld` boundaries go red, restored, meta-check recorded — 1598930
- [x] 2.4 Local gate green in contract order — 1598930

### Phase 3: YouTube client and collection

#### Automated

- [x] 3.1 Vitest Phase 2 count + at least 8 client tests, including host and no `User-Agent` — f63004e
- [x] 3.2 Key redaction test: key absent from thrown messages and logs — f63004e
- [x] 3.3 Vitest + at least 8 `collect` integration tests on a real temporary database — f63004e
- [x] 3.4 Cache test: second run skips `channels.list`, corrupt cache re-resolves — f63004e
- [x] 3.5 Deliberate break: empty list on non-2xx, no redaction and no transaction go red, restored, meta-check recorded — f63004e
- [x] 3.6 Local gate green in contract order — f63004e

### Phase 4: `pnpm run fetch`, docs and profile

#### Automated

- [x] 4.1 Vitest Phase 3 count + at least 5 `runFetch` tests for exit codes and honest output — b7a1a87
- [x] 4.2 Spawned CLI without the key: exit 2, names `YOUTUBE_API_KEY`, no database file, no network — b7a1a87
- [x] 4.3 Spawned `tsx` `openDatabase` reaches `user_version` 1 — b7a1a87
- [x] 4.4 Deliberate break: `runFetch` returning 0 on a failed channel goes red, restored, meta-check recorded — b7a1a87
- [x] 4.5 `src/app` diff empty and no Next.js import in `src/core` — b7a1a87
- [x] 4.6 `.env.example` and `sources.yaml` tracked; `data/ai-digest.db` and `data/channels.json` ignored — b7a1a87
- [x] 4.7 `validate-rule-files.sh` passes and profile `.md` and `.env` agree — b7a1a87
- [x] 4.8 Seam sweep: no duplicated helpers, stale comments, unused dependencies or mismatched paths — b7a1a87
- [x] 4.9 Local gate green in contract order — b7a1a87

#### Manual

- [x] 4.10 [human] Accept or refuse a Google Cloud project and `YOUTUBE_API_KEY` (departs from plan §2 and §3; without it no videos are collected, offline parts still work) — maintainer supplied the key 2026-11-07
- [x] 4.11 [human] First live run twice: 7 channels ok, second adds 0, check key access, ordering and `upcoming`/`live` duration — partly done 2026-11-07: 7/7 channels ok, second run adds 0, key access and newest-first order confirmed; no `upcoming` or `live` video appeared, so that case stays open — decyzja właściciela 2026-11-12: zamknięte: przypadek `upcoming`/`live` pokryty testami jednostkowymi; obserwacja na żywo nie jest wymagana
- [x] 4.12 [human] Record real API responses to replace `doc-shaped-samples.ts` — done 2026-11-07 in `recordings/` + `client.recorded.test.ts`; builders stay for scenarios and may not invent fields
- [x] 4.13 [human] Decide data retention (Developer Policies III.E.4) against FR-014 before S-04 — decyzja właściciela 2026-11-11: metadane z API (tytuł, długość) odświeżane co < 30 dni przez videos.list w codziennym runie; transkrypty i streszczenia trzymane trwale (FR-014); follow-up „Odświeżanie metadanych API”
