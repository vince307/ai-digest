---
date: 2026-11-12T01:14:22+01:00
researcher: Claude (autonomous run 2026-11-11-audit-fixes-s09, /10x-research step)
git_commit: 17188afc997ced946930e3927687eebd1f8850b1
branch: feat/blog-post-summaries
repository: ai-digest
topic: "S-09 blog-post-summaries: feed collection, post text, post summaries, digest section — unknowns before the plan"
tags: [research, blogs, feeds, fetch, summarise, digest, migration, wrapper]
status: complete
last_updated: 2026-11-12
last_updated_by: Claude (autonomous run, /10x-research step)
---

# Research: S-09 blog-post-summaries

**Date**: 2026-11-12T01:14:22+01:00 · **Git Commit**: `17188af` · **Branch**: `feat/blog-post-summaries` · **Repository**: ai-digest

Anchors are file + symbol (run contract: never line numbers). Feed and page measurements were read-only GETs from the
maintainer's Mac on 2026-11-12 ~01:12 CET; **the server was not tested**.

## Research Question

Derived from `change.md` (rows 3, 5, 6, 8, 9, 11; decisions A2–A6; follow-ups AS-6, AS-7, #11) and the run prompt:

1. Feed parsing (RSS/Atom) and post text extraction: feed content first, page only when the feed text is incomplete.
2. Library choice (popular, typed, small; what `package.json` already has) and whether it lands in the image.
3. First-fetch backlog bound consistent with "since the previous digest" and the subscription usage.
4. Blog summary shape — verdict or not (PRD Open Question 5).
5. Migration 0007 shape and its proof test.
6. Blog failures vs rule R, `ATTEMPT_LIMIT` and the wrapper classifier (audit-fixes-batch #11).
7. Reachability of the three configured feeds.
8. `fetch` exit 2 without `YOUTUBE_API_KEY` before blogs.
9. A coarse phase shape for `/10x-plan`.

## Summary

- **The three configured feeds already carry the full post text, except paywalled Substack posts, whose page gives no
  more.** Measured: Simon Willison's Atom feed puts the whole post in `<summary type="html">` (30/30 entries; page text
  ≈ feed text: 9892 vs 9930 and 1343 vs 1390 chars on two sampled posts); Latent Space puts it in `content:encoded`
  (20/20 entries, 2 432–142 449 chars); The Pragmatic Engineer puts it in `content:encoded`, but paid posts end in
  „Read more” and their page stops at the same point behind „This post is for paid subscribers” (1 509 vs 1 517 and
  22 184 vs 22 192 chars on two sampled paid posts). So FR-008's page fetch is never the thing that rescues a
  configured blog today; it is needed for a future feed that gives only an excerpt. Recommendation: build it, small
  (one page GET + readability extraction, only when the feed text is absent or below a threshold), keep the longer of
  the two texts, and mark a text that is still truncated (`complete = 0`) instead of dropping the post.
- **Libraries: none of the needed ones is in `package.json`** (only `entities` exists, transitively). Recommend
  `fast-xml-parser` (feed XML; typed, very popular, released 2026-11-03) with a thin own RSS 2.0/Atom mapper, and
  `htmlparser2` for HTML→text of feed content; for the page fallback `@mozilla/readability` + `linkedom`. All are
  `dependencies`, so the image gets them through `pnpm install --prod` in `Dockerfile` with no Dockerfile change.
- **Backlog bound:** with `max_age_days: 10`, a first fetch would accept 28 + 16 + 4 = **48 posts** (measured). Recommend
  the first fetch of a feed (no `items` row with that `source_id` yet) accepts only posts published after the latest
  `digests.built_at` (fallback 7 days), stores older entries as `too_old`, and `summarise` takes at most a fixed number
  of posts per run (e.g. 15), videos first. Steady state measured over 7 days: 18 + 12 + 3 = 33 posts/week.
- **Verdict:** recommend keeping a verdict for posts (same `summarySchema`, `highlights` empty, a post prompt), rendered
  inside „📝 Blogi” ordered watch → skim → skip, with skip posts as one line. It needs **no migration on `summaries`**
  (`verdict NOT NULL` stays). PRD OQ 5 is open (`prd.md` `## Open Questions` 5) — this needs a `[human]` row.
- **Migration: yes, one — `0007_post_texts.sql`, a new table** (no existing table altered). Proof test in the
  `db.test.ts` `describe("migrations")` pattern: "applies 0007 to a populated v6 database, keeps every row and leaves
  post_texts empty" plus the `user_version 7` assertion.
- **Rule R / wrapper:** posts join the same `summarise` batch and its existing stop/count lines (`stopped: `,
  `record=failed`, `count=failed`), so the live classifier `daily_alerts` keeps working with no `deploy/` change.
  Feed failures are a separate `fetch` line printed **before** the channel line; an all-feeds-failed run does not
  alert under the current wrapper (recommend: accept, record a follow-up, no reinstall in S-09).
- **Reachability:** all three feeds answered 200 from the Mac (application/xml or application/rss+xml; 121 KB, 1.1 MB,
  745 KB). Server egress (no proxy in the `fetch` container) is untested → `[human]` observation row on the first
  server daily run.
- **`YOUTUBE_API_KEY` missing:** keep exit 2 before anything. A blogs-only configuration cannot exist (`sources.ts`
  `schema`: `youtube` is `.min(1)`), and the wrapper's `need_secrets` always provides the key on the server.

## Detailed Findings

### 1. Feed shapes (measured, Mac, 2026-11-12)

| Feed | Format | Entries | In 7 d / 10 d / 30 d | Text field | Text length (stripped) | Id |
|---|---|---|---|---|---|---|
| `https://simonwillison.net/atom/everything/` | Atom | 30 (2026-11-01 … 11-11) | 18 / 28 / 30 | `<summary type="html">` (no `<content>`) | 128 – 9 930 chars; 5 of 30 under 500 | `<id>` = post URL |
| `https://www.latent.space/feed` | RSS 2.0 (Substack) | 20 (10-29 … 11-11) | 12 / 16 / 20 | `content:encoded` | 2 432 – 142 449 chars; `description` 48–255 | `guid` `urn:latent-space:post:…`; podcast twins use `…:pod_ep_…` |
| `https://newsletter.pragmaticengineer.com/feed` | RSS 2.0 (Substack) | 20 (09-24 … 11-10) | 3 / 4 / 13 | `content:encoded` | 367 – 38 347 chars; 11 of 20 end in „Read more” (paid) | `guid` = post URL |

Observations that bind the parser design:

- One feed is Atom with the body in `summary`, two are RSS with the body in `content:encoded`; the mapper needs both
  shapes: Atom `entry` → `id`, `title`, `link[rel=alternate]` (or first `link`), `published` ‖ `updated`,
  `content` ‖ `summary`; RSS `item` → `guid` ‖ `link`, `title`, `link`, `pubDate`, `content:encoded` ‖ `description`.
- Latent Space publishes the same episode twice (a `post_…` and a `pod_ep_…` guid, e.g. „How Stanford Teaches
  AI-Native Engineering” 142 449 chars and a 2 432-char podcast item on 2026-11-08). Dedup by guid keeps both; a
  title-based dedup is a plan choice (not recommended for S-09: different texts, cheap to list both).
- Paid Pragmatic Engineer posts (`Read more` tail) are truncated in the feed **and** on the page (sampled: „The Pulse:
  Anthropic kills the coding interview”, „AI SRE”; both pages contain `paywall-title">This post is for paid
  subscribers`). Page fetch cannot complete them; they must be summarised from the excerpt and marked incomplete.
- Simon's page text equals his feed text (sampled two posts), so the page fetch is not needed for that feed either.

### 2. Post text: feed first, page when incomplete (FR-008)

- PRD FR-008 Socrates resolution (`prd.md` FR-008): „używana jest treść z kanału bloga, a gdy jest niepełna, pełny
  wpis pobierany ze strony”. The PRD does not define „niepełna”.
- Recommended „incomplete” test (plan decides the numbers): the feed entry has no body field (only `description` /
  short `summary`), **or** its stripped text is under a threshold (e.g. 500 chars), **or** it ends with a truncation
  marker („Read more”, „…”, „[…]”). Measured effect on the configured feeds: Simon's short link/quote posts (< 500
  chars) and the 11 paid Pragmatic posts would trigger a page GET; neither gets more text from the page.
