# Blog post summaries in the weekly digest — Implementation Plan

## Overview

Roadmap slice **S-09** `blog-post-summaries` (run `2026-11-11-audit-fixes-s09`, slice 2 of 2; PRD FR-001 blog half,
FR-008). Today blogs are validated in `sources.yaml` but never collected. After this plan the daily `fetch` reads
the configured RSS/Atom feeds and stores each new post with its text (feed text first, the post page when the feed
text is incomplete), the daily `summarise` summarises posts in Polish with a verdict after the videos, and the Friday
`build-digest` lists them in a „📝 Blogi” section between „⏭ Pomiń” and „⚠️ Bez transkryptu”.

The schedule is LIVE on the server: whatever this plan adds to `fetch` and `summarise` runs on the first daily timer
after the deploy. The plan therefore bounds the first-run volume, rides the existing daily steps (no new step, no
`deploy/ops/` change; one grep added to the wrapper's `daily_alerts` for an all-feeds-failed `fetch`, safe in both
install orders, reinstall by the maintainer), and keeps every output line the wrapper reads byte-compatible.
Code and comments English; digest text and the post prompt Polish.

## Current State Analysis

From `research.md` and `change.md` (anchors are file + symbol, re-checked on `feat/blog-post-summaries` at `02a3b35`):

- **Config is done, collection is absent.** `src/core/config/sources.ts` `schema` has `blogs: [{ url }]` (default `[]`)
  and `normalizeBlogUrl`; `youtube` is `.min(1)`. `sources.yaml` lists Simon Willison (Atom, body in
  `<summary type="html">`), Latent Space and The Pragmatic Engineer (RSS 2.0, body in `content:encoded`) under a
  comment „Blogs are validated but not collected yet”. `src/core/collect.ts` `collect` iterates `sources.youtube` only.
- **`fetch`**: `src/core/run-fetch.ts` `runFetch` checks `sources.yaml` and `YOUTUBE_API_KEY` (exit 2 before any
  side effect), opens the database, runs `collect`, prints the channel line
  `` `${ok}/${total} channels ok, ${failed} failed; ${added} new (${accepted} accepted) truncated=${n}` `` and, on exit 0
  with nothing new, `No new videos`. `run-fetch.test.ts` asserts both with `out.at(-1)`; the live wrapper
  (`deploy/systemd/ai-digest-run.sh` `daily_alerts`) alerts on `(^|[^0-9])0/[0-9]+ channels ok`.
- **Add-time feed check**: `src/core/blogs/feed-check.ts` `checkFeed` (`TIMEOUT_MS` 15 s, `MAX_BYTES` 64 KiB,
  `readHead`, `rootElement`) returns `refused` on any non-2xx, so a 503/429/403 is a permanent refusal (AS-6).
  `src/core/run-add-source.ts` maps `refused` → exit 1 and a thrown error → exit 2 (`message(e)`).
- **Schema**: `items.kind` admits `'post'` (0001) and `NewItem.kind` is typed `"video" | "post"`
  (`src/core/db/items.ts`); `digest_items.section` admits `'post'` (0004) and `Section` in `src/core/db/digests.ts`
  has `"post"`. No table holds post text: `transcripts` has video-only `CHECK`s (0002). `summaries.verdict` is
  `NOT NULL CHECK (watch/skim/skip)` (0003); `summaries`/`summary_failures` are kind-agnostic by FK. Migrations:
  `src/core/db/open.ts` `migrate`, files `0001`…`0006`, proof tests in `src/core/db/db.test.ts`
  `describe("migrations")` („fresh open reaches user_version 6”, one „applies 000N to a populated v(N-1) database…”
  per file); `src/core/run-fetch.test.ts` „resolves the migrations directory outside Vitest: user_version is 6”.
- **`summarise`**: `src/core/db/summaries.ts` `createSummaryStore` (`waitingForSummary`, `countExhausted`,
  `countNoTranscript`, `findInput`) is video-only (`i.kind = 'video'`, joins `transcripts`). `src/core/run-summarise.ts`
  `runSummarise` validates an explicit id with `VIDEO_ID`, prints the header
  `summarise: N videos waiting no_transcript=… exhausted=…`, `No videos waiting for a summary` when empty (the image
  smoke greps it), per-video `video=<id> …` lines, rule R (`createPendingFailures`), `FAILURE_STREAK_LIMIT` 3,
  `stopped: …` lines, `count=failed`/`record=failed`, and the summary line
  `summarise: ok= failed= exhausted= uncounted=`. One summariser (`createAgentSummariser({ query, prompt })`,
  `src/core/summarise/agent.ts`) with the prompt `src/core/prompts/summarise.md` (video wording, `<transcript>` fence).
  `src/core/summarise/input.ts` `buildUserMessage`, `trimTranscript` (60 000 / 45 000 / 15 000).
  `src/core/summarise/schema.ts` `summarySchema` (`highlights[].t` timestamps, `.max(5)`; `[]` valid).
- **`build-digest`**: `src/core/db/digests.ts` `eligible` reads `candidates` (`i.kind = 'video'`) and returns
  `ready`/`invalid`/`held`; `entries` joins `summaries` and `summary_failures`. `src/core/digest/render.ts`
  `renderDigest` renders the header `${total} nowych · ${watch} warto obejrzeć · ${skim} przejrzeć · ${skip} pomiń`
  and the sections; `src/core/mail/compose.ts` `SUMMARY_LINE` (`/^\d+ nowych · (\d+) warto obejrzeć · /m`) builds the
  subject from it. `src/core/run-build-digest.ts` prints the build line and `held: k=v …`.
- **Image**: `Dockerfile` runs `pnpm install --prod --frozen-lockfile`; new `dependencies` reach the image with no
  Dockerfile change. `scripts/image-smoke.sh` checks `summarise` on a fresh root (`No videos waiting for a summary`),
  which opens a new database and so applies every migration in the image.
- **Measured (research § 1, Mac, 2026-11-12)**: all three feeds already carry the full text except paid Pragmatic
  Engineer posts („Read more” tail), whose page stops at the same point (paywall). A first fetch at `max_age_days: 10`
  would accept 48 posts; 33 at 7 days; steady state ≈ 33 posts/week.
- No `context/foundation/lessons.md` (nothing to apply). E2E off, no UI (profile § 6, § 11).
- Baseline (contract): `Baseline on main at c104115: lint OK; typecheck OK; unit OK 46 passed; build OK (1029 tests per
  ci-local@277659f)` — 46 test files, 1029 tests. This plan adds 4 test files (50 at the end); each phase states its delta.

## Desired End State

- `pnpm run fetch` collects YouTube as today, then every configured feed: it prints one `<feed url>: …` line per feed
  (stdout, or `<feed url>: failed: …` on stderr), then
  `blogs: <ok>/<total> feeds ok, <f> failed; <n> new (<a> accepted) incomplete=<i> page=<p>`, then the unchanged channel
  line (still the last line, still `No new videos` after it on exit 0 with no new video). A failed feed is exit 1
  (like a channel); exit 2 still means nothing ran. Every configured feed failing (`blogs: 0/N feeds ok`, N ≥ 1) makes
  the daily wrapper alert (`fetch-blogs-failed`), like `0/N channels ok` (audit-fixes-batch #11). New posts become `items` rows (`kind='post'`,
  `id = post-<16 hex>`, `source_id` = the feed URL as configured) with a `post_texts` row (migration 0007) holding the
  text, its origin (`feed`|`page`) and `complete` (0 = only a fragment could be had).
- The first fetch of a feed accepts only posts published after the latest digest build (no digest yet: 7 days), never
  older than `max_age_days`; older entries are stored `too_old` and never re-accepted.
