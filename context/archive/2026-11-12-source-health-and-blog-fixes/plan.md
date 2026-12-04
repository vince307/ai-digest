# Source health in the digest, blog-post fixes, runbook host name — Implementation Plan

## Overview

Non-roadmap fix change `source-health-and-blog-fixes` (run `2026-11-12-source-health-fixes`, the only slice). Scope
approved by the owner on 2026-11-12 (decision PR #51): audit `2026-11-12_0239` OB-6 + OB-8 (one "source memory": a
channel or feed that failed, or answered empty, on every daily run since the previous digest is listed in a short
„⚠️ Źródła z błędami” digest section — owner decision = blog-post-summaries follow-up #14; **no new alert mail**),
OB-7 (print why a post text is incomplete), OB-11 (`0/0 channels ok` must not alert); blog-post-summaries follow-ups
#3 (Latent Space post/podcast twins), #9 (post header outside the `<post>` fence), #10 (post id collision on non-URL
guids), #12 (`fast-xml-parser` ≥ 5.12.0, deadline 2026-11-26); and the server host name out of `deploy/README.md`.

The schedule is LIVE (daily 05:00, Friday 06:00/07:30, check Friday 09:15 Europe/Warsaw). A deploy changes only the
engine image; the one `deploy/systemd/` edit (OB-11) reaches the server only by the maintainer's reinstall, and both
install orders stay safe. Code and comments English; digest text Polish.

## Current State Analysis

From `research.md` and `change.md` (anchors are file + symbol; re-checked on `feat/source-health-and-blog-fixes` at
`4d3f36a` = `main` `ab76610` + two docs commits):

- **No source outcome is stored.** `src/core/run-fetch.ts` `runFetch` opens the DB, runs `collect` then
  `collectBlogs` inside one `try`/`finally db.close()`, then prints `blogs: <ok>/<n> feeds ok, <f> failed; <a> new
  (<b> accepted) incomplete=<i> page=<p>` and the channel line `<ok>/<n> channels ok, <f> failed; …
  truncated=<t>`; exit 1 when `failed.length > 0 || feedsFailed > 0`; `No new videos` after the channel line on exit 0
  with nothing added. Failure lines (`<handle>: failed: …`, `<url>: failed: …`) go to stderr only. Tables today:
  `items`, `transcripts`, `summaries`, `digests`, `digest_items`, `summary_failures`, `post_texts` (migrations
  `0001`…`0007` in `src/core/db/migrations/`).
- **Channel key** = the handle as written in `sources.yaml` (a channel can fail before its id resolves,
  `collect.ts` `collectChannel`); **feed key** = the feed URL as written (also `items.source_id` of its posts).
  `src/core/config/sources.ts` `schema` requires `youtube` `.min(1)`.
- **Empty feeds look healthy (OB-8).** `src/core/blogs/feed.ts` `parseFeed` returns `[]` for `<rss>` without
  `<channel>`; `src/core/collect-blogs.ts` `collectFeed` returns `status: "ok"` whatever it parsed; an entry with no
  date or no http(s) link only bumps `skipped` on the per-feed info line.
- **"Previous digest"**: `src/core/db/items.ts` `latestDigestBuiltAt` is `max(built_at)` over all weeks, and
  `src/core/run-build-digest.ts` `runBuildDigest` calls `store.saveDigest(week.label, …)` inside its `build`
  transaction, so on a rebuild (two Friday slots) the current week's own row would be "previous". Week labels are
  `YYYY-Www` (`0004_digests.sql` `CHECK (week GLOB …)`), so string order is chronological.
