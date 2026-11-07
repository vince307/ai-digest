---
date: 2026-11-07T22:17:37+01:00
researcher: Claude (autonomous run 2026-11-07-s02-add-source, research step)
git_commit: 5e2b4a9
branch: feat/add-source-command
repository: ai-digest
topic: "S-02 add-source-command: URL forms, verification through the Data API, comment-preserving sources.yaml write, duplicates, blog feed check, triggered follow-ups"
tags: [research, cli, sources-yaml, youtube-data-api, channel-cache, blogs]
status: complete
last_updated: 2026-11-07
last_updated_by: Claude (autonomous run, research step)
---

# Research: S-02 `add-source-command`

**Date**: 2026-11-07T22:17:37+01:00
**Researcher**: Claude (autonomous run, research step)
**Git Commit**: 5e2b4a9
**Branch**: feat/add-source-command
**Repository**: ai-digest

Citations are file + symbol (agent contract: never line numbers). Live checks were read-only GETs from a
scratch directory: 12 `channels.list` calls (9 answered with a channel, 2 with none, 1 with HTTP 400) to `www.googleapis.com/youtube/v3` with the key
from `.env` (never printed, never stored), and four plain GETs to the three blog feeds in `sources.yaml` plus
one blog home page. Nothing was written to the repo's `sources.yaml`, `data/` or `.env`. No `lessons.md`
exists in the foundation folder, so none was applied.

## Research Question

Derived from `change.md` (roadmap corrections 1–4, `## Autonomous decisions`, `### Follow-ups triggered by
this slice`) and the step prompt:

1. Which URL forms can `add-source <url>` accept, and how is each verified through the Data API (never a
   youtube.com page)? How is a `/channel/UC…` URL stored, given `sources.yaml` holds only handles?
2. How does the command write `sources.yaml` so comments and order survive, re-validated and atomic?
3. How are duplicates detected (case, handle aliases)?
4. Does a blog feed belong in this slice, and how deep can its check go without a new dependency?
5. What do the triggered follow-ups ("Check what the first live run did not show", "Stale handle cache",
   zero-upload channel) require here?
6. What phase grouping should the plan use?

## Summary

- **Verification reuses `channels.list`; plan §3's page regex is superseded** (supported: live probes below).
  One `channels.list` call with `part=snippet,contentDetails,statistics` answers everything the command needs:
  `id`, `contentDetails.relatedPlaylists.uploads` (what `collect` caches), `snippet.customUrl` (the channel's
  canonical handle) and `statistics.videoCount` (zero-upload warning). It accepts exactly one of `forHandle`,
  `id`, `forUsername`; two at once answered HTTP 400 `incompatibleParameters` (probe). Unknown handle and
  unknown id both answered HTTP 200 with no `items` key (probe) — the same shape `resolveHandle` in
  `src/core/youtube/client.ts` already turns into `YouTubeError` reason `handle_not_found`.
- **Handles are case-insensitive and can be aliases.** `forHandle` returned the same channel for
  `@anthropic-ai`, `@ANTHROPIC-AI` and `anthropic-ai` (no `@`). `@t3dotgg` — already in `sources.yaml` —
  resolves to `UCbRP3c757lWg9M-U7TyEkXA` whose `customUrl` is `@theo`, and `@theo` resolves to the same id.
  `customUrl` came back lower-case in every probe (`@przeprogramowani` for `@Przeprogramowani`). So a
  string compare of handles (what `schema.superRefine` in `src/core/config/sources.ts` does today,
  case-sensitively) cannot catch `@theo` vs `@t3dotgg`. **Duplicates must be detected by channel id.**
- **`/channel/UC…` and `/user/…` map back to a handle without widening the schema.** `id=UCb2Y3vMeD6N4WDt5Acw7Arw`
  returned `customUrl` `@przeprogramowani`; `forUsername=GoogleDevelopers` returned `@googledevelopers`.
  All 9 channel answers in the probes carried `customUrl`. Recommendation: store `customUrl`; when it is
  absent, reject with a message asking for the `@handle` URL (no schema widening, the S-01 contract of
  `loadSources`/`collect` stays). `/c/<name>` has no Data API lookup (`forUsername` is the legacy
  username, not the custom URL; `search.list` costs 100 units and is fuzzy) — reject it with the same message.
