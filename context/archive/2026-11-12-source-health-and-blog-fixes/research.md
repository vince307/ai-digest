---
date: 2026-11-12T12:03:50+01:00
researcher: Claude (autonomous run 2026-11-12-source-health-fixes, /10x-research step)
git_commit: 83f6555ef55403b2ca4ac71b69dacef2c90bc353
branch: feat/source-health-and-blog-fixes
repository: ai-digest
topic: "source-health-and-blog-fixes: source memory (OB-6/OB-8/#14), OB-7, OB-11, blog follow-ups #3/#9/#10/#12, runbook host name"
tags: [research, fetch, collect-blogs, digest, render, migrations, systemd-wrapper, fast-xml-parser]
status: complete
last_updated: 2026-11-12
last_updated_by: Claude (autonomous run, /10x-research step)
---

# Research: source health in the digest, blog-post fixes, runbook host name

**Date**: 2026-11-12T12:03:50+01:00
**Researcher**: Claude (autonomous run `2026-11-12-source-health-fixes`, `/10x-research` step)
**Git Commit**: `83f6555` (= `main` `ab76610` + the change-identity commit)
**Branch**: `feat/source-health-and-blog-fixes`
**Repository**: ai-digest

## Research Question

From `change.md` (scope items 1–9, claim corrections, open unknowns) and the step prompt: design the "source memory"
(migration 0008: what is stored per source, what a "daily run" is, how "since the previous digest" is computed, what
happens to a source removed from `sources.yaml`); where and in what Polish copy „⚠️ Źródła z błędami” goes in the
PR #49 layout without breaking the `compose.ts` summary line; the OB-7 print and whether `detail` can carry a URL;
the exact OB-11 regex and test with OLD-wrapper + NEW-image safety; the `fast-xml-parser` target version, pnpm's
release-age settings and what `feed.ts` must change; the #3 twin shape, the #9 header fix, a back-compatible #10
`postId`; and a 5–6 coarse-phase shape for `/10x-plan`. Research only — no product code.

No `lessons.md` exists in `context/foundation/` (checked with `ls`), so no lesson applies.

## Summary

- **Source memory (items 1–2)**: one new table `source_health` (migration `0008_source_health.sql`), one row per
  configured source key (YouTube handle as written in `sources.yaml`, feed URL as written), written by `runFetch`
  after both collectors, read by `runBuildDigest`. The engine cannot tell a daily run from a manual one (no flag
  reaches it; adding one would need a wrapper change and a reinstall), so **every `fetch` that reaches the
  collectors is a check**. "Failed on every daily run since the previous digest" becomes: *checked at least once
  after the previous week's `built_at`, and no `ok` since then*. The previous digest is `max(built_at)` of rows
  with `week < <current label>` — **not** `latestDigestBuiltAt`, which includes the current week's own row on a
  rebuild. A source removed from `sources.yaml` is pruned by the next `fetch`. "Empty" (feeds only) = 0 parsed
  entries, or every entry `skipped`.
- **Digest (item 1)**: new last section `## ⚠️ Źródła z błędami` after „⚠️ Bez transkryptu”, one `- ` list line per
  source through the existing `section(...)` helper; the summary line is not touched, so `compose.ts`
  `SUMMARY_LINE` keeps matching; `INLINE.h2/ul/li` already style it — **no `compose.ts` change**.
- **OB-7 (item 3)**: every `detail` value `collectFeed` can store comes from a fixed set of strings in
  `collect-blogs.ts` `collectFeed` and `page.ts` `fetchPostText`; the only variable parts are an HTTP status and
  `transportTags` (error name/code/syscall). None carries a URL on the inspected paths → print
  `post=<id> incomplete detail="<detail>"` per stored incomplete post.
- **OB-11 (item 4)**: regex `(^|[^0-9])0/[1-9][0-9]* channels ok`; additionally, `sources.yaml` schema requires
  `youtube` `.min(1)` (`src/core/config/sources.ts` `schema`), so the engine never prints `0/0 channels ok` today
  (it exits 2 first) — the fix is defence in depth. OLD wrapper + NEW image is safe line by line (§ OB-11).