- **Digest layout (PR #49)**: `src/core/digest/render.ts` `renderDigest(model: RenderModel)` → H1, the summary line
  `N nowych · M warto obejrzeć · …`, then `section(...)` for 🎯 Warto obejrzeć, 👀 Przejrzeć, ⏭ Pomiń, 📝 Blogi,
  ⚠️ Bez transkryptu (`section` emits nothing for an empty list; list items `{ full: false, text: "- …" }`).
  `src/core/mail/compose.ts` reads only `SUMMARY_LINE = /^\d+ nowych · (\d+) warto obejrzeć · /m` and styles every
  `h2`/`ul`/`li` by tag (`INLINE`), so a new `##` list section needs no mail change.
- **OB-7**: every `detail` `collectFeed` stores is a fixed string (`no text in feed`, `feed text truncated`,
  `page not tried (cap)`, `page not longer than feed text`) or a `src/core/blogs/page.ts` `fetchPostText` failure
  (`page larger than 2 MiB`, `page request failed`/`request failed (<tags>)`, `page answered HTTP <n>`,
  `page parse failed`, `no article found in page`); `src/core/blogs/http.ts` `transportTags` keeps error name, code,
  syscall only — no URL. Nothing prints it.
- **OB-11**: `deploy/systemd/ai-digest-run.sh` `daily_alerts`, `fetch)` branch, greps
  `(^|[^0-9])0/[0-9]+ channels ok` → `fetch-all-failed` (matches `0/0`), and `^blogs: 0/[1-9][0-9]* feeds ok` →
  `fetch-blogs-failed`, both only when `rc == 1`. Unreachable today (`.min(1)` makes an empty channel list exit 2).
- **#3**: live Latent Space feed (research § 9): 20 items, 6 with `<enclosure type="audio/mpeg">`, 2 twin pairs
  (podcast item 7–18 min from the article, different slug and guid, title with a `[…]` prefix or a different headline
  sharing the „ - Guest, Org” tail); 4 enclosure items have no twin.
- **#10**: `collect-blogs.ts` `postId(entry)` = `post-` + 16 hex of sha256(`guid || link`). All 70 live guids of the
  three configured feeds pass `URL.canParse` (two feeds: post URL; Latent Space: `urn:latent-space:post:…`).
- **#9**: `src/core/summarise/input.ts` `buildPostMessage` writes `Tytuł: ${title}` and `URL: ${url}` raw outside
  the fenced body (`neutralisePost` covers the body only).
- **#12**: `package.json` pins `"fast-xml-parser": "5.11.2"`; 5.12.0 (`latest`, 2026-11-03T12:15Z) patches
  GHSA-474x-hrwr-fgx4, which needs the non-default `stopNodes` option that `feed.ts` `parser` does not set.
- **Host name**: two `Przebieg …` lines of `deploy/README.md` § 12 „Wyniki” name the server's real host name (also
  quoted in this change's `change.md` and `research.md`). `git grep -nE 'srv[0-9]{5,}'` finds them.
- No `context/foundation/lessons.md` (nothing to apply). E2E off, no UI (profile § 6, § 11).
- Baseline (contract): `Baseline on main at ab76610: lint OK; typecheck OK; unit OK 50 passed; build OK (1133 tests
  per local run 2026-11-12)` — 50 test files, 1133 tests. This plan adds 1 test file (51 at the end); each phase
  states its delta.

## Desired End State

- `pnpm run fetch` records one `source_health` row per configured channel handle and feed URL (migration 0008) after
  both collectors, and prunes rows of sources no longer in `sources.yaml`. A feed that parses to 0 entries, or whose
  entries are all skipped, prints `<url>: empty: <cause>` (stderr), counts as a source problem, stays in the `ok`
  numerator of the `blogs:` line, which gains ` empty=<n>` at its end, and makes `fetch` exit 1. Each newly stored
  incomplete post prints `post=<id> incomplete detail="<detail>"`. A podcast twin of an article in the same feed is
  not stored; the per-feed line ends with ` twins=<n>`. Ids of posts whose guid is an absolute URL/URI are unchanged;
  a non-URL guid is scoped by its feed URL. Channel line and the `blogs:` prefix are byte-identical.
- `pnpm run build-digest` adds, as the last section, `## ⚠️ Źródła z błędami` with one line per source that had a
  problem on every check since the previous week's digest (`- <label> (YouTube|blog) — błąd pobierania|pusty feed od
  YYYY-MM-DD`), and appends ` sources_failing=<n>` to its build summary line. No section when none. The digest
  summary line, the mail subject and `compose.ts` are unchanged.
- Post prompt input: `Tytuł:` and `URL:` header values are one line each and cannot carry the fence tag.
- `daily_alerts` no longer treats `0/0 channels ok` as all channels failed; `0/N` (N ≥ 1) still alerts.
- `fast-xml-parser` 5.12.0 (exact); `deploy/README.md` and this change's docs carry no host name; `AGENTS.md`
  describes the new lines; deferred fired triggers are follow-ups with `Trigger:`.
- Verify: local gate green (51 files, tests + delta); `[human]` rows for the reinstall, the first daily run and the
  first real digest with the section.

### Key Discoveries:

- "Previous digest" must exclude the current week (`max(built_at) FROM digests WHERE week < ?`), otherwise the 07:30
  rebuild hides every source (research § 3).
- Every `fetch` is a check: the engine cannot tell daily from manual, and on the server only the daily unit runs
  `fetch` (`ad-ops` has no `fetch`); Mac runs use a different `data/` (research § 2).
- Empty feeds must not enter the `failed` count of the `blogs:` line: the OLD wrapper would then alert
  `fetch-blogs-failed` when all feeds are empty — a new alert path the owner did not ask for.

## What We're NOT Doing

- No new alert, no mail other than the weekly digest, no `deploy/ops/` change, no `ssh ad-ops runs` line, no change to
  `step`, `HARDEN` or the units (would fire audit-fixes-batch #8/#10). The only `deploy/systemd/` edit is the OB-11
  regex plus its test.
- No daily/manual flag passed to the engine; no "≥ 3 days" threshold (superseded by #14); no raw failure reason in the
  digest (stored in `last_reason` for diagnosis only).
- No "empty" state for YouTube channels (a quiet creator is not a fault).
- No render-time dedup of twins and no new `items.filter_status` value; no re-keying of stored posts.
- No change to `summarySchema`, `summaries`, `digests`, `digest_items`, `compose.ts`, `send`, `check-sent`,
  `notify-failure`, the verdict prompt (owner decides after W47 on 2026-11-20), `buildUserMessage` (video twin of #9).
- Deferred with their trigger (fired, carried to this change's follow-ups): video-verdict-summary #7/#9
  (`minimumReleaseAgeExclude` entries), #8 rest (`buildUserMessage`), digest-email-delivery #1 (`createDigestStore`
  `weekEntries` `summaryFailed` suffix), audit OB-9 (empty post text still summarised). Not fired: audit-fixes-batch #3
  SE-5 (0008 does not touch `digests`), blog #1, #2, #4–#8, #11, #13.
- No server action by the run, no write to `data/`, no PRD edit (the PRD is silent on source health; #14 is the
  source).

## Implementation Approach

Five coarse phases, each green on its own; the slice ships as one release. Phase 1 builds the write side of source
memory (migration, store, `runFetch`, empty-feed detection); Phase 2 its read side and the digest section; Phase 3
the remaining blog-collection and post-input fixes; Phase 4 the wrapper regex; Phase 5 the dependency bump, docs,
host name, follow-ups, seam sweep and owner rows. Every runner keeps its shape (store factory over prepared
statements, `run-*.ts` with injected `fetch`, `now`, `openDatabase`, `out`/`err`); tests use temporary SQLite files,
a fake `fetch` and the neutral fixtures in `src/core/blogs/recordings/`.

## Critical Implementation Details

- **Line contract (both wrapper generations).** The channel line and the `blogs: <ok>/<n> feeds ok, <f> failed; …`
  prefix stay byte-identical; new counters are appended at line ends (` empty=`, ` twins=`, ` sources_failing=`);
  new lines start with a URL or `post=` and never contain ` channels ok` nor start with `blogs:`. The `blogs:` line
  stays before the channel line, which stays last except for `No new videos`.
- **Source-memory write is one transaction after both collectors**, inside the existing `try` before `db.close()`,
  wrapped in its own `try`/`catch` (plan-review F2): a throw there is remembered, not rethrown, so the collection
  that already committed still prints the `blogs:` line and the channel line unchanged; then `runFetch` writes
  `source_health: record=failed | <fatalLine-style cause, scrubbed>` to stderr and returns 2 (`fetch-exit2` under
  both wrappers: alert mail, no stamp; transcripts and summarise still run). A DB write failure is an environment
  fault, not a source fault, and a silently stale table would empty the digest section. Exit 2 here means "the
  source record could not be written"; stdout `out.at(-1)` stays the channel line (`No new videos` is not printed on
  exit 2). A run that exits 2 before the DB opens records nothing.
- **Upsert rule.** ok → `problem = NULL, problem_since = NULL, last_ok_at = now`; failed/empty → `problem = <kind>`,
  `problem_since = COALESCE(problem_since, now)`, `last_reason = <reason>` (through `scrubUserinfo`,
  `src/core/transcripts/types.ts`); always `last_checked_at = now`. A switch failed ↔ empty keeps `problem_since`.
- **Listing rule** (`prev` = `max(built_at)` of weeks before the current label): `problem IS NOT NULL AND
  last_checked_at > prev AND (last_ok_at IS NULL OR last_ok_at <= prev)`; with `prev` null (first digest):
  `problem IS NOT NULL AND last_ok_at IS NULL`. Order: `problem_since`, then label. Timestamps are ISO strings
  (`toISOString`), compared as strings like every other `*_at` column.
- **Twin rule (#3)**, in `collectFeed` over all parsed entries (known ones included), before `knownIds`: an entry
  with an enclosure is a twin of an entry without one when published ≤ 24 h apart and their normalised titles
  (lowercase, a leading `[…]` tag stripped, non-alphanumerics collapsed to one space, trimmed) contain one another or
  share a non-empty tail after the last ` — ` / ` - ` separator. The enclosure entry is dropped (counter `twins`);
  twins never count towards "empty".

## Phase 1: Source memory recorded by `fetch` (migration 0008, `source_health`, empty feeds)

Driver: tdd
Driver why: no `source_health` table, store or empty-feed state exists; migration, store, collector and runner tests with a fake fetch can fail first.
Full e2e in phase gate: no

### Overview

Every `fetch` that reaches the collectors stores each source's outcome; empty feeds become visible (OB-8). Nothing
reads the table yet.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/db/source-health.test.ts` (new), `src/core/db/db.test.ts`, `src/core/collect-blogs.test.ts`, `src/core/run-fetch.test.ts`

**Intent**: (a) Store on a temporary database: first ok row; problem streak keeps `problem_since` across checks and
across a failed ↔ empty switch; ok clears it and sets `last_ok_at`; `last_reason` has URL userinfo scrubbed; prune
removes keys not in the current set and keeps the rest. (b) `collectFeed`: `<rss>` without `<channel>` → ok report
with `empty: "no entries"`; all entries skipped → `empty: "all <n> entries skipped"`; a normal feed → `empty: null`.
(c) `runFetch`: stderr `<url>: empty: <cause>`; `blogs:` line counts an empty feed as ok and ends ` empty=<n>`; exit 1
for an empty feed alone; the channel line and `out.at(-1)` contracts unchanged; one `source_health` row per handle
and feed after a run (failed channel and failed feed carry `problem = 'failed'`); a source removed from
`sources.yaml` loses its row on the next run; a failing `source_health` write → both summary lines still printed
(channel line is `out.at(-1)`), then the stderr line `source_health: record=failed | …`, exit 2. (d)
Migrations: „fresh open reaches user_version 8”; „applies 0008 to a populated v7 database, keeps every row and leaves
source_health empty” (template: the 0007 proof test); `run-fetch.test.ts` „…user_version is 8”. Every existing
version-bound assertion in `src/core/db/db.test.ts` `describe("migrations")` moves by one (plan-review F1): the six
older proof tests' `expect(migrate(old)).toBe(n)` (6, 5, 4, 3, 2, 1 → 7, 6, 5, 4, 3, 2) and their
`user_version` `toBe(7)` → 8, and „throws on a database newer than the code” sets `user_version = 9` (with 8 it
would no longer be newer and the test would fail).

**Contract**: No test touches the network or `data/`.

#### 2. Migration 0008

**File**: `src/core/db/migrations/0008_source_health.sql` (new)

**Intent**: A home for per-source state that alters no existing table (profile § 4: forward-only, one transaction).

**Contract**:

```sql
CREATE TABLE source_health (
  source          TEXT PRIMARY KEY,           -- handle (@…) or feed URL, as in sources.yaml
  kind            TEXT NOT NULL CHECK (kind IN ('youtube', 'blog')),
  last_checked_at TEXT NOT NULL,
  last_ok_at      TEXT,
  problem         TEXT CHECK (problem IN ('failed', 'empty')),
  problem_since   TEXT,
  last_reason     TEXT,
  CHECK ((problem IS NULL) = (problem_since IS NULL))
);
```

#### 3. Store

**File**: `src/core/db/source-health.ts` (new)

**Intent**: `createSourceHealthStore(db)` with `record(checks, now)` — upserts every check and prunes keys not in
`checks`, in one transaction — following `post-texts.ts`.

**Contract**: `SourceCheck = { source: string; kind: "youtube" | "blog"; problem: "failed" | "empty" | null;
reason: string | null }`. Phase 2 adds the reader to the same file.

#### 4. Empty feeds and the runner

**File**: `src/core/collect-blogs.ts`, `src/core/run-fetch.ts`

**Intent**: `collectFeed` sets `empty` after `parseFeed` (0 entries, or every entry skipped) and warns
`<url>: empty: <cause>`; the ok `BlogReport` gains `empty: string | null`. `runFetch` builds `SourceCheck[]` from
`report.channels` (key `handle`) and `blogs` (key `url`), calls `record` inside the existing `try`, appends
` empty=<n>` to the `blogs:` line and returns 1 when any feed is empty.

**Contract**: Channel line, `blogs:` prefix, line order and `No new videos` rule unchanged; empty feeds stay in the
`<ok>` numerator.

### Success Criteria:

#### Automated Verification:

- Red first: `source-health.test.ts` and the new cases in `db`, `collect-blogs` and `run-fetch` tests fail before the code, all other files pass
- Green: `node_modules/.bin/vitest run src/core/db src/core/collect-blogs.test.ts src/core/run-fetch.test.ts` passes (sandbox disabled)
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) count an empty feed as failed in the `blogs:` numerator (runner test red); (2) skip the prune (removed-source test red); (3) reset `problem_since` on a failed ↔ empty switch (store test red); (4) delete `0008_source_health.sql` (proof and user_version tests red)
- Local gate green: lint, typecheck, Vitest (baseline 50 files + 1, tests + delta), build