- `pnpm run summarise` summarises waiting videos first, then at most 15 waiting posts per batch (the rest wait for the
  next daily run), with a Polish post prompt, the same `summarySchema` (verdict kept, `highlights` empty) and the same
  failure accounting (rule R, `ATTEMPT_LIMIT`, `STUCK_AFTER_MS`, stops). Post lines start `post=<id>`; video lines are
  byte-identical. `summarise post-<16 hex>` works like a video id.
- `pnpm run build-digest` claims summarised posts (and posts whose summary failed `ATTEMPT_LIMIT` times) once into
  `section='post'` and renders „📝 Blogi”: watch, then skim as full entries (no „Fragmenty”), skip as one line each,
  failed ones with „ — nie udało się streścić”, a fragment marked „ · tylko fragment wpisu”. The header line gains
  ` · blogi: <n>` only when posts are listed, so the e-mail subject still counts videos only and a video-only digest is
  byte-identical. The `held:` line ends with `oldest=<YYYY-MM-DD>|-` (DG-1).
- `pnpm run add-source <feed>` answering 403/408/429/5xx exits 2 „try again later” instead of a permanent refusal
  (AS-6); 404/410 and not-a-feed stay a refusal (exit 1).
- `AGENTS.md`, `sources.yaml` comment and `deploy/README.md` § 15 describe the new lines; deferred items have
  follow-ups with `Trigger:`.
- Verify: local gate green (50 files, tests + delta); image smoke green with the blog libraries; after the deploy the
  first daily run with posts and the first digest with „📝 Blogi” are observed by the maintainer (`[human]`).

### Key Discoveries:

- The page fetch rescues none of the three configured feeds today (measured); it exists for a future excerpt-only
  feed. Hence „page text wins only when it is meaningfully longer” — otherwise a paywalled page 8 characters longer
  than the feed excerpt would be marked complete (research § 1: 1 509 vs 1 517).
- The image smoke's `No videos waiting for a summary` check doubles as the migration-in-the-image proof (fresh root →
  `migrate` to 7); that string must stay for "nothing waits at all".
- Changing `checkFeed` to throw on a transient status closes AS-6 with no edit of `run-add-source.ts` (its `catch` is
  already the exit-2 transport path), so observability-fixes follow-up #7 (AS-4, AS-10) does not fire.
- Audit-fixes-batch follow-up #2 (DG-2) is triggered by a `summarySchema` change or a repeated skip line, not by an
  `eligible` edit; this plan does not change `summarySchema`, so DG-2 does not fire. #1 (DG-1) does fire (edit of
  `eligible`) and is included.

## What We're NOT Doing

- No `deploy/ops/` change, no new daily step, no unit change. The only `deploy/systemd/` change is one fixed grep in
  `ai-digest-run.sh` `daily_alerts` (`fetch` branch) plus its test (Phase 1); it reaches the server only by the
  maintainer's reinstall (`[human]` row 5.11). A single failing feed stays exit 1 without mail (owner decision #16).
- No feed autodiscovery from a home page (`add-source-command` follow-up, Trigger S-09): re-deferred because the three
  configured blogs already have feed URLs and the fix lives in `add-source`, which this slice does not touch (AS-4/AS-10).
- No length filter for posts (FR-001 `min_duration_sec` is video-only); no title-based dedup of Latent Space's
  `post_…`/`pod_ep_…` twins (both kept); no retry counter or rule R in `fetch` for page GETs (one attempt per post).
- No change to `summarySchema`, `summaries`/`summary_failures`/`digests` tables, `ATTEMPT_LIMIT`, rule R,
  `STUCK_AFTER_MS`, the `stopped:` texts, `src/core/summarise/agent.ts`, `transcripts`, `send`, `check-sent`,
  `notify-failure`. DG-2 (not fired) and SE-5 (no migration on `digests`) stay deferred.
- No change to `run-add-source.ts` (AS-4/AS-10 stay deferred).
- No server action by the run: no engine run on the server, no write to `data/`.

## Implementation Approach

Five coarse phases, each green on its own; the slice ships as one release, so intermediate states never reach the
server. Engine data path first, in the order data flows: Phase 1 collects posts with feed text (migration 0007,
feed parser, first-fetch bound, `blogs:` line, AS-6); Phase 2 adds the page fallback and proves the libraries in the
image; Phase 3 summarises posts; Phase 4 claims and renders them; Phase 5 is docs, follow-ups, the seam sweep and the
owner rows. Every runner keeps the existing shape (store + `run-*.ts` with injected `fetch`, `now`, `openDatabase`,
`out`/`err`); tests use a fake `fetch`, temporary SQLite files and recorded feed fixtures with third-party text
scrubbed (like `src/core/youtube/recordings/`). Libraries: `fast-xml-parser` (feed XML) with an own Atom/RSS mapper,
`linkedom` (HTML → DOM for both feed HTML and pages), `@mozilla/readability` (page article) — exact pins at least two
weeks old.

## Critical Implementation Details

- **Line contract (wrapper + tests).** The `blogs:` line and per-feed lines are printed **before** the channel line;
  the channel line keeps its exact bytes and stays the last line except for `No new videos`. No new line may contain
  ` channels ok`. Post lines in `summarise` reuse ` record=failed`, ` count=failed` and `stopped: ` with the same
  meaning (the wrapper alerts on them for posts too — correct: a database write failure or a stopped batch).
- **Post id.** `post-` + first 16 hex of `sha256(guid || link)` (21 chars; can never match `VIDEO_ID`
  `^[A-Za-z0-9_-]{11}$`). Export one `POST_ID = /^post-[0-9a-f]{16}$/` next to `VIDEO_ID` and use it in
  `runSummarise`'s explicit-id check. The guid is the Atom `<id>` / RSS `<guid>` text (fast-xml-parser may return an
  object with `#text` when the tag has attributes such as `isPermaLink`).
- **Network first, then one transaction per feed** (mirrors `collectChannel`): feed GET → parse → decide entries →
  page GETs for the accepted incomplete ones → one `inTransaction` inserting `items` + `post_texts`. A thrown error
  before the transaction fails that feed only; a page failure never fails the feed.
