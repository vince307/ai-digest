# Add Source Command Implementation Plan

## Overview

Build `pnpm run add-source <url>` (roadmap S-02, PRD FR-002): the author gives a YouTube channel URL or a blog feed URL, the command verifies it at once (YouTube Data API for channels, a live GET with a root-element sniff for feeds), refuses duplicates, and appends the entry to `sources.yaml` keeping its comments and order, re-validated and written atomically. Source and claim checks: `change.md`; evidence and live probes: `research.md`.

## Current State Analysis

- `main` in `src/core/cli.ts` accepts only `fetch` and exits 2 on any other command; `package.json` has only the `fetch` script.
- `loadSources` in `src/core/config/sources.ts` reads a path and validates with a private `schema`; its `superRefine` compares handles case-sensitively and has no blog duplicate check. There is no string entry point and no writer.
- `createYouTubeClient` in `src/core/youtube/client.ts` has `resolveHandle` (`channels.list`, `part=contentDetails`, `forHandle`), pinned by `client.test.ts` ("resolveHandle calls channels.list with forHandle and returns ids") and used by `collect`. `secrets` holds `apiKey` and `encodeURIComponent(apiKey)` only.
- `createChannelCache` in `src/core/youtube/channel-cache.ts` maps the handle string from `sources.yaml` to `{ channelId, uploadsPlaylistId }`, writes atomically (tmp + `renameSync`), never expires.
- `runFetch` / `defaultRunFetchDeps` in `src/core/run-fetch.ts` are the injectable-runner pattern (root, env, fetch, out, err; config and key checked before side effects; exit 0/1/2).
- `src/core/youtube/recordings/channels.json` holds a real `channels.list` answer with `id` and `contentDetails` only; `channelsBody` in `doc-shaped-samples.ts` is checked against it by `inventedPaths` in `client.recorded.test.ts`.
- Nothing fetches blogs; `sources.yaml` says "Blogs are validated but not collected yet" (S-09 owns collection).

## Desired End State

- `pnpm run add-source <url-or-@handle>` adds one source and exits 0; refuses a checked source (not found, duplicate, unsupported URL form, not a feed, handle the schema rejects) with exit 1 and an English operator message; exits 2 when nothing could be checked (bad arguments, invalid `sources.yaml`, missing key for a YouTube source, transport failure). A refused or failed run leaves `sources.yaml` byte-identical and leaves no temp file.
- Duplicates are caught by channel id (`@t3dotgg` and `@theo` are one channel) and by case-insensitive handle; blog duplicates by a normalized URL. `loadSources` rejects the same duplicates when someone edits the file by hand.
- Adding or re-adding a channel overwrites its cache entry with the fresh lookup (the minimal "Stale handle cache" answer); a channel with `videoCount` 0 is added with a warning.
- Verify: local gate green, Vitest = baseline (measured on the branch; contract: 113 tests in 9 files on `main`) + the deltas below, and one live run on a temporary root by impl-review.

### Key Discoveries:

- One `channels.list` call with `part=snippet,contentDetails,statistics` gives `id`, uploads playlist, `snippet.customUrl` and `statistics.videoCount` (a string, `"178"`); exactly one of `forHandle` / `id` / `forUsername` per call (two answered 400 `incompatibleParameters`); unknown handle or id answers 200 with no `items` (research §Summary, live probes).
- `forHandle` is case-insensitive; `customUrl` comes back lower-case; `@t3dotgg` (in `sources.yaml`) and `@theo` are the same channel id (research §2, §5).
- `yaml` 2.9.1 `parseDocument` + `addIn` + `toString` keeps comments and key order, collapses inline-comment padding to one space, turns `addIn(["blogs"])` on a missing key into a map, keeps `blogs: []` in flow style (research §4). Text splicing at node ranges put the new line under the next comment and is rejected.
- Feeds: Content-Type does not separate feeds from pages (two feeds say `application/xml`, the home page `text/html`); the root element does (`feed`, `rss`; `rdf:RDF` for RSS 1.0). latent.space's feed is ~1.2 MB and redirects `www.` → apex (research §6).
- For the real key `URL.searchParams` and `encodeURIComponent` serialize identically; they differ for space (`+` vs `%20`) and `!'()~` (research §3).

## What We're NOT Doing

- No schema widening: `youtube` entries stay `{ handle }` with the existing regex; `/channel/UC…` and `/user/…` are stored as `snippet.customUrl`. Non-Latin handles stay rejected (follow-up).
- No `/c/<name>` support (no Data API lookup; `search.list` is 100 units and fuzzy) — refused with a message asking for the `@handle` URL.
- No cache expiry, no `--refresh`, no remove-source command (follow-up).
- No feed parsing, item extraction or autodiscovery from a blog home page (S-09; follow-up).
- No fix of `listUploads` for a zero-upload channel answering 404 (keeps its archived trigger); only the add-time warning.
- Out of the archived "Check what the first live run did not show" follow-up: `upcoming`/`live` durations, the 50-id `videos.list` batch, `playlistSchema` tightening.
- No migration (sources stay in `sources.yaml`, profile § 4 untouched), no UI, no E2E (`E2E=off`), no profile change (gate commands unchanged).