#### Manual Verification:

- [reviewer] 0008 creates one table and alters none; channel line and `blogs:` prefix byte-identical; no new line contains ` channels ok` or starts with `blogs:`; `last_reason` scrubbed; no test reaches the network or `data/`

---

## Phase 2: „⚠️ Źródła z błędami” in the digest

Driver: tdd
Driver why: no previous-week query, failing-source reader or section exists; store, render and build-digest tests can fail first.
Full e2e in phase gate: no

### Overview

`build-digest` lists the sources that failed or answered empty on every check since the previous week's digest.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/db/source-health.test.ts`, `src/core/db/digests.test.ts`, `src/core/digest/render.test.ts`, `src/core/run-build-digest.test.ts`, `src/core/mail/compose.test.ts` (unchanged, must stay green)

**Intent**: (a) `previousBuiltAt(label)` ignores the current week's row and later weeks; null with no earlier
digest. (b) `failing(prev)` per the listing rule: problem checked after `prev` with no ok since → listed; an ok after
`prev` (even with a later failure) → not listed; checked only before `prev` → not listed; `prev` null → only sources
never ok; order by `problem_since`, then label. (c) `renderDigest`: section `## ⚠️ Źródła z błędami` last, after
„⚠️ Bez transkryptu”; lines `- IndyDevDan (YouTube) — błąd pobierania od 2026-11-07` and
`- latent.space (blog) — pusty feed od 2026-11-07` (label = handle without `@`, or `blogLabel(url)`; date
`warsawDate(problem_since)`); rendered also in a week with no items; no section with an empty list; summary line and
every other section byte-identical. (d) `runBuildDigest`: a rebuild in the same week still lists the source (the
current week's `built_at` is not "previous"); the build line ends ` sources_failing=<n>`; a closed (sent/sending)
week is untouched.

#### 2. Readers

**File**: `src/core/db/digests.ts` (or `items.ts`, next to `latestDigestBuiltAt`), `src/core/db/source-health.ts`

**Intent**: `previousBuiltAt(label)` = `SELECT max(built_at) FROM digests WHERE week < ?`; `failing(prev)` returns
`FailingSource[]`.

**Contract**: `FailingSource = { source: string; kind: "youtube" | "blog"; problem: "failed" | "empty"; since:
string }`.

#### 3. Render and runner

**File**: `src/core/digest/render.ts`, `src/core/run-build-digest.ts`

**Intent**: `RenderModel` gains `sources: FailingSource[]`; `renderDigest` stays pure and adds the last section
through `section(...)`. `runBuildDigest` reads `prev` and `failing(prev)` inside the `build` transaction and passes
them in; appends ` sources_failing=<n>` to its build line.

**Contract**: Copy: „błąd pobierania” (failed), „pusty feed” (empty), kind „YouTube” / „blog”. The raw reason is
never rendered.

### Success Criteria:

#### Automated Verification:

- Red first: the new cases in `source-health`, `digests`, `render` and `run-build-digest` tests fail before the code, all other files pass
- Green: `node_modules/.bin/vitest run src/core/db src/core/digest src/core/run-build-digest.test.ts src/core/mail` passes (sandbox disabled)
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) take `prev` from `latestDigestBuiltAt` (rebuild test red); (2) render the section before „⚠️ Bez transkryptu” (order test red); (3) drop the `last_ok_at <= prev` condition (ok-after-prev test red)
- Local gate green: lint, typecheck, Vitest (baseline 50 files + 1, tests + delta), build