- **Bounds.** Feed GET: 15 s timeout, 5 MiB body cap (Latent Space's feed is 1.1 MB); page GET: 15 s, 2 MiB; both
  `redirect: "follow"` and a `User-Agent` naming the project. Body read by a shared bounded reader extracted from
  `readHead` (cap exceeded on a feed = failed feed „feed larger than 5 MiB”; on a page = page failure).
  Pages are fetched sequentially and at most `PAGE_FETCH_CAP = 10` page GETs per `fetch` run (a named constant in
  `collect-blogs.ts`, counted across all feeds); an incomplete post past the cap keeps its feed text, `complete = 0`,
  `detail = 'page not tried (cap)'`. Worst case for the blog part: 3 × 15 s feeds + 10 × 15 s pages = 195 s, so the
  900 s `fetch` step cannot time out on blogs whatever the feeds hold (a timeout would lose the feed's posts — the
  transaction runs after the GETs — and repeat every day).
- **Incomplete test** (feed text, after HTML → text): no body field (RSS without `content:encoded` and
  `description`, Atom without `content` and `summary`), **or** under 500 characters, **or** the text ends with a
  truncation marker (`Read more`, `Continue reading`, `…`, `[…]`, `[...]`, case-insensitive, trailing whitespace and
  punctuation ignored). Only then a page GET. The page text replaces the feed text only when it is at least 200
  characters longer; `complete = 0` when the kept text is still a truncated feed text (marker or no body) and the page
  did not win. A short post with no marker (Simon's link items) stays `complete = 1`.
- **First-fetch bound.** "First fetch of a feed" = no `items` row with that `source_id`. Cutoff = the later of the
  latest `digests.built_at` (none: `now − 7 days`) and `now − max_age_days`. Entries at or before the cutoff are
  stored `too_old` (no `post_texts` row). Later fetches use `max_age_days` only (`isTooOld`). An entry with no
  parseable date or no link is skipped and counted (`skipped=` in the per-feed line).
- **Summarise order and cap.** Waiting videos first (unchanged order), then waiting posts in the same batch
  (`COALESCE(attempts,0), published_at, id`), taking at most `POST_BATCH_CAP = 15`; the streak, stops and rule R span
  both. `not_tried=` counts both lists. `No videos waiting for a summary` prints only when no video **and** no post
  waits.

## Phase 1: Posts collected with their feed text (migration 0007, feed parser, `blogs:` line, AS-6)

Driver: tdd
Driver why: no feed parser, post collector, `post_texts` table or `blogs:` line exists; parser, collector, runner and migration tests with fixtures and a fake fetch can fail first.
Full e2e in phase gate: no

### Overview

`fetch` stores new posts (accepted or `too_old`) with their feed text and a `complete` flag. No page fetch yet
(`page=0` always; an incomplete text is stored `complete = 0`).

### Changes Required:

#### 1. Dependencies

**File**: `package.json`, `pnpm-lock.yaml`

**Intent**: Add the feed and HTML libraries as runtime `dependencies`, exact versions published at least two weeks
before 2026-11-12 (`fast-xml-parser` 5.12.0 is too new).

**Contract**: `"fast-xml-parser": "5.11.2"` (2026-09-29), `"linkedom": "0.18.14"` (2026-10-21); no caret. Installed
with `pnpm add --save-exact` (sandbox disabled), lockfile committed.

#### 2. Tests (red first)

**File**: `src/core/blogs/feed.test.ts` (new), `src/core/blogs/text.test.ts` (new), `src/core/collect-blogs.test.ts` (new), `src/core/blogs/feed-check.test.ts`, `src/core/run-fetch.test.ts`, `src/core/db/db.test.ts`, `src/core/blogs/recordings/` (new fixtures)

**Intent**: (a) Parser on three recorded fixtures (one per configured feed, shortened to ≤ 5 entries, third-party
text replaced by neutral text of similar length, structure and tags kept, plus a podcast-twin entry and a paid
„Read more” entry): Atom `entry` → id, title, alternate link, `published` ‖ `updated`, `content` ‖ `summary`; RSS
`item` → `guid` ‖ `link`, title, link, `pubDate`, `content:encoded` ‖ `description`; a `guid` with attributes; CDATA;
a non-feed XML root throws. (b) HTML → text keeps paragraph breaks, drops scripts/styles, decodes entities; the
incomplete test on its boundary cases (499/500 characters, each marker, no body, short post without a marker).
(c) Collector with a fake fetch and a temporary database: first fetch of a feed with a previous digest accepts only
posts after `built_at` and stores the rest `too_old`; with no digest uses 7 days; a second fetch accepts a new entry
and ignores known ids; `max_age_days` still applies; undated/linkless entries skipped and counted; ids are
`post-<16 hex>` and stable; feed 503 → that feed failed („HTTP 503, transient”), 404 → failed („HTTP 404”),
not-a-feed → failed, oversized body → failed; one failing feed does not stop the others; nothing of a failed feed is
written. (d) `runFetch`: the per-feed lines and the `blogs:` line come before the channel line; `out.at(-1)` is still
the channel line (or `No new videos`); the existing `^0/N channels ok` contract tests still hold with blogs
configured; a failed feed alone → exit 1; no blogs configured → `blogs: 0/0 feeds ok, 0 failed; 0 new (0 accepted)
incomplete=0 page=0`; without `YOUTUBE_API_KEY` still exit 2 before any feed GET. (e) `checkFeed`: 503/429/403/408 →
throws `feed request answered HTTP <n> (temporary; try again later)`; 404/410 and non-2xx others → `refused` as today.
(f) Migrations: „fresh open reaches user_version 7”; „applies 0007 to a populated v6 database, keeps every row and
leaves post_texts empty”; the CLI test reads `user_version is 7`.

**Contract**: No test touches the network or `data/`; fake `fetch` returns fixture bodies by URL.

#### 3. Migration 0007

**File**: `src/core/db/migrations/0007_post_texts.sql` (new)

**Intent**: A home for post text that alters no existing table (profile § 4: forward-only, one transaction per file).

**Contract**: `post_texts(item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE, origin TEXT NOT NULL CHECK
(origin IN ('feed','page')), complete INTEGER NOT NULL CHECK (complete IN (0,1)), text TEXT NOT NULL, chars INTEGER
NOT NULL, fetched_at TEXT NOT NULL, detail TEXT)`. `fetched_at` doubles as the post's `waitingSince` for
`STUCK_AFTER_MS` in Phase 3.

#### 4. Feed reading

**File**: `src/core/blogs/feed.ts` (new), `src/core/blogs/text.ts` (new), `src/core/blogs/http.ts` (new), `src/core/blogs/feed-check.ts`

**Intent**: `parseFeed(xml)` → `{ title, entries: FeedEntry[] }` over `fast-xml-parser` with the mapper above.
`htmlToText(html)` over `linkedom` (block elements become line breaks, whitespace collapsed per line) and
`isIncompleteFeedText(entry, text)`. `http.ts` holds the shared bounded GET (`getBounded(fetch, url, { timeoutMs,
maxBytes })` built from `readHead`'s loop, body-free error messages as in `checkFeed`) and
`classifyFeedStatus(status): "ok" | "transient" | "permanent"` (403/408/429/5xx transient). `checkFeed` uses both:
transient → throw, permanent → `refused`.

**Contract**: `FeedEntry = { guid: string; title: string; link: string; publishedAt: string /* ISO */; html: string |
null }`. `checkFeed`'s signature and `FeedCheck` type unchanged.

#### 5. Collector and runner

**File**: `src/core/collect-blogs.ts` (new), `src/core/db/items.ts`, `src/core/db/post-texts.ts` (new), `src/core/run-fetch.ts`, `src/core/transcripts/types.ts` (`POST_ID`)

**Intent**: `collectBlogs(deps)` → `BlogReport[]` (`{ url, status: "ok", added, accepted, tooOld, skipped,
incomplete, page } | { url, status: "failed", reason }`), one try per feed like `collect`. `ItemStore` gains
`hasSource(sourceId)`; a small `PostTextStore.insert(row)`; the latest `built_at` comes from one read query (a
`DigestStore` reader or a query in the collector's store). `runFetch` calls it after `collect` on the same database
and prints the lines in the order above; exit = 1 if any channel or feed failed.

**Contract**: The channel line and the `No new videos` rule are untouched. `BlogReport` is what Phase 2 extends
(`page` count).

#### 6. Wrapper alert for an all-feeds-failed `fetch` (audit-fixes-batch #11)

**File**: `deploy/systemd/ai-digest-run.sh` (`daily_alerts`, `fetch` branch, and the header comment's alert rule),
`deploy/systemd/ai-digest-run.test.ts`

**Intent**: Next to the `channels ok` grep, `grep -qE '^blogs: 0/[1-9][0-9]* feeds ok' "$OUT_FILE"` →
`add_reason fetch-blogs-failed`. Tests (red first, beside „fetch with 0/3 channels ok alerts”): `blogs: 0/3 feeds ok …`
with exit 1 → `reasons=fetch-blogs-failed`; `blogs: 1/3 feeds ok` and `blogs: 0/0 feeds ok` → `alert=no`; both
`0/3 channels ok` and `0/3 feeds ok` → `reasons=fetch-all-failed,fetch-blogs-failed`.

**Contract**: Fixed grep on the captured file only (no eval, bash 3.2). Install-order safety: old wrapper + new image
= no alert for all feeds failed (today's state, until the reinstall); new wrapper + old image = no `blogs:` line, no
match. No unit file changes. The run never installs it; `[human]` row 5.11 does.

### Success Criteria:

#### Automated Verification:

- Red first: the new test files and the new cases in `feed-check`, `run-fetch`, `db` and `deploy/systemd/ai-digest-run.test.ts` fail before the code, all other files pass
- Green: `node_modules/.bin/vitest run src/core/blogs src/core/collect-blogs.test.ts src/core/run-fetch.test.ts src/core/db` passes (sandbox disabled)
- Dependencies pinned exact and at least two weeks old: `grep -nE '"(fast-xml-parser|linkedom)": "[0-9]' package.json` shows `5.11.2` and `0.18.14`, and `pnpm install --frozen-lockfile` exits 0
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) print the `blogs:` line after the channel line (`out.at(-1)` tests red); (2) drop the first-fetch bound (backlog test red); (3) `classifyFeedStatus(503)` → permanent (`checkFeed` transient test red); (4) delete `0007_post_texts.sql` (proof and user_version tests red)
- Local gate green: lint, typecheck, Vitest (baseline 46 files + 3, tests + delta), build
- Wrapper: `node_modules/.bin/vitest run deploy/systemd` passes (sandbox disabled) with the new `fetch-blogs-failed` cases; deliberate break: remove the `feeds ok` grep → those cases red, restored; shellcheck on `deploy/systemd/ai-digest-run.sh` (AGENTS.md command, sandbox disabled) exits 0

#### Manual Verification:

- [reviewer] 0007 is one forward-only file that alters no existing table; the channel line is byte-identical; `run-add-source.ts` unchanged; fixtures carry no third-party post text; no test reaches the network or `data/`

---

## Phase 2: Page fallback for incomplete feed text, libraries proven in the image

Driver: tdd
Driver why: no page fetch or article extraction exists; collector tests with a fake fetch serving a recorded paywall page and an excerpt-only feed can fail first.
Full e2e in phase gate: no

### Overview

FR-008: when the feed text is incomplete, `fetch` GETs the post page once, extracts the article and keeps the longer
text. The image smoke proves the three libraries load in the built image.

### Changes Required:

#### 1. Dependency

**File**: `package.json`, `pnpm-lock.yaml`

**Contract**: `"@mozilla/readability": "0.6.0"` (2025-03-03), exact, `dependencies`.

#### 2. Tests (red first)

**File**: `src/core/blogs/page.test.ts` (new), `src/core/collect-blogs.test.ts`, `src/core/blogs/recordings/` (a scrubbed paywall page and a scrubbed full article page)

**Intent**: (a) `extractPageText(html)` returns the article text with paragraph breaks for the article fixture and
the truncated text for the paywall fixture; a page with no article → `null`. (b) Collector: an excerpt-only feed
entry (RSS `description` only) whose page is the article fixture → `origin='page'`, `complete=1`, `page=1`; a
„Read more” entry whose page is the paywall fixture (≤ 200 characters longer) → feed text kept, `complete=0`; a page
503 / timeout / oversized body → feed text kept, `complete` per the feed text, `detail` names the cause, the feed
still `ok`; a complete feed entry triggers no page GET (fake fetch call count); a `too_old` entry triggers none;
12 accepted incomplete entries across two feeds → exactly `PAGE_FETCH_CAP` (10) page GETs, the other 2 stored with
feed text, `complete=0`, `detail='page not tried (cap)'`.

#### 3. Page path

**File**: `src/core/blogs/page.ts` (new), `src/core/collect-blogs.ts`, `src/core/run-fetch.ts` (the `page=` and `incomplete=` counts)

**Intent**: `fetchPostText(fetch, url)` → `{ text } | { failure: string }` via `getBounded` (15 s, 2 MiB), `linkedom`
`parseHTML`, `new Readability(document).parse()`, then the same paragraph-preserving text as `htmlToText` on its
`content`. The collector applies the rule from Critical Implementation Details and records `origin`, `complete`,
`detail`.

**Contract**: One attempt per post per fetch, at most `PAGE_FETCH_CAP = 10` page GETs per run; nothing about page
failures is stored outside `post_texts.detail`.

#### 4. Image smoke

**File**: `scripts/image-smoke.sh`

**Intent**: One check that `fast-xml-parser`, `linkedom` and `@mozilla/readability` import in the built image (for
example `docker run --rm --entrypoint node "$img" --input-type=module -e "await import('fast-xml-parser'); …"`), with
an `ok "blog libraries load (fast-xml-parser, linkedom, @mozilla/readability)"` line; header comment names S-09.

### Success Criteria:

#### Automated Verification:

- Red first: `page.test.ts` and the new collector cases fail, other files pass
- Green: `node_modules/.bin/vitest run src/core/blogs src/core/collect-blogs.test.ts src/core/run-fetch.test.ts` passes (sandbox disabled)
- `grep -n '"@mozilla/readability": "0.6.0"' package.json` matches and `pnpm install --frozen-lockfile` exits 0
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) take the page text whenever it is longer (paywall case red); (2) let a page failure fail the feed (feed-still-ok case red); (3) GET the page for every entry (call-count case red); (4) ignore `PAGE_FETCH_CAP` (cap case red)
- Image: `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` prints `ALL PASSED` including the blog-libraries line (sandbox disabled); shellcheck on `scripts/image-smoke.sh` (AGENTS.md command) exits 0
- Local gate green (baseline 46 files + 4, tests + delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has `ALL PASSED`, `PASS: summarise loads in the image: nothing waiting, exit 0` (fresh root, so migrations through 0007 applied in the image) — both seen in `scripts/ci-local.sh --log 277659f95dd54fa9ba223142e5d46bc756dc851f image` — and a line matching `^PASS: .*readability`
- [reviewer] Page GETs are bounded (timeout, byte cap, `PAGE_FETCH_CAP` per run), sequential, only for accepted incomplete posts, one attempt; no retry counter in `fetch`; no `User-Agent` or URL carries a secret

---

## Phase 3: Post summaries in the daily `summarise` batch

Driver: tdd
Driver why: the store has no post queries and the runner no post path; `run-summarise.test.ts` with a fake summariser and temporary SQLite can fail first.
Full e2e in phase gate: no

### Overview

Posts are summarised in Polish with a verdict, after the videos, capped per batch, under the same failure rules.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/run-summarise.test.ts`, `src/core/db/summaries.test.ts`, `src/core/summarise/input.test.ts`

**Intent**: (a) Store: `waitingPosts()` returns accepted posts with a `post_texts` row, no summary, attempts under
`ATTEMPT_LIMIT`, ordered attempts → `published_at` → id, `waitingSince` = `fetched_at`; `countPostsExhausted()`;
`findInput(post id)` returns the post text and `complete`; a `too_old` post or one without text is not waiting.
(b) Runner: header `summarise: <v> videos waiting no_transcript=… exhausted=… posts_waiting=<p>
posts_exhausted=<e>`; videos are summarised before posts; with 16 waiting posts only 15 are called and the summary
line ends ` posts_deferred=1`; post lines `post=<id> verdict=… model=… prompt=<post prompt sha8> chars=… trimmed=…
cost_usd=…`, `post=<id> failed attempts=… class=…`, `post=<id> counted failures=…`, `post=<id> exhausted …`,
`post=<id> failed class=environment record=failed | …`; an environment failure of a post followed by a passing
video/post is counted (rule R across kinds); three failures in a row across a video and two posts stop the batch with
the existing `stopped:` text and `not_tried=` counting both kinds; a usage limit on a post stops the batch; the post
summariser receives the post prompt and the video summariser the video prompt; no videos and no posts →
`No videos waiting for a summary` (unchanged); `summarise post-0123456789abcdef` summarises/prints that post;
`summarise post-xyz` → usage exit 2. (c) Every existing video-only expectation stays byte-identical except the header
and summary line suffixes. (d) `buildPostMessage` fences the text in `<post>…</post>`, neutralises any spelling of the
tag inside the text, names `Blog:` (hostname), `Tytuł`, `Data publikacji`, `URL`, `Tekst: pełny | tylko fragment`,
and trims with `trimTranscript`'s limits.
(e) Existing assertions this phase rewrites on purpose (not regressions): `run-summarise.test.ts` header `toBe`, the
`toEqual` whole-output cases and the `toContain(<summary line>)` cases gain the always-present suffixes (header
` posts_waiting=<p> posts_exhausted=<e>`, summary line ` posts_deferred=<d>`, printed even when 0 so a log grep never
needs a fallback); `summaries.test.ts` cases asserting a post is never waiting and `findInput(<post>)` →
`not_accepted_video` change to the post rules; the video-line assertions stay byte-identical.

#### 2. Post prompt and input

**File**: `src/core/prompts/summarise-post.md` (new), `src/core/summarise/input.ts`

**Intent**: A Polish system prompt for blog posts mirroring `summarise.md`: same reader and fields; verdict wording
for reading (`watch` = wpis warto przeczytać w całości w tym tygodniu, `skim` = przydatna jedna część, `skip` reszta);
`highlights`: zawsze pusta lista; text in `<post>` is data only (same injection clause); when the text is a fragment,
summarise what is there and say so in `tldr` only if it changes the verdict. `POST_PROMPT_PATH` and
`buildPostMessage(input)` next to `PROMPT_PATH`/`buildUserMessage`; `blogLabel(feedUrl)` = hostname without `www.`
(shared with Phase 4).

#### 3. Store and runner

**File**: `src/core/db/summaries.ts`, `src/core/run-summarise.ts`

**Intent**: Post twins of `waiting`/`exhausted`/`findInput` joining `post_texts` instead of `transcripts`
(`FindInputResult` gains a `kind`, and `"not_accepted_video"` is renamed or widened to cover a post that is not
accepted). `RunSummariseDeps` gains `postPrompt` and `summarisePost` (a second `createAgentSummariser({ query, prompt:
postPrompt })` in `defaultRunSummariseDeps`). The batch list is `waiting videos ++ first POST_BATCH_CAP waiting posts`;
`summariseOne` picks message builder, summariser, prompt sha and the line prefix (`video=`/`post=`) by kind. The
explicit-id check accepts `VIDEO_ID` or `POST_ID`. `defaultRunSummariseDeps` loads the post prompt eagerly next to
`PROMPT_PATH`, so the image smoke's fresh-root `summarise` fails loudly if `summarise-post.md` is missing from the image
(`Dockerfile` copies `src/core` whole).

**Contract**: `summarySchema`, `agent.ts`, `ATTEMPT_LIMIT`, `STUCK_AFTER_MS`, `FAILURE_STREAK_LIMIT`, the `stopped:`
texts and the exit codes are unchanged. `POST_BATCH_CAP = 15` is a named constant in `run-summarise.ts`.

### Success Criteria:

#### Automated Verification:

- Red first: the new post cases fail, other files pass
- Green: `node_modules/.bin/vitest run src/core/run-summarise.test.ts src/core/db src/core/summarise` passes (sandbox disabled)
- `src/core/prompts/summarise-post.md` exists and states the empty `highlights` and the data-only clause (`grep -n 'pusta lista' src/core/prompts/summarise-post.md` and `grep -n '<post>' src/core/prompts/summarise-post.md` match)
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) posts before videos (order case red); (2) remove the cap (16-post case red); (3) post failure line printed with `video=` (prefix case red); (4) print `No videos waiting for a summary` when only videos are absent (posts-only case red)
- Local gate green (baseline 46 files + 4, tests + delta)

#### Manual Verification:

- [reviewer] Rule R, `ATTEMPT_LIMIT`, `STUCK_AFTER_MS`, stop rules and `stopped:` texts unchanged; video lines byte-identical; `agent.ts` and `summarySchema` untouched (EF-4, DG-2 not fired); the post prompt is Polish with tool names in English; the API-key refusal still runs first

---

## Phase 4: Posts in the digest („📝 Blogi”) and DG-1

Driver: tdd
Driver why: `eligible` and `renderDigest` have no post branch; `digests.test.ts`, `render.test.ts`, `run-build-digest.test.ts` and `compose.test.ts` can fail first.
Full e2e in phase gate: no

### Overview

Posts are claimed once into `section='post'` and rendered in their own section; the e-mail subject and a video-only
digest do not change.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/db/digests.test.ts`, `src/core/digest/render.test.ts`, `src/core/run-build-digest.test.ts`, `src/core/mail/compose.test.ts`

**Intent**: (a) `eligible`: an accepted post with a valid summary → ready `post`; with an invalid stored summary →
`invalid`; with `ATTEMPT_LIMIT` summary failures and no summary → ready `post` (`summaryFailed`); waiting → held
`no_summary`; without a `post_texts` row → held `no_row`; a `too_old` post is never a candidate; a claimed post is
not claimed again; `held` reports the oldest held item's publication date. (b) `entries` carries `textComplete` for
posts (`null` for videos). (c) Render: „## 📝 Blogi” after „⏭ Pomiń” and before „⚠️ Bez transkryptu”; inside it
watch, then skim as `### [Tytuł](url) — <blog> · <data>` with TL;DR, Nowe, Dla kogo and no Fragmenty (even if a
stored post summary has highlights); skip as `- [Tytuł](url) — <blog> · <verdict_reason>`; failed as
`- [Tytuł](url) — <blog> — nie udało się streścić`; unreadable as the video path does; `complete = 0` adds
` · tylko fragment wpisu` to the head/line; header `… · <s> pomiń · blogi: <n>` only when posts are listed; a
video-only model renders byte-identically to today (existing tests unchanged); posts-only week is not „Brak nowych
pozycji”; the date range includes posts. (d) `composeDigestMail` on a digest with posts: subject counts video
`watch` only. (e) `build-digest` line gains ` posts=<n>`; `held:` ends ` oldest=<YYYY-MM-DD>` or ` oldest=-` (the exact build-line
assertion in `run-build-digest.test.ts` is updated on purpose; nothing in `deploy/` or `scripts/` parses either line).

#### 2. Store

**File**: `src/core/db/digests.ts`

**Intent**: A second candidates query for posts (accepted, not claimed, LEFT JOIN `post_texts`, `summaries`,
`summary_failures`) processed in `eligible` with the rules above; `entries` LEFT JOINs `post_texts` for
`textComplete`; `eligible` also returns the oldest held `publishedAt` across both kinds (DG-1).

**Contract**: `Section` unchanged; `HeldReason` unchanged; `eligible` gains `oldestHeld: string | null`;
`DigestEntry` gains `textComplete: boolean | null`. The `digests` and `digest_items` tables are unchanged.

#### 3. Render and runner

**File**: `src/core/digest/render.ts`, `src/core/run-build-digest.ts`

**Intent**: A posts group rendered as above using `blogLabel(sourceId)` (Phase 3) instead of the channel labels;
`RenderCounts` gains `posts`; `counts.unreadable` includes posts. The build line and `held:` line gain their
suffixes.

**Contract**: `SUMMARY_LINE` in `compose.ts` still matches; `total`, `watch`, `skim`, `skip` count videos only.

### Success Criteria:

#### Automated Verification:

- Red first: the new post and DG-1 cases fail, other files pass
- Green: `node_modules/.bin/vitest run src/core/db src/core/digest src/core/run-build-digest.test.ts src/core/mail` passes (sandbox disabled)
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) count post verdicts into `watch` (subject case red); (2) render „📝 Blogi” after „⚠️ Bez transkryptu” (order case red); (3) always append ` · blogi: 0` (video-only byte-identity cases red); (4) drop `oldest=` (DG-1 case red)
- Local gate green (baseline 46 files + 4, tests + delta)

#### Manual Verification:

- [reviewer] Each post is claimed once (claims, not timestamps); the `digests` table is untouched (SE-5 not fired); a video-only digest and the e-mail subject are unchanged; the Polish copy matches plan § 5 (`ai-digest-2-PLAN.md`) placement

---

## Phase 5: Docs, follow-ups, seam sweep and owner rows

Driver: impl
Driver why: documentation, follow-up bookkeeping and a diff review; no behaviour for a test to lead.
Full e2e in phase gate: no

### Overview

Agent docs and runbook name the new lines; deferred items get triggers; the whole diff is swept; the maintainer's
observations are listed.

### Changes Required:

#### 1. Agent docs, config comment, runbook

**File**: `AGENTS.md`, `sources.yaml`, `deploy/README.md` (§ 15, text only)

**Intent**: `AGENTS.md`: `fetch` entry (also blogs; per-feed lines, `blogs:` line before the channel line, first-fetch
bound, page fallback, exit 1 for a failed feed; key still required), `add-source` (transient HTTP → exit 2 „try again
later”), `summarise` (posts after videos, `POST_BATCH_CAP` 15, `post=` lines, `posts_waiting=`/`posts_exhausted=`/
`posts_deferred=`, `summarise <post-id>`, `summarise-post.md`), `build-digest` („📝 Blogi”, ` posts=`, `oldest=`),
Project Structure (`blogs/` files, `collect-blogs.ts`, `post-texts.ts`, migration 0007, `prompts/summarise-post.md`,
`blogs/recordings/`). `sources.yaml`: the comment says blogs are collected by `fetch`. `deploy/README.md` § 15: the
daily `fetch` also reads blogs; `blogs: 0/N feeds ok` (N ≥ 1) alerts as `fetch-blogs-failed` once the wrapper is
reinstalled, one failing feed does not; the reinstall paragraph names `ai-digest-run` among the `changed:` lines.
Nothing under `deploy/ops/` and no unit file changes.

#### 2. Follow-ups bookkeeping

**File**: `context/changes/blog-post-summaries/follow-ups/review-fixes.md` (new), `context/archive/2026-11-11-observability-fixes/follow-ups/review-fixes.md`, `context/archive/2026-11-11-audit-fixes-batch/follow-ups/review-fixes.md`, `context/archive/2026-11-07-add-source-command/follow-ups/review-fixes.md`

**Intent**: New file, each with `Trigger:`: DG-2 carried (unchanged trigger); feed autodiscovery
carried; Latent Space post/podcast twins (Trigger: a digest listing the same episode twice judged noisy by the owner);
page-fetch retry (Trigger: `detail` page failures on the same feed in 2 consecutive weeks); post length floor
(Trigger: owner asks for fewer short-post calls). Archived files get `Closed by blog-post-summaries (<phase>)` under
observability-fixes #9 (AS-6, AS-7), audit-fixes-batch #1 (DG-1) and #11 (channel line kept, `fetch-blogs-failed`
grep added, no new step), and a
`Re-deferred by blog-post-summaries` note under the add-source autodiscovery item.

#### 3. Seam sweep (all phases)

**Intent**: Read the diff of Phases 1–4 for duplicated helpers (two bounded readers, two HTML → text paths, two
hostname labels, a second `oneLine`), stale comments (`run-fetch.ts` exit-code doc „all channels ok”, `collect.ts`,
`summaries.ts` "video" wording where posts now pass, `run-summarise.ts` header doc, `render.ts`), stale docs
(`AGENTS.md` „collect new videos”, `sources.yaml` comment) and fix them in place; list findings and fixes in handoff §3.

### Success Criteria:

#### Automated Verification:

- Seam sweep done: findings and fixes listed in handoff §3; `grep -n 'not collected yet' sources.yaml AGENTS.md` finds nothing
- `AGENTS.md` names the new lines (`grep -n 'blogs: ' AGENTS.md` and `grep -n 'posts_deferred' AGENTS.md` match)
- Follow-ups: the new file has a `Trigger:` line per item (`grep -c '^ *Trigger:' context/changes/blog-post-summaries/follow-ups/review-fixes.md` ≥ 5); archived files carry the Closed/Re-deferred lines
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS; deliberate break: a bogus path `src/core/blogs/nothing.ts` in `AGENTS.md` makes it FAIL, restored
- Scope: `git diff --name-only c104115..HEAD` lists only files named in this plan (plus `context/changes/blog-post-summaries/`, `context/foundation/roadmap.md`), and `git diff --name-only c104115..HEAD -- deploy/systemd deploy/ops` prints only `deploy/systemd/ai-digest-run.sh` and `deploy/systemd/ai-digest-run.test.ts`
- Local gate green (baseline 46 files + 4 = 50, all deltas)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has a line matching `Test Files .*50 passed` and none matching `Test Files .*failed` — format seen as `Test Files  46 passed (46)` in `scripts/ci-local.sh --log 277659f95dd54fa9ba223142e5d46bc756dc851f gate`
- [human] Confirm PRD Open Question 5 („Czy blogi dostają werdykt jak filmy?”): posts keep a verdict, shown inside „📝 Blogi” (watch/skim full, skip one line) — decision A1 decides a PRD open question in the owner's place; answer „no verdict” → follow-up slice (nullable verdict = `summaries` rebuild)
- [human] First daily run after the deploy with posts (next 05:00): `ssh ad-ops runs` shows a `blogs: <n>/3 feeds ok` line before the channel line, `summarise:` header with `posts_waiting=` and at most 15 `post=` lines, both steps inside their timeouts (`fetch` 900 s, `summarise` 3600 s); a `<feed>: failed: … HTTP 403` means the server's direct egress to that host is blocked (follow-up, no alert by design)
- [human] First Friday digest with posts: the e-mail has „📝 Blogi” between „Pomiń” and „Bez transkryptu”, the subject still counts videos only, no post appears twice, fragment posts carry „tylko fragment wpisu”
- [human] Reinstall the wrapper after the deploy (`scripts/prod-verify.sh <merge sha>` exit 0 first), in the window `deploy/README.md` § 15 names (Saturday–Wednesday after 09:00, no unit active): on the Mac `git checkout main && git pull` and `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`; on the server as root `systemctl is-active ai-digest-daily.service ai-digest-friday.service ai-digest-check.service` (three `inactive`), `bash /root/ai-digest-deploy/ops/install-ops.sh` (`changed:` for `ai-digest-run`, `done`), `systemctl list-timers 'ai-digest-*'` (timers still enabled); then `grep -c 'feeds ok' /usr/local/sbin/ai-digest-run` ≥ 1. Until then an all-feeds-failed day is silent (safe in both orders)

---

## Testing Strategy

### Unit Tests:

- Parser and text helpers on recorded, scrubbed fixtures of the three configured feeds plus an excerpt-only feed,
  an article page and a paywall page; incomplete-test boundaries; `classifyFeedStatus` table.
- Store tests on temporary SQLite: `post_texts`, post waiting/exhausted/findInput, post `eligible`/`entries`, DG-1.
- Render tests: section order, entry shapes, header suffix, video-only byte identity.

### Integration Tests:

- `runFetch`, `runSummarise`, `runBuildDigest` with injected fake `fetch`/summarisers and temporary roots: line order
  and exit codes, cap, rule R across kinds, claim once. Migration proof test 0007 on a populated v6 database.
- Image smoke: libraries load; `summarise` on a fresh root (migrations through 0007 in the image).

### Manual Testing Steps:

1. Owner answers OQ 5 (row 5.8).
2. First daily run with posts on the server (row 5.9).
3. First Friday digest with „📝 Blogi” (row 5.10).
4. Wrapper reinstall after the deploy (row 5.11).

## Performance Considerations

First daily run after the deploy: 3 feed GETs (≤ 1.1 MB each), ≤ 10 page GETs (`PAGE_FETCH_CAP`, 15 s each, measured: only
Simon's short items and Pragmatic paid posts trigger one), ≤ 15 post model calls on top of the videos (first-fetch
bound ≈ posts since last Friday's build; the remainder waits a day). Steady state ≈ 5 posts/day, under the cap.
Latent Space posts up to 142 k characters are trimmed by `trimTranscript`'s limits.

## Migration Notes

`0007_post_texts.sql` creates one table and alters none; it applies on the server when the first engine command after
the deploy opens the database (the daily `fetch`). Rollback: `src/core/db/open.ts` `migrate` throws `database version
7 is newer than the code (6 migrations)` in an older image, so after the first post-deploy engine run a rollback image
fails every command with exit 2 (loud alert, no silent damage) — the same property every earlier migration had; no
change planned (forward-only, profile § 4). A rollback before the first daily run after the deploy is clean. The old
wrapper needs nothing: the new lines are additive and the channel line is unchanged.

## References

- Research: `context/changes/blog-post-summaries/research.md`; scope and claims: `change.md`
- PRD FR-001, FR-008, Open Question 5 (`context/foundation/prd.md`); digest format `ai-digest-2-PLAN.md` § 5
- Follow-ups: `context/archive/2026-11-11-observability-fixes/follow-ups/review-fixes.md` #9;
  `context/archive/2026-11-11-audit-fixes-batch/follow-ups/review-fixes.md` #1, #2, #3, #11;
  `context/archive/2026-11-07-add-source-command/follow-ups/review-fixes.md` (autodiscovery)
- Patterns: `src/core/collect.ts` `collectChannel`, `src/core/blogs/feed-check.ts` `readHead`,
  `src/core/run-summarise.ts` `summariseOne`, `src/core/db/db.test.ts` `describe("migrations")`
- Format example: `context/archive/2026-11-11-audit-fixes-batch/plan.md`

## Known risks

- **Server egress**: the `fetch` container has no proxy; Substack may answer the VPS with 403. That is a failed feed
  (exit 1, no mail under #16), visible only in `ssh ad-ops runs` (row 5.9). Would change: a proxy for `fetch`
  (`deploy/` change + reinstall).
- **All-feeds failure before the reinstall**: the `fetch-blogs-failed` grep reaches the server only with row 5.11;
  until then a `0/3 feeds ok` day is silent (exit 1, no mail). Two of three feeds failing (e.g. Substack refusing the
  VPS) never alerts by design (single items, owner decision #16); row 5.9 observes the first run.
- **Alert repetition**: if the VPS cannot reach any feed, every daily run mails `fetch-blogs-failed` until fixed — the
  same behaviour as `fetch-all-failed` for channels; the remedy is a proxy for `fetch` or removing the blogs.
- **Test blast radius**: Phases 3–4 rewrite existing exact-match assertions (summarise header/summary line,
  `summaries.test.ts` post exclusion, build line); listed in each phase so a reviewer can tell intent from regression.
- **Feed format drift**: the own mapper covers RSS 2.0 and Atom as measured; RSS 1.0 (`rdf:RDF`, accepted by
  `checkFeed`) is mapped only if trivial — otherwise such a feed fails with „unsupported feed format” (loud, exit 1).
- **Older image after rollback** refuses a v7 database (`migrate` „newer than the code”, exit 2 on every command) —
  loud, same as for 0002–0006 (see Migration Notes); not changed.

## Autonomous decisions

- **A1 — Posts keep a verdict (PRD Open Question 5, decided in the owner's place).** Chosen: same `summarySchema`, a
  post prompt, rendered inside „📝 Blogi” ordered watch → skim → skip. Rejected: no verdict (nullable `verdict` →
  rebuild of the populated `summaries` table + a second schema in `validate`). Why: no migration on `summaries`,
  Simon's many short items need a skip lane, the section stays separate as plan § 5 draws it. This decides a PRD open
  question → `[human]` row 5.8. Would change: the owner answering „no verdict”.
- **A2 — First-fetch bound = after the latest `digests.built_at` (else 7 days), never past `max_age_days`.** Rejected:
  `max_age_days` only (48 posts on day one, all predating the last digest — contradicts „since the previous digest”).
  Would change: the owner wanting a backfill of a new blog.
- **A3 — `POST_BATCH_CAP = 15` posts per `summarise` batch, videos first.** Rejected: no cap (first run up to ~30 post
  calls on top of videos inside the 3600 s step), a cap shared with videos (could starve videos). Why: steady state ≈ 5
  posts/day, so the cap only shapes the first days. Would change: a usage-limit stop observed on a post-heavy day.
- **A4 — Page fallback: one GET, only for an incomplete feed text, page wins only when ≥ 200 characters longer,
  `complete = 0` kept and summarised.** Rejected: always fetch the page (≈ 33 extra GETs/week for nothing, measured);
  „longer wins” by any margin (paywall page marked complete); a retry counter in `fetch` (rule R in a second
  command). Would change: a feed whose pages fail transiently and often (follow-up).
- **A5 — Libraries: `fast-xml-parser` 5.11.2 + own mapper, `linkedom` 0.18.14 for all HTML, `@mozilla/readability`
  0.6.0.** Rejected: `htmlparser2` (a second HTML parser when `linkedom` is needed anyway — research proposed it; one
  fewer dependency), `fast-xml-parser` 5.12.0 and `linkedom` 0.18.15 (under two weeks old), `rss-parser` (stale),
  `jsdom` (heavy), `feedsmith` (less popular). Would change: the mapper growing past RSS 2.0/Atom (then `feedsmith`).
- **A6 — Item id `post-<16 hex of sha256(guid ‖ link)>`, `source_id` = the configured feed URL, digest label = feed
  hostname without `www.`.** Rejected: feed `<title>` as the label (needs storage or a cache file; hostnames are
  readable for the three feeds). Would change: a feed on a generic host (e.g. `substack.com/feed/...`) — then store the
  title.
- **A7 — AS-6 via `checkFeed` throwing on 403/408/429/5xx (exit 2 „try again later”), `run-add-source.ts` untouched.**
  Rejected: a third `FeedCheck` outcome mapped in `run-add-source.ts` (fires observability #7, AS-4/AS-10). Would
  change: the owner wanting exit 1 for a transient add-time failure.
- **A8 — (revised by plan review F1) One `daily_alerts` grep `^blogs: 0/[1-9][0-9]* feeds ok` → `fetch-blogs-failed`,
  in Phase 1 with its wrapper test; reinstall `[human]` row 5.11.** Originally deferred; overturned because
  audit-fixes-batch #11 requires the wrapper to keep „every source failed” loud and the run forbids a new silent path;
  both install orders are safe. Rejected: `fetch` exit 2 on all feeds failed (breaks the documented „exit 2 = nothing
  ran”). Would change: the owner preferring no blog alert.
- **A9 — DG-1 included (`held: … oldest=`), DG-2 not fired (its trigger is a `summarySchema` change), SE-5 not fired
  (no migration on `digests`).** Would change: a plan change touching `summarySchema`.
- **A10 — No post length floor, Latent twins kept, no title dedup.** Why: 3 of 30 Simon entries under 300 characters
  (measured) — a skip verdict handles them; twins differ in text. Would change: the owner asking (follow-ups).
- **A11 — Header ` · blogi: <n>` only when posts are listed.** Why: keeps `SUMMARY_LINE`, the subject and every
  video-only digest byte-identical; avoids Polish plural forms. Would change: none.
- **A12 — Five phases, drivers tdd ×4 / impl ×1; complexity HIGH, 0 questions asked** (autonomous run; research +
  run prompt settle the design; every research recommendation adopted except `htmlparser2`).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Posts collected with their feed text (migration 0007, feed parser, `blogs:` line, AS-6)

#### Automated

- [x] 1.1 Red first: new test files and new feed-check/run-fetch/db cases fail, other files pass — d9b4604
- [x] 1.2 Green: blogs, collect-blogs, run-fetch and db tests pass — d9b4604
- [x] 1.3 Dependencies fast-xml-parser 5.11.2 and linkedom 0.18.14 pinned exact; frozen-lockfile install exits 0 — d9b4604
- [x] 1.4 Deliberate breaks (blogs line after channel line, no first-fetch bound, 503 permanent, no 0007) go red and are restored — d9b4604
- [x] 1.5 Local gate green (baseline + 3 files + delta) — d9b4604
- [x] 1.6 Wrapper fetch-blogs-failed cases pass; removing the feeds-ok grep turns them red, restored; shellcheck exits 0 — d9b4604

#### Manual

- [x] 1.7 [reviewer] 0007 forward-only and alters no table; channel line byte-identical; run-add-source.ts unchanged; fixtures scrubbed; no network or data/ in tests — impl-review 80d5281

### Phase 2: Page fallback for incomplete feed text, libraries proven in the image

#### Automated

- [x] 2.1 Red first: page.test.ts and new collector cases fail, other files pass — 2219349
- [x] 2.2 Green: blogs, collect-blogs and run-fetch tests pass — 2219349
- [x] 2.3 @mozilla/readability 0.6.0 pinned exact; frozen-lockfile install exits 0 — 2219349
- [x] 2.4 Deliberate breaks (page wins when longer by any margin, page failure fails the feed, page GET for every entry, cap ignored) go red and are restored — 2219349
- [x] 2.5 Image build and image-smoke ALL PASSED with the blog-libraries line; shellcheck on image-smoke.sh exits 0 — 2219349
- [x] 2.6 Local gate green (baseline + 4 files + delta) — 2219349

#### Manual

- [x] 2.7 [reviewer] (CI at ship) image log has ALL PASSED, the summarise fresh-root PASS line and a line matching ^PASS: .*readability — CI ci-local@3c00b48
- [x] 2.8 [reviewer] Page GETs bounded (incl. PAGE_FETCH_CAP), sequential, only for accepted incomplete posts, one attempt; no secret in User-Agent or URL — impl-review 80d5281

### Phase 3: Post summaries in the daily `summarise` batch

#### Automated

- [x] 3.1 Red first: new post cases fail, other files pass — a198e0c
- [x] 3.2 Green: run-summarise, db and summarise tests pass — a198e0c
- [x] 3.3 summarise-post.md exists with the empty-highlights and data-only clauses — a198e0c
- [x] 3.4 Deliberate breaks (posts before videos, no cap, post line as video=, empty message with posts waiting) go red and are restored — a198e0c
- [x] 3.5 Local gate green (baseline + 4 files + delta) — a198e0c

#### Manual

- [x] 3.6 [reviewer] Rule R, ATTEMPT_LIMIT, STUCK_AFTER_MS, stops unchanged; video lines byte-identical; agent.ts and summarySchema untouched; Polish post prompt; API-key refusal first — impl-review 80d5281

### Phase 4: Posts in the digest („📝 Blogi”) and DG-1

#### Automated

- [x] 4.1 Red first: new post and DG-1 cases fail, other files pass — 335f7ac
- [x] 4.2 Green: db, digest, run-build-digest and mail tests pass — 335f7ac
- [x] 4.3 Deliberate breaks (post verdicts counted into watch, Blogi after Bez transkryptu, blogi: 0 always appended, no oldest=) go red and are restored — 335f7ac
- [x] 4.4 Local gate green (baseline + 4 files + delta) — 335f7ac

#### Manual

- [x] 4.5 [reviewer] Posts claimed once; digests table untouched; video-only digest and subject unchanged; Polish copy and placement per plan § 5 — impl-review 80d5281

### Phase 5: Docs, follow-ups, seam sweep and owner rows

#### Automated

- [x] 5.1 Seam sweep: duplicated helpers and stale comments/docs fixed, listed in handoff — 0d907dd
- [x] 5.2 AGENTS.md names the blogs: line and posts_deferred; sources.yaml comment updated — 0d907dd
- [x] 5.3 Follow-ups: new review-fixes.md with Trigger lines, Closed/Re-deferred lines in archived files — 0d907dd
- [x] 5.4 validate-rule-files.sh PASS; deliberate break (bogus AGENTS.md path) fails it and is restored — 0d907dd
- [x] 5.5 Scope: diff lists only planned files; under deploy/ only ai-digest-run.sh and its test — 0d907dd
- [x] 5.6 Local gate green (baseline + 4 = 50 files, all deltas) — 0d907dd

#### Manual

- [x] 5.7 [reviewer] (CI at ship) gate log Test Files 50 passed, none failed — CI ci-local@3c00b48
- [x] 5.8 [human] Confirm PRD Open Question 5: posts keep a verdict inside „📝 Blogi” (decision A1), or ask for no verdict — decyzja właściciela 2026-11-12: wpis z blogu zachowuje werdykt watch/skim/skip w sekcji „📝 Blogi” (PRD OQ5 rozstrzygnięte)
- [x] 5.9 [human] First daily run after the deploy with posts observed: blogs: line before the channel line, posts_waiting= header, at most 15 post= lines, steps inside their timeouts — potwierdzone 2026-11-12 (run ręczny 09:52 UTC): `blogs: 3/3 feeds ok` przed linią kanałów, nagłówek `posts_waiting=2`, 2 linie `post=`, `posts_deferred=0`; fetch 4 s, transcripts 5 s, summarise 46 s. Podgląd W47 na kopii bazy (sekcja „📝 Blogi”, 6 wpisów) wysłany i obejrzany przez właściciela; układ poprawiony w PR #49
- [x] 5.10 [human] First Friday digest with „📝 Blogi” observed: placement, subject counts videos only, no duplicate post, fragment marker — zweryfikowane 2026-12-04: właściciel potwierdził „📝 Blogi” w W49 (miejsce, temat liczy filmy, bez duplikatów)
- [x] 5.11 [human] Wrapper reinstalled after the deploy (deploy/README.md § 15); installed ai-digest-run contains the feeds-ok grep — decyzja właściciela 2026-11-12: zamknięte z dowodem: reinstall-deploy.sh 2026-11-12, zainstalowany `ai-digest-run` zawiera grep `feeds ok`; run 09:52 UTC wypisał `blogs: 3/3 feeds ok`