## Implementation Approach

Four coarse `tdd` phases, each green on its own. Phase 1 builds the config side (string parser, duplicate rules, comment-preserving writer, one shared atomic-write helper). Phase 2 builds YouTube verification (URL classifier, `lookupChannel`, re-recorded `channels.json`, the redaction fix). Phase 3 builds the feed check. Phase 4 wires `runAddSource` and the CLI, documents the command, files follow-ups and sweeps seams. Phases 2 and 3 are independent of each other; Phase 4 needs all three. Research proposed this shape; padding to 5–6 would split pure functions from their only caller.

Order inside `runAddSource` (side effects last, like `runFetch`): classify input → read and `parseSources` the current file → (YouTube) key check → lookup → duplicate check → build new text with `addSourceEntry` (which re-validates) → atomic write → cache `set`. Writing `sources.yaml` before the cache means a crash between them leaves a cache miss, which `collect` already resolves.

Test isolation, every phase: tests use `mkdtemp` roots and an injected fake `fetch`; no test reads the repo `sources.yaml` for writing, `data/` or `.env`. Spawned CLI tests use `childEnv` with `AI_DIGEST_ROOT` on a temporary directory.

## Critical Implementation Details

- **Duplicate order matters for the stale cache.** A new handle equal (case-insensitively) to an existing one is a duplicate *before* any id comparison: its cached id may be the stale one the re-add is meant to fix. On that duplicate, overwrite the cache entry of the existing handle string with the fresh lookup, then refuse (exit 1). Only otherwise compare channel ids against the existing handles (cache first, uncached ones via `resolveHandle` + `set`).
- **Two `yaml` traps.** A missing `blogs` key must be created with `setIn(["blogs"], doc.createNode([entry]))`, never `addIn` (which makes a map). New scalars are set to `QUOTE_DOUBLE` to match the file; the handle is quoted anyway, the URL is not unless set.
- **Safe deliberate breaks.** Never break `AI_DIGEST_ROOT` resolution or the temp-root setup in tests: a spawned child would then read the repo `.env` (a real key) and `sources.yaml`. Break the logic under test instead (each phase names its break).

## Phase 1: Config parser, duplicate rules and comment-preserving writer

Driver: tdd
Driver why: pure text-in/text-out functions and a file helper whose behaviour a failing test on a temporary file can lead.
Full e2e in phase gate: no

### Overview

Give the config a string entry point, tighten the duplicate rules, and add the writer the command will call.

### Changes Required:

#### 1. String parser and duplicate rules

**File**: `src/core/config/sources.ts`

**Intent**: The writer must validate the text it is about to write; hand edits must hit the same duplicate rules the command enforces.

**Contract**: `parseSources(text: string, label: string): Sources` throws `Error("Invalid <label>: <path>: <message>; …")` (the existing message shape); `loadSources(path)` = `parseSources(readFileSync(path, "utf8"), path)`, signature unchanged. `superRefine` compares `handle.toLowerCase()` (message `duplicate handle <handle>`) and blog URLs through an exported `normalizeBlogUrl(url): string` (scheme ignored — `http:` and `https:` compare equal; lower-case host with one leading `www.` dropped, since latent.space redirects `www.` → apex; path without trailing slash, query kept, fragment dropped; message `duplicate blog <url>`).

#### 2. Writer

**File**: `src/core/config/write-sources.ts` (new)

**Intent**: Append one entry keeping every comment and the key order; never produce a file `loadSources` would reject.