#### Manual Verification:

- [reviewer] Summary line, `SUMMARY_LINE` and `compose.ts` untouched; `renderDigest` pure; Polish copy and placement per this plan; no raw reason rendered; `digests` table untouched

---

## Phase 3: Blog collection and post input fixes (OB-7, #3, #10, #9)

Driver: tdd
Driver why: no detail line, twin rule, feed-scoped id or header sanitising exists; collector, parser, runner and input tests can fail first.
Full e2e in phase gate: no

### Overview

`fetch` says why a post text is incomplete, drops podcast twins, scopes non-URL guids by feed; the post prompt
header cannot be faked.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/blogs/feed.test.ts`, `src/core/collect-blogs.test.ts`, `src/core/run-fetch.test.ts`, `src/core/summarise/input.test.ts`, `src/core/blogs/recordings/` (a neutral twin fixture)

**Intent**: (a) `parseFeed` sets `enclosure` for an RSS `<enclosure>` and an Atom `link rel="enclosure"`, false
otherwise (existing `toEqual` assertions on `FeedEntry` gain the field). (b) Twins on a neutral fixture shaped like
the two live pairs (bracket-prefix title; different headline with a shared „ - Guest, Org” tail; 7–18 min apart):
enclosure twin dropped, article kept, ` twins=1`; an enclosure item with no twin kept; an enclosure item 25 h apart
kept; a feed whose only other entries are twins is not „empty”. (c) `postId(entry, feedUrl)`: the id of an http(s)
guid and of a `urn:` guid equals today's `postId(entry)` value (pinned literal ids); two feeds sharing guid `1` get
different ids. (d) `post=<id> incomplete detail="<detail>"` printed once per newly stored incomplete post, before the
per-feed line; none for complete, known or `too_old` posts. (e) `buildPostMessage`: a title with `\n` and `</post>`
yields one `Tytuł:` line with the fence tag neutralised; same for the URL.

#### 2. Parser and collector

**File**: `src/core/blogs/feed.ts`, `src/core/collect-blogs.ts`

**Intent**: `FeedEntry` gains `enclosure: boolean` (`rssItem`, `atomEntry`). `collectFeed` applies the twin rule
(Critical Implementation Details), uses `postId(entry, url)`, and after the transaction logs the detail line for
each inserted incomplete post; the per-feed line ends ` twins=<n>`.

**Contract**: `postId(entry, feedUrl)` hashes `key = guid || link` when `URL.canParse(key)`, else
`` `${feedUrl}\n${key}` ``; output `post-` + 16 hex unchanged.

#### 3. Post message

**File**: `src/core/summarise/input.ts`

**Intent**: `buildPostMessage` collapses whitespace in title and URL and passes both through `neutralisePost`.

**Contract**: The body fence and the prompt file are unchanged.

### Success Criteria:

#### Automated Verification:

- Red first: the new cases in `feed`, `collect-blogs`, `run-fetch` and `input` tests fail before the code, all other files pass
- Green: `node_modules/.bin/vitest run src/core/blogs src/core/collect-blogs.test.ts src/core/run-fetch.test.ts src/core/summarise` passes (sandbox disabled)
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) scope every guid by feed URL (pinned-id test red); (2) drop every enclosure item (no-twin test red); (3) print the detail line for complete posts too (detail test red); (4) raw title in the header (input test red)
- Local gate green: lint, typecheck, Vitest (baseline 50 files + 1, tests + delta), build

#### Manual Verification:

- [reviewer] Stored ids of URL/URI guids unchanged; detail line carries no URL and no secret; twin rule drops only an enclosure entry with a matching article; prompt files untouched

---

## Phase 4: Wrapper: `0/0 channels ok` no longer alerts (OB-11)

Driver: tdd
Driver why: the wrapper test for `0/0 channels ok` does not exist and fails against today's regex.
Full e2e in phase gate: no

### Overview

The `fetch-all-failed` grep matches only `0/N` with N ≥ 1, like the feeds grep.

### Changes Required:

#### 1. Wrapper and test

**File**: `deploy/systemd/ai-digest-run.sh` (`daily_alerts`, `fetch)` branch, and the header comment's alert rule if it names the pattern), `deploy/systemd/ai-digest-run.test.ts`

**Intent**: Regex `(^|[^0-9])0/[1-9][0-9]* channels ok`. Tests beside „fetch with 0/3 channels ok alerts; 1/3 channels
ok does not”: `0/0 channels ok` with exit 1 → `alert=no`; unprefixed `0/7 channels ok, 7 failed; …` →
`alert=yes reasons=fetch-all-failed`; `10/10 channels ok` → `alert=no`.

**Contract**: Fixed grep on the captured file, bash 3.2, no `step`/`HARDEN` edit. Install orders: OLD wrapper + NEW
image safe (Critical Implementation Details: line contract); NEW wrapper + OLD image safe (only `0/0` stops matching,
and the old image never prints it).

### Success Criteria:

#### Automated Verification:

- Red first: the `0/0 channels ok` case fails against today's regex, the other wrapper cases pass
- Green: `node_modules/.bin/vitest run deploy/systemd` passes (sandbox disabled)
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) restore `[0-9]+` (0/0 case red); (2) drop the left guard `(^|[^0-9])` (10/10 case red)
- Shellcheck on `deploy/systemd/ai-digest-run.sh` (AGENTS.md command, sandbox disabled) exits 0
- Local gate green: lint, typecheck, Vitest (baseline 50 files + 1, tests + delta), build

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: systemd units installed and verified` and `ALL PASSED` — both seen in `scripts/ci-local.sh --log db4b31fc07ffebb46c9a04a0c90bb5fa54f85d8a ops-check`
- [human] Reinstall the wrapper after the deploy (`scripts/prod-verify.sh <merge sha>` exit 0 first), in the window `deploy/README.md` § 15 names (Saturday–Wednesday after 09:00, no unit active): on the Mac `git checkout main && git pull` and `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`; on the server as root `systemctl is-active ai-digest-daily.service ai-digest-friday.service ai-digest-check.service` (three `inactive`), `bash /root/ai-digest-deploy/ops/install-ops.sh` (`changed:` for `ai-digest-run`, `done`), `systemctl list-timers 'ai-digest-*'` (timers still enabled); then `grep -c '\[1-9\]\[0-9\]\* channels ok' /usr/local/sbin/ai-digest-run` = 1; on the Mac `ssh ad-ops status`. Until then `0/0` stays latent (unreachable: `youtube` `.min(1)`)