- **Comment-preserving write: `yaml` 2.9.1 `parseDocument` + `addIn` + `toString()` works, with three traps**
  (scratch experiment on a copy of `sources.yaml`): (a) every comment and the key order survive, but the
  padding before inline comments collapses to one space (`"@Przeprogramowani"       # Polish…` becomes
  `"@Przeprogramowani" # Polish…`), a one-time cosmetic diff on the first add; (b) `addIn(["blogs"], …)`
  on a file **without** a `blogs` key creates a *map* (`blogs:\n  url: …`), not a sequence — the writer
  must `setIn(["blogs"], doc.createNode([entry]))` when the key is missing; (c) `blogs: []` stays flow style
  (`blogs: [ { url: … } ]`). A new `@handle` is quoted automatically (`@` cannot start a plain scalar); a
  URL is written unquoted unless the node's scalar type is set to `QUOTE_DOUBLE`. A raw text insert at
  the last item's `range` end was tried and **rejected**: the range of `@Przeprogramowani` ends after the
  following comment line `# Blogs are validated…`, so the new line landed under that comment.
- **Blog feeds: in scope, minimally — a live GET plus a root-element sniff, no new dependency.** The three
  configured feeds answered 200 with root `<feed>` (simonwillison, `application/xml`) and `<rss>`
  (latent.space after a redirect to `latent.space/feed`; pragmaticengineer, `application/xml`); the
  simonwillison home page answered 200 `text/html` with no feed root. Content-Type alone does not
  distinguish (two feeds say `application/xml`), the root element does. Full parsing, item extraction and
  feed autodiscovery from a home page stay with S-09.
- **`redact` question settled:** for the real key the `URL.searchParams` form equals `encodeURIComponent`
  (probe: key alphabet is `[A-Za-z0-9_-]`, serialized forms identical). They differ only for characters a
  Google key does not use (space → `+` vs `%20`; `!'()~` encoded only by `searchParams`). Adding the
  `URLSearchParams` form to `secrets` in `createYouTubeClient` plus a unit test with such a key is near-free.
- **Recommended phases: 4** (a small slice; padding to 6 would split pure functions from their only caller).
  None touches rendered UI or routes. See `## Proposed phase shape`.

## Detailed Findings

### 1. Command entry and wiring (current state)

- `main` in `src/core/cli.ts` accepts only `process.argv[2] === "fetch"`, prints
  `Unknown command: … Usage: fetch` and returns 2 otherwise; it loads `.env` from `resolveRoot(process.env)`
  (`src/core/paths.ts`) and tolerates only `ENOENT`. `add-source` adds a second branch; the URL is
  `process.argv[3]`.
- `package.json` `scripts` has `fetch: tsx src/core/cli.ts fetch`; the slice adds
  `add-source: tsx src/core/cli.ts add-source`, invoked as `pnpm run add-source <url>` (AGENTS.md:
  always `run`). That pnpm appends the extra argument is inferred from pnpm's documented `run` behaviour,
  not executed in this step.
- The test `real entry point under tsx` → `exits 2 on an unknown command` in `src/core/run-fetch.test.ts`
  asserts only `status 2` and `"Unknown command"`, so a widened usage string keeps it green.
- `runFetch`/`defaultRunFetchDeps` in `src/core/run-fetch.ts` are the pattern for an injectable runner:
  `root`, `env`, `fetch`, `now`, `out`, `err`; config and key are checked before any side effect; errors are
  printed as message only. An `runAddSource(deps, url)` mirroring it is testable without the network.

### 2. URL forms → lookup