- **#12**: bump to **`fast-xml-parser` 5.12.0** (exact pin; latest, published 2026-11-03T12:15Z; dependency ranges
  identical to the locked 5.11.2 tree). `pnpm-workspace.yaml` sets no `minimumReleaseAge`; pnpm 12.18.0's default
  (1440 min, per the video-verdict-summary follow-up #9) admits it; no two-week rule exists in the repo.
  **`feed.ts` needs no change**: the advisory needs the non-default `stopNodes` option, which `parser` does not set.
- **#3**: the live Latent Space feed (read-only GET today) shows **2 twin pairs among 20 items**; the podcast twin
  carries an `<enclosure>` audio file, a different (underscore) slug, a title that differs (bracket prefix, or a
  different headline with the same " - Guest, Org" tail) and is published 7–18 min from the article. 4 other
  enclosure items have no twin, so "drop podcast entries" is wrong. Recommended: a conservative in-feed twin rule
  in `collectFeed` (details below).
- **#10**: all 70 entries of the three configured feeds have a guid that `URL.canParse` accepts (Simon Willison and
  Pragmatic Engineer: the post URL; Latent Space: `urn:latent-space:post:…`). Scoping only non-parsable guids by
  feed URL keeps every stored id.
- **#9**: `buildPostMessage` puts `Tytuł:`/`URL:` outside the fence raw; collapse whitespace and neutralise the
  fence tag in both header values.
- **Host name**: the server host name occurs twice in `deploy/README.md` § 12 (`Przebieg 2026-11-09`, `Przebieg 2026-11-10`),
  in no other tracked file (`git grep`, inherited from the `/10x-new` step and consistent with the § 12 read today).

## Detailed Findings

### 1. Source memory: what exists today

- `runFetch` (`src/core/run-fetch.ts`) opens the DB, runs `collect` then `collectBlogs` inside one `try`, closes
  the DB, then prints the `blogs:` line and the channel line; it returns 1 when `failed.length > 0 || feedsFailed > 0`.
  Nothing about source outcomes is stored (tables: `items`, `transcripts`, `summaries`, `digests`, `digest_items`,
  `summary_failures`, `post_texts`; migrations 0001–0007 in `src/core/db/migrations/`).
- `collect` (`src/core/collect.ts`) iterates `deps.sources.youtube`, catches per channel and reports
  `{ handle, status: "failed", reason }`. The key available for a channel that fails **before** its id resolves
  (`collectChannel`: `cache.get(handle)` → `client.resolveHandle(handle)`) is the **handle**; the channel id exists
  only after resolution. → Source key for a channel = `handle` as written in `sources.yaml` (the schema regex
  `^@[A-Za-z0-9._-]+$` and the case-insensitive duplicate check in `src/core/config/sources.ts` make it unique).
- `collectBlogs` (`src/core/collect-blogs.ts`) iterates `deps.sources.blogs`, catches per feed, reports
  `{ url, status: "failed", reason }`; a feed that parses always returns `status: "ok"` from `collectFeed`, whatever
  the row count (OB-8 confirmed). Feed key = `url` as written (also the `items.source_id` of its posts).
- Channel failure reasons are redacted of the API key by `createYouTubeClient` (`redact` in `fail`); feed reasons are
  `HTTP <n>[, transient]`, `feed larger than 5 MiB`, `request failed (<tags>)`, `NOT_A_FEED`, or a DB error message.
  The catch in `collect`/`collectBlogs` also catches non-network errors (cache, SQLite), so a reason is free text.

### 2. Source memory: what a "daily run" is

- On the server `fetch` runs only from `mode_daily` (`deploy/systemd/ai-digest-run.sh`, `step fetch yes no 900 fetch`),
  timer `ai-digest-daily.timer` `OnCalendar=*-*-* 05:00 Europe/Warsaw`. `mode_friday` runs `build-digest` and `send`
  only; `ad-ops` allowlists `status`, `runs`, `probe-transcripts` (AGENTS.md, `deploy/ops/`), no `fetch`. Manual
  `pnpm run fetch` runs happen on the maintainer's Mac against a different `data/` (the local DB inspected read-only
  on a scratch copy today is at `user_version` 3, no posts).
- The engine receives no signal distinguishing daily from manual (`runFetch` deps: `root`, `env`, `fetch`, `now`,
  `openDatabase`, `out`, `err`). Passing one would need a wrapper edit (reinstall) and the OLD wrapper would never pass it.