---

## Phase 5: `fast-xml-parser` 5.12.0, runbook host name, docs, follow-ups, seam sweep

Driver: impl
Driver why: a dependency bump, documentation and follow-up bookkeeping, regression-checked by the existing parser and collector tests.
Full e2e in phase gate: no

### Overview

Closes #12 and the host-name item, documents the new lines, files the deferred triggers, sweeps seams.

### Changes Required:

#### 1. Dependency

**File**: `package.json`, `pnpm-lock.yaml`

**Intent**: `pnpm add fast-xml-parser@5.12.0 --save-exact` (sandbox disabled); `feed.ts` unchanged (no `stopNodes`).

**Contract**: `"fast-xml-parser": "5.12.0"`, no caret; `pnpm-workspace.yaml` untouched.

#### 2. Host name

**File**: `deploy/README.md` § 12 „Wyniki”, `context/changes/source-health-and-blog-fixes/research.md`

**Intent**: Replace „serwer `<host name>`” in both `Przebieg …` lines with „serwer produkcyjny”, and the literal name
in `research.md` with „the server host name” (`change.md` is scrubbed by the plan step). No reinstall: the
installer copies README but does not read it. Git history keeps the old text (no rewrite).

#### 3. Docs and follow-ups

**File**: `AGENTS.md`, `context/changes/source-health-and-blog-fixes/follow-ups/review-fixes.md` (new), `context/archive/2026-11-12-blog-post-summaries/follow-ups/review-fixes.md`

