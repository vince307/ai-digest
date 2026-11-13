---
date: 2026-11-13T23:41:55+01:00
researcher: Claude (autonomous run 2026-11-13-obsfix3-s02, /10x-research step)
git_commit: 4959861dedf8292076d965ca1df4f4ce171d024e
branch: feat/item-browse-and-page
repository: ai-digest
topic: "S-03 item-browse-and-page: read model, item route, phone readability, DESIGN-GAPs, shared verdict helper, test strategy"
tags: [research, portal, items, sqlite, read-only, next16, design-kit, e2e]
status: complete
last_updated: 2026-11-13
last_updated_by: Claude (autonomous run 2026-11-13-obsfix3-s02)
---

# Research: S-03 `item-browse-and-page`

**Date**: 2026-11-13T23:41:55+01:00 · **Git Commit**: `4959861` · **Branch**: `feat/item-browse-and-page` · **Repository**: ai-digest

## Research Question

From `change.md` (§ Notes, claim table, "Text filter without a migration", DESIGN-GAPs 1–8, Autonomous decisions) and
the step prompt: (a) the list read model, filters, ordering, paging and the measured cost of the text filter, with and
without transcript text; (b) the item page, the `/items/[id]` route (id shapes, Next 16 param decoding, `notFound`), and
the session gate; (c) phone readability of long transcripts and list rows at 400 px; (d) the nearest kit answer for each
of the 8 DESIGN-GAPs, plus third-party thumbnails/embeds; (e) one shared verdict classification (S-02 follow-up #7);
(f) the test strategy. Plus a coarse phase shape for `/10x-plan`.

## Summary

- **No migration and no index are needed.** The measurements used a throw-away SQLite file built through the engine's
  own migrations. The "one year" file had 2 000 accepted items (1 700 videos, 300 posts), a summary for 1 915 of them,
  97 MB and 87 M characters of transcript and post text. Read through `readOnlyHandle` + `withReadPass` (warm page
  cache, Apple-silicon Mac, median of 7 runs):
  - a 50-row list page: 4.8 ms;
  - the escaped `LIKE` text filter over title + summary JSON: 5.0 ms for the page and 3.3 ms for the count;
  - the same filter extended to transcripts and post text: **71 ms**;
  - Polish case folding in JS over title + summary: 9.3 ms.
  At 5× that size (10 000 items, 482 MB, 436 M chars) the numbers become:
  - list page: 36 ms (one cold first run 382 ms);
  - title + summary `LIKE`: 32 ms;
  - JS folding over title + summary: 63 ms;
  - transcript `LIKE`: **398 ms median, 777 ms max**;
  - Polish-folding transcripts through a UDF: **1 270 ms**.
  The text filter therefore covers title + summary fields with Polish folding. **Transcript text stays out** of the
  filter. It is affordable today (71 ms for one year), but its cost grows linearly and reaches the 1 s budget within a
  few years. It becomes a follow-up with a measured trigger.
- **Item ids are route-safe.** The claim in `change.md` row 9 does not hold.
  - Post ids are `post-` plus 16 hex characters (`src/core/collect-blogs.ts` `postId`, unchanged in shape since the
    first commit `d9b4604`).
  - Video ids are YouTube ids.
  - No item id contains `/`, `:` or `?`.
  - Next 16 still hands App Router params to the page percent-encoded, so `/items/[id]` must `decodeURIComponent`
    defensively and validate the id against `^[A-Za-z0-9_-]{1,64}$` before any read.
- **Source labels need `data/channels.json`.** Video `items.source_id` is the YouTube channel id (`collect.ts`
  `collectChannel`: `sourceId: entry.channelId`). The handle comes only from the handle cache (`summarise/input.ts`
  `channelLabels`). That module cannot be bundled into the portal (comment in `summarise/blog-label.ts`), so the
  mapping needs a bundle-safe home.
- **One per-item state classifier fixes the "copy of a rule" risk.** `DigestStore.eligible` already holds the per-row
  rules. Extracting them as a pure function, and putting a verdict mapper in `src/core/status/`, removes the copy in
  `tests/e2e/support/engine-expected.ts` (follow-up #7) and gives the list the same "bez werdyktu" set.
- **No third-party thumbnail or embed.**
  - Caddy sends `Referrer-Policy no-referrer` (`deploy/caddy/sites/ai-digest-portal.caddy`). YouTube embeds need a
    referrer (inferred from YouTube's public embed rules, not tested here).
  - Thumbnails would leak the owner's IP to Google on every list view.
  - The kit sketch itself embeds nothing.
  - Use the kit's fallback icon plus the source link.

## Detailed Findings

### (a) Read model, filters, ordering, paging

**What exists.** The data is read only through `src/core/db/read-only.ts`. `readOnlyHandle` is cached per path, opens
`readonly` with `fileMustExist` and a 1 s busy timeout. `withReadPass` runs one synchronous transaction, checks
`user_version`, classifies busy/unavailable, and drops the handle on any non-busy error.

The schema is `ai-digest.db` v8 (migrations 0001–0008):
- `items` (`filter_status`, `kind`, `source_id`, `published_at`; index `items_source_status` only);
- `summaries` (`verdict` column plus `json`; index `summaries_verdict`);
- `transcripts` (`status`, `attempts`, `text`, `detail`);
- `post_texts` (`complete`, `text`, `detail`);
- `summary_failures` (`attempts`, `reason`);
- `digest_items` (`week`, `section`; index `digest_items_week`);
- `digests`.

Existing reads:
- `DigestStore.entries(week)` (`src/core/db/digests.ts`) is the closest row shape: id, title, url, publishedAt,
  durationSec, sourceId, section, verdict, validated summary, summaryFailed, textComplete. It is week-scoped and has
  no filters or paging.
- `ItemStore` (`src/core/db/items.ts`) has no list or get method.
- `PostTextStore` (`src/core/db/post-texts.ts`) has only `insert`.
- `TranscriptStore.get` and `SummaryStore.get` and `failure` exist.
- `SummaryStore.get` calls `JSON.parse` without schema validation. It throws on invalid JSON. The dashboard calls it
  only for items `eligible()` already validated (`readEngineStatus`).

**Recommended store shape** (new methods in `src/core/db/`, no SQL in `src/app/`; the plan picks the names):
- `ItemBrowseStore.list(filters)`: one statement over `items i` (`filter_status = 'accepted'`), LEFT JOIN
  `summaries`, `summary_failures`, `transcripts` (status and attempts only, **never `t.text`**), `post_texts`
  (`complete` only, never `p.text`) and `digest_items`. Structured filters go in SQL as bound parameters:
  - source: `i.source_id IN (…)`, after mapping handle to channel id;
  - verdict: `s.verdict = ?`, or "bez werdyktu", i.e. no valid summary (see (e));
  - week: `d.week = ?`, or `d.item_id IS NULL` for "not yet in a digest".
  It returns lightweight rows plus `s.json`. The text filter and tags run in JS over these rows (below). Then the rows
  are sorted and paged. The total count comes from the same filtered array, so the count and the page share one
  snapshot.
- `ItemBrowseStore.get(id)`: one row with the same joins plus `t.text`, `t.detail`, `p.text`, `p.detail` and the
  `f.reason`. `PostTextStore.get(id)` and `TranscriptStore.get(id)` could also be composed, but in one pass either
  works.
- `ItemBrowseStore.weeks()`: `SELECT week, count(*) FROM digest_items GROUP BY week ORDER BY week DESC` (0.1 ms
  measured), for the week options.
- `DigestStore`'s private `validate(json)` should be exported (or moved next to `summarySchema`) so list and detail use
  the same validation as `eligible`/`entries`.

**Text filter decision.** Measured with the throw-away script; numbers are in the Summary. Folding in JS over the
parsed summary fields (`tldr`, `whats_new`, `for_whom`, `verdict_reason`, highlight notes, `tags`) plus `title`, with
`toLocaleLowerCase("pl")`, is preferred over SQL `LIKE` on the raw JSON for two reasons:
1. SQLite `LIKE` folds ASCII case only, so „Łańcuch” does not match „łańcuch”.
2. A `LIKE` on raw JSON matches key names (`"verdict"`, `"tldr"` would match every row).
Cost: 9 ms per year, 63 ms at 5×. Wildcards need no escaping in JS (`includes`). Trim the query, cap it at about 200
characters, and treat an empty query as no filter.

**Transcripts out** (Autonomous decision 4 holds). 71 ms per year is affordable now, but the scan reads all 87 M
characters on every keystroke-submitted search. It reached 398–777 ms at 5×, and it cannot fold Polish case cheaply
(1.27 s at 5×). This goes in as a follow-up with the trigger "owner asks for full-text search, or items > 5 000" (then
FTS through an engine migration with a written tolerance answer).

**Tag filter: cheap.** `json_each(s.json,'$.tags')` counted in 3.2 ms; in JS it is free over the rows already parsed.
Tag options: the kit's TagChip rule is "For filtering, use a separate labeled button with `aria-pressed`; never put
`onClick` on this span" (`designs/DESIGN.md` § Density and components). A full tag `FilterSelect` could hold hundreds
of distinct tags. Recommendation:
- tag filter by URL param `tag=`;
- `FilterSelect` options = the 20 most frequent tags in the snapshot, plus the current one (DESIGN-GAP 1);
- or drop it, as Autonomous decision 7 allows; it is the plan's choice.

**Ordering.** Week groups descending: "Jeszcze nie w digeście" (unclaimed) first, then `digest_items.week` DESC. Inside
a group, `published_at DESC, id DESC`. The kit's week headings are textual (`DESIGN.md` § Items list: "Week headings
are textual, not cards"). There is no `published_at` index. Sorting 10 000 rows cost 36 ms, so none is needed.

**Paging (DESIGN-GAP 6).** Offset paging is fine because every request is one snapshot and the array is in memory:
- page size 50;
- URL `?strona=N`;
- server-rendered "Nowsze" / "Starsze" links plus "Strona N z M" text.
A page past the end clamps to the last page.

**Pass size.** One list pass reads at most `title` + `json` (about 2 KB) per accepted item: about 4 MB per year and
never transcript text. A reader in WAL does not block the engine's writer; a short pass only delays a checkpoint (the
read-only.ts header and S-02 research).

**Source mapping and filter values.**
- `sources.yaml` is loaded by `loadSources` (`src/core/config/sources.ts`).
- Videos map channel id to handle through `data/channels.json` (`channelCacheFileSchema` in
  `src/core/youtube/channel-cache.ts`, bundle-safe: only `fs`, `zod`, `fs-atomic`). Today the reader is
  `channelLabels`/`labelFor` in `src/core/summarise/input.ts`, which is **not** portal-safe because of the
  module-level `import.meta.url` prompt paths. Move `channelLabels`/`labelFor` beside `blogLabel` (same reason, same
  pattern as `src/core/summarise/blog-label.ts`) and re-export them from `input.ts`.
- Posts: `source_id` is the feed URL (`collect-blogs.ts`, `sourceId: url`). The label is `blogLabel(url)`.
- Filter options: the `sources.yaml` entries (key = handle or feed URL, as the dashboard uses them in
  `readEngineStatus` `sources`), plus "removed" sources still present on accepted items. Those are labelled by the
  fallback: the raw channel id when the cache has no entry (`labelFor`), the host for a feed.
- A handle with no cache entry has never been fetched, so it has no items; the filter returns the empty state.
- A missing or corrupt `channels.json` gives an empty map (`channelLabels`), never an error.

### (b) Item page and the route

- **Ids.** Video: YouTube id (11 characters `[A-Za-z0-9_-]`; `collect.ts` uses `v.id`). Post: `postId`
  (`src/core/collect-blogs.ts`): `post-` plus the first 16 hex of sha256; the comment says it "never matches a
  YouTube id". The first version in `d9b4604` had the same `post-<hex16>` shape (only the hashed material changed in
  `3d983bc`). So **no stored id contains `/`, `:` or `?`**; `change.md` claim row 9 is corrected.
- **Next 16 params** (sub-agent reading of `node_modules/next` 16.4.6):
  - `params` and `searchParams` are Promises (`01-app/03-api-reference/03-file-conventions/dynamic-routes.md`,
    `page.md`); typed with the generated `PageProps<'/items/[id]'>`.
  - The docs say nothing on decoding. In the source, `getRouteMatcher` (`dist/shared/lib/router/utils/route-matcher.js`)
    decodes each matched group, and `getParamValue` (`dist/shared/lib/router/utils/get-dynamic-param.js`, "The value
    that is passed to user code") **re-encodes with `encodeURIComponent`**. App Router pages therefore receive
    percent-encoded values; a bad escape is a 400 (`DecodeError`).
  - This was read from the code, not run. The plan pins it with a unit test on the page's id helper (`decode` then
    validate) and one E2E request.
- **Route recommendation.**
  - `src/app/items/[id]/page.tsx`.
  - Helper `itemIdFromParam(raw)`: `decodeURIComponent` in try/catch, then `^[A-Za-z0-9_-]{1,64}$`; anything else
    calls `notFound()`.
  - Links built with `encodeURIComponent(id)` (a no-op for today's ids; it keeps the round trip honest).
  - A catch-all is not needed.
- **404.** `notFound()` (`01-app/03-api-reference/04-functions/not-found.md`) "throws … and terminates rendering of the
  route segment". The 404 status is sent only "before streaming starts" (`03-file-conventions/not-found.md`). The page
  uses Suspense around the engine read (S-02 pattern, required by `cacheComponents: true` with `connection()`), so a
  `notFound()` inside the suspended part streams a 200 with the not-found UI.
  - Consequence for the plan: either resolve existence before the Suspense boundary (the read is synchronous and fast:
    0.1 ms for the detail with transcript), or accept a 200 not-found page and assert the visible text instead of the
    status in E2E.
  - Recommendation: a page-level guard. Validate the id and do the existence read outside the Suspense boundary, after
    `connection()` + `requireSession()`. Verify the status in the plan's first route phase.
  - Unknown ids and non-accepted ids (`pending`, `too_short`, `too_old`) both 404 (Autonomous decision 6).
  - A `src/app/items/[id]/not-found.tsx` holds the copy (DESIGN-GAP 7).
- **Session.** `src/proxy.ts` matcher `"/((?!_next/static/|_next/image/?|icon\\.svg$|reading-desk-mark\\.svg$|fonts/).*)"`
  plus `OPEN_PATHS` (`/login`, `/login/verify`, `/api/health`, `/api/health/ready`). `/items` and every `/items/<x>`
  (also encoded forms) are gated: no session gives a 307 to `/login?next=…`. No proxy change is needed, so the
  owner-login-link #7 follow-up stays out. Each page also calls `requireSession()` inside the engine-reading
  component, as `Dashboard` in `src/app/page.tsx` does.
- **Detail content** (all in v8):
  - the validated summary (`summarySchema` in `src/core/summarise/schema.ts`: `tldr`, `whats_new[]`, `for_whom`,
    `verdict`, `verdict_reason`, `highlights[{t,note}]`, `tags[]`);
  - `items.url`: for posts this is `safePostLink` output (http/https only, `collect-blogs.ts`), for videos a built
    `https://www.youtube.com/watch?v=` URL. Render it as `<a href rel="noopener noreferrer">`;
  - the transcript for `status = 'ok'`; otherwise status plus `detail`;
  - the post text with `complete`;
  - the summary failure `reason`.
  `detail`/`reason` are stored after `sanitizeDetail` (`src/core/transcripts/types.ts`, imported by `summaries.ts`).
  Render them as text, never HTML (React escapes).

### (c) Phone readability

- **Transcript size.** Synthetic videos use 20–80 k characters. Real lengths depend on the video (about 1 k chars per
  minute is typical speech; the engine trims model input at 60 k in `trimTranscript`, but stores the full text). One
  80 k transcript is about 80 KB of HTML and about the same again in the RSC payload under the App Router. That is
  acceptable on a phone; no client component is needed.
- **Rendering.** The kit's semantic disclosure is `<details>`/`<summary>` „Transkrypcja” / „Treść artykułu”, collapsed
  by default (`ItemsSketch` in `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx`; `DESIGN.md` § Item
  detail: "Use a semantic disclosure with keyboard support"). Style the body `whitespace-pre-wrap`, ≤ 68ch, 17px
  prose. No nested scroll container ("no nested scroll containers in v1"). It is fully server-rendered and works
  without JS.
- **Timestamp links.** The kit says "timestamp navigation must open it before scrolling", which needs client JS, and
  stored transcripts carry no timestamps. Recommendation: highlights link to the source video at that second
  (`watch?v=…&t=<s>s`). This is a DESIGN-GAP (5); no client component.
- **List rows at 400 px.** The kit's `ItemRow` grid is `grid-cols-[80px_minmax(0,1fr)]`, with
  `lg:grid-cols-[80px_minmax(0,1fr)_180px]` (`designs/src/components/reading-desk/item-row.tsx`). Below 640 px:
  verdict and source wrap below the title; search full width; filters wrap as labelled `FilterSelect`s; no horizontal
  list scroll (`DESIGN.md` § Items list). The kit row has 3 columns, not the spec's 5 (tags and date sit inline). Copy
  the kit component as it is (it is the executable source). The visual gate proves 1280 and 400 (profile § 9).

### (d) DESIGN-GAPs: the nearest kit answer and a recommendation

Kit facts are from the design sub-agent's reading of `designs/DESIGN.md`, `designs/docs/SCREENS.md` § Item list and
detail variants, `ItemsSketch`, `designs/src/app/(dev)/styleguide/styleguide.tsx` and the kit components. Copy marked
*(DESIGN-GAP)* is new and minimal.

1. **Filters and count.**
   - Kit: FilterSelect "Źródło" with „Wszystkie źródła” (screen-gallery Components); search label „Szukaj w archiwum”,
     placeholder „Hooki, agenci, TypeScript…” (styleguide). `DESIGN.md` § Items list mock: `[Szukaj…]`.
   - Recommendation:
     - verdict options „Wszystkie werdykty / Warto obejrzeć / Przejrzeć / Pomiń / Bez werdyktu” *(DESIGN-GAP)*;
     - week options „Wszystkie tygodnie / Jeszcze nie w digeście / Tydzień 45 · 2026 …” *(DESIGN-GAP: the year is
       added because labels repeat across years)*;
     - tag „Wszystkie tagi”;
     - count „N materiałów” with Polish plural forms (1 materiał, 2–4 materiały, 5+ materiałów) *(DESIGN-GAP)*.
     One GET `<form>` with a submit button „Filtruj” *(DESIGN-GAP: no client JS, so a select cannot auto-submit
     server-side)*.
2. **Waiting/held items.** The kit has only terminal variants (ready / no-transcript / summary-failed). They are
   accepted items, so list them (Autonomous decision 6) as a fourth row variant: no verdict, line „W kolejce —
   transkrypt lub podsumowanie w toku” *(DESIGN-GAP)*. They fall under „Bez werdyktu”. "Missing/error content must
   not become `skip`" (SCREENS.md).
3. **Partial post text.** Meta line „tylko fragment wpisu” (the digest's own phrase, `ai-digest-2-PLAN.md`/AGENTS.md
   `build-digest`), and the same note above the „Treść artykułu” disclosure *(DESIGN-GAP)*.
4. **Transcript states on the detail.** Kit: EmptyState „Bez transkryptu” / „Nie przypisujemy werdyktu na podstawie
   samego tytułu. …” and „Limit prób wyczerpany”. Recommendation:
   - the same EmptyState title for every non-`ok` terminal state, with one status sentence per state: `no_captions`
     „Film nie ma napisów.”, `unavailable` „Film jest niedostępny.”, `age_restricted` „Film ma ograniczenie wiekowe.”,
     `blocked`/`error` under the limit „Pobieranie zostanie ponowione.”, at the limit „Limit prób wyczerpany” (kit);
   - the stored `detail` in muted text *(DESIGN-GAP)*;
   - no retry button (a write; out of scope).
5. **`verdict_reason` and Pomiń content.** Render `verdict_reason` as one muted line under the VerdictBadge
   *(DESIGN-GAP)*. A „Pomiń” item still shows its full summary on the detail page; the digest trims „Przejrzeć” and
   „Pomiń” only in the mail. Highlights link to the video time (see (c)).
6. **Pagination.** See (a): „Nowsze” / „Starsze” plus „Strona N z M” *(DESIGN-GAP)*.
7. **Busy / unavailable / 404.**
   - Reuse `EngineState` (`src/app/dashboard/engine-state.tsx`; S-02 copy, still pending owner acceptance, row 5.10);
     move it to a shared place, e.g. `src/components/reading-desk/` or `src/app/engine-state.tsx`.
   - 404: EmptyState „Nie ma takiego materiału” / „Mógł zostać usunięty albo adres jest niepełny.” plus a link „Wróć
     do materiałów” *(DESIGN-GAP)*.
   - Kit empty-filter copy exists: „Brak materiałów dla tych filtrów” / „Wybierz inny tydzień lub usuń filtr źródła.”
     plus „Wyczyść filtry” (styleguide).
   - "Not-yet-configured" vs "no match" (`DESIGN.md` § Empty state): with zero accepted items, use „Brak materiałów”
     / „Pierwsze materiały pojawią się po najbliższym pobieraniu.” *(DESIGN-GAP)*.
8. **Thumbnail/player.** Kit: `.quiet-thumbnail` CSS (already in `src/app/globals.css`), an optional `thumbnail` on
   `ItemSpecimen`, and the sketch's „Bez osadzania zewnętrznego filmu w próbce”. **Recommendation: no remote
   thumbnail, no embed** (the kit fallback `Video`/`FileText` icons; detail shows the „Otwórz na YouTube” *(DESIGN-GAP;
   kit has „Otwórz oryginalny artykuł” for blogs)* link). Reasons:
   - `Referrer-Policy no-referrer` (Caddy) breaks YouTube embeds;
   - no CSP exists to scope a frame;
   - every list view would send the owner's IP to `i.ytimg.com`;
   - E2E must not touch the network;
   - `next.config.ts` `images.unoptimized` means a plain `<img>` (no `remotePatterns` needed), so the cost of adding
     it later is small.
   Follow-up trigger: "owner asks for previews".

### (e) Shared verdict classification (follow-up #7)

- **Current copies.** `readEngineStatus` (`src/core/status/dashboard.ts`) loops `eligible.ready`: `no_transcript`, or
  no summary, counts as `withoutVerdict`; otherwise `counts[verdict]++`; plus `heldTotal`.
  `tests/e2e/support/engine-expected.ts` repeats the loop.
- **Per-row rules.** They live only inside `DigestStore.eligible` (`src/core/db/digests.ts`): `pending`, a valid or
  invalid summary, `unavailable`/`age_restricted`, `no_captions` young vs old (`NO_CAPTIONS_WINDOW_MS`), `ok` with
  summary attempts ≥ `ATTEMPT_LIMIT`, `blocked`/`error` with attempts ≥ `ATTEMPT_LIMIT`, `no_row`; posts: no text,
  exhausted, `no_summary`.
- **Recommendation:**
  1. Extract the two branch chains of `eligible` into exported pure functions (e.g. `classifyVideo(row, cutoff)` /
     `classifyPost(row)` returning `{kind:"ready", section} | {kind:"invalid", reason} | {kind:"held", reason}`), with
     `eligible` calling them unchanged in behaviour (existing `digests.test.ts` is the safety net).
  2. Add `src/core/status/verdict.ts` with `itemVerdict(state, summary)` → `Verdict | "none"` and
     `digestCounts(eligible, verdictOf)`.
  3. `readEngineStatus`, the list store (for claimed items the section comes from `digest_items`; for unclaimed ones
     from the classifier) and `engine-expected.ts` all call these.
  The list's "Bez werdyktu" filter is exactly `itemVerdict === "none"`: no-transcript, summary-failed, held/waiting
  and invalid summary. A summary whose `verdict` column disagrees with its JSON cannot happen through
  `SummaryStore.save` (it writes `verdict` from `summary.verdict`), but filtering on the validated JSON keeps the
  column irrelevant.

### (f) Test strategy

- **Unit (Vitest, temp files).** Follow `src/core/db/*.test.ts` and `src/core/status/dashboard.test.ts`:
  - store `list` with each filter alone and combined;
  - Polish folding („Łańcuch”/„łańcuch”);
  - a query of `%`/`_` that does not act as a wildcard;
  - week „Jeszcze nie w digeście”;
  - removed source;
  - paging bounds and clamping;
  - count equals the sum over pages: no item dropped or duplicated;
  - `get` for each state (ok, no_captions, blocked under/at limit, summary failure, partial post, invalid summary);
  - a non-accepted id gives undefined;
  - classifier parity: `eligible` before and after the extraction on one seeded DB;
  - `digestCounts` vs the old loop;
  - id helper round trip (`encodeURIComponent` → `itemIdFromParam`), rejecting `../`, `%2F`, empty, over 64 chars;
  - search-param parsing (unknown values ignored, never thrown);
  - busy/unavailable through injected `open`, as `read-only.test.ts` does;
  - **a timing test**: build 2 000 items like this research's script and assert that a text-filtered list read stays
    under a generous bound (e.g. < 250 ms) so CI noise does not flake.
  The full Vitest suite runs with the sandbox disabled (profile § 8).
- **E2E (Playwright; extend `tests/e2e/support/engine-seed.ts`, never `data/`).**
  - Add: a `channels.json` mapping a `UC…` id to `SEED_SOURCES.steady`. Today the seed stores the handle itself as
    `source_id`, so the mapping is never exercised. Changing it moves no dashboard number, since
    `engine-expected.ts` recomputes them.
  - Add: one claimed week (`DigestStore.saveDigest` + `claim`), one blog post with partial text (`PostTextStore`
    `insert`), one exhausted summary failure, one `no_captions` old item, and one item whose source is no longer in
    `sources.yaml`.
  - Specs (risk names descriptive, as in S-02, because test-plan.md has no portal ids):
    - `items-match-engine`: the list rows and count equal an `engine-expected`-style tsx helper;
    - `items-filters`: each filter narrows to the expected ids, and "Wyczyść filtry" restores them;
    - `item-page`: summary, verdict, the source link, the transcript disclosure and a no-transcript state;
    - `items.anon.spec.ts`: `/items` and `/items/<id>` redirect to `/login`, and no seeded title appears in the
      response;
    - 404 for an unknown id.
  - The E2E port is 3102, the sink 3103 (profile § 3).
- **Visual gate** (profile § 9; 1280 and 400):
  - list unfiltered with a week heading and all row variants;
  - list filtered to empty;
  - list „Bez werdyktu”;
  - detail of a ready video (summary, verdict_reason, disclosure open);
  - detail of a partial blog post;
  - detail of no-transcript;
  - detail of a summary failure;
  - 404;
  - engine unavailable (reachable through the product with an empty root, `readEngineStatus`'s `not_configured`
    analogue).
  All are reached through the seeded product, never by writing to the DB.

### Proposed phase shape for `/10x-plan` (coarse, vertical)

| # | Phase | Driver | Touches UI/routes | Full e2e in gate |
|---|---|---|---|---|
| 1 | Shared classification: extract `classifyVideo`/`classifyPost` from `DigestStore.eligible`, export `validate`, `src/core/status/verdict.ts` (`itemVerdict`, `digestCounts`), rewire `readEngineStatus` + `engine-expected.ts`; bundle-safe `channelLabels` | tdd | dashboard numbers (rendered) | yes (dashboard spec must stay green) |
| 2 | Item read model: `ItemBrowseStore` (`list`, `get`, `weeks`), `PostTextStore.get` if used, `src/core/status/items.ts` (`readItemList`, `readItem`: sources/labels, search-param parsing, JS text fold, paging, busy/unavailable), id helper, timing test | tdd | no | no |
| 3 | `/items` list page: copy `VerdictBadge`, `TagChip`, `ItemRow` (adapted: waiting variant, partial marker, no remote thumbnail), week groups, nav „Materiały”, shared `EngineState`, Suspense + `LoadingState` | impl | yes | yes |
| 4 | Filters, search, paging, empty states: `Input`, `FilterSelect` copied, GET form, count, pager, „Wyczyść filtry”, not-configured vs no-match | impl | yes | yes |
| 5 | `/items/[id]` detail: summary, verdict + reason, source link, highlights to video time, `<details>` transcript/post text, state messages, `notFound()` + `not-found.tsx`, status checked | impl | yes | yes |
| 6 | E2E: seed extension (`channels.json`, claimed week, partial post, failures, removed source) + `items-match-engine`, `items-filters`, `item-page`, `items.anon` specs | e2e | yes | yes |

Phases 3 and 4 split the list UI so that no phase adds more than about 3 new components. If the plan prefers the seed
extension earlier (so the visual checks during phases 3–5 have all variants), it can move into phase 3 as test data
only. The specs stay in phase 6.

## Code References

- `src/core/db/read-only.ts`: `readOnlyHandle`, `withReadPass`, `classifyDbError`, tolerance-policy header.
- `src/core/db/digests.ts`: `DigestStore.eligible` (per-row rules), `entries` (row shape), private `validate`,
  `heldTotal`.
- `src/core/db/summaries.ts`: `SummaryStore.get` (unvalidated `JSON.parse`), `failure`.
- `src/core/db/transcripts.ts`: `TranscriptRow`, `TranscriptStore.get`, `NO_CAPTIONS_WINDOW_MS`.
- `src/core/db/post-texts.ts`: `PostTextStore` (only `insert`).
- `src/core/db/items.ts`: `ItemStore` (no list/get).
- `src/core/db/migrations/0001…0008`: schema and indexes.
- `src/core/collect.ts`: `collectChannel` (`sourceId: entry.channelId`, video URL).
- `src/core/collect-blogs.ts`: `postId`, `sourceId: url`, `safePostLink`.
- `src/core/youtube/channel-cache.ts`: `channelCacheFileSchema`.
- `src/core/summarise/input.ts`: `channelLabels`, `labelFor` (not portal-bundle-safe).
- `src/core/summarise/blog-label.ts`: `blogLabel` (the bundle-safe precedent).
- `src/core/summarise/schema.ts`: `summarySchema`, `VERDICTS`.
- `src/core/status/dashboard.ts`: `readEngineStatus` (counts loop, sources list, logging).
- `src/core/status/engine-root.ts`: `engineRoot`.
- `src/app/page.tsx`: `Dashboard`, `LINKS`, `Home` (Suspense + `connection()` + `requireSession()`).
- `src/app/dashboard/engine-state.tsx`: `EngineState`.
- `src/components/reading-desk/top-nav.tsx`: `TopNav`. `primitives.tsx`: `EmptyState`, `LoadingState`, `SourceAvatar`.
- `src/proxy.ts`: `config.matcher`, `OPEN_PATHS`.
- `next.config.ts`: `images.unoptimized`, `cacheComponents: true`.
- `deploy/caddy/sites/ai-digest-portal.caddy`: header block (`Referrer-Policy no-referrer`, `X-Frame-Options DENY`).
- `tests/e2e/support/engine-seed.ts`: `seedEngineRoot`. `engine-expected.ts` (the copy of the counts loop).
  `seed-constants.ts`: `SEED_SOURCES`.
- `node_modules/next/dist/shared/lib/router/utils/get-dynamic-param.js`: `getParamValue` (re-encode).
  `route-matcher.js`: `getRouteMatcher` (decode).
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/not-found.md`, `03-file-conventions/not-found.md`,
  `04-functions/connection.md`, `03-file-conventions/dynamic-routes.md`, `page.md`.
- Kit (read-only, local-only): `designs/DESIGN.md` § Items list, § Item detail, § Density and components;
  `designs/docs/SCREENS.md` § Item list and detail variants; `screen-gallery.tsx` `ItemsSketch`; `styleguide.tsx`
  (empty-filter and search copy); `designs/src/components/reading-desk/item-row.tsx` `ItemRow`/`ItemSpecimen`;
  `ui/verdict-badge.tsx` `VerdictBadge`; `ui/tag-chip.tsx` `TagChip`; `ui/input.tsx` `Input`;
  `reading-desk/primitives.tsx` `FilterSelect` (the kit file is `"use client"` for its radix parts; `FilterSelect`
  itself is a native `<select>` and can be copied into the portal's server-only `primitives.tsx`).

## Measurements (throw-away, reproducible)

The script built the DB through `openDatabase` (the engine migrations) in a temp dir under the session scratchpad, read
it through `readOnlyHandle` + `withReadPass`, and removed the dir at the end. No file under `data/` was touched.
- Data: accepted items; every 20th video has `no_captions` and no summary; posts have `complete` 0 for every 4th;
  summaries about 2 KB JSON; 1 950 of 2 000 items are claimed into 49 weeks.
- Timings are the median and max of 7 runs, on a warm cache, on the maintainer's Mac. The VPS CPU is slower, and a cold
  cache adds I/O (the one cold first run at 5× was 382 ms for the unfiltered page), so treat the numbers as an order of
  magnitude.

| Query | 2 000 items (97 MB) | 10 000 items (482 MB) |
|---|---|---|
| list page 50, no filter | 4.8 ms | 36 ms (max 382 cold) |
| count, no filter | 1.1 ms | — |
| verdict + week filter | 0.5 ms | 1.8 ms |
| „bez werdyktu” (no summary) | 0.5 ms | 2.4 ms |
| unclaimed (no digest week) | 0.8 ms | 29.5 ms |
| LIKE title + summary JSON, page | 5.0 ms | 32 ms |
| LIKE title + summary JSON, count | 3.3 ms | 20 ms |
| LIKE + transcript + post text, count | 71 ms | 398 ms (max 777) |
| `instr` + transcript + post text | 88 ms | 479 ms |
| tag via `json_each` | 3.2 ms | — |
| JS Polish fold over title + summary (fetch + filter) | 9.3 ms | 63 ms |
| UDF Polish fold, title + summary | 8.6 ms | 52 ms |
| UDF Polish fold incl. transcripts | 234 ms | 1 270 ms |
| detail: one item with transcript | 0.1 ms | 0.1 ms |
| distinct digest weeks | 0.1 ms | — |

## Architecture Insights

- S-02's "never a second copy of a rule" principle (`readEngineStatus` header: "from the engine's own store calls")
  argues for extracting the classifier from `eligible` rather than re-deriving states in a new query.
- The read-only handle's version check makes any engine migration a portal outage until the image catches up (S-02
  Autonomous decision 2). That is the second reason, besides the measured cost, to keep S-03 index-free.
- Under `cacheComponents: true` every engine read sits behind `connection()` inside Suspense; this interacts with the
  404 status (see (b)).

## Historical Context (from prior changes)

- `context/archive/2026-11-13-run-and-source-status/plan.md`: six phases (tdd, tdd, tdd, impl, impl, e2e). The
  first phase carried "Full e2e in phase gate: yes" because it changed route-backing code (plan review F1). The same
  reasoning applies to phase 1 here: dashboard counts. Its follow-up #7 (`follow-ups/review-fixes.md`) is taken in.
- `change.md` claim row 9 (ids with `/`, `:`, `?`): **contradicted** by `postId`; the route still decodes and
  validates defensively.
- `change.md` Autonomous decisions 2 (no migration), 4 (transcripts out) and 5 (no third-party request): **supported**
  by the measurements and by the Caddy referrer policy. Decision 7 (tag filter if cheap): **supported** (cheap). The
  options UI is a DESIGN-GAP.

## Related Research

- `context/archive/2026-11-13-run-and-source-status/research.md`: the read-only layer and the dashboard pattern.

## Open Questions

- **404 status vs streaming.** Whether a page-level existence check outside Suspense satisfies `cacheComponents`
  without a build error (`loading.md`: uncached data outside Suspense in a layout errors at build). If it does not,
  accept a 200 not-found UI. The plan verifies this in phase 5.
- **Next re-encoding.** It was read from compiled source, not run. The phase 2/5 tests pin it.
- **VPS timing.** Absolute numbers on the server CPU and cold cache are unmeasured. The unit timing test uses a generous
  bound; production proof is the E2E "within 1 s" style assertion that S-02 used.
- **Owner acceptance.** All DESIGN-GAP copy above, and S-02's still-pending row 5.10.