- **Recommendation**: every `fetch` that reaches the collectors is a check. A run that exits 2 before the DB opens
  (missing key, invalid `sources.yaml`) records nothing. A manual `ok` legitimately ends a streak (the source works).

### 3. Source memory: "since the previous digest"

- `latestDigestBuiltAt` (`src/core/db/items.ts`) is `SELECT max(built_at) FROM digests` over **all** weeks.
  `runBuildDigest` (`src/core/run-build-digest.ts`) calls `store.saveDigest(week.label, relPath, now)` inside its
  transaction, and the Friday timer has two slots (06:00, 07:30, `ai-digest-friday.timer`), so on any rebuild the
  current week's own `built_at` would become "the previous digest" and hide every source.
- **Recommendation**: a new query `max(built_at) FROM digests WHERE week < ?` with the current label (labels are
  `YYYY-Www`, `CHECK (week GLOB …)` in `0004_digests.sql`, so string order is chronological). Read inside the
  existing `build` transaction, before or after `saveDigest` (it excludes the current week either way).
- Listing rule (proposed): source row has a current problem **and** `last_checked_at > prev` **and**
  (`last_ok_at IS NULL OR last_ok_at <= prev`). With no previous digest (`prev` null, the first digest ever): a
  current problem and `last_ok_at IS NULL`. "Since when" = `problem_since` (start of the current streak). Tracking
  starts when 0008 is deployed, so a source already failing before shows "od <first recorded failure>".
- A week with no check after `prev` (server down) lists nothing for that source; that outage is the Friday check's
  job (`mode_check` stale `last-daily-ok`), not this section's.