**Intent**: `AGENTS.md`: `fetch` (empty line and ` empty=`, exit 1 for an empty feed, ` twins=`, the `post=… incomplete
detail=` line, `source_health` record and prune, exit 2 on its write failure after both summary lines with the
`source_health: record=failed` stderr line), `build-digest` (the section and
` sources_failing=`), Project Structure (`db/source-health.ts`, migration 0008). Follow-ups file: video-verdict-summary
#7/#9 and #8 rest, digest-email-delivery #1, audit OB-9, the #3 residual (enclosure item stored a run before its
article) — each with `Trigger:`. Archived blog follow-ups #3, #9, #10, #12, #14: one `Closed by
source-health-and-blog-fixes` line each.

#### 4. Seam sweep

**Intent**: Duplicated helpers (`oneLine`-style whitespace collapse in `render.ts` vs `input.ts`, label helpers),
stale comments (the `runFetch` „channel line stays last” comment, `collectFeed` doc comments, wrapper header), docs
rows left by Phases 1–4; each fix listed in handoff §3.

### Success Criteria:

#### Automated Verification:

- `grep -nE '"fast-xml-parser": "5\.12\.0"' package.json` matches; `pnpm install --frozen-lockfile` exits 0; `node_modules/.bin/vitest run src/core/blogs src/core/collect-blogs.test.ts` passes
- `git grep -nE 'srv[0-9]{5,}'` prints nothing
- AGENTS.md names ` empty=`, ` twins=`, `post=… incomplete detail=`, `sources_failing=`, `source-health.ts` and migration 0008
- Follow-ups: new `review-fixes.md` with a `Trigger:` line per item; Closed lines for blog #3, #9, #10, #12, #14
- Seam sweep: duplicated helpers and stale comments/docs fixed, listed in handoff
- `validate-rule-files.sh` PASS; deliberate break (bogus path in AGENTS.md) fails it and is restored; deliberate break (a synthetic value (`srv` plus five zeros, written only in the working tree) in README, never the real name) makes the grep non-empty, restored
- Scope: `git diff --stat main...HEAD` lists only files named in this plan; under `deploy/` only `systemd/ai-digest-run.sh`, its test and `README.md`
- Local gate green: lint, typecheck, Vitest (baseline 50 + 1 = 51 files, all deltas), build

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has a line matching `Test Files .*51 passed` and none matching `Test Files .*failed` — format seen as `Test Files  50 passed (50)` in `scripts/ci-local.sh --log db4b31fc07ffebb46c9a04a0c90bb5fa54f85d8a gate`
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has `PASS: summarise loads in the image: nothing waiting, exit 0` (fresh root, migrations through 0008 in the image) and `ALL PASSED` — both seen in `scripts/ci-local.sh --log db4b31fc07ffebb46c9a04a0c90bb5fa54f85d8a image`
- [human] First daily run after the deploy observed (`ssh ad-ops runs`): `blogs:` line ends ` empty=0` (or names an empty feed on stderr), per-feed lines end ` twins=`, any `post=… incomplete detail=` line reads sensibly, no `fetch-exit2`
- [human] First real digest with the „⚠️ Źródła z błędami” section observed: last section, „<label> (YouTube|blog) — błąd pobierania|pusty feed od <date>”, styled like the other sections in the mail, subject unchanged; confirm the rule „every `fetch` since the previous week's digest had a problem” (decision D1/D2) matches #14; accept D9 (`fast-xml-parser` 5.12.0 shipped 9 days after release, before the two-week age #12 named) or ask for 5.11.2 back until 2026-11-17

---

## Testing Strategy

### Unit Tests:

- Store tests on temporary SQLite: upsert/streak/prune, `failing(prev)` boundaries, `previousBuiltAt`.
- Parser: enclosure flag; collector: empty detection, twin rule, feed-scoped ids with pinned literals; input header.
- Render: section order and copy, empty list, summary line byte identity (and `compose.test.ts` round-trip).

### Integration Tests:

- `runFetch` and `runBuildDigest` with fake `fetch`, temporary roots: line order and suffixes, exit codes, rebuild in
  the same week, removed source. Migration proof 0008 on a populated v7 database.
- Wrapper tests with stubbed engine output (`deploy/systemd/ai-digest-run.test.ts`).
- Image smoke at ship: fresh root migrates through 0008.

### Manual Testing Steps:

1. Wrapper reinstall (row 4.7).
2. First daily run after the deploy (row 5.11).
3. First real digest with the section (row 5.12).

## Performance Considerations

One upsert per source per run (10 rows today); one indexed-by-PK read per build. The twin rule is O(n²) over ≤ ~30
entries per feed. No new network call.

## Migration Notes

`0008_source_health.sql` creates one table and alters none; it applies when the first engine command after the deploy
opens the database. Tracking starts then: a source already failing before shows „od <first recorded failure>”.
Rollback: an older image refuses a v8 database (`src/core/db/open.ts` `migrate` „newer than the code”, exit 2 on every
command) — loud, the same property as 0002–0007; a rollback before the first post-deploy engine run is clean.

## References

- Research: `context/changes/source-health-and-blog-fixes/research.md`; scope and claims: `change.md`
- Audit: `context/audits/observability/2026-11-12_0239-daily-alert-policy-blog-posts.md` OB-6, OB-7, OB-8, OB-11
- Follow-ups: `context/archive/2026-11-12-blog-post-summaries/follow-ups/review-fixes.md` #3, #9, #10, #12, #14
- Patterns: `src/core/db/post-texts.ts`, `src/core/db/db.test.ts` `describe("migrations")`, `src/core/digest/render.ts`
  `section`, `deploy/systemd/ai-digest-run.test.ts` feeds `0/0` case
- Format example: `context/archive/2026-11-12-blog-post-summaries/plan.md`

## Known risks

- **A source failing only some days is never listed** (one ok since the previous digest clears it) — by design (#14:
  "every daily run"). Would change: the owner asking for "failed N of 7 days".
- **A week with no daily run after the previous digest lists nothing** (server down); that outage is the Friday
  check's job (stale `last-daily-ok`).
- **Twin rule misses** an enclosure item stored a run before its article (Stanford pair: podcast 18 min earlier); rare
  with one run at 05:00; follow-up.
- **Old wrapper until the reinstall**: `0/0 channels ok` would still alert, but is unreachable (`.min(1)`).
- **Older image after rollback** refuses a v8 database (Migration Notes).

## Autonomous decisions

- **D1 — Every `fetch` that reaches the collectors is a check.** Rejected: a daily/manual flag from `mode_daily`
  (wrapper edit; the OLD wrapper would never pass it). Why: on the server only the daily unit runs `fetch`; Mac runs
  use another `data/`. Interprets #14's "every daily run" — confirmed by `[human]` row 5.12. Would change: server-side
  manual `fetch` runs becoming common.
- **D2 — Listing rule: problem on every check after `prev = max(built_at) WHERE week < current`, no ok since; first
  digest: never ok.** Rejected: `latestDigestBuiltAt` (rebuild hides everything), "≥ 3 days" (superseded by #14).
  Would change: the owner wanting a minimum streak length.
- **D3 — Prune removed sources in `fetch`.** Rejected: filtering in `build-digest` (would read `sources.yaml`). Would
  change: a need to keep history of removed sources.
- **D4 — Section last, after „⚠️ Bez transkryptu”; copy „<label> (YouTube|blog) — błąd pobierania|pusty feed od
  YYYY-MM-DD”; raw reason not rendered; no section when empty.** Why: owner asked for source + since when; the
  decision space stays above. Would change: the owner asking for the cause in the mail.
- **D5 — Empty feed: `ok` in the `blogs:` numerator, ` empty=<n>` appended, stderr line, exit 1.** Rejected: counting
  it as failed (new `fetch-blogs-failed` alarm path under the OLD wrapper); exit 0 (hides a source problem from the
  exit code). Exit 1 is harmless for the daily unit (`SuccessExitStatus=1`). Channels have no "empty". Would change:
  the owner wanting empty feeds to alert.
- **D6 — `source_health` write failure exits 2, after both summary lines** (amended by plan-review F2: the throw is
  caught locally, the `blogs:` and channel lines print first, then `source_health: record=failed | <cause>` on
  stderr). Why: a DB write failure is an environment fault (the same class the wrapper's `db-write` reason alerts on
  for transcripts and summarise), `fetch-exit2` alerts under both wrapper generations with no wrapper change, and a
  non-fatal exit-1 line would alert under neither, leaving the digest section silently empty. Rejected: the plain
  `fatalLine` path (drops the collection summary from the alert journal); exit 1 + a new wrapper grep (OLD wrapper
  silent until the reinstall). Would change: the owner preferring a silent best-effort record.
- **D7 — #3 at the collect layer, conservative twin rule (enclosure + ≤ 24 h + title containment or shared tail).**
  Rejected: dropping enclosure items (loses 4 of 6 genuine episodes), title equality (misses both live pairs),
  render-time dedup (two summarise calls already paid). Would change: the feed exposing a shared episode id.
- **D8 — #10 `postId(entry, feedUrl)` scopes only non-parsable guids.** Keeps all 70 live ids, so no stored post is
  re-collected. Would change: a stored post found with a non-URL guid (then a re-key migration).
- **D9 — #12: `fast-xml-parser` 5.12.0 now, exact pin, `feed.ts` unchanged.** 5.12.0 is 9 days old today; the S-09
  plan (A5) chose versions at least two weeks old, but no repo rule enforces it (pnpm's default 1-day
  `minimumReleaseAge` admits it) and the owner put the bump in this slice. Rejected: waiting until 2026-11-17 (the
  run ships today). Would change: the owner stating a two-week rule → revert to 5.11.2 and bump on/after 2026-11-17.
- **D10 — Host name replaced by „serwer produkcyjny”, not `<host>`** (historical result lines; a placeholder reads as
  an instruction). Also scrubbed from this change's `change.md` and `research.md`. Would change: the owner preferring
  `<host>`.
- **D11 — ` sources_failing=<n>` and ` twins=<n>` appended at line ends.** No consumer parses those lines (wrapper
  classifies `build-digest` by exit code; `image-smoke.sh` reads the digest header). Would change: none.
- **D12 — Five phases, drivers tdd ×4 / impl ×1; complexity MEDIUM-HIGH, 0 questions asked** (autonomous run;
  research + owner decisions settle the design; every research recommendation adopted). No PRD deviation: the PRD is
  silent on source health and US-01's group list is not narrowed; no PRD edit.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Source memory recorded by `fetch` (migration 0008, `source_health`, empty feeds)

#### Automated

- [x] 1.1 Red first: source-health.test.ts and new db/collect-blogs/run-fetch cases fail, other files pass — 63cc6a6
- [x] 1.2 Green: db, collect-blogs and run-fetch tests pass — 63cc6a6
- [x] 1.3 Deliberate breaks (empty counted as failed, no prune, problem_since reset on switch, no 0008) go red and are restored — 63cc6a6
- [x] 1.4 Local gate green (baseline + 1 file + delta) — 63cc6a6

#### Manual

- [x] 1.5 [reviewer] 0008 creates one table, alters none; channel line and blogs: prefix byte-identical; no new line with channels ok or blogs: prefix; last_reason scrubbed; no network or data/ in tests — impl-review 2026-11-12

### Phase 2: „⚠️ Źródła z błędami” in the digest

#### Automated

- [x] 2.1 Red first: new source-health/digests/render/run-build-digest cases fail, other files pass — 3409d8b
- [x] 2.2 Green: db, digest, run-build-digest and mail tests pass — 3409d8b
- [x] 2.3 Deliberate breaks (prev from latestDigestBuiltAt, section before Bez transkryptu, no last_ok_at condition) go red and are restored — 3409d8b
- [x] 2.4 Local gate green (baseline + 1 file + delta) — 3409d8b

#### Manual

- [x] 2.5 [reviewer] Summary line, SUMMARY_LINE and compose.ts untouched; renderDigest pure; Polish copy and placement per plan; no raw reason; digests table untouched — impl-review 2026-11-12

### Phase 3: Blog collection and post input fixes (OB-7, #3, #10, #9)

#### Automated

- [x] 3.1 Red first: new feed/collect-blogs/run-fetch/input cases fail, other files pass — 3d983bc
- [x] 3.2 Green: blogs, collect-blogs, run-fetch and summarise tests pass — 3d983bc
- [x] 3.3 Deliberate breaks (every guid feed-scoped, every enclosure dropped, detail line for complete posts, raw title) go red and are restored — 3d983bc
- [x] 3.4 Local gate green (baseline + 1 file + delta) — 3d983bc

#### Manual

- [x] 3.5 [reviewer] Stored ids of URL/URI guids unchanged; detail line has no URL or secret; twin rule drops only a matched enclosure entry; prompt files untouched — impl-review 2026-11-12

### Phase 4: Wrapper: `0/0 channels ok` no longer alerts (OB-11)

#### Automated

- [x] 4.1 Red first: the 0/0 channels ok case fails against today's regex, other wrapper cases pass — 4e8f1be
- [x] 4.2 Green: deploy/systemd tests pass — 4e8f1be
- [x] 4.3 Deliberate breaks ([0-9]+ restored, left guard dropped) go red and are restored — 4e8f1be
- [x] 4.4 Shellcheck on ai-digest-run.sh exits 0 — 4e8f1be
- [x] 4.5 Local gate green (baseline + 1 file + delta) — 4e8f1be

#### Manual

- [x] 4.6 [reviewer] (CI at ship) ops-check log has PASS: systemd units installed and verified and ALL PASSED — CI ci-local@933b7fa
- [x] 4.7 [human] Wrapper reinstalled after the deploy (deploy/README.md § 15); installed ai-digest-run has the [1-9][0-9]* channels ok grep — decyzja właściciela 2026-11-18: wrapper przeinstalowany 2026-11-17/18

### Phase 5: `fast-xml-parser` 5.12.0, runbook host name, docs, follow-ups, seam sweep

#### Automated

- [x] 5.1 fast-xml-parser 5.12.0 pinned exact; frozen-lockfile install exits 0; blogs and collect-blogs tests pass — 5d10218
- [x] 5.2 Host-name grep srv[0-9]{5,} prints nothing — 5d10218
- [x] 5.3 AGENTS.md names empty=, twins=, post= incomplete detail=, sources_failing=, source-health.ts and migration 0008 — 5d10218
- [x] 5.4 Follow-ups: new review-fixes.md with Trigger lines; Closed lines for blog #3, #9, #10, #12, #14 — 5d10218
- [x] 5.5 Seam sweep: duplicated helpers and stale comments/docs fixed, listed in handoff — 5d10218
- [x] 5.6 validate-rule-files.sh PASS; deliberate breaks (bogus AGENTS.md path, host name back) fail and are restored — 5d10218
- [x] 5.7 Scope: diff lists only planned files; under deploy/ only ai-digest-run.sh, its test and README.md — 5d10218
- [x] 5.8 Local gate green (baseline + 1 = 51 files, all deltas) — 5d10218

#### Manual

- [x] 5.9 [reviewer] (CI at ship) gate log Test Files 51 passed, none failed (51 passed, 1167 tests) — CI ci-local@933b7fa
- [x] 5.10 [reviewer] (CI at ship) image log has the summarise fresh-root PASS line and ALL PASSED — CI ci-local@933b7fa
- [ ] 5.11 [human] First daily run after the deploy observed: blogs: line ends empty=, per-feed lines end twins=, detail lines sensible, no fetch-exit2
- [x] 5.12 [human] First real digest with the „⚠️ Źródła z błędami” section observed; source rule (D1/D2) confirmed against #14; D9 (fast-xml-parser 5.12.0 before two weeks) accepted — zweryfikowane 2026-12-04: właściciel potwierdził sekcję „⚠️ Źródła z błędami” w W49