**Contract**: `type SourceEntry = { kind: "youtube"; handle: string } | { kind: "blog"; url: string }`; `addSourceEntry(text: string, entry: SourceEntry, label: string): string` — `parseDocument(text)`, throw on `doc.errors`; YouTube: `addIn(["youtube"], …)`; blog: `addIn(["blogs"], …)` when `blogs` is a sequence, else `setIn(["blogs"], doc.createNode([{ url }]))`; new scalar `QUOTE_DOUBLE`; returns `doc.toString()` only after `parseSources(result, label)` passes (so a duplicate or a handle the regex rejects throws with the schema's message). The one-time collapse of inline-comment padding is accepted.

#### 3. Atomic write helper

**File**: `src/core/fs-atomic.ts` (new), `src/core/youtube/channel-cache.ts`

**Intent**: One atomic-replace implementation for both the cache and `sources.yaml` (a cron `fetch` reading the file sees the old or the new one).

**Contract**: `writeFileAtomic(path: string, text: string): void` — `mkdirSync(dirname)`, write `${path}.${process.pid}.tmp` next to the target, `renameSync`; on a failure of either the write or the rename the temp file is removed (best effort) and the error rethrown, so the target is the old file or the new one and no `*.tmp` stays. `createChannelCache.set` calls it; its tests stay green unchanged.

### Success Criteria:

#### Automated Verification:

- Vitest, baseline + at least 9 tests: `parseSources` error carries the label; case-only handle duplicate rejected; blog duplicate by trailing slash, by host case, by `www.` and by `http:`/`https:` rejected; `addSourceEntry` YouTube append; blog append to an existing sequence; missing `blogs` key yields a one-item sequence; `blogs: []` yields a valid file; a duplicate or a handle like `@żółw` throws with the schema message; `writeFileAtomic` replaces the file and leaves no `*.tmp`
- Named test: `addSourceEntry` on the text of the tracked `sources.yaml` (read-only) keeps every comment text and the key order (`youtube`, comment, `blogs`, `filters`), and `parseSources` of the result equals the original plus the new entry; `loads the tracked sources.yaml` stays green
- Deliberate break: make the blog branch always `addIn` and watch the missing-`blogs` test go red; make `superRefine` compare handles case-sensitively and watch the case-duplicate test go red; restore both. Meta-check recorded in the handoff: the missing-key test asserts the parsed `blogs` is an array of one `{ url }`, not only "no throw" (the map form also parses as YAML and would pass a weaker test until `parseSources`, which is the writer's own guard)
- Isolation: the repo `sources.yaml` is unchanged after Vitest (`git status --short sources.yaml` empty, `stat -f %m` equal before and after)
- Local gate green in contract order: `pnpm lint`, `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests` (Bash sandbox disabled, contract run notes), `pnpm build`

---

## Phase 2: YouTube URL classification and channel lookup

Driver: tdd
Driver why: a pure URL classifier and an API-contract method on the fake transport, each led by a failing test; the live re-recording is one sub-step against the real API.
Full e2e in phase gate: no

### Overview

Turn an input into a lookup, look the channel up with the fields the command needs, record the real response, and close the `redact` encoding question (archived follow-up "Check what the first live run did not show", test-plan Risk #7).

### Changes Required:

#### 1. Input classifier

**File**: `src/core/source-url.ts` (new)

**Intent**: Parse locally; never fetch a youtube.com page (agent contract run notes).

**Contract**: `classifySource(input: string): SourceTarget` where `SourceTarget = { kind: "youtube"; by: { handle: string } | { id: string } | { username: string } } | { kind: "blog"; url: string } | { kind: "rejected"; reason: string }`. Bare `@handle` → handle as typed. Hosts `youtube.com`, `www.`, `m.`: first path segment `@x` (trailing `/videos` etc. and query ignored) → handle, percent-decoded; `/channel/UC` + 22 chars → id; `/user/<name>` → username; `/c/…` → rejected ("use the channel's @handle URL"); `/watch`, `/shorts/`, `/playlist`, `/live/`, `youtu.be` → rejected ("a video or playlist URL, not a channel"). Any other URL whose host is `youtube.com`, `youtu.be`, `youtube-nocookie.com` or a subdomain of one (e.g. `youtube.com/<name>`, `music.youtube.com/…`, `youtube.com/feeds/videos.xml?channel_id=…`) → rejected ("not a channel URL; use the channel's @handle URL"), **never** classified as a blog: a blog target is fetched by `checkFeed`, and the agent contract forbids fetching youtube.com pages. Any other `http:`/`https:` URL → blog (as given). Anything else → rejected.

#### 2. `lookupChannel`

**File**: `src/core/youtube/client.ts`

**Intent**: One call answers id, uploads playlist, canonical handle and upload count; `resolveHandle` and `collect` do not move.

**Contract**: `YouTubeClient.lookupChannel(by): Promise<{ channelId: string; uploadsPlaylistId: string; customUrl?: string; videoCount?: number }>` — `channels.list`, `part=snippet,contentDetails,statistics`, exactly one of `forHandle` / `id` / `forUsername`; schema extends the channel item with optional `snippet.customUrl` and optional `statistics.videoCount` coerced from string to number; no item → `YouTubeError` reason `channel_not_found`, message naming the input. `resolveHandle` keeps `part=contentDetails` (its test pins it); the item-to-ids mapping is shared, not copied.

#### 3. Redaction

**File**: `src/core/youtube/client.ts`

**Intent**: Redact the key in the form `url.searchParams` actually serializes.

**Contract**: `secrets` gains `new URLSearchParams({ k: apiKey }).toString().slice(2)`; duplicates and empty strings filtered as now.

#### 4. Recording and builder

**File**: `src/core/youtube/recordings/channels.json`, `src/core/youtube/doc-shaped-samples.ts`

**Intent**: Every field the command reads exists in a real response (profile § 7).

**Contract**: re-record `channels.list` for `id=UCb2Y3vMeD6N4WDt5Acw7Arw` with `part=snippet,contentDetails,statistics` from a scratch Node script under `$TMPDIR`, run through Bash with `allowed_domains: ["www.googleapis.com"]` and `NODE_USE_ENV_PROXY=1` (so Node's `fetch` goes through the sandbox's filtering proxy); only if the proxy refuses the host, re-run with the sandbox disabled. The script reads `YOUTUBE_API_KEY` from `.env` itself (`process.loadEnvFile`), never echoes it, never logs the request URL or a caught error's text (on failure it prints only the HTTP status or the error's `name`), and never writes the raw body anywhere: it scrubs in memory — drop `snippet.title`, `snippet.description`, `snippet.localized`, `snippet.thumbnails`; keep `customUrl`, `publishedAt`, `country`, `statistics` — and writes only the scrubbed JSON to `src/core/youtube/recordings/channels.json`. The script stays in `$TMPDIR` and is deleted afterwards. If the live call cannot be made, the phase returns `STATUS: BLOCKED`; a hand-written recording is not acceptable. `channelsBody(channelId, uploadsPlaylistId, extra?: { customUrl?: string; videoCount?: string })` emits `snippet.customUrl` / `statistics.videoCount` only when given.

### Success Criteria:

#### Automated Verification:

- Vitest, Phase 1 count + at least 12 tests: `classifySource` table (`www.`/`m.`/bare host `@handle` with `/videos` and query; bare `@handle`; `/channel/UC…`; `/user/…`; `/c/…` rejected; `youtu.be`, `/watch`, `/shorts/`, `/playlist` rejected; `ftp:` and plain text rejected; `youtube.com/<name>`, `music.youtube.com/…` and `youtube.com/feeds/videos.xml?channel_id=…` rejected, not blog; another host → blog); `lookupChannel` sends the right single filter and `part` for each `by`, coerces `videoCount`, returns `customUrl` undefined when absent, throws `channel_not_found` naming the input on an empty answer
- Named test in `YouTube client key redaction (Risk #7)`: a key containing a space and `~` does not appear, in either encoded form, in the message of a transport failure whose text carries the request URL
- `client.recorded.test.ts` green with the re-recorded `channels.json`: `channelsBody` with and without `extra` invents no field, and `lookupChannel` against the recording returns `customUrl` `@przeprogramowani` and a numeric `videoCount`; `grep -E '"(title|description|localized|thumbnails)"' src/core/youtube/recordings/channels.json`, a grep for the key's `AIza` prefix, and `grep -cF` for the key's value read from `.env` inside the same command (never echoed) all find nothing in `src/core/youtube/recordings/`
- Existing `resolveHandle`, `collect` and `run-fetch` tests pass unchanged
- Deliberate break: remove the `URLSearchParams` form from `secrets` and watch the redaction test go red; map `/channel/` to `{ handle }` and watch the classifier test go red; restore both. Meta-check recorded in the handoff: the redaction test's key contains characters where the two encodings differ, so it can see the missing form (a key of `[A-Za-z0-9_-]` would stay green under the break and prove nothing)
- Isolation: repo `sources.yaml` and `.env` unchanged, no `data/` write (mtime of `data/channels.json`, if present, equal before and after)
- Local gate green in contract order (as Phase 1)

---

## Phase 3: Blog feed check

Driver: tdd
Driver why: a pure function over an injected `fetch` whose cases (feed, page, error, size, timeout) canned bodies can lead test-first.
Full e2e in phase gate: no

### Overview

Verify a blog URL is an RSS/Atom feed without a new dependency, reading only the head of the body.

### Changes Required:

#### 1. `checkFeed`

**File**: `src/core/blogs/feed-check.ts` (new)

**Intent**: An add-time check that separates a feed from an HTML page; parsing stays with S-09.

**Contract**: `checkFeed(fetch: typeof fetch, url: string): Promise<{ status: "feed" } | { status: "refused"; reason: string }>`; throws an `Error` (message without the body) on transport failure or timeout (`AbortSignal.timeout(15_000)`, redirects followed). Non-2xx → refused naming the status. Reads at most the first 64 KiB of the body stream, then cancels the reader. Strips a BOM, `<?…?>` processing instructions (XML declaration, stylesheet), `<!-- … -->` comments, `<!DOCTYPE …>` and whitespace; the first element name `rss`, `feed` or `rdf:RDF` → feed; anything else (HTML, empty, JSON) → refused "not an RSS/Atom feed; give the feed URL". Test bodies are minimal synthetic XML/HTML written in the test, not third-party content.

### Success Criteria:

#### Automated Verification:

- Vitest, Phase 2 count + at least 8 tests: RSS with XML declaration and stylesheet PI; Atom with BOM and a leading comment; RDF; HTML page refused; 404 refused naming the status; empty 200 refused; a body longer than 64 KiB with the root at the start is a feed and the stream is cancelled (reads bounded); a transport failure throws
- Deliberate break: remove the comment stripping and watch the Atom-with-comment test go red; restore. Meta-check recorded in the handoff: the test's comment comes before the root element, so the break makes the sniff see `!--` first; a comment after the root would stay green
- Local gate green in contract order (as Phase 1)

---

## Phase 4: `add-source` command, docs and seam sweep

Driver: tdd
Driver why: the runner's behaviour (exit codes, duplicates by id, cache overwrite, untouched file on refusal) is absent and in-process tests on a temporary root can lead it; docs and the sweep ride along.
Full e2e in phase gate: no

### Overview

Wire Phases 1–3 into an injectable runner and the CLI, close the triggered follow-ups that are in scope, file the rest, and remove seams.

### Changes Required:

#### 1. Runner

**File**: `src/core/run-add-source.ts` (new)

**Intent**: Mirror `runFetch`: checks before side effects, message-only errors, exit codes callers can act on.

**Contract**: `RunAddSourceDeps = { root; env; fetch; out; err }`, `defaultRunAddSourceDeps(root)`; `runAddSource(deps, input: string | undefined): Promise<number>`. Exit 0: added (`Added @handle (channel UC…)` / `Added blog <url>`), plus a `warn` line when `videoCount === 0`. Exit 1: refused after a check — rejected form, `channel_not_found`, `customUrl` absent for an id/username input, schema rejection of the handle, duplicate (`… is already in sources.yaml as @t3dotgg`), feed refused. Exit 2: missing input (usage), invalid `sources.yaml`, missing `YOUTUBE_API_KEY` for a YouTube input (no network call), any other `YouTubeError` or transport failure. Stored handle: as typed for `@handle` inputs, `customUrl` for id/username inputs. Duplicate logic per Critical Implementation Details; an existing handle that fails to resolve during the id comparison gets a `warn` line naming it and is skipped. Blog: `normalizeBlogUrl` duplicate check before any network call; stored as given. After the write: `cache.set(storedHandle, { channelId, uploadsPlaylistId })` using `createChannelCache(join(root, "data", "channels.json"), err)`; a throw from this post-write `cache.set` is caught, reported as a `warn` line (message only), and the run still exits 0 — the source is in the file and `collect` resolves a cache miss, so exit 2 ("nothing ran") would be false. Since the current file was validated before the lookup, an error thrown by `addSourceEntry` is about the new entry and maps to exit 1; an error from `writeFileAtomic` maps to exit 2 with the file unchanged.

#### 2. CLI and script

**File**: `src/core/cli.ts`, `package.json`

**Intent**: One entry point, two commands; `.env` loading and root resolution shared.

**Contract**: `main` dispatches `fetch` and `add-source` (URL = `process.argv[3]`); unknown command → `Unknown command: <x>. Usage: fetch | add-source <url>`, exit 2, before any file is read. `package.json` script `"add-source": "tsx src/core/cli.ts add-source"`.

#### 3. Documentation and follow-ups

**File**: `AGENTS.md`, `context/changes/add-source-command/follow-ups/review-fixes.md` (new)

**Intent**: Name the command where the repo lists commands; carry what this slice leaves open.

**Contract**: `AGENTS.md` Commands: `pnpm run add-source <url>` (YouTube `@handle`/`/channel/`/`/user/` URL or a blog feed URL; needs `YOUTUBE_API_KEY` for YouTube; exit 0 added, 1 refused, 2 nothing ran); the `src/core/` list gains `run-add-source.ts`, `source-url.ts`, `blogs/`. Managed Next.js block untouched. Follow-ups, each with a `Trigger:` line: handle cache expiry / `--refresh` / remove-source (`Trigger: a cached handle seen resolving to a different channel, or a remove request`); feed autodiscovery from a home page (`Trigger: S-09`); non-Latin handles (`Trigger: first non-Latin handle the author wants`); `/c/` URLs (`Trigger: a Data API filter for custom URLs`). Mark the archived follow-ups closed here ("Check what the first live run did not show" — `channels.list` and `redact` parts only; "Stale handle cache" — minimal part) in a separate `## Closed from earlier slices` section without `Trigger:` lines (not counted in the 4 entries), not by editing the archive.

#### 4. Seam sweep

**File**: `src/core/**`

**Intent**: Remove what earlier phases left behind.

**Contract**: one atomic-write helper (`writeFileAtomic`; no `renameSync` elsewhere in `src/core` outside tests); one blog-URL normalizer; the channel item mapping not duplicated between `resolveHandle` and `lookupChannel`; no stale comment (e.g. the `Usage: fetch` string, a `channel-cache` comment still describing its own write); no unused export.

### Success Criteria:

#### Automated Verification:

- Vitest, Phase 3 count + at least 14 in-process `runAddSource` tests on a temporary root with a fake `fetch`: `@handle` URL added (entry appended, comments kept, cache entry set), exit 0; `/channel/` URL stored as `customUrl`; same handle in another case → exit 1, file unchanged, cache entry of the existing handle overwritten with the fresh ids; alias (stored `@t3dotgg`, new `@theo`, same id) → exit 1 naming `@t3dotgg`; an uncached existing handle is resolved and cached during the comparison; an existing handle that fails to resolve → warn and the add proceeds; unknown channel → exit 1; `/c/` URL → exit 1 with no `fetch` call; `customUrl` absent → exit 1; `videoCount` 0 → warn and exit 0; missing key for YouTube → exit 2 with no `fetch` call; blog feed added without a key, exit 0; HTML page → exit 1; normalized blog duplicate → exit 1 with no `fetch` call; invalid `sources.yaml` → exit 2; transport failure → exit 2; post-write cache failure (e.g. `data/channels.json` is a directory) → warn, exit 0, entry in the file
- Named invariant in every refused/failed test: `sources.yaml` bytes equal before and after and no `*.tmp` in the root
- Spawned tests in `real entry point under tsx` (all via `childEnv`, temporary `AI_DIGEST_ROOT`): `add-source` without a URL exits 2 with the usage; an unknown command's usage names both commands; `add-source https://www.youtube.com/c/foo` exits 1 without network; the existing `exits 2 on an unknown command` stays green
- Deliberate break: make the duplicate check compare handle strings only and watch the alias test go red; make the same-handle branch skip `cache.set` and watch the cache-overwrite test go red; restore both (never break the root override). Meta-check recorded in the handoff: the alias test's two handles differ in every case-insensitive comparison and share only the channel id, so only an id comparison can pass it
- `package.json` has the `add-source` script; `AGENTS.md` names the command and its exit codes; `bash .claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` passes; `follow-ups/review-fixes.md` has 4 entries, each with a `Trigger:` line
- Seam sweep: `grep -rn "renameSync" src/core --include=*.ts | grep -v test` finds only `src/core/fs-atomic.ts`; no duplicated normalizer or channel mapping; no `Usage: fetch"` string left; no unused export
- Isolation: no test uses `defaultRunAddSourceDeps` or `loadEnvFile` (`grep -rnE "defaultRunAddSourceDeps|loadEnvFile" src/core --include=*.test.ts` empty); repo `sources.yaml` and `data/channels.json` (if present) mtimes unchanged by Vitest
- Local gate green in contract order (as Phase 1)

#### Manual Verification:

- [reviewer] Live run on a temporary root: `T=$(mktemp -d)`, copy `sources.yaml` into `$T`, symlink the repo `.env` as `$T/.env`; with the Bash sandbox disabled and `NODE_USE_ENV_PROXY=1`, run `AI_DIGEST_ROOT=$T pnpm run add-source <x>` for: a new `@handle` URL (exit 0, entry in `$T/sources.yaml`, `$T/data/channels.json` entry), a `/channel/UC…` URL (stored as `customUrl`), `https://www.youtube.com/@theo` (exit 1 naming `@t3dotgg`), a new feed URL (exit 0), `https://simonwillison.net/` (exit 1, not a feed); `pnpm run fetch` against `$T` still loads the edited file; the repo `sources.yaml` and `data/` unchanged; delete `$T`
- [human] Confirm the URL forms this command refuses or rewrites, which narrow FR-002's "podając jego URL": `/c/<name>` and video/playlist URLs are refused, non-Latin handles are refused, `/channel/` and `/user/` URLs are stored as the channel's lower-case `customUrl`, and the first add collapses the padding before inline comments in `sources.yaml`; also the operator choices made without the maintainer: console messages in English (not Polish), re-adding an existing handle is refused yet refreshes its cache entry, a zero-upload channel is added with a warning, and an existing handle that fails to resolve is skipped (with a warning) in the alias check (see Autonomous decisions)

---

## Testing Strategy

### Unit Tests:

- `parseSources` / `superRefine` duplicate rules; `addSourceEntry` on the tracked file text and on edge files (no `blogs`, `blogs: []`); `writeFileAtomic`.
- `classifySource` table; `lookupChannel` on the fake transport and on the recording; redaction with a key whose encodings differ.
- `checkFeed` on canned bodies, status codes, a large body and a transport failure.

### Integration Tests:

- `runAddSource` in process on a temporary root: every exit path, duplicates by id, cache overwrite, file untouched on refusal.
- Spawned `cli.ts` under `tsx` with `AI_DIGEST_ROOT` on a temporary directory: usage and a no-network refusal.

### Manual Testing Steps:

1. The `[reviewer]` live run in Phase 4 (impl-review), then the `[human]` confirmation.

## Performance Considerations

An add costs 1 quota unit for the lookup plus 1 per existing handle not yet in the cache (7 handles today, normally cached after the first `fetch`). A feed check reads at most 64 KiB.

## Migration Notes

None. Sources stay in `sources.yaml`, channel ids in `data/channels.json`.

## Autonomous decisions

One decision narrows the PRD's literal text (FR-002 "podając jego URL": some URL forms are refused); it carries the `[human]` row 4.10.

- **Phases: 4, all `tdd`.** Chosen: research's shape (config writer, YouTube lookup, feed check, command). Rejected: 5–6 phases (would split pure functions from their only caller) and a separate `impl` docs phase (two doc lines ride with the command). Would change it: Phase 4 proving too large for one agent.
- **Refused URL forms (`[human]` 4.10).** Chosen: refuse `/c/<name>`, video/playlist URLs and non-Latin handles with a message naming the accepted form. Rejected: `search.list` for `/c/` (100 units, fuzzy), guessing `forHandle=@name`, widening the handle regex. Why: no exact Data API lookup exists for `/c/`; the regex is the S-01 contract `collect` relies on. Would change it: the maintainer wanting a refused form, or a Data API filter for custom URLs.
- **Stored handle.** Chosen: as typed for `@handle` inputs (keeps the file's mixed case), `snippet.customUrl` for `/channel/` and `/user/`; refuse when `customUrl` is absent. Rejected: always `customUrl` (rewrites the author's spelling), widening entries to ids (S-01 contract). Why: every probed channel had `customUrl`; lookups are case-insensitive. Would change it: a wanted channel without `customUrl`.
- **Bare `@handle` accepted.** Same lookup; a convenience beyond FR-002. Would change it: nothing.
- **Duplicates by channel id, case-insensitive handles in the schema.** Why: the `@t3dotgg`/`@theo` probe. A failing existing handle during the comparison warns and is skipped rather than blocking the add (the author is adding, not fixing; `fetch` reports the broken handle). Would change it: a duplicate slipping through a skipped handle in practice.
- **Stale cache: overwrite on add/re-add only.** Expiry, `--refresh`, remove-source filed as a follow-up. Would change it: a moved handle observed in a `fetch` run.
- **Writer: `yaml` Document API, padding collapse accepted.** Rejected: text splicing (put the line under the next comment). Would change it: a `yaml` option that keeps source columns.
- **Feed check: live GET + root sniff over the first 64 KiB, store the URL as given.** Rejected: Content-Type check (does not separate), a feed parser dependency (S-09), storing the redirect's final URL (less readable; both work). Would change it: a real feed whose root the sniff misreads, or S-09 changing the blog entry shape.
- **Exit codes 0/1/2** mirror `runFetch`: 1 means "checked and refused", 2 "could not check". A non-2xx feed answer is 1 (the source answered); a transport failure is 2. Would change it: the maintainer scripting around a different split.
- **`lookupChannel` beside `resolveHandle`.** Rejected: switching `resolveHandle` to the wider `part` (its test pins `part=contentDetails`, `collect` needs only ids). The mapping is shared. Would change it: `collect` needing `customUrl`.
- **Recording must be live.** A hand-written `channels.json` would defeat `inventedPaths`; if the live call is impossible the phase is BLOCKED. Would change it: nothing.
- **Operator messages in English**, as `cli.ts`/`run-fetch.ts` (change.md decision). Would change it: the maintainer classing CLI output as user-facing content.
- **Lessons file.** Absent in the foundation folder; nothing applied.

## Known risks

From plan review (`reviews/plan-review.md`):

- **Feed hosts and Node's default User-Agent.** Research's feed probes do not say they were made with Node's `fetch`; Substack-hosted feeds (latent.space, pragmaticengineer) may answer 403 to it. `checkFeed` reports a non-2xx as a refusal naming the status, so the failure is visible, not silent. The `[reviewer]` live row 4.9 must use one of those feeds as its "new feed URL" (on a copy without it) to observe this; if it answers 403, file a follow-up rather than send a browser User-Agent.
- **Phase 3 is thin** (one function, ~8 tests). Kept separate on purpose: merging it into Phase 2 would tie it to that phase's live-recording BLOCKED risk, and into Phase 4 would overload the largest phase.

## References

- Change and claim checks: `context/changes/add-source-command/change.md`
- Research: `context/changes/add-source-command/research.md`
- Format example: `context/archive/2026-11-07-first-video-fetch-review/plan.md`
- Follow-ups: `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` ("Check what the first live run did not show", "Stale handle cache"), `context/archive/2026-11-07-first-video-fetch-review/follow-ups/review-fixes.md` ("1. Channel with no uploads answering 404")
- PRD: `context/foundation/prd.md` FR-002
- Test plan: `context/foundation/test-plan.md` §2 Risks #4, #7
- Profile: `context/foundation/autonomous-run.md` §2, §4, §7, §8
- Code: `src/core/config/sources.ts` (`schema`, `loadSources`), `src/core/youtube/client.ts` (`createYouTubeClient`, `resolveHandle`, `channelsSchema`, `secrets`), `src/core/youtube/channel-cache.ts` (`createChannelCache`), `src/core/youtube/doc-shaped-samples.ts` (`channelsBody`), `src/core/youtube/client.recorded.test.ts` (`inventedPaths`), `src/core/run-fetch.ts` (`runFetch`, `defaultRunFetchDeps`), `src/core/cli.ts` (`main`), `src/core/run-fetch.test.ts` (`childEnv`)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Config parser, duplicate rules and comment-preserving writer

#### Automated

- [x] 1.1 Vitest baseline + at least 9 parser, duplicate, writer and atomic-write tests — 7124636
- [x] 1.2 Named: writer on the tracked file text keeps comments and order, result = original + entry — 7124636
- [x] 1.3 Deliberate break: always-`addIn` blogs and case-sensitive handles go red, restored, meta-check recorded — 7124636
- [x] 1.4 Isolation: repo `sources.yaml` unchanged by Vitest — 7124636
- [x] 1.5 Local gate green in contract order — 7124636

### Phase 2: YouTube URL classification and channel lookup

#### Automated

- [x] 2.1 Vitest Phase 1 count + at least 12 classifier and `lookupChannel` tests — 6b9a3ca
- [x] 2.2 Named redaction test: key with space and `~` redacted in both encodings — 6b9a3ca
- [x] 2.3 Live re-recorded `channels.json` (scrubbed, no key) green in `client.recorded.test.ts` — 6b9a3ca
- [x] 2.4 Existing `resolveHandle`, `collect` and `run-fetch` tests unchanged and green — 6b9a3ca
- [x] 2.5 Deliberate break: missing `URLSearchParams` form and `/channel/` as handle go red, restored, meta-check recorded — 6b9a3ca
- [x] 2.6 Isolation: repo `sources.yaml`, `.env`, `data/` unchanged — 6b9a3ca
- [x] 2.7 Local gate green in contract order — 6b9a3ca

### Phase 3: Blog feed check

#### Automated

- [x] 3.1 Vitest Phase 2 count + at least 8 `checkFeed` tests — a391973
- [x] 3.2 Deliberate break: no comment stripping goes red, restored, meta-check recorded — a391973
- [x] 3.3 Local gate green in contract order — a391973

### Phase 4: `add-source` command, docs and seam sweep

#### Automated

- [x] 4.1 Vitest Phase 3 count + at least 14 in-process `runAddSource` tests — 4a360a7
- [x] 4.2 Named invariant: refused/failed runs leave `sources.yaml` bytes equal and no `*.tmp` — 4a360a7
- [x] 4.3 Spawned `tsx` tests: usage, both commands named, `/c/` refused without network — 4a360a7
- [x] 4.4 Deliberate break: string-only duplicates and skipped cache overwrite go red, restored, meta-check recorded — 4a360a7
- [x] 4.5 `add-source` script, `AGENTS.md` command line, rule files valid, 4 follow-ups with `Trigger:` — 4a360a7
- [x] 4.6 Seam sweep: one atomic writer, one normalizer, no duplicated mapping, no stale usage, no unused export — 4a360a7
- [x] 4.7 Isolation: no default deps or `loadEnvFile` in tests, repo files unchanged — 4a360a7
- [x] 4.8 Local gate green in contract order — 4a360a7

#### Manual

- [x] 4.9 [reviewer] Live `add-source` on a temporary root: handle, `/channel/`, alias duplicate, feed, HTML page — 17883c6 (impl-review)
- [x] 4.10 [human] Confirm refused/rewritten URL forms (`/c/`, video URLs, non-Latin, `customUrl`), padding collapse and operator choices (English messages, re-add refresh, zero-upload warn, skipped broken handle) — decyzja właściciela 2026-11-11: potwierdzone