- PRD: FR-009 („wszystko zebrane od poprzedniego digestu”) defines membership for **items**; US-01's acceptance list
  of groups (watch, skim, skip, blogi, bez transkryptu) does not name a source section. **The PRD is silent on source
  health**; the owner decision (blog-post-summaries follow-up #14) is the source. Recommend no PRD edit in this slice.

### 4. Source memory: removed sources, schema, write path

- **Removed source**: `fetch` prunes rows whose key is not in the current `sources.yaml` in the same transaction as
  the upserts. Then `build-digest` stays free of `sources.yaml` (it reads stored data only, AGENTS.md) and a removed
  source disappears at the next daily run (Friday 05:00 precedes the 06:00 build). Rejected: filtering at build time
  (would make `build-digest` read `sources.yaml`); keeping rows forever (a removed source checked mid-week would be
  listed once more).
- **Proposed migration `0008_source_health.sql`** (new table, alters none; profile § 4 forward-only, one file one
  transaction via `migrate` in `src/core/db/open.ts`):

  ```sql
  CREATE TABLE source_health (
    source          TEXT PRIMARY KEY,                 -- handle (@…) or feed URL, as in sources.yaml
    kind            TEXT NOT NULL CHECK (kind IN ('youtube', 'blog')),
    last_checked_at TEXT NOT NULL,
    last_ok_at      TEXT,
    problem         TEXT CHECK (problem IN ('failed', 'empty')),   -- NULL = last check ok
    problem_since   TEXT,                             -- first check of the current problem streak
    last_reason     TEXT,                             -- short cause, userinfo scrubbed; never rendered
    CHECK ((problem IS NULL) = (problem_since IS NULL))
  );
  ```

  Upsert per check: ok → `problem = NULL, problem_since = NULL, last_ok_at = now`; problem → `problem = <kind>`,
  `problem_since = COALESCE(problem_since, now)`, `last_reason = <reason>`; always `last_checked_at = now`.
  A switch failed ↔ empty keeps `problem_since`. `last_reason` through `scrubUserinfo`
  (`src/core/transcripts/types.ts`, already used by `runBuildDigest`).
- **Proof tests** (pattern `src/core/db/db.test.ts` `describe("migrations")`): the test "applies 0007 to a populated v6
  database, keeps every row and leaves post_texts empty" is the template for "applies 0008 to a populated v7
  database…"; "fresh open reaches user_version 7" (`db.test.ts`) and "resolves the migrations directory outside
  Vitest: user_version is 7" (`src/core/run-fetch.test.ts`) must move to 8.
- **Store**: new `src/core/db/source-health.ts` (`createSourceHealthStore`: `record(checks, now)` incl. prune,
  `failing(prev)`), like `post-texts.ts`. Write call in `runFetch` after `collectBlogs`, inside the existing `try`
  before `db.close()`. A throw there takes the existing `fatalLine` path (exit 2, and under both wrappers alert
  `fetch-exit2`); plan decides whether that is wanted (recommended: yes — a DB write failure is not a per-item fault).
- **Rollback risk (existing pattern, not new)**: `migrate` throws `database version 8 is newer than the code (7
  migrations)` when an older image opens a migrated DB; a `scripts/prod-deploy.sh rollback` to a pre-0008 sha would
  make every DB step exit 2. Same as after 0007; `deploy/README.md` names no migration caveat for rollback.

### 5. OB-8: empty-feed detection

- In `collectFeed`, after `parseFeed`: `entries.length === 0` → empty (`no entries`); `entries.length > 0 &&
  report.skipped === entries.length` → empty (`all <n> entries skipped`). `parseFeed` returns `[]` for `<rss>`
  without `<channel>` (`(rss.channel ?? {})`), and `iso()` returns `""` for an unparseable date (→ `skipped`).
  Twins dropped by #3 must have their own counter so they never make a healthy feed look empty.
- Keep `status: "ok"` with a new field (e.g. `empty: string | null`) so the `blogs:` numerator still counts it as ok
  (change.md decision: empty never enters the `failed` count). Output: stderr `<url>: empty: <cause>` and appended
  ` empty=<n>` at the end of the `blogs:` line. Exit code: recommend 1 (it is a source problem; harmless for the
  daily unit, `SuccessExitStatus=1`); AGENTS.md `fetch` exit text then needs "or a feed answered empty".

### 6. Digest section and mail

- `renderDigest` (`src/core/digest/render.ts`) emits: H1 `# AI Digest — tydzień <W> (<range>)`, the summary line
  `${total} nowych · ${watch} warto obejrzeć · ${skim} przejrzeć · ${skip} pomiń[ · blogi: n]`, optional
  „Brak nowych pozycji od poprzedniego digestu.”, then `section(...)` for „🎯 Warto obejrzeć”, „👀 Przejrzeć”,
  „⏭ Pomiń”, „📝 Blogi”, „⚠️ Bez transkryptu”. `section` pushes nothing for an empty list; list items are
  `{ full: false, text: "- …" }` joined with `\n` by `join`.
- `composeDigestMail` (`src/core/mail/compose.ts`) needs only `SUMMARY_LINE = /^\d+ nowych · (\d+) warto obejrzeć · /m`;
  `INLINE` styles every `h2`, `ul`, `li`, `a` by tag. A new `##` list section needs **no `compose.ts` change**; the
  round-trip test `compose.test.ts` "round-trips the renderDigest watch count" keeps passing as long as the summary
  line is untouched.
- **Proposed placement**: last, after „⚠️ Bez transkryptu” (operational notes at the bottom; the decision space is
  above). Rendered also when no item is listed.
- **Proposed copy** (Polish; tool names English):

  ```markdown
  ## ⚠️ Źródła z błędami

  - IndyDevDan (YouTube) — błąd pobierania od 2026-11-07
  - latent.space (blog) — pusty feed od 2026-11-07
  ```

  Label: channel = handle without `@` (as `render.ts` `channel` strips it); blog = `blogLabel(url)`
  (`src/core/summarise/input.ts`). Both are safe Markdown (handle regex; hostname). Date: `warsawDate(problem_since)`
  (`src/core/digest/week.ts`, `YYYY-MM-DD`, the format of the meta lines). Problem: `failed` → „błąd pobierania”,
  `empty` → „pusty feed”. Order: `problem_since`, then label. The raw reason is **not** rendered (free text,
  see § 1); owner asked for "source + since when".
- `RenderModel` gains a plain list (e.g. `sources: { label, kind, problem, since }[]`), keeping `renderDigest` pure.
  `build-digest` summary line may append ` sources_failing=<n>` at its end (no consumer parses it: the wrapper's
  `mode_friday` classifies exit codes only; `scripts/image-smoke.sh` reads the digest header only).
- Triggered, deferred by contract: digest-email-delivery #1 (`createDigestStore` `weekEntries`, the
  `summaryFailed` suffix) — its trigger "next edit of `render.ts`" fires.