| Input | Parse (local, `URL`) | Data API call | Stored as | Verified live |
|---|---|---|---|---|
| `https://www.youtube.com/@Handle` (also `m.`, no `www`, trailing `/videos`, query) | path segment starting `@` | `forHandle` | the handle as given (keeps the author's spelling) | yes (`@anthropic-ai`, `@ANTHROPIC-AI`, `@Przeprogramowani`, `@t3dotgg`) |
| bare `@Handle` | not a URL | `forHandle` | as given | same as above; accepting it is a convenience beyond FR-002's "URL" |
| `…/channel/UC…` | `UC` + 22 chars | `id` | `snippet.customUrl` | yes (`UCb2Y3vMeD6N4WDt5Acw7Arw` → `@przeprogramowani`) |
| `…/user/<name>` | segment after `user` | `forUsername` | `snippet.customUrl` | yes (`GoogleDevelopers` → `@googledevelopers`) |
| `…/c/<name>` | segment after `c` | none available | rejected: "use the channel's @handle URL" | n/a (Data API has no custom-URL filter) |
| `youtu.be/…`, `/watch?v=…`, `/shorts/…`, `/playlist?…` | video/playlist, not a channel | none | rejected | n/a |
| any other `http(s)` URL | not YouTube | blog check (§5) | `blogs: [{ url }]` | yes (3 feeds + 1 HTML page) |

- Storing the as-given handle for `/@handle` URLs keeps the case the author typed (the tracked file uses
  mixed case). Storing `customUrl` for id/username inputs gives a lower-case handle; that resolves the
  same (case-insensitive probe). Either form passes the schema regex `^@[A-Za-z0-9._-]+$` for the
  probed channels.
- **Gap:** YouTube handles may contain non-Latin characters; the schema regex in `src/core/config/sources.ts`
  rejects them, and no probed channel had one. The command should reject such a handle with the schema's
  message rather than widen the regex in this slice.

### 3. Client changes

- `resolveHandle` in `src/core/youtube/client.ts` calls `channels` with `part: "contentDetails"` and
  `forHandle`; `channelsSchema` is a non-strict `z.object`, so extra parts parse without breaking it.
  `collect` (`src/core/collect.ts`) depends only on `{ channelId, uploadsPlaylistId }`.
- Recommendation: add one method (e.g. `lookupChannel(by: { handle } | { id } | { username })`) returning
  `{ channelId, uploadsPlaylistId, customUrl?: string, videoCount?: number }` with
  `part=snippet,contentDetails,statistics`; keep `resolveHandle` as is (or delegate) so `collect` and its
  tests do not move. `statistics.videoCount` is a **string** in the response (probe: `"178"`), so the
  schema must coerce it. `channels.list` costs 1 quota unit whatever the parts (Data API quota table;
  not re-verified here).
- Recording: `src/core/youtube/recordings/channels.json` holds only `id` and `contentDetails`. Per the
  follow-up and profile § 7, the plan re-records `channels.list` with the new parts, scrubbing third-party
  text (`title`, `description`, `localized`, `thumbnails`), and extends `channelsBody` in
  `src/core/youtube/doc-shaped-samples.ts`; the `inventedPaths` guard in
  `src/core/youtube/client.recorded.test.ts` then keeps the builder honest. Observed `snippet` keys:
  `country, customUrl, description, localized, publishedAt, thumbnails, title`; `statistics` keys:
  `hiddenSubscriberCount, subscriberCount, videoCount, viewCount`.
- `redact` / `secrets` in `createYouTubeClient`: today `[apiKey, encodeURIComponent(apiKey)]`. The URL the
  client builds is serialized through `url.searchParams`; add `new URLSearchParams({ k: apiKey }).toString().slice(2)`
  and a test in `src/core/youtube/client.test.ts` (`YouTube client key redaction (Risk #7)`) with a key
  containing a space and `~`.

### 4. Writing `sources.yaml`

- `loadSources` in `src/core/config/sources.ts` reads a path and validates with the private `schema`.
  Re-validating the text before replacing the file needs a string entry point: split into
  `parseSources(text, label)` + `loadSources(path)`; `run-fetch` keeps calling `loadSources`.
- Writer recipe (experiment above): `parseDocument(text)`; fail on `doc.errors`; for YouTube
  `doc.addIn(["youtube"], { handle })`; for blogs, `addIn` when `blogs` is a sequence, else
  `setIn(["blogs"], doc.createNode([{ url }]))`; set `QUOTE_DOUBLE` on the new scalar to match the file;
  `doc.toString()`; `parseSources(result)` must pass; then write atomically.
- Atomic replace: mirror `set` in `createChannelCache` (`src/core/youtube/channel-cache.ts`: write
  `${path}.${process.pid}.tmp`, then `renameSync`). The temp file must sit next to `sources.yaml`
  (same filesystem). A cron `fetch` reading the file concurrently sees either the old or the new file.
- The cosmetic loss of inline-comment padding is a known trade-off of the `yaml` printer; nothing in
  `yaml` 2.9.1's `toString` options restores source columns (not exhaustively checked). Recommendation:
  accept it and say so in the plan, rather than hand-splicing text (rejected above).

### 5. Duplicates

- Case: `schema.superRefine` compares `entry.handle` exactly. Make it compare `handle.toLowerCase()`;
  the tracked `sources.yaml` has no case-only duplicates, so `loads the tracked sources.yaml` in
  `src/core/config/sources.test.ts` stays green. Blogs have no duplicate check today; add one on a
  normalized URL (lower-case host, trailing slash ignored) in the same `superRefine`.
- Aliases: the command resolves the new channel's id, then compares it with the ids of the handles already
  in `sources.yaml` — from `createChannelCache` `get`, and for an uncached handle via `resolveHandle`
  + `set` (1 unit each; 7 handles today). Match → refuse with "already present as `@t3dotgg`".
- Re-adding an existing handle is a duplicate, but the command should still overwrite that handle's cache
  entry with the fresh lookup: that is the minimal answer to "Stale handle cache" (moved handle → fixed
  by re-adding). Expiry, `--refresh` and remove-source stay out (re-file as a follow-up of this slice).

### 6. Blog feed check

- PRD FR-002 says "źródło" and its Socrates line says the command verifies the source so an error shows
  at once; FR-008/S-09 own blog *summaries*. `sources.yaml` already validates blogs (`z.url()`), and its
  comment says "Blogs are validated but not collected yet". So adding a blog URL is in FR-002; collecting
  it is S-09. The PRD does not say how deep the add-time check goes — silent, not contradictory.
- Recommended check, no dependency: `fetch` (injectable, `AbortSignal.timeout`, redirects followed) →
  2xx → strip BOM, `<?xml …?>`, `<?xml-stylesheet …?>` and comments → root element is `rss`, `feed` or
  `rdf:RDF`. Store the URL as given (latent.space redirects `www.` → apex; storing the given URL keeps it
  readable; the plan may store the final URL instead). A non-feed page → reject with "not an RSS/Atom feed;
  give the feed URL". Read the body with a size cap (latent.space's feed is ~1.2 MB).
- Risk to record: S-09 may change the blog entry shape (e.g. add a name); the command writes what
  `parseSources` accepts at that time, so it follows automatically.

### 7. Follow-ups

- `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` → "Check what the first live
  run did not show" (Trigger includes S-02): in scope = re-record `channels.list` (§3) and the `redact`
  encoding test (§3). Out: `upcoming`/`live` durations, the 50-id `videos.list` batch, `playlistSchema`
  tightening — they keep their collector trigger.
- same file → "Stale handle cache" (Trigger: S-02): in scope = overwrite on add/re-add (§5); the rest
  re-filed.
- `context/archive/2026-11-07-first-video-fetch-review/follow-ups/review-fixes.md` → "1. Channel with no
  uploads answering 404": `videoCount` comes in the same call at no extra cost, so `add-source` warns
  on `"0"` (it still adds the channel). Fixing `listUploads` for the 404 stays with that follow-up's trigger.

## Code References

- `src/core/cli.ts` — `main`: single-command dispatch, `.env` loading, exit 2 on unknown command.
- `src/core/run-fetch.ts` — `runFetch`, `defaultRunFetchDeps`, `RunFetchDeps`: injectable runner pattern.
- `src/core/config/sources.ts` — `schema`, `superRefine` duplicate check, `loadSources`, `Sources`.
- `src/core/youtube/client.ts` — `createYouTubeClient`, `get`, `resolveHandle`, `channelsSchema`, `redact`, `YouTubeError`.
- `src/core/youtube/channel-cache.ts` — `createChannelCache` (`get`, atomic `set`).
- `src/core/collect.ts` — `collect`, `collectChannel` (cache-first resolution keyed by the handle string).
- `src/core/youtube/doc-shaped-samples.ts` — `channelsBody`.
- `src/core/youtube/client.recorded.test.ts` — `RECORDINGS`, `inventedPaths`.
- `src/core/run-fetch.test.ts` — `real entry point under tsx` (tsx child pointed at a temporary `AI_DIGEST_ROOT`).
- `sources.yaml`, `package.json` (`scripts`), `.env.example`.

## Architecture Insights

- The engine keeps network and side effects behind injected deps (`fetch`, `out`, `err`, `now`) and checks
  config and key before touching anything; `add-source` should do the same: parse URL → read and parse
  `sources.yaml` → key check (YouTube only; a blog add needs no key) → network verify → duplicate check →
  write → cache set. Writing `sources.yaml` before the cache means a crash leaves a cache miss, which
  `collect` already resolves.
- Proposed exit codes (plan decides): 0 added; 1 the source was checked and refused (not found, duplicate,
  unsupported URL form, not a feed); 2 nothing ran (bad args, invalid `sources.yaml`, missing key, network
  failure). This mirrors `runFetch`'s 0/1/2 meaning.
- Operator lines stay English, as in `cli.ts`/`run-fetch.ts` (change.md decision).
- No migration: sources stay in `sources.yaml`, the id cache in `data/channels.json` (profile § 4 untouched).

## Historical Context (from prior changes)

- `context/archive/2026-11-07-first-video-fetch/` — S-01 fixed the config contract (strict objects,
  `youtube` min 1, `filters` required) and introduced the cache; plan §3's page-regex method was replaced
  by `channels.list forHandle` there (supported: `resolveHandle`). The roadmap risk "a config-format change
  in S-01 would affect the command" is now moot: the format is fixed and the command validates through
  the same schema.
- `context/archive/2026-11-07-first-video-fetch-review/` — added `pageInfo.totalResults` handling in
  `listUploads` and filed the zero-upload 404 follow-up (§7).
- `ai-digest-2-PLAN.md` §3 "fetch the channel page once and regex `channelId`" — **contradicted** by the
  current code and forbidden by the run notes; superseded.

## Related Research

- `context/archive/2026-11-07-first-video-fetch/research.md`
- `context/archive/2026-11-07-first-video-fetch-review/research.md`

## Proposed phase shape

Four coarse phases; no phase touches rendered UI or routes (phase 1 has none), so none needs a visual gate
or E2E.

1. **Config writer** — `parseSources`/`loadSources` split, case-insensitive handle and normalized blog-URL
   duplicate checks, `addSourceEntry(text, entry)` with the Document API recipe and its three traps,
   atomic write. Driver: `tdd` (pure text in/out plus temp files).
2. **YouTube lookup** — URL parser (`classifySourceUrl` → handle | id | username | blog | rejected form),
   `lookupChannel` in the client with `customUrl`/`videoCount`, re-recorded `channels.json` + builder,
   `redact` form-encoding fix. Driver: `tdd`; the live re-recording is a manual/impl sub-step against the
   real API (scrubbed, key never stored).
3. **Blog feed check** — `checkFeed(fetch, url)` with root sniff, size cap, timeout; unit tests on canned
   bodies (feed, Atom, RDF, HTML, 404, timeout). Driver: `tdd`.
4. **Command wiring + live check** — `runAddSource` (deps like `runFetch`), dedupe by channel id, cache
   overwrite, zero-upload warning, exit codes, `cli.ts` dispatch, `package.json` script, AGENTS.md
   Commands line, `real entry point under tsx` cases; then a live `pnpm run add-source` against a
   temporary `AI_DIGEST_ROOT` copy (one handle URL, one `/channel/` URL, one duplicate alias, one feed,
   one HTML page). Driver: `tdd` for the runner, `impl` for the live check.

Phases 2 and 3 are independent; phase 4 depends on all three.

## Open Questions

- Is `snippet.customUrl` ever absent for a live channel? All 9 probe answers had it; the recommended
  fallback (refuse with a message) holds either way. Owner: plan.
- Store a `/@handle` input as typed or as `customUrl`? Recommendation above: as typed. Owner: plan.
- Accept a bare `@handle` (not a URL)? Recommendation: yes, it is the same lookup. Owner: plan.
- Store a redirected feed's final URL or the given one? Recommendation: given. Owner: plan.
- Non-Latin handles: rejected by the existing regex; not widened here.