- Recommended page extraction: `linkedom` parses the HTML, `@mozilla/readability` extracts the article, text keeps
  paragraphs. Keep the longer of feed text / page text; set `origin = 'page'` only when the page text is longer.
  A page failure (HTTP error, timeout, Readability `null`) keeps the feed text with `complete = 0` and a `detail` —
  no retry counter in `fetch` (keeps rule R out of `fetch`; matches `change.md` row 8 „summarised from what exists or
  listed, never silently dropped”).
- Where it runs: inside `fetch`, right after the feed is parsed (posts are few; the `fetch` step timeout is 900 s in
  `mode_daily` of `deploy/systemd/ai-digest-run.sh`). This keeps `transcripts` video-only and adds no daily step
  (decision A3). Bound each GET with a timeout and a byte cap like `checkFeed` in `src/core/blogs/feed-check.ts`
  (`TIMEOUT_MS`, `MAX_BYTES`, `readHead`).
- Post text for the model: plain text with paragraph breaks; `trimTranscript` (`src/core/summarise/input.ts`, limits
  60 000 / 45 000 / 15 000) already bounds long input (Latent's 142 k post would be trimmed).

### 3. Libraries and the image

- `package.json` `dependencies` today: Agent SDK, `better-sqlite3`, `markdown-it`, `next`, `nodemailer`, React, `tsx`,
  `yaml`, `youtube-transcript`, `zod`. No XML/feed/HTML-text library. `node_modules/.pnpm` holds `entities@8.1.0`
  (transitive, not declared — do not import it directly).
- npm registry (2026-11-12): `fast-xml-parser` 5.12.0 (2026-11-03, types bundled, 6 deps), `htmlparser2` 12.0.0
  (2026-03-20, types, 4 deps), `@mozilla/readability` 0.6.0 (2025-03-03, types, 0 deps), `linkedom` 0.18.15
  (2026-11-01, types, 5 deps), `feedsmith` 3.0.1 (typed feed parser, 2 deps, less popular), `rss-parser` 3.13.0
  (last release 2023, xml2js-based), `html-to-text` 10.0.1 (no bundled types).
- Recommendation: `fast-xml-parser` + own mapper (~one module, tested against recorded fixtures of the three feeds,
  third-party text scrubbed like `src/core/youtube/recordings/`), `htmlparser2` for feed HTML → text, `linkedom` +
  `@mozilla/readability` for the page path. Rejected: `rss-parser` (stale), `jsdom` (heavy for the image),
  `html-to-text` (no types). `feedsmith` is an acceptable alternative to the own mapper if the plan prefers less code.
  Note: `fast-xml-parser` 5.12.0 is < 2 weeks old today; the plan pins an older 5.x patch or waits (repo pins exact
  versions for runtime deps such as `better-sqlite3`, `nodemailer`).
- Image: `Dockerfile` runs `pnpm install --prod --frozen-lockfile` and copies `node_modules` and `src/core`, so new
  `dependencies` reach the image without a Dockerfile change; `scripts/image-smoke.sh` / the `image` CI job exercise it.

### 4. First-fetch backlog bound

- Today `collect` (`src/core/collect.ts` `collectChannel`) stores entries older than `filters.max_age_days` as
  `too_old` (via `isTooOld` in `src/core/filter.ts`) and accepts the rest. `max_age_days` is 10 in `sources.yaml`.
- Measured at 10 days: 28 (Simon) + 16 (Latent) + 4 (Pragmatic) = 48 posts on the first run → 48 model calls on the
  first daily `summarise`, on top of videos, inside the 3600 s step timeout.
- „Since the previous digest” (FR-009, `prd.md`; `digests.ts` „Membership is the claim, never a timestamp”) argues
  that a newly added feed should not import posts that predate the last digest. Recommendation:
  1. First fetch of a feed (no `items` row with that `source_id`): accept entries published after the latest
     `digests.built_at` (no digest yet → 7 days), store the rest as `too_old` so they are known and never re-accepted.
     Measured at 7 days: 18 + 12 + 3 = 33.
  2. Later fetches: `max_age_days` as for videos (safety net).
  3. `summarise` takes posts after videos and at most N posts per batch (e.g. 15); the rest wait for the next daily
     run (they are ready for Friday after ~2–3 days). The header/summary line reports posts left (`posts_waiting=`).
  4. Optional (plan decides, FR-001 „minimalna długość”): posts whose text is under a floor (e.g. 300 chars — Simon's
     release notes / quotes) are listed in „📝 Blogi” as a link line without a model call. Measured: 3 of Simon’s 30 entries are under 300 chars, 5 under 500.

### 5. Blog summary shape — PRD Open Question 5

- PRD `## Open Questions` 5: „Czy blogi dostają werdykt jak filmy? §5 pokazuje je w osobnej sekcji, bez grupowania
  według werdyktu. — Owner: autor. By: planowanie etapu blogów.” Still open; `change.md` A2 decided provisionally.
- `ai-digest-2-PLAN.md` § 5 shows `## 📝 Blogi` between `## ⏭ Pomiń` and `## ⚠️ Bez transkryptu`, body „…” (shape
  unspecified). FR-009 says the digest is grouped by verdict; the PRD list of groups includes blogs as their own group.
- Schema facts: `summaries.verdict TEXT NOT NULL CHECK (verdict IN ('watch','skim','skip'))`
  (`0003_summaries.sql`); `summarySchema` (`src/core/summarise/schema.ts`) has `highlights[].t` timestamps
  (`.max(5)`, so `[]` is valid); `validate` in `src/core/db/digests.ts` parses every stored row with that schema.
- Recommendation: posts keep a verdict (same schema, a separate prompt `src/core/prompts/summarise-post.md` that says
  „`highlights`: zawsze pusta lista”, verdict wording for reading instead of watching). Render inside „📝 Blogi”:
  watch/skim as full entries (`### [Tytuł](url) — <blog> · <data>`, TL;DR, Nowe, Dla kogo; no Fragmenty), skip as one
  line with `verdict_reason`; posts with `complete = 0` get a short Polish marker (e.g. „ (fragment)”). Reasons: no
  `summaries` rebuild, `validate` unchanged, Simon's flood of short items needs a skip lane, the section stays
  separate as § 5 draws it. Rejected: no verdict (needs a nullable `verdict` → table rebuild of a populated table +
  proof test, and a second schema in `validate`). **Needs a `[human]` row: owner confirms OQ 5.**
- The header line must keep `compose.ts` `SUMMARY_LINE` (`/^\d+ nowych · (\d+) warto obejrzeć · /m`) matching: posts
  must not be counted into „warto obejrzeć” (the e-mail subject); append posts after „pomiń” (e.g. „· 7 wpisów”).

### 6. Migration 0007 shape

- Pattern: `src/core/db/open.ts` `migrate` (one transaction per file, `user_version`, numbering without gaps);
  proof tests in `src/core/db/db.test.ts` `describe("migrations")` — „fresh open reaches user_version 6” and one
  „applies 000N to a populated v(N-1) database, keeps every row …” per migration (0002 … 0006).
- `transcripts` cannot hold posts without a rebuild: `CHECK`s on `status`, `mechanism IN ('primary','fallback')`,
  `track_kind` (`0002_transcripts.sql`); every store query filters `i.kind = 'video'` (`src/core/db/transcripts.ts`,
  `summaries.ts` `exhausted`/`waiting`/`noTranscript`/`findInput`, `digests.ts` `candidates`).
- Needs no change: `items.kind` admits `'post'` (`0001_items.sql`); `digest_items.section` admits `'post'`
  (`0004_digests.sql`); `Section` in `digests.ts` has `"post"`; `summaries` and `summary_failures` are kind-agnostic
  (FK to `items`).
- Recommended `0007_post_texts.sql`:
  `post_texts(item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE, origin TEXT NOT NULL CHECK (origin IN
  ('feed','page')), complete INTEGER NOT NULL CHECK (complete IN (0,1)), text TEXT NOT NULL, chars INTEGER NOT NULL,
  fetched_at TEXT NOT NULL, detail TEXT)`. No existing table altered → the proof test is the „populated v6, keeps
  every row, `post_texts` empty, `user_version 7`” form; the „fresh open reaches user_version 6” test becomes 7.
  `fetched_at` doubles as `waitingSince` for `STUCK_AFTER_MS`.
- Item ids: `items.id` is one primary key shared with 11-char YouTube ids (`VIDEO_ID` in
  `src/core/transcripts/types.ts`). Recommend `post-<16 hex of sha256(guid ‖ link)>` (21 chars, can never match
  `VIDEO_ID`); `source_id` = the feed URL as configured (or `normalizeBlogUrl`), digest label = feed `<title>` or
  hostname (plan decides; no cache file needed for the hostname).
- Not touched: `digests` → audit-fixes-batch follow-up #3 (SE-5) does not fire.

### 7. Failures, rule R, `ATTEMPT_LIMIT`, wrapper classifier

- Wrapper `deploy/systemd/ai-digest-run.sh` `daily_alerts`: exit ≥ 2 → alert; exit 1 → `fetch` alerts only on
  `(^|[^0-9])0/[0-9]+ channels ok`; `transcripts|summarise` alert on `^stopped: ` and `(record|count)=failed`.
- `fetch`: `runFetch` (`src/core/run-fetch.ts`) prints the channel line last; `run-fetch.test.ts` asserts it with
  `out.at(-1)`. Recommend: blog results on their own line printed **before** the channel line, wording that cannot
  match the regex, e.g. `blogs: 2/3 feeds ok, 1 failed; 5 new (4 accepted) incomplete=1`. A failed feed makes exit 1
  (like a channel); owner decision #16 → no mail. An all-feeds-failed run does **not** alert under the current wrapper;
  making it alert needs a `daily_alerts` grep → `deploy/` change → `[human]` reinstall row. Recommendation for S-09:
  no `deploy/` change; record a follow-up (Trigger: first server week with `blogs: 0/N feeds ok`, or the next
  `deploy/systemd/` change).
- AS-6 (`checkFeed` in `src/core/blogs/feed-check.ts` returns `refused` on any non-2xx): add one shared
  `classifyFeedStatus(status)` — 404/410 or not-a-feed = refused, 403/408/429/5xx = transient (add-source: exit 1 „try
  again”, collector: failed feed this run). `run-add-source.ts` then only maps the new outcome; if that edit touches
  `run-add-source.ts`, observability-fixes #7 (AS-4, AS-10) fires and the plan includes or re-defers it.
- `summarise`: posts join the same batch (`runSummarise` loop), sharing `FAILURE_STREAK_LIMIT`, auth/limit stops,
  `createPendingFailures` (rule R), `STUCK_AFTER_MS` (`counted=age`) and `summary_failures` with `ATTEMPT_LIMIT` 3
  (`src/core/db/attempts.ts`). Store queries need a post twin of `waiting`/`exhausted`/`findInput` joining
  `post_texts` instead of `transcripts`. Lines for posts: `post=<id> …` (the wrapper greps do not read `video=`).
  An exhausted post is claimed by `build-digest` and listed in „📝 Blogi” with „ — nie udało się streścić” (mirrors
  the video path in `eligible` and `render.ts`).
- `build-digest`: `eligible` (`digests.ts`) gets a post branch: valid summary → `section='post'`; summary failures at
  `ATTEMPT_LIMIT` → `section='post'` with `summaryFailed`; else held (`held.no_summary`). This edits `eligible`, which
  fires audit-fixes-batch #1 (DG-1, `held:` age) and #2 (DG-2); the plan includes or re-defers both.
- `transcripts` stays video-only; nothing in its output changes.

### 8. `YOUTUBE_API_KEY` missing

- `runFetch` returns 2 before opening the database when the key is empty („a keyless run has no side effects”), and
  `run-fetch.test.ts` asserts that. `sources.ts` `schema` requires `youtube` `.min(1)`, so a blogs-only config cannot
  be loaded. On the server `need_secrets` in the wrapper supplies the key to `fetch`. Recommendation: keep the order
  (key check, then YouTube, then blogs); no change.

### 9. Reachability

- Mac, 2026-11-12: all three feeds 200 (`curl -L`), and four post pages 200. **Server: not tested.** The `fetch`
  container gets no proxy (`step fetch yes no 900 fetch` in `mode_daily`; only `transcripts` gets `--env-file` with the
  proxy). Substack can answer datacenter addresses with 403; that is a failed feed (exit 1, no mail). `[human]` row:
  read the first server daily run's `blogs:` line (`ssh ad-ops runs`).

## Proposed coarse phases for `/10x-plan` (CLI only; no UI, no routes; E2E off)

| # | Phase | Driver | Testable through |
|---|---|---|---|
| 1 | Feed parse + post items in `fetch`: `fast-xml-parser` mapper (Atom/RSS) with recorded fixtures, `classifyFeedStatus` (AS-6), first-fetch bound, `items` rows `kind='post'`, `blogs:` line before the channel line | tdd | `collect`/`run-fetch` tests with fake fetch; fixtures of the 3 feeds |
| 2 | Migration 0007 `post_texts` + post text store; feed HTML → text (`htmlparser2`), incomplete test, page fallback (`linkedom` + Readability), stored in `fetch` | tdd | `db.test.ts` proof test; text/extract unit tests on fixtures (incl. a paywall page) |
| 3 | Post summaries: post prompt, `summaries.ts` post queries, `runSummarise` joins posts (videos first, per-run post cap, rule R, `post=` lines) | tdd | `run-summarise.test.ts` with fake summariser |
| 4 | Digest: `eligible` post branch (+ DG-1/DG-2 decision), `renderDigest` „📝 Blogi” section, header count keeps `SUMMARY_LINE` | tdd | `digests.test.ts`, `render.test.ts`, `run-build-digest.test.ts`, `compose` test |
| 5 | Docs and ops text: `AGENTS.md` `fetch`/`summarise`/`build-digest` lines, `sources.yaml` comment, `deploy/README.md` note on blog lines; follow-ups file; `[human]` rows (OQ 5, first server run) | impl | lint/typecheck/Vitest/build; `scripts/ci-local.sh` `image` job |

## Code References

- `src/core/run-fetch.ts` `runFetch` — key check, channel summary line (last line), exit codes.
- `src/core/collect.ts` `collect`, `collectChannel` — YouTube-only loop, `too_old` handling, transaction per source.
- `src/core/blogs/feed-check.ts` `checkFeed`, `readHead`, `rootElement` — add-time feed check (AS-6 site).
- `src/core/config/sources.ts` `schema`, `normalizeBlogUrl` — `blogs[].url`, `youtube.min(1)`.
- `src/core/db/items.ts` `NewItem`, `createItemStore` — `kind: "video" | "post"` already typed.
- `src/core/db/summaries.ts` `createSummaryStore` (`waiting`, `exhausted`, `noTranscript`, `findInput`) — video-only.
- `src/core/run-summarise.ts` `runSummarise`, `FAILURE_STREAK_LIMIT`, `summariseOne` — batch, rule R, stop lines.
- `src/core/pending-failures.ts` `createPendingFailures`; `src/core/db/attempts.ts` `ATTEMPT_LIMIT`, `STUCK_AFTER_MS`.
- `src/core/summarise/schema.ts` `summarySchema`; `src/core/summarise/input.ts` `buildUserMessage`, `trimTranscript`.
- `src/core/summarise/agent.ts` `createAgentSummariser` — prompt injected; a second instance serves posts.
- `src/core/db/digests.ts` `eligible`, `Section`, `validate`; `src/core/digest/render.ts` `renderDigest`.
- `src/core/mail/compose.ts` `SUMMARY_LINE` — header line contract.
- `src/core/db/open.ts` `migrate`; `src/core/db/db.test.ts` `describe("migrations")`.
- `deploy/systemd/ai-digest-run.sh` `daily_alerts`, `mode_daily`, `step`.
- `Dockerfile` — `pnpm install --prod --frozen-lockfile`.

## Architecture Insights

- Every stage is a store + a `run-*.ts` runner with injected deps (`fetch`, `now`, `openDatabase`, `out`/`err`); the
  blog path should mirror that (fake fetch in tests, recorded fixtures like `src/core/youtube/recordings/`).
- Output lines are an interface (wrapper greps, `compose.ts` regex, tests asserting `out.at(-1)`): new lines are added,
  existing ones keep their bytes.
- Failure accounting is shared (`summary_failures`, rule R) and kind-agnostic at the table level; only queries are
  video-scoped.

## Historical Context (from prior changes)

- `context/changes/blog-post-summaries/change.md` — rows 1–12 checked on `c104115`; this research confirms rows 4, 5,
  10, 11 (supported); row 6/8 refined: the page fetch does not help any configured feed (measured); row 9 refined:
  48 posts at 10 days, 33 at 7 days (measured). A6 (new table) supported.
- `context/archive/2026-11-11-observability-fixes/follow-ups/review-fixes.md` #9 (AS-6, AS-7) — in scope.
- `context/archive/2026-11-11-audit-fixes-batch/follow-ups/review-fixes.md` #11 (classifier), #1 (DG-1), #2 (DG-2),
  #3 (SE-5, not fired) — see § 7.
- `context/archive/2026-11-07-add-source-command/follow-ups/review-fixes.md` feed autodiscovery — stays deferred (all
  three blogs have stable feed URLs, measured 200).

## Related Research

Not applicable (no earlier blog research in `context/archive/**/research.md`).

## Open Questions

- OQ 5 (owner): verdict for posts — recommended yes, inside „📝 Blogi”. `[human]` row.
- Server egress to Substack and simonwillison.net without the proxy — `[human]` observation row on the first daily run.
- Plan choices with recommended defaults: incomplete threshold (500 chars + „Read more” marker), short-post floor
  (300 chars, link-only), per-run post cap (15), digest label (feed `<title>` vs hostname), Latent `pod_ep_` twins
  (keep both).
- All-feeds-failed alert: deferred with a follow-up (needs a `deploy/` change and a reinstall).