### 7. OB-7: printing `detail`

- `detail` values assigned in `collectFeed`: `null`, `"no text in feed"`, `"feed text truncated"`,
  `"page not tried (cap)"`, `"page not longer than feed text"`, or `fetchPostText`'s `failure`.
- `fetchPostText` (`src/core/blogs/page.ts`) failures: `"page larger than 2 MiB"`; `err.message` of `getBounded`
  with `request failed` → `page request failed`; `"page answered HTTP <status>"`; `"page parse failed"`;
  `"no article found in page"`.
- `getBounded` (`src/core/blogs/http.ts`) throws only `request failed (${transportTags(err)})` (fetch rejected) or,
  via `readBody`, `request failed (body read)` or `BodyTooLargeError` (mapped above). `transportTags` keeps error
  `name`, `code`, `syscall` and never a message (its doc comment says the message may carry the URL).
  → On these inspected paths no `detail` contains a URL. A non-`Error` throw yields the fixed `page request failed`.
- Proposed line (stdout, `log.info`, after the transaction, only for posts actually inserted with `complete = 0`,
  before the per-feed line): `post=<id> incomplete detail="<detail>"`.

### 8. OB-11 and wrapper safety

- `daily_alerts` (`deploy/systemd/ai-digest-run.sh`), `fetch)` branch, today:
  `grep -qE '(^|[^0-9])0/[0-9]+ channels ok'` → `fetch-all-failed`; `grep -qE '^blogs: 0/[1-9][0-9]* feeds ok'` →
  `fetch-blogs-failed`. Both only when `rc == 1`.
- **Fix**: `(^|[^0-9])0/[1-9][0-9]* channels ok`. Left guard kept: the engine's channel line has no prefix
  (`runFetch`: `${ok}/${total} channels ok, …`) while the tests stub `fetch: …`; `10/10 channels ok` must not match.
- **Test** (`deploy/systemd/ai-digest-run.test.ts`, extend "fetch with 0/3 channels ok alerts; 1/3 channels ok does
  not", mirroring the feeds test's `0/0` case): `STUB_EXIT_fetch: "1"`,
  `STUB_OUT_fetch: "blogs: 2/3 feeds ok, 1 failed; …\n0/0 channels ok, 0 failed; 0 new (0 accepted) truncated=0\n"` →
  `alert=no`, code 1; plus an unprefixed `0/7 channels ok, 7 failed; …` → `alert=yes reasons=fetch-all-failed`, and
  `10/10 channels ok` → `alert=no`.
- Reach: the engine cannot print `0/0 channels ok` today (`sources.ts` `youtube … .min(1)` → `loadSources` throws →
  exit 2 → `fetch-exit2`). OB-11 is latent twice over.
- **OLD wrapper + NEW image**, every new or changed line the new image's `fetch` prints (stdout and stderr are both
  captured, `2>&1 | tee "$OUT_FILE"` in `step`):
  1. `post=<id> incomplete detail="…"` — detail from the fixed set of § 7; contains neither `channels ok` nor starts
     with `blogs:` → no match.
  2. `<url>: empty: no entries` / `<url>: empty: all <n> entries skipped` — starts with the URL; no `channels ok`
     → no match (wording must avoid `0/<n> channels ok`).
  3. `blogs: <ok>/<n> feeds ok, <f> failed; … page=<p> empty=<e>` — prefix byte-identical; empty feeds stay in
     `<ok>`, so `0/N feeds ok` still means "all feeds failed" → same alert behaviour as today.
  4. Per-feed info line with an appended ` twins=<t>` (if the plan adds it) — starts with the URL → no match.
  5. Channel line unchanged.
  6. Exit 1 for an empty feed — `rc == 1` reaches only the two greps above; daily `SuccessExitStatus=1` → no alert.
  7. Exit 2 on a `source_health` write failure — `fetch-exit2` under both wrappers (deliberate, § 4).
  `build-digest` output changes reach only `mode_friday`, which classifies exit codes, not output.
- **NEW wrapper + OLD image**: the narrower regex only stops matching `0/0`; the old image never prints it → safe.
- `[human]` row: reinstall per `deploy/README.md` § 15 „Reinstalacja po zmianie w `deploy/`”: after
  `scripts/prod-verify.sh <merge sha>` exit 0, in the Sat–Wed window after 09:00:
  `systemctl is-active ai-digest-daily.service ai-digest-friday.service ai-digest-check.service` (three `inactive`);
  Mac: `git checkout main && git pull`, `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`;
  server: `bash /root/ai-digest-deploy/ops/install-ops.sh` (`changed:` for `ai-digest-run` only, then `done`),
  `systemctl list-timers 'ai-digest-*'`; Mac: `ssh ad-ops status`. No `step`/`HARDEN` edit (would fire
  audit-fixes-batch #8/#10).

### 9. #3 Latent Space twins (live feed, read-only GET 2026-11-12)

- `https://www.latent.space/feed`: RSS 2.0, 20 items, every guid `urn:latent-space:post:post_<uuid>`
  (`isPermaLink="false"`), links `https://latent.space/p/<slug>`. Six items carry `<enclosure type="audio/mpeg">`
  plus `itunes:duration`.
- Twin pairs observed (article ↔ enclosure item):
  - „How Stanford Teaches AI-Native Engineering — Mihail Eric, Monaco” (`/p/cs146s/`, 21:41Z, html 228 422 chars) ↔
    „[One Million AI Engineer Special] How Stanford Teaches AI-Native Engineering — Mihail Eric, Monaco”
    (`/p/one_million_ai_engineer_special_…`, 21:23Z, html 4 818).
  - „Building AI for Lawyers - Jacob Lauritzen, CTO of Legora” (22:54Z, html 101 568) ↔ „Building Legal Agents When You
    Can't See the Data - Jacob Lauritzen, CTO of Legora” (`/p/building_legal_agents_…`, 23:01Z, html 5 699).
  - Enclosure items with **no** twin: Resend, Handshake AI, Controlling Biology, Arca (4 of 6).
- Consequences: title equality misses both pairs; "drop enclosure items" loses 4 genuine episodes; guids differ.
- **Recommended rule** (collect layer, `collectFeed`, before `knownIds`, over all parsed entries of the document
  including already known ones): an entry **with** an enclosure is a twin of an entry **without** one when they are
  published ≤ 24 h apart and their normalised titles (lowercase, a leading `[…]` tag stripped, non-alphanumerics
  collapsed) either contain one another or share a non-empty tail after the last ` — `/` - ` separator. Drop the
  enclosure entry (not stored; counter `twins`). Needs `FeedEntry` to carry an enclosure flag (`feed.ts` `rssItem`:
  `enclosure` present; `atomEntry`: a `link` with `rel="enclosure"`).
- Rejected: render-time dedup in `src/core/db/digests.ts` `postCandidates` (both twins would already cost a
  summarise call and a page GET); a new `items.filter_status` value (needs a `CHECK` rebuild of `items`).
- Residual: when the enclosure item is collected in a run before its article appears (Stanford: podcast 18 min
  earlier), both get stored; with one run a day at 05:00 Warsaw and gaps of minutes this is rare. Trigger #3 ("judged
  noisy by the owner") has not formally fired, but the owner put #3 in scope and the feed shows it now.

### 10. #10 `postId` back-compat

- `postId` (`src/core/collect-blogs.ts`): `post-` + 16 hex of sha256(`guid || link`). `guid` falls back to the link in
  `feed.ts` `atomEntry`/`rssItem`; `collectFeed` passes `{ ...parsed, link: safePostLink(...) }`.
- Live guids today: Simon Willison 30/30 and Pragmatic Engineer 20/20 guid = link (http URL); Latent Space 20/20
  `urn:` URIs. `URL.canParse` accepts all 70. These documents span the `max_age_days` 10 window, so every post stored
  so far from these feeds came from a parsable guid (the production DB was not inspected; the local copy has none).
- **Recommended**: `postId(entry, feedUrl)` = hash of `key` when `URL.canParse(key)`, else hash of
  `${feedUrl}\n${key}` (`key = guid || link`). Every existing id is unchanged; two feeds sharing guid `1` no longer
  collide. `postId` has no caller outside `collect-blogs.ts` and its tests (`grep postId( src`).

### 11. #9 post header

- `buildPostMessage` (`src/core/summarise/input.ts`): `Tytuł: ${input.title}` and `URL: ${input.url}` are outside
  the `<post>` fence; only the body gets `neutralisePost`. A title with a newline can fake a header line
  (`Tekst:` is read by `src/core/prompts/summarise-post.md`).
- **Recommended**: `Tytuł: ${neutralisePost(oneLine(title))}` and the same for the URL (stored through
  `safePostLink`, so already http(s) without whitespace; defence only). Test in `src/core/summarise/input.test.ts`.
  The video twin (`buildUserMessage`, video-verdict-summary #8 rest) fires but is deferred by contract.

### 12. #12 `fast-xml-parser`

- `package.json` pins `"fast-xml-parser": "5.11.2"`; lockfile `fast-xml-parser@5.11.2` with `@nodable/entities 3.1.0`,
  `fast-xml-builder 1.3.1`, `is-unsafe 2.0.3`, `path-expression-matcher 1.6.2`, `strnum 2.5.1`, `xml-naming 0.3.0`.
- Registry (today): 5.12.0 = `latest`, 2026-11-03T12:15:08Z; its dependency ranges are `^` of exactly those locked
  versions. CHANGELOG 5.12.0: stop-node perf fix (the advisory), deps, "fix cjs typing", CRLF metadata offsets.
- GHSA-474x-hrwr-fgx4 (low): vulnerable `<= 5.11.2`, patched 5.12.0; requires the **non-default `stopNodes`** option.
  `feed.ts` `parser` options: `ignoreAttributes`, `attributeNamePrefix`, `textNodeName`, `parseTagValue`,
  `parseAttributeValue`, `trimValues`, `isArray` — no `stopNodes`. **Nothing in `feed.ts` must change**; the
  existing `feed.test.ts` / `collect-blogs.test.ts` are the regression check.
- Release age: `pnpm-workspace.yaml` has `allowBuilds` and `minimumReleaseAgeExclude` (nine SDK 0.3.322 entries), no
  `minimumReleaseAge`; `pnpm config get minimumReleaseAge` prints `undefined` here; `packageManager` `pnpm@12.18.0`.
  Default 1440 min per video-verdict-summary follow-up #9. 5.12.0 is 9 days old → admitted. The "two-week rule" of
  follow-up #12 has no source in the repo; 5.12.0 turns 14 days on 2026-11-17, before the 2026-11-26 deadline either way.
- Command for the plan: `pnpm add fast-xml-parser@5.12.0 --save-exact`, then `pnpm install --frozen-lockfile` to prove
  the lock. Fired, deferred: video-verdict-summary #7/#9 (drop the nine `minimumReleaseAgeExclude` entries).

### 13. Host name

- `deploy/README.md` § 12: the „Przebieg 2026-11-09 (`ssh ad-ops probe-transcripts`, serwer <name>)” line, where
  `<name>` is the server's real host name, and the 2026-11-10 line. Replace „serwer <name>” with „serwer produkcyjny”. The installer copies `deploy/` but does
  not read README → no reinstall for this edit.

## Code References

- `src/core/run-fetch.ts` `runFetch` — collector calls, summary lines, exit codes
- `src/core/collect.ts` `collect`, `collectChannel`, `ChannelReport` — channel key = handle
- `src/core/collect-blogs.ts` `collectBlogs`, `collectFeed`, `postId`, `safePostLink`, `BlogReport`
- `src/core/blogs/feed.ts` `parser`, `parseFeed`, `rssItem`, `atomEntry`, `iso`
- `src/core/blogs/page.ts` `fetchPostText`; `src/core/blogs/http.ts` `getBounded`, `readBody`, `transportTags`
- `src/core/db/items.ts` `latestDigestBuiltAt`, `hasSource`; `src/core/db/open.ts` `migrate`
- `src/core/db/migrations/0004_digests.sql`, `0007_post_texts.sql`; `src/core/db/db.test.ts` `describe("migrations")`
- `src/core/run-build-digest.ts` `runBuildDigest` (`build` transaction, `saveDigest`)
- `src/core/digest/render.ts` `renderDigest`, `section`, `join`, `channel`; `src/core/digest/week.ts` `warsawDate`
- `src/core/mail/compose.ts` `SUMMARY_LINE`, `INLINE`
- `src/core/summarise/input.ts` `buildPostMessage`, `neutralisePost`, `blogLabel`
- `src/core/config/sources.ts` `schema` (`youtube … .min(1)`)
- `deploy/systemd/ai-digest-run.sh` `daily_alerts`, `step`, `mode_daily`, `mode_friday`
- `deploy/systemd/ai-digest-run.test.ts` "fetch with 0/3 channels ok alerts; 1/3 channels ok does not",
  "fetch with 0/N feeds ok alerts fetch-blogs-failed; 1/3 and 0/0 feeds ok do not"
- `deploy/README.md` § 12 „Wyniki”, § 15 „Reinstalacja po zmianie w `deploy/`”
- `package.json` `dependencies.fast-xml-parser`; `pnpm-workspace.yaml`

## Architecture Insights

- Every collector already isolates failures per source and reports a discriminated union; source memory is a pure
  consumer of `ChannelReport[]` + `BlogReport[]` — no collector logic needs to know about the table.
- Output contracts are prefix-based greps (wrapper) and one anchored regex (`compose.ts`); new information is
  appended at line ends or printed on lines with distinct prefixes. The same rule keeps both wrapper generations safe.
- Stores are small factories over prepared statements (`createPostTextStore`, `createItemStore`); migrations are
  numbered SQL files with a populated-database proof test each.

## Historical Context (from prior changes)

- `context/archive/2026-11-12-blog-post-summaries/follow-ups/review-fixes.md` #3, #9, #10, #12, #14 — sources of items
  5–8 and the owner decision for item 1. #12's "two-week age rule": **contradicted** as a repo rule (no source); the
  advisory facts are **supported** (GHSA, patched 5.12.0, `stopNodes` unused).
- `context/audits/observability/2026-11-12_0239-daily-alert-policy-blog-posts.md` OB-6/7/8/11 — OB-6 fix direction
  ("≥ 3 days", `reasons=source-failing`, `ssh ad-ops runs` line): **superseded** by #14 (digest only). OB-7 claim
  "detail carries no URL (`fetchPostText` strips it)": **supported**, the reason is `getBounded`/`transportTags`
  building URL-free messages, not stripping. OB-8, OB-11: **supported**; OB-11 additionally unreachable through
  `sources.ts` `.min(1)`.
- `context/archive/2026-11-10-video-verdict-summary/follow-ups/review-fixes.md` #7/#9 — pnpm default release age
  1440 min; exclusion removal trigger fires with #12 (deferred).

## Related Research

- `context/archive/2026-11-12-blog-post-summaries/research.md` (S-09 feed/page design) — exists, not re-read;
  findings above come from the code and the live feeds.

## Proposed phase shape (for `/10x-plan`)

| # | Phase | Items | Driver | User-facing output |
|---|---|---|---|---|
| 1 | Source memory: migration 0008, `source-health` store, `runFetch` records checks and prunes; empty-feed detection (stderr line, `empty=`, exit 1) | 1 (write side), 2 | tdd | `fetch` operator lines only |
| 2 | „⚠️ Źródła z błędami” in the digest: previous-digest query, `failing(prev)`, `RenderModel` list, section, `build-digest` ` sources_failing=` | 1 (read side) | tdd | **yes — digest Markdown and the mail rendered from it** (no `compose.ts` change) |
| 3 | Blog collection and post input fixes: OB-7 `post=… incomplete detail=` line, #10 `postId(entry, feedUrl)`, #3 twin rule (+ enclosure flag in `feed.ts`), #9 header sanitising | 3, 5, 6, 7 | tdd | `fetch` lines; prompt input (not rendered) |
| 4 | Wrapper OB-11 regex + tests; `[human]` reinstall row | 4 | tdd | none |
| 5 | `fast-xml-parser` 5.12.0, runbook host name, AGENTS.md sweep (fetch/build-digest output, migration 0008, `source-health.ts`), follow-ups file for the deferred fired triggers | 8, 9 | impl | none |

No phase touches a browser UI or a route (phase 1 is a CLI; E2E=off); every phase: `Full e2e in phase gate: no`.

## Open Questions

None blocking. Plan-level choices with a recommendation above: exit code for an empty feed (1); whether a
`source_health` write failure is fatal (yes, exit 2); whether to append ` twins=` and ` sources_failing=` (yes, at
line ends); twin time window (24 h).
