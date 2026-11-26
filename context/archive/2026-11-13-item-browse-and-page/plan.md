# Item browse and page (M-2 S-03) — Implementation Plan

## Overview

After login the owner opens „Materiały” (`/items`): every accepted video and blog post, grouped by digest week, with
filters for source, verdict, week and tag, a text search over the title and the summary, and a pager. Each row opens
`/items/[id]`: the summary with its verdict and reason, the link to the source, and the transcript or post text in a
disclosure (PRD `prd-v2.md` FR-003, US-01 item half, Success Criteria › Primary step 3). The slice is read-only. The
portal reads `ai-digest.db` v8 only through `src/core/db/read-only.ts` (`readOnlyHandle` + `withReadPass`), with no
migration, no index and no write. The per-item state rules move out of `DigestStore.eligible` into pure classifiers
that the digest builder, the dashboard counts, the list and the E2E expectation all share (S-02 follow-up #7). The
channel label helper moves to a bundle-safe module so the portal can map channel ids to handles.

## Current State Analysis

- Engine read layer from S-02 (`src/core/db/read-only.ts`): `readOnlyHandle` (one cached handle per path, `readonly`,
  `fileMustExist`, 1 s busy timeout), `withReadPass` (one synchronous transaction, `user_version` checked each pass,
  busy and unavailable classified by `classifyDbError`). `src/core/status/dashboard.ts` `readEngineStatus` is the
  pattern: `engineRoot(env)`, `loadSources`, one pass, `portalLog` once per state change, never throws.
- Per-item rules live only inside `DigestStore.eligible` (`src/core/db/digests.ts`): two branch chains over
  `CandidateRow` / `PostCandidateRow` (pending, valid or invalid summary, `unavailable`/`age_restricted`,
  `no_captions` young vs old via `NO_CAPTIONS_WINDOW_MS`, `ok` with summary attempts ≥ `ATTEMPT_LIMIT`,
  `blocked`/`error` with attempts ≥ `ATTEMPT_LIMIT`, `no_row`; posts: no text, exhausted, `no_summary`). The private
  `validate(json)` parses with `summarySchema`. `SummaryStore.get` parses JSON without schema validation.
- The verdict-counting loop exists twice: `readEngineStatus` and `tests/e2e/support/engine-expected.ts` (follow-up #7,
  `context/archive/2026-11-13-run-and-source-status/follow-ups/review-fixes.md`).
- No list or detail read exists: `ItemStore` has no list/get; `PostTextStore` has only `insert`;
  `TranscriptStore.get`, `SummaryStore.get`/`failure` exist; `DigestStore.entries(week)` is the closest row shape.
- Video `items.source_id` is the channel id (`collect.ts` `collectChannel`), post `source_id` the feed URL
  (`collect-blogs.ts`). Channel id → handle comes from `data/channels.json` through `channelLabels`/`labelFor` in
  `src/core/summarise/input.ts`, which cannot be bundled into the portal (module-level `new URL(…, import.meta.url)`);
  `src/core/summarise/blog-label.ts` is the bundle-safe precedent.
- Item ids are `post-<hex16>` or a YouTube id (`postId` in `collect-blogs.ts`); `change.md` claim row 9 is wrong.
  Next 16 hands App Router params to the page percent-encoded (`getParamValue`, read from source, not run).
- Portal UI: `src/app/page.tsx` (`Home` with `Suspense` + `Dashboard` calling `connection()`, `requireSession()`),
  `LINKS` only „Przegląd”; `src/app/dashboard/engine-state.tsx` `EngineState`; kit copies in
  `src/components/reading-desk/` (`TopNav`, `ReadingDeskMark`, `EmptyState`, `LoadingState`, `SourceAvatar`) and
  `src/components/ui/button.tsx`. `next.config.ts`: `cacheComponents: true`, `images.unoptimized`.
- `src/proxy.ts` gates every path except `/login`, `/login/verify`, `/api/health*`; `/items` and `/items/<x>` are
  gated already.
- E2E: projects `engine-seed` → `setup` → `chromium` / `anon`; `tests/e2e/support/engine-seed.ts`
  `seedEngineRoot(root, {variant})` stores the handle itself as `source_id` (so the channel-id mapping is never
  exercised), `seed-constants.ts` `SEED_SOURCES`. Specs: seed, portal-boundary, portal-readiness, run-and-source-status
  (+ anon). Baseline e2e 11 passed.
- `context/foundation/lessons.md` does not exist; no lesson applies. `test-plan.md` is phase-1 only (#1–#7, none for a
  portal view); `test-stack.md` § E2E is stale (S-02 follow-ups #1, #2).
- Kit (`designs/`, read-only): `designs/DESIGN.md` § Items list, § Item detail, § Density and components;
  `designs/docs/SCREENS.md` § Item list and detail variants; `ItemsSketch` in
  `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` (section `items`); `styleguide.tsx` (search and
  empty-filter copy); `designs/src/components/reading-desk/item-row.tsx` (`ItemRow`, `ItemSpecimen`),
  `primitives.tsx` (`FilterSelect`), `ui/verdict-badge.tsx`, `ui/tag-chip.tsx`, `ui/input.tsx`.
- Measured (research, throw-away DB through the engine migrations): 2 000 items — list page 4.8 ms, JS Polish fold
  over title + summary 9.3 ms, transcript `LIKE` 71 ms; 10 000 items — list page 36 ms (cold 382 ms), fold 63 ms,
  transcript `LIKE` 398–777 ms, Polish-folded transcripts 1 270 ms.

## Desired End State

- TopNav lists „Przegląd” and „Materiały” (kit `appNavigation` order) plus „Wyloguj”, on `/` and `/items*`.
- `GET /items` with a session renders the heading „Materiały”, the search field and four labelled native selects
  (Źródło, Werdykt, Tydzień, Tag) in one GET form with „Filtruj” and „Wyczyść filtry”, the result count („N materiałów”),
  textual week headings („Jeszcze nie w digeście”, then „Tydzień 45 · 2026” descending) and rows in the kit's `ItemRow`
  layout: ready (verdict badge, tags, source, length or „Artykuł”, date), no transcript, summary failed, waiting (and
  „tylko fragment wpisu” on partial posts). 50 rows a page, „Nowsze” / „Starsze” and „Strona N z M”. Every filter is
  in the URL (`q`, `source`, `verdict`, `week`, `tag`, `page`), server-rendered, working without client JS.
- Zero accepted items → „Brak materiałów” (not configured); filters with no match → the kit's „Brak materiałów dla tych
  filtrów” with „Wyczyść filtry”; busy → „Silnik właśnie pracuje”; unavailable → „Stan jest niedostępny”. Never a 500.
- `GET /items/<id>` renders the back link, serif title, source and kind, the verdict badge with `verdict_reason`,
  „W skrócie” (TL;DR), „Co nowego”, „Dla kogo”, highlights linking to the video at that second, tags, the source link
  („Otwórz na YouTube” / „Otwórz oryginalny artykuł”, `rel="noopener noreferrer"`), and a collapsed `<details>`
  „Transkrypcja” / „Treść artykułu” (with „tylko fragment wpisu” for a partial post); non-ready items show the state
  message instead of the summary. Unknown, malformed or non-accepted ids show „Nie ma takiego materiału” with a 404
  status, answered by the proxy existence check before rendering starts (or the recorded fallback, Phase 5).
- Every row, count and filter result equals what the engine's own stores and classifiers give on the same database;
  no item is dropped or duplicated across pages; the portal never writes `ai-digest.db` (byte-identical, `user_version`
  8 after any number of list and detail reads).
- Without a session `/items` and `/items/<id>` redirect to `/login` and reveal no item data.

### Key Discoveries:

- `notFound()` after streaming starts keeps a 200 (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/not-found.md`);
  with Cache Components "sending the shell starts the response with a 200, even when the shell has no visible UI"
  (`…/03-file-conventions/loading.md` § Status codes), and runtime APIs (`params`) outside `<Suspense>` raise the
  blocking-route error (`01-app/01-getting-started/08-caching.md`). A real 404 status is therefore uncertain under
  `cacheComponents: true`. Plan review: the same `loading.md` § Status codes says it outright — "A request-time check
  inside the page runs after the shell is sent, even when the shell is empty and the route sets `instant = false`, so
  the status remains `200`" — and names the way out: "For a `404`, you can check the slug in Proxy, then rewrite it to
  a not-found route or return a `404` response. Keep Proxy checks fast". A page-level check (old variant A) is
  therefore dropped; Phase 5 uses the proxy (variant C). `src/proxy.ts` already runs on Node and reads SQLite
  (`hasSession` → `portal.db`), so one indexed engine lookup there follows an existing pattern.
- `SQLite LIKE` folds ASCII case only and would match JSON key names; the text filter folds in JS with
  `toLocaleLowerCase("pl")` over parsed fields (research § (a)).
- A reader in WAL never blocks the engine's writer; one list pass reads about 2 KB per accepted item and never
  transcript text (research § (a) Pass size).
- `Referrer-Policy no-referrer` in `deploy/caddy/sites/ai-digest-portal.caddy` breaks YouTube embeds; thumbnails would
  send the owner's IP to Google (research § (d) 8).

## What We're NOT Doing

- No write action: no „Ponów podsumowanie”, no retry, no chat pane, no shares, no „Przejdź do rozmowy” (S-04, S-05).
- No transcript or post-text full-text search (follow-up, Trigger below); no FTS, no index, no engine migration, no
  portal-owned index.
- No remote thumbnail and no YouTube embed (follow-up, Trigger below); the kit's fallback icons and the source link.
- No „Digesty” archive (FR-004 parked), no nav entries for routes that do not exist.
- No listing of `pending`, `too_short`, `too_old` items (not materials); they 404 on the detail route.
- No change to Caddy, the image, `deploy/`, the runbook or the engine CLI output. `src/proxy.ts` changes only for the
  signed-in `/items/<id>` existence check (Phase 5, plan review F1); its gate rules are untouched.
- No edit of `context/foundation/test-plan.md` or `test-stack.md` (owned by `/10x-test-plan`, `/10x-e2e-setup`).
- No `"use client"` component: filters submit a plain GET form.

## Implementation Approach

Bottom-up, every phase green on its own. P1 extracts the shared classification (pure functions from
`DigestStore.eligible`, a verdict mapper and `digestCounts`) with a parity test written first on a populated database,
rewires the dashboard and the E2E expectation, and moves the channel label helper. P2 builds the list and detail read
model on top (store methods in `src/core/db/`, a status module in `src/core/status/` that parses the query, folds
text, pages and maps labels), with the read-only proof and a timing test. P3 renders the list rows with the kit's
components, the nav entry and the shared engine state, and extends the E2E seed so every row variant exists. P4 adds
the filter form, search, count, pager and the two empty states. P5 adds the detail page, the not-found handling and
the seam sweep. P6 adds the browser specs.

## Critical Implementation Details

- **Classifier parity.** `eligible` must call the extracted `classifyVideo`/`classifyPost` with unchanged behaviour,
  including the `young` comparison done in SQL `julianday` today: the classifier takes that boolean (or the same
  comparison reproduced exactly and pinned by the parity test across the 48 h boundary). The parity test is written
  and green on the unmodified code first.
- **Verdict source.** A row has a verdict only when its stored summary validates (`summarySchema`); the `verdict`
  column is never read for display or filtering. Classification does not depend on the claim: a claimed item's week
  comes from `digest_items`, its state from the same classifier as an unclaimed one.
- **One pass per request.** List: one `withReadPass` that reads the rows (never `t.text` or `p.text`), the week list
  and nothing else; filtering, folding, sorting, counting and paging run on that array, so count and page share one
  snapshot. Detail: one pass for one row plus its text.
- **404 placement.** The id is decoded and validated (`^[A-Za-z0-9_-]{1,64}$`) and its existence checked in
  `src/proxy.ts`, after the session check and before any rendering (Phase 5, variant C); only a signed-in request gets
  a 404 (anonymous requests keep the login redirect, so existence never leaks). Busy or unavailable never become 404:
  the proxy passes them to the page, which shows the engine state. Variant B (Phase 5) only if C cannot produce the
  404 with the not-found UI.
- **Bundle safety.** Nothing under `src/app/` or `src/core/status/` imports `src/core/summarise/input.ts`.

## Phase 1: Shared classification and bundle-safe channel labels

Driver: impl
Driver why: an extraction of behaviour that already exists inside `DigestStore.eligible` and `readEngineStatus` (the /10x-tdd gate stops when the phase's behaviour exists); the parity test is a characterisation test written and green on the unmodified code first, then kept green through the move (plan review F2).
Full e2e in phase gate: yes
Full e2e why: `readEngineStatus` backs the dashboard's rendered counts sentence, and `engine-expected.ts` is what the dashboard spec compares against; both are rewired here (S-02 plan-review F1 precedent).

### Overview

One rule per item state, used by the digest builder, the dashboard, the list and the E2E expectation; the channel
label reader moved where the portal can import it.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/db/digests.test.ts` (extend), `src/core/status/verdict.test.ts` (new),
`src/core/summarise/channel-label.test.ts` (new), `src/core/status/dashboard.test.ts` (extend)

**Intent**: Pin today's behaviour on a populated database before moving code, then the new helpers.

**Contract**: a parity case seeds one item per branch (video: pending filter status, valid summary, invalid summary,
`unavailable`, `age_restricted`, `no_captions` 47 h and 49 h old, `ok` under and at `ATTEMPT_LIMIT`, `blocked`/`error`
under and at the limit, no transcript row; post: valid summary, invalid summary, no text, exhausted, under the limit;
one already claimed item) and asserts the full `eligible(now)` result (ready ids and sections, invalid ids, every held
count, `oldestHeld`) — green on the unmodified code. New: `classifyVideo(row, now)` / `classifyPost(row)` return
`{ kind: "ready", section, cause } | { kind: "invalid", reason } | { kind: "held", reason: HeldReason }` per branch,
where `cause` is `"summary"` (valid summary), `"transcript"` (terminal transcript status: `unavailable`,
`age_restricted`, old `no_captions`, `blocked`/`error` at the limit) or `"summary_failed"` (no summary, failures at
the limit; video with an `ok` transcript or post with text) — `eligible` ignores `cause`, the list and detail read it
(plan review F3);
`validateSummary(json)` exported; `itemVerdict(state)` gives `watch|skim|skip` for a ready item with a valid summary
and `"none"` for no-transcript, summary-failed, held and invalid; `digestCounts(eligible, verdictOf)` equals the old
loop's numbers on the parity DB. `channelLabels` on a missing or corrupt file → empty map; `labelFor` falls back to
the id.

#### 2. Classifiers

**File**: `src/core/db/digests.ts`

**Intent**: Extract the two branch chains of `eligible` into exported pure functions and export the summary validator;
`eligible` calls them.

**Contract**: `export function classifyVideo(row: VideoStateRow): ItemClass`,
`export function classifyPost(row: PostStateRow): ItemClass`, `export function validateSummary(json: string)`;
`VideoStateRow`/`PostStateRow` are the existing candidate row shapes (exported) plus `ncYoung: 0 | 1`, computed in
the candidate SQL as `julianday(i.published_at) > julianday(@cutoff)` with `cutoff = now − NO_CAPTIONS_WINDOW_MS`
(today's comparison, moved from the per-row `youngNoCaptions` statement into the query; never re-implemented with
`Date.parse`, whose parsing of non-`Z` timestamps differs from `julianday`; plan review F4). P2's `item-browse.ts`
computes the same column the same way. `eligible`'s output is unchanged; CLI output of `build-digest`
byte-identical (existing tests unchanged).

#### 3. Verdict mapper and counts

**File**: `src/core/status/verdict.ts` (new), `src/core/status/dashboard.ts`, `tests/e2e/support/engine-expected.ts`

**Intent**: Remove the copied counting loop (follow-up #7) and give the list its „bez werdyktu” set.

**Contract**: `itemVerdict(state: ItemClass, summary: Summary | undefined): Verdict | "none"`;
`digestCounts(eligible, verdictOf): { watch, skim, skip, withoutVerdict, total }`; `readEngineStatus` and
`engine-expected.ts` call `digestCounts`; dashboard numbers unchanged. No SQL in `src/core/status/`.

#### 4. Channel labels

**File**: `src/core/summarise/channel-label.ts` (new), `src/core/summarise/input.ts`

**Intent**: Bundle-safe home for `channelLabels`/`labelFor` beside `blog-label.ts` (same header comment reason);
`input.ts` re-exports them so engine callers are untouched.

**Contract**: same signatures; the new module imports only `node:fs` and `../youtube/channel-cache`.

#### 5. Follow-up record

**File**: `context/archive/2026-11-13-run-and-source-status/follow-ups/review-fixes.md`

**Contract**: `Closed by item-browse-and-page` line on follow-up #7.

### Success Criteria:

#### Automated Verification:

- Parity first: the parity case is written and green on the unmodified code (committed nothing yet); the new classifier, verdict and channel-label cases fail before the code exists, other files pass
- Green: `node_modules/.bin/vitest run src/core` passes (sandbox disabled); `build-digest`, `summarise` and dashboard tests unchanged
- `git grep -n 'counts\[verdict\]' -- src tests` finds only `src/core/status/verdict.ts`; `git grep -n 'summarise/input' -- src/app src/core/status tests/e2e` finds nothing
- Deliberate breaks, each red then restored: `classifyVideo` treating a young `no_captions` as ready (parity case red); `itemVerdict` returning `skip` for an invalid summary (verdict case red); meta-check in handoff §3 (the parity case must fail through `eligible`, proving `eligible` really calls the extracted function)
- Local gate green including e2e (contract § Verification; baseline 73 files / 1686 tests + delta, e2e 11 passed unchanged)

#### Manual Verification:

- [reviewer] `eligible` contains no branch logic of its own any more; the classifiers have no Next import and no SQL; `channel-label.ts` has no `import.meta`

---

## Phase 2: Item read model — store reads, query parsing, text fold, paging, read-only proof

Driver: tdd
Driver why: store methods, query parsing, Polish folding, paging and the timing bound are deterministic over temporary SQLite files and can fail first.
Full e2e in phase gate: no

### Overview

Everything the two pages call, in `src/core/`, with no Next import: one list read and one detail read through the
read-only handle, the URL query contract, the id helper, labels and the no-write proof.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/db/item-browse.test.ts`, `src/core/status/items.test.ts`, `src/core/status/item-query.test.ts`
(new)

**Intent**: Pin the read model against the engine's own classifiers, the filters and the no-write rule.

**Contract**: on temp roots (never `data/`), a seeded DB with every state from P1 plus claimed weeks (two weeks of one
year, one of the previous year), a partial post (`complete` 0), a summary failure at the limit, a removed source
(item whose channel or feed is not in `sources.yaml`) and a `pending`/`too_short` item:
- `readItemList` without filters lists every accepted item once and nothing else; each row's state and verdict equal
  `classifyVideo`/`classifyPost` + `itemVerdict` on the same row (no literal copied from the seed);
- each filter alone and combined: source (a handle maps to the channel id through `channels.json`; a feed URL; a
  removed source still filterable by its id label), verdict `watch|skim|skip|none`, week `YYYY-Www` and `none`
  (unclaimed), tag;
- text `q`: „Łańcuch” matches „łańcuch” and the reverse; `%` and `_` match literally; JSON key names (`tldr`,
  `verdict`) match nothing; transcript-only words match nothing; query trimmed and capped at 200 characters; empty
  → no filter;
- order: unclaimed group first, then weeks descending, inside a group `published_at` desc then id desc;
- paging 50: the union of all pages equals the unfiltered list with no duplicate; a page past the end clamps to the
  last; count equals the filtered length;
- `parseItemQuery(searchParams)`: unknown keys and invalid values ignored (never throws), arrays take the first value;
- `itemIdFromParam(raw)`: round trip of `encodeURIComponent` for a YouTube id and a `post-<hex16>` id; `../x`,
  `%2F`, a bad escape, empty and 65 characters → `null`;
- `itemExists(env, id, now)` → `"yes" | "no" | "unknown"`: accepted id yes; unknown, non-accepted, malformed no;
  busy, unavailable and not-configured root `unknown` (never `no`); one pass, no text read (used by the proxy, P5);
- `readItem(env, id, now)`: ready video with transcript; `no_captions`, blocked under and at the limit; summary failure
  with reason; partial post with text; invalid summary; non-accepted id → `not_found`; unknown id → `not_found`;
- labels: channel id → handle from `channels.json`, missing file → the raw id, feed URL → `blogLabel`;
- busy and unavailable through injected `open` (as `read-only.test.ts`), not configured root → unavailable;
- read-only proof: sha256 and `user_version` 8 of `ai-digest.db` unchanged after 20 list and 20 detail reads; no `-wal`
  content written by the portal handle; a write through the handle refused `SQLITE_READONLY`;
- timing: a 2 000-item DB built like the research script; a text-filtered `readItemList` stays under 250 ms (median of
  5).

#### 2. Store reads

**File**: `src/core/db/item-browse.ts` (new), `src/core/db/post-texts.ts`

**Intent**: The only SQL for this slice, as engine stores (AGENTS.md Database access).

**Contract**: `createItemBrowseStore(db)` with `rows(): BrowseRow[]` (accepted items LEFT JOIN `summaries`,
`summary_failures`, `transcripts` status/attempts, `post_texts` presence/`complete`, `digest_items` week — never
`t.text`/`p.text`), `row(id): BrowseRow | undefined`, `weeks(): { week, count }[]`; `BrowseRow` carries the fields
`classifyVideo`/`classifyPost` need. `PostTextStore.get(id)` added. Detail text through `TranscriptStore.get` and
`PostTextStore.get`.

#### 3. Status module

**File**: `src/core/status/items.ts`, `src/core/status/item-query.ts` (new)

**Intent**: One call per page, shaped for rendering, built only from store calls, the classifiers and `loadSources`.

**Contract**: `readItemList(env, query, now, deps?) → { state: "ok", rows: ItemView[], total, page, pages, weeks,
sources, tags, empty: "none" | "no_items" | "no_match" } | { state: "busy" } | { state: "unavailable", reason }`;
`readItem(env, id, now, deps?) → { state: "ok", item: ItemDetail } | { state: "not_found" } | busy | unavailable`;
`itemExists(env, id, now) → "yes" | "no" | "unknown"` (validates with `itemIdFromParam`-equivalent rules, one pass,
store `row(id)` presence; failures `unknown`). `ItemView` = id, title, url, kind, source label, published date, duration, week, `state` (`ready` | `no_transcript` |
`summary_failed` | `waiting` | `invalid`), verdict or `none`, tags, partial flag. `parseItemQuery`, `itemIdFromParam`,
`PAGE_SIZE = 50`, `MAX_QUERY = 200`, `TAG_OPTIONS = 20` (most frequent in the snapshot plus the current one). Logging
like `readEngineStatus` (`portalLog` once per state change). Never throws.

### Success Criteria:

#### Automated Verification:

- Red first: the new cases fail before the code exists, other files pass
- Green: `node_modules/.bin/vitest run src/core/db src/core/status` passes (sandbox disabled)
- Portal never writes the engine DB: `ai-digest.db` byte-identical at `user_version` 8 after repeated list and detail reads; a write through the handle refused `SQLITE_READONLY`
- Timing case under 250 ms on the 2 000-item DB
- `git grep -nE "SELECT|prepare\(" -- src/core/status` finds nothing; no item SQL outside `src/core/db/`
- Deliberate breaks, each red then restored: the list query selecting `t.text` and the fold searching it (transcript-only word case red); paging with `page * PAGE_SIZE + 1` (union/no-duplicate case red); the filter reading `s.verdict` instead of the validated JSON (invalid-summary-as-verdict case red); `readOnlyHandle` swapped for `openDatabase` (write-refused case red); meta-check in handoff §3 (the paging break must lose exactly one row per page boundary, proving the union case counts rows, not pages)
- Local gate green without e2e (baseline after P1 + delta)

#### Manual Verification:

- [reviewer] One synchronous read pass per call, no `await` inside it; failures never cached; no Next import under `src/core/`; the text filter never touches transcript or post text

---

## Phase 3: `/items` list rows, nav entry, shared engine state, E2E seed extension

Driver: impl
Driver why: a server-rendered page over P2's reader with three copied kit components and seed wiring is proven by the build, the smoke and the browser suite.
Full e2e in phase gate: yes

### Overview

The list page renders unfiltered results in week groups with every row variant; the nav gains „Materiały”; the
engine-state component becomes shared; the E2E seed gains the data every later visual check and spec needs.

### Changes Required:

#### 1. Kit components

**File**: `src/components/ui/verdict-badge.tsx`, `src/components/ui/tag-chip.tsx`,
`src/components/reading-desk/item-row.tsx` (copied, header naming the `designs/src/components/…` source)

**Intent**: Reuse the kit (profile § 6). `ItemRow` keeps the kit grid (`80px minmax(0,1fr)`, `lg:` 180 px verdict
column), the fallback `Video`/`FileText` icon (no remote thumbnail, DESIGN-GAP 8), title as a link to
`/items/${encodeURIComponent(id)}`, two-line clamp, 76 px min height.

**Contract**: `ItemRow({ item: ItemView })` with variants ready / no transcript („Bez transkryptu — brak werdyktu”) /
summary failed („Nie udało się podsumować — brak werdyktu”, also for `invalid`) / waiting (DESIGN-GAP 2: „W kolejce —
transkrypt lub podsumowanie w toku”), partial post meta „tylko fragment wpisu” (DESIGN-GAP 3). `VerdictBadge` labels
„Warto obejrzeć / Przejrzeć / Pomiń”, never shortened. `TagChip` static span.

#### 2. Page and shared pieces

**File**: `src/app/items/page.tsx` (new), `src/components/reading-desk/engine-state.tsx` (moved from
`src/app/dashboard/engine-state.tsx`), `src/components/reading-desk/nav.ts` (new), `src/app/page.tsx`

**Intent**: The list route in the dashboard's shape; one nav definition for every page.

**Contract**: `Items` page: sync shell with `TopNav active="/items"`, `h1` „Materiały”, `<Suspense fallback={<LoadingState/>}>`;
inside: `await connection()`, `await requireSession()`, `await searchParams`, `readItemList(process.env,
parseItemQuery(sp), new Date())`; week headings textual („Jeszcze nie w digeście”, „Tydzień 45 · 2026”, DESIGN-GAP 1);
busy/unavailable through the shared `EngineState` (DESIGN-GAP 7). `NAV_LINKS` = „Przegląd” `/`, „Materiały” `/items`
(DESIGN-GAP 8 of S-02 extended); `Home` uses it; „Wyloguj” slot unchanged.

#### 3. E2E seed extension

**File**: `tests/e2e/support/engine-seed.ts`, `tests/e2e/support/seed-constants.ts`, `tests/e2e/seed.spec.ts` (nav
assertion „Materiały”, the P3 deliberate break's target; plan review F5)

**Intent**: Give the list, detail, specs and visual gate every variant through engine code, never `data/`.

**Contract**: `data/channels.json` mapping a `UC…e2e` channel id to `SEED_SOURCES.steady`, with video `source_id` set
to that id; one claimed week (`saveDigest` + `claim`) and one claimed week of the previous year; a blog post with
partial text (`PostTextStore.insert`, `complete: false`) and a summary; an exhausted summary failure; an old
`no_captions` video; an item whose channel is not in `sources.yaml`; summaries with a Polish word with diacritics in
the TL;DR and distinct tags. Constants exported for specs (ids, titles, the search word). Dashboard numbers stay
derived (`engine-expected.ts`), the run-and-source-status specs stay green.

### Success Criteria:

#### Automated Verification:

- `pnpm build` exits 0; `scripts/portal-local.sh smoke 3100` passes unchanged; port 3100 free after
- `pnpm exec playwright test` passes from a cold start (e2e baseline 11 + delta, existing dashboard specs unchanged with the extended seed); ports 3102 and 3103 free after
- `git grep -nE 'better-sqlite3|SELECT ' -- src/app src/components` and `git grep -n '"use client"' -- src/app/items src/components` find nothing
- Deliberate breaks, each red then restored: `requireSession` removed from the items page with `/items` added to the proxy allowlist (anon boundary spec or a curl without a cookie shows item titles: red); `NAV_LINKS` without „Materiały” (seed spec nav assertion extended here: red); meta-check in handoff §3
- `pnpm format:check` covers the new files and exits 0
- Local gate green including e2e (baseline + delta)

#### Manual Verification:

- [reviewer] No client component; `requireSession` before any read; no raw hex; tokens from `globals.css`; rows have no horizontal scroll at 400 px by the kit classes

---

## Phase 4: Filters, search, count, pager and empty states

Driver: impl
Driver why: a GET form, two copied kit inputs, the pager and the empty states render P2's already-tested query contract; proof is the build and the browser suite.
Full e2e in phase gate: yes

### Overview

The owner narrows the list without client JS; the count and pager reflect the filtered snapshot; the page tells „no
materials yet” from „no match”.

### Changes Required:

#### 1. Kit inputs

**File**: `src/components/ui/input.tsx`, `src/components/reading-desk/primitives.tsx` (`FilterSelect` added; copied,
header naming the source)

**Contract**: `Input` (search, label „Szukaj w archiwum”, placeholder „Hooki, agenci, TypeScript…”);
`FilterSelect({ label, id, …select props })` native `<select>`, server component.

#### 2. Filter form, count, pager, empty states

**File**: `src/app/items/filters.tsx`, `src/app/items/pager.tsx` (new), `src/app/items/page.tsx`

**Intent**: Render the query state from P2 (DESIGN-GAP 1, 6, 7).

**Contract**: one `<form method="get" action="/items">` holding search (full width below 640 px) and the four selects
with current values: Źródło („Wszystkie źródła” + sources), Werdykt („Wszystkie werdykty / Warto obejrzeć / Przejrzeć /
Pomiń / Bez werdyktu”), Tydzień („Wszystkie tygodnie / Jeszcze nie w digeście / Tydzień 45 · 2026 …”), Tag („Wszystkie
tagi” + `TAG_OPTIONS`); submit „Filtruj”; link „Wyczyść filtry” to `/items`. Count „N materiał / materiały / materiałów”
(Polish plural, helper unit-tested in `src/core/status/item-query.test.ts`). Pager: „Nowsze” / „Starsze” links keeping
the other params, „Strona N z M”, hidden when one page. Empty: `no_items` → „Brak materiałów” / „Pierwsze materiały
pojawią się po najbliższym pobieraniu.”; `no_match` → „Brak materiałów dla tych filtrów” / „Wybierz inny tydzień lub
usuń filtr źródła.” + „Wyczyść filtry”. Each gap marked `// DESIGN-GAP: <kit lacks>; <chosen> (change.md DESIGN-GAP n).`
Touch targets ≥ 44 px, labels visible.

### Success Criteria:

#### Automated Verification:

- Green: `node_modules/.bin/vitest run src/core/status` passes incl. the plural helper (sandbox disabled)
- `pnpm build` exits 0; smoke 3100 passes; `pnpm exec playwright test` passes (baseline + delta); ports 3100, 3102, 3103 free after
- Deliberate breaks, each red then restored: the form dropping the `verdict` select name (a one-step check added to `tests/e2e/seed.spec.ts` — submit „Bez werdyktu”, the URL carries `verdict=none` — goes red); the plural helper returning „materiałów” for 2 (unit red); meta-check in handoff §3
- Local gate green including e2e (baseline + delta)

#### Manual Verification:

- [reviewer] Every filter is a URL param; the page works with JavaScript disabled; labels visible on every select; no client component

---

## Phase 5: `/items/[id]` detail, not-found, seam sweep

Driver: impl
Driver why: a server-rendered detail page over P2's `readItem`, the not-found file and the 404 placement decision are proven by the build, a status probe and the browser suite.
Full e2e in phase gate: yes

### Overview

The item page shows everything the engine stores for one item; ids are validated; a missing item is a not-found page;
the seam sweep closes P1–P5.

### Changes Required:

#### 1. Page

**File**: `src/app/items/[id]/page.tsx`, `src/app/items/[id]/item-detail.tsx`, `src/app/items/[id]/not-found.tsx`
(new)

**Intent**: The kit's Item detail layout (one column below 1280 px, reading copy ≤ 68ch, h2 title below 640 px, 24 px
section gap, one page scroll) without the chat pane and shares (S-04, S-05).

**Contract**: back link „← Materiały”; „Film” / „Artykuł”; serif title; source label; `VerdictBadge` + `verdict_reason`
muted (DESIGN-GAP 5); „W skrócie” (TL;DR); „Co nowego” list; „Dla kogo”; highlights „<t> — <note>” linking to
`<url>&t=<seconds>s` for videos (DESIGN-GAP 5), plain for posts; tags; source link „Otwórz na YouTube” /
„Otwórz oryginalny artykuł” (`rel="noopener noreferrer"`, DESIGN-GAP 8); `<details>` „Transkrypcja” / „Treść artykułu”
collapsed, body `whitespace-pre-wrap`, no nested scroll; partial post note „tylko fragment wpisu” (DESIGN-GAP 3).
Non-ready states: `EmptyState` „Bez transkryptu” with one sentence per transcript status (`no_captions` „Film nie ma
napisów.”, `unavailable` „Film jest niedostępny.”, `age_restricted` „Film ma ograniczenie wiekowe.”, `blocked`/`error`
under the limit „Pobieranie zostanie ponowione.”, at the limit „Limit prób wyczerpany”) and the stored `detail` muted
(DESIGN-GAP 4); summary failure „Nie udało się podsumować” + kit description + stored reason; waiting „W kolejce”; no
retry button. Text rendered as text, never HTML.

#### 2. 404 placement

Variant: C (done: the proxy rewrites to a path no route matches; a rewrite to an existing page keeps status 200, the root `not-found.tsx` renders the item copy through the `x-ai-digest-item-missing` header).

**File**: `src/proxy.ts`, `src/proxy.test.ts` (new: the proxy's item branch with injected `itemExists`/session, or the
same cases in the existing anon/portal-boundary E2E if the proxy cannot be unit-loaded), `src/app/items/[id]/not-found.tsx`

**Intent**: Land the research risk "notFound() inside Suspense streams a 200" the way the Next 16 docs prescribe
(`loading.md` § Status codes: with Cache Components a request-time page check keeps `200`; "check the slug in Proxy,
then rewrite it to a not-found route or return a `404` response"; plan review F1).

**Contract**: variant C (primary): in `proxy`, only when `signedIn` and the path is `/items/<one segment>`, run
`itemIdFromParam(segment)` and, when it is valid, `itemExists(process.env, id, new Date())` (P2); malformed or `"no"`
→ a 404 response that renders „Nie ma takiego materiału” with the kit's `EmptyState` and a link „← Materiały”
(`NextResponse.rewrite` to a path that renders the not-found UI with `{ status: 404 }`, or a path no route matches
so Next serves the not-found UI with 404 — whichever the build proves); `"yes"` and `"unknown"` → `NextResponse.next()`
(busy/unavailable reach the page and show the engine state). Anonymous requests are untouched (login redirect, no
existence oracle). The page itself still calls `notFound()` inside Suspense as the safety net (status 200 + `noindex`)
for an item deleted between the proxy and the render. Accepted when `pnpm build` passes and an authenticated request
to `/items/doesNotExist1` and to `/items/%2E%2E%2Fx` answers **404** with the not-found text, and a seeded id **200**
(probe: `curl -s -o /dev/null -w '%{http_code}'` against `serve 3101` with the session cookie from
`playwright/.auth/owner.json`, or a scratch Playwright request; quoted in handoff §3). Variant B (only if C cannot
render the not-found UI with a 404 status): the proxy check is removed, the not-found UI streams with status 200 and
the `noindex` meta; the implementer writes `Variant: B (<what was tried and the status seen>)` under this heading and
P6 asserts the text and the meta instead of the status (`[human]` 5.10 (f)). Owner-login-link follow-up #7 (trigger:
next change to `src/proxy.ts`) rides along: its matcher anchoring and dot-segment spec already appear done on
`5427696` (`icon\.svg$`, `/.//example.com` in `portal-boundary.anon.spec.ts`); confirm and add a `Closed by
item-browse-and-page` line, or fix what is left.

#### 3. Seam sweep (P1–P5)

**Intent**: Read the P1–P5 diff for a second copy of a rule (verdict loop, classifier branch, label map, id regex,
page size), stale comments (`engine-state` path, `DigestStore.eligible` header, `engine-seed.ts`), stale docs; fix in
place; list findings in handoff §3. `AGENTS.md` Project Structure gains `src/app/items/`, `src/core/status/items.ts`,
`item-query.ts`, `verdict.ts`, `src/core/db/item-browse.ts`, `summarise/channel-label.ts`. Follow-ups file
`context/changes/item-browse-and-page/follow-ups/review-fixes.md` (new) with `Trigger:` lines: transcript full-text
search (owner asks, or accepted items > 5 000); thumbnails/embed (owner asks for previews); text fold in SQL (accepted
items > 20 000); test-plan risks `items-browse-matches-engine`, `items-only-after-login` (`/10x-test-plan --refresh`).

### Success Criteria:

#### Automated Verification:

- `pnpm build` exits 0; smoke 3100 passes; `pnpm exec playwright test` passes (baseline + delta); ports 3100, 3101, 3102, 3103 free after
- 404 probe recorded: variant C shows `404` for an unknown and a malformed id (signed in), `200` for a seeded id, and the login redirect without a session; or variant B recorded with its reason
- `git grep -nE 'better-sqlite3|SELECT ' -- src/app`, `git grep -n '"use client"' -- src/app/items` and `git grep -n 'AI_DIGEST_E2E_DIR' -- src scripts deploy Dockerfile` find nothing
- Deliberate breaks, each red then restored: `itemIdFromParam` skipped (a `%2F`-shaped id reaches the store: unit red); the proxy existence check removed (probe shows 200 for the unknown id: red for variant C; for B, recorded as not applicable); `itemExists` returning `"no"` on busy (proxy unit case red: busy must pass through); meta-check in handoff §3
- Seam sweep done: findings and fixes listed in handoff §3; `grep -c '^ *Trigger:' context/changes/item-browse-and-page/follow-ups/review-fixes.md` ≥ 4; `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS
- Scope: `git diff --name-only 5427696..HEAD` lists only files named in this plan (plus `context/changes/item-browse-and-page/`, `context/foundation/roadmap.md`, the run-and-source-status and owner-login-link archive follow-up files)
- Local gate green including e2e (baseline + delta)

#### Manual Verification:

- [visual] Screenshots at 1280 px and ~400 px on `scripts/portal-local.sh serve 3101` with absolute scratchpad roots seeded by `engine-seed.ts` (login through the sink, profile § 9), against the kit frames `ItemsSketch` (`/styleguide/screens#items`) and the search/empty-filter specimens at `/styleguide` (`designs/` app, never on 3000/4321): (a) list unfiltered with week headings and all four row variants plus a partial post; (b) list filtered to no match; (c) list with zero items (`empty` seed variant); (d) list filtered „Bez werdyktu”; (e) detail of a ready video (verdict, reason, highlights, disclosure open); (f) detail of a partial blog post; (g) detail with no transcript; (h) detail with a summary failure; (i) not-found page; plus engine unavailable (root without `data/ai-digest.db`) and the pager when visible; kit layout, tokens, visible focus, no colour-only state, no horizontal scroll at 400 px
- [human] Accept or replace the copy chosen for DESIGN-GAPs 1–8 (filter options incl. „Bez werdyktu” and „Jeszcze nie w digeście”, the count, „Filtruj”; the waiting row; „tylko fragment wpisu”; transcript state sentences; `verdict_reason` and highlight links; pager; busy/unavailable/not-found/„Brak materiałów”; no thumbnail or embed with „Otwórz na YouTube”) together with S-02's pending row 5.10 — the kit has none
- [human] Confirm the deviations from the literal PRD and kit: (a) the text filter covers the title and the summary, not the transcript or post text (FR-003 „tekst”); (b) no YouTube player on the item page (kit Item detail „compact 16:9 player”) and no thumbnails; (c) a tag filter beyond FR-003's four; (d) waiting items listed under „Bez werdyktu”; (e) „Tydzień” is the digest week, not the publication week; (f) the 404 behaviour recorded in Phase 5 (variant C: the proxy answers 404 for a signed-in unknown id; variant B, if recorded, is 200 with not-found UI)
- [human] After the deploy, time `/items` (unfiltered and with a search) and one `/items/<id>` with a long transcript on the server, cold and warm; each under 1 s (research timings are from the Mac only)
- [reviewer] No client component importing `src/core`; `requireSession` before any read; no raw hex; metadata ≥ 14 px; touch targets ≥ 44 px; source and highlight links `rel="noopener noreferrer"`

---

## Phase 6: Items E2E — list, filters and detail show the engine's own data, only after login

Driver: e2e
Driver why: the risks cross the session gate, the server read of SQLite and the rendered pages and exist only end to end; P3–P5 built the feature and the seed; contract E2E=on.
Full e2e in phase gate: yes

### Overview

`test-plan.md` has no portal risk, so the risks are named here: **items-browse-matches-engine** (the list, its
filters, count and the item page show what the engine's stores and classifiers give for the same database; no item
dropped or duplicated; within 1 s) and **items-only-after-login** (no item data without a session). A `[human]` row
asks for the test-plan refresh.

### Changes Required:

#### 1. Specs

**File**: `tests/e2e/items.spec.ts`, `tests/e2e/item-page.spec.ts` (project `chromium`), `tests/e2e/items.anon.spec.ts`
(project `anon`), `tests/e2e/support/items-expected.ts` (new, TEST-ONLY tsx helper like `engine-expected.ts`)

**Intent**: One reviewed spec per side of the risks, risk slug in the titles, modelled on the seed spec and
`.claude/skills/10x-e2e/references/e2e-quality-rules.md`.

**Contract**: titles `items-browse-matches-engine: …` / `items-only-after-login: …`. List: the rows' ids and the count
equal `items-expected.ts` (calls `readItemList` on `$AI_DIGEST_E2E_DIR/root`), week headings in order; filters
(verdict „Bez werdyktu”, a week, the unclaimed group, a source by handle, the search word with different case and
diacritics) narrow to the expected ids and „Wyczyść filtry” restores the full list; navigation `responseEnd` < 1000 ms.
Detail: a ready video shows TL;DR, verdict label, reason, the source link `href`, and the transcript inside a closed
`<details>` that opens; the partial post shows „tylko fragment wpisu”; a no-transcript item shows its state sentence;
an unknown id shows „Nie ma takiego materiału” with status 404 (variant C) or the `noindex` meta (variant B, as
recorded in P5). Anonymous: `GET /items` and `/items/<seeded id>` land on the login screen and the HTML contains no
seeded title. Role-based locators, state waits, no fixed sleeps, no link requests.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/items.spec.ts tests/e2e/item-page.spec.ts tests/e2e/items.anon.spec.ts` passes, then the full suite passes (e2e baseline after P5 + the new tests)
- Deliberate breaks, each red then restored and quoted in handoff §3: `itemVerdict` mapping waiting to `skip` (filter spec red); the list read dropping the last page row (count/ids spec red); `requireSession` removed from the detail page with `/items` allowlisted in the proxy (anon spec red); the proxy existence check removed (404 spec red under variant C); meta-check: each break turns only its own test red
- Ports 3102 and 3103 free after the suite
- Local gate green including e2e

#### Manual Verification:

- [reviewer] Specs use role-based locators and state waits, no sleeps; expected ids and counts come from `readItemList`, not literals copied from the seed; no product code path added for tests
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has a line matching `Test Files .*passed` and none matching `Test Files .*failed` (seen as `Test Files  73 passed (73)` in `scripts/ci-local.sh --log cb377f6cba6c6f7a3cd0fc24501b2b27938c8f96 gate`), and `✓ Compiled successfully` (seen in the same log); the `image` log ends `ALL PASSED` and still has `PASS: portal reads the idle engine database read-only (user_version 8, write refused)` (both seen in the `cb377f6cba6c6f7a3cd0fc24501b2b27938c8f96` image log)
- [human] Add the risks `items-browse-matches-engine` and `items-only-after-login` to `context/foundation/test-plan.md` with `/10x-test-plan --refresh`

---

## Testing Strategy

### Unit Tests:

- `src/core/db/digests.test.ts`: `eligible` parity on a populated DB before and after the extraction.
- `src/core/status/verdict.test.ts`: `itemVerdict`, `digestCounts` vs the old loop.
- `src/core/db/item-browse.test.ts`, `src/core/status/items.test.ts`, `item-query.test.ts`: every filter alone and
  combined, Polish fold, literal `%`/`_`, no key-name or transcript match, order, paging union, clamping, query parsing,
  id helper, detail per state, labels, busy/unavailable, read-only byte-identical proof, timing < 250 ms.
- `src/core/summarise/channel-label.test.ts`: missing/corrupt cache, fallback label.

### Integration Tests:

- `scripts/portal-local.sh smoke 3100` (gate).
- Playwright: extended engine seed (P3); `items-browse-matches-engine`, `items-only-after-login` specs (P6).

### Manual Testing Steps:

1. P5 `[visual]` screenshots of every state at 1280 and ~400 px.
2. P5 `[human]` server timing after the deploy.

## Performance Considerations

PRD: pages answer in under 1 s and read comfortably on a phone. One cached read-only handle, one synchronous pass per
request; the list pass reads about 2 KB per accepted item and no transcript text (4.8 ms per year, 36 ms at 5×); the
fold costs 9 ms per year; the detail reads one transcript (0.1 ms). A transcript of 80 k characters is about 80 KB of
HTML plus the RSC payload, acceptable on a phone. The unit timing bound is generous (250 ms) to avoid CI noise; the
server bound is a `[human]` row because VPS cold-cache timings are unmeasured.

## Migration Notes

None. `ai-digest.db` stays at `user_version` 8; no engine, `portal.db` or `runs.db` track changes; the portal never
writes (P2 proof). Rollback to the previous image: it has no `/items` route and reads the same v8 file; nothing to
undo.

## References

- Research: `context/changes/item-browse-and-page/research.md`; identity, DESIGN-GAPs, follow-ups: `change.md`
- Format example: `context/archive/2026-11-13-run-and-source-status/plan.md`
- `src/core/db/digests.ts` `eligible`, `validate`, `entries`; `read-only.ts`; `transcripts.ts`; `summaries.ts`;
  `post-texts.ts`; `src/core/status/dashboard.ts` `readEngineStatus`; `src/core/summarise/input.ts` `channelLabels`;
  `blog-label.ts`; `schema.ts`
- `src/app/page.tsx`, `src/app/dashboard/engine-state.tsx`, `src/components/reading-desk/`; `src/proxy.ts`;
  `next.config.ts`
- `tests/e2e/support/engine-seed.ts`, `engine-expected.ts`, `seed-constants.ts`; `playwright.config.ts`
- Next docs: `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/not-found.md`,
  `03-file-conventions/not-found.md`, `03-file-conventions/loading.md` § Status codes,
  `01-getting-started/08-caching.md`, `03-file-conventions/dynamic-routes.md`
- Kit: `designs/DESIGN.md` § Items list, § Item detail; `designs/docs/SCREENS.md` § Item list and detail variants;
  `ItemsSketch`; `designs/src/components/reading-desk/item-row.tsx`, `primitives.tsx`, `ui/verdict-badge.tsx`,
  `ui/tag-chip.tsx`, `ui/input.tsx`

## Open Risks & Assumptions

- A real 404 status is impossible from inside the page under `cacheComponents: true` (docs); Phase 5 answers it in
  the proxy (variant C) or records variant B, and `[human]` 5.10 (f) confirms. The proxy now does one indexed engine
  lookup per signed-in `/items/<id>` request; busy/unavailable pass through.
- VPS cold-cache timings are unmeasured (research measured a Mac); `[human]` 5.11 after the deploy.
- The classifier extraction must keep `eligible` identical; the parity test is written first on the old code.
- The seed's `source_id` change to a channel id could move a dashboard expectation; `engine-expected.ts` recomputes,
  and P3's full e2e gate proves it.
- DESIGN-GAP copy and S-02's row 5.10 remain pending owner acceptance.

## Autonomous decisions

1. **Six phases (impl, tdd, impl, impl, impl, e2e; P1 was tdd until plan review F2), research's split kept.** Chosen: P3 and P4 each add about three
   UI pieces (P3: `VerdictBadge`, `TagChip`, `ItemRow`; P4: `Input`, `FilterSelect`, filters/pager), so merging them
   would give one fresh agent about seven; the seed extension moves into P3 (research allowed it) so the visual checks
   and P4–P5 have every variant; the seam sweep sits in P5, the last impl phase. Rejected: five phases with P3+P4
   merged (too many components for one agent); the seed in P6 (no data for visual checks earlier). Would change: P3's
   implementer finishing well inside budget (then a later slice may merge such phases).
2. **No migration, no index; the portal reads v8 read-only** (change.md decision 2, research measurements). Would
   change: a measured server pass over 1 s.
3. **Text filter = JS Polish fold over title + parsed summary fields; transcript and post text out** — **against the
   literal PRD FR-003 „tekst”** if read as full text; `[human]` 5.10 (a). Rejected: SQL `LIKE` on raw JSON (ASCII-only
   fold, matches key names), transcript scan (398–777 ms at 5×, 1.27 s folded). Would change: the owner asking for
   full-text search or accepted items over 5 000 (FTS through an engine migration, follow-up).
4. **No remote thumbnail, no embed; „Otwórz na YouTube”** — against the kit's „compact 16:9 player”; `[human]` 5.10
   (b), DESIGN-GAP 8. Why: Caddy `no-referrer` breaks embeds, no CSP, the owner's IP to Google, no network in E2E.
   Would change: the owner wanting previews and accepting the third-party request.
5. **Nav entry „Materiały” → `/items`**, shared `NAV_LINKS`, „Wyloguj” slot unchanged (change.md row 10). Would
   change: designer nav copy.
6. **„Tydzień” = digest week (`digest_items.week`), unclaimed items as their own group „Jeszcze nie w digeście” first,
   option labels with the year** (change.md decision 3); `[human]` 5.10 (e). Would change: the owner reading „tydzień”
   as publication week.
7. **Only accepted items listed; `pending`/`too_short`/`too_old` 404 on detail** (change.md decision 6). Would change:
   the owner asking to see filtered-out items (S-07).
8. **Waiting/held items listed as a fourth row variant under „Bez werdyktu”** (research decision 6, DESIGN-GAP 2);
   `[human]` 5.10 (d). An invalid stored summary shows the summary-failed variant (the summary is unusable, and the
   kit says missing content must not become `skip`). Would change: the owner wanting terminal items only.
9. **Tag filter in** (cheap; options = 20 most frequent plus current) — beyond FR-003's four; `[human]` 5.10 (c).
   Would change: the owner finding it noise (drop the select; tags still shown).
10. **Verdict only from a validated summary JSON; classification independent of the claim.** Rejected: reading
    `summaries.verdict` (could disagree with an invalid JSON) and taking the claim section for claimed items (a later
    state change would be hidden). Would change: none within this slice.
11. **English URL params (`q`, `source`, `verdict`, `week`, `tag`, `page`)**, rejecting research's `?strona=` (code and
    identifiers are English; S-04/S-05 will link into this list). Would change: the owner wanting Polish URLs.
12. **Offset paging, 50 per page, „Nowsze”/„Starsze” + „Strona N z M”, clamped** (DESIGN-GAP 6). Would change: the
    owner preferring a longer page or "more" link.
13. **GET form with „Filtruj”, no client JS** (DESIGN-GAP 1). Rejected: auto-submitting selects (client component).
    Would change: a later UI pass adding progressive enhancement.
14. **404: variant C (proxy existence check) first, variant B as a recorded fallback** (plan review F1 replaced
    variant A, which the docs rule out: a request-time page check keeps `200` under Cache Components) — B would be
    **against the step prompt's "proven by an E2E 404 status"**; `[human]` 5.10 (f). Would change: the proxy rewrite
    unable to render the not-found UI with 404 (then B).
15. **Highlights link to the video at that second; no in-page timestamp navigation** (no stored timestamps in
    transcripts, no client JS); DESIGN-GAP 5. Would change: S-04 adding a client island on the page.
16. **DESIGN-GAP copy 1–8 as research recommended** (P3–P5 contracts), each marked in code; `[visual]` 5.8,
    `[human]` 5.9 together with S-02 row 5.10. Would change: designer copy.
17. **Risk slugs `items-browse-matches-engine` and `items-only-after-login`** for P6 (test-plan has no portal risk);
    `[human]` 6.7 for the refresh, never a hand edit of `context/foundation/`.
18. **Channel labels moved to `src/core/summarise/channel-label.ts`, re-exported from `input.ts`** (research (a)).
    Would change: none.
19. **Follow-up #7 taken in and closed in P1; owner-login-link #7 stays out** (no proxy change). Would change: the plan
    editing `src/proxy.ts`.
20. **Roadmap S-03 → `planning`** (skill's roadmap sync), committed with the plan as the step prompt requires.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Shared classification and bundle-safe channel labels

#### Automated

- [x] 1.1 Parity first: parity case green on unmodified code; new classifier, verdict and channel-label cases fail, other files pass — e2bae37 (impl-review: parity proven by a differential run against the `main` `eligible` on random databases; classifier, verdict and label cases seen red by mutation afterwards, not red-first)
- [x] 1.2 Green: vitest src/core passes; build-digest, summarise and dashboard tests unchanged — 94b76bf
- [x] 1.3 No second verdict loop; no import of summarise/input from src/app, src/core/status or tests/e2e — 94b76bf
- [x] 1.4 Deliberate breaks (young no_captions ready, invalid summary as skip) go red and are restored; meta-check recorded — 94b76bf
- [x] 1.5 Local gate green including e2e (baseline + delta) — 94b76bf

#### Manual

- [x] 1.6 [reviewer] eligible has no own branch logic; classifiers without Next or SQL; channel-label.ts without import.meta — e2bae37

### Phase 2: Item read model — store reads, query parsing, text fold, paging, read-only proof

#### Automated

- [x] 2.1 Red first: new read-model cases fail, other files pass — 8a3b2ba
- [x] 2.2 Green: vitest src/core/db and src/core/status pass — 8a3b2ba
- [x] 2.3 Portal never writes the engine DB: byte-identical at user_version 8 after repeated list and detail reads; write refused SQLITE_READONLY — 8a3b2ba
- [x] 2.4 Timing case under 250 ms on the 2 000-item DB — 8a3b2ba
- [x] 2.5 No SQL under src/core/status — 8a3b2ba
- [x] 2.6 Deliberate breaks (transcript text searched, paging off by one, verdict column, openDatabase) go red and are restored; meta-check recorded — 8a3b2ba
- [x] 2.7 Local gate green without e2e (baseline + delta) — 8a3b2ba

#### Manual

- [x] 2.8 [reviewer] One synchronous pass per call; failures never cached; no Next import in src/core; text filter never touches transcript or post text — e2bae37

### Phase 3: `/items` list rows, nav entry, shared engine state, E2E seed extension

#### Automated

- [x] 3.1 Build exits 0; portal-local smoke 3100 passes unchanged; port free — 23e1c49
- [x] 3.2 Full Playwright suite passes from cold start with the extended seed (baseline + delta); ports 3102 and 3103 free — 23e1c49
- [x] 3.3 No better-sqlite3 or SQL in src/app or src/components; no use client in items or components — 23e1c49
- [x] 3.4 Deliberate breaks (no requireSession with /items allowlisted, nav without Materiały) go red and are restored; meta-check recorded — 23e1c49
- [x] 3.5 format:check covers the new files — 23e1c49
- [x] 3.6 Local gate green including e2e (baseline + delta) — 23e1c49

#### Manual

- [x] 3.7 [reviewer] No client component; requireSession before any read; no raw hex; kit tokens; no horizontal scroll at 400 px — e2bae37

### Phase 4: Filters, search, count, pager and empty states

#### Automated

- [x] 4.1 Green: vitest src/core/status passes incl. the plural helper — 5a6d4b9
- [x] 4.2 Build, smoke 3100 and the full Playwright suite pass (baseline + delta); ports free — 5a6d4b9
- [x] 4.3 Deliberate breaks (verdict select name dropped, plural helper wrong) go red and are restored; meta-check recorded — 5a6d4b9
- [x] 4.4 Local gate green including e2e (baseline + delta) — 5a6d4b9

#### Manual

- [x] 4.5 [reviewer] Every filter a URL param; works without JavaScript; visible labels; no client component — e2bae37

### Phase 5: `/items/[id]` detail, not-found, seam sweep

#### Automated

- [x] 5.1 Build, smoke 3100 and the full Playwright suite pass (baseline + delta); ports free — aa834b9
- [x] 5.2 404 probe recorded: variant C 404 for unknown and malformed id and 200 for seeded id, or variant B with its reason — aa834b9
- [x] 5.3 No better-sqlite3 or SQL in src/app; no use client in items; no AI_DIGEST_E2E_DIR in product files — aa834b9
- [x] 5.4 Deliberate breaks (id helper skipped, proxy existence check removed, busy as no) go red and are restored; meta-check recorded — aa834b9
- [x] 5.5 Seam sweep done; follow-ups with ≥ 4 Trigger lines; validate-rule-files PASS — aa834b9
- [x] 5.6 Scope: diff lists only planned files — aa834b9
- [x] 5.7 Local gate green including e2e (baseline + delta) — aa834b9

#### Manual

- [x] 5.8 [visual] List unfiltered with all row variants, no match, zero items, Bez werdyktu, detail ready video, partial post, no transcript, summary failure, not-found, plus unavailable and pager, at 1280 px and ~400 px against the kit ItemsSketch frame — 8f4b4f1
- [x] 5.9 [human] Accept or replace the copy chosen for DESIGN-GAPs 1–8 together with S-02 row 5.10 — decyzja właściciela 2026-11-14: teksty DESIGN-GAP 1–8 zaakceptowane, poprawki po użyciu na żywo; surowe id usuniętego źródła → „Usunięte źródło” (follow-up)
- [x] 5.10 [human] Confirm deviations: text filter without transcripts, no player or thumbnails, tag filter, waiting under Bez werdyktu, digest week, recorded 404 variant — decyzja właściciela 2026-11-14: odstępstwa zaakceptowane (wyszukiwanie bez transkrypcji wystarcza); „Wyloguj” ma być zawsze widoczne na wąskim ekranie, podwójne linie usunąć (follow-upy)
- [x] 5.11 [human] Server timing of /items and one /items/<id> after the deploy, cold and warm, each under 1 s — zweryfikowane 2026-11-26: właściciel zmierzył TTFB /items i strony pozycji ok. 50 ms (H-006)
- [x] 5.12 [reviewer] No client component importing src/core; requireSession first; no raw hex; metadata ≥ 14 px; targets ≥ 44 px; links noopener noreferrer — e2bae37

### Phase 6: Items E2E — list, filters and detail show the engine's own data, only after login

#### Automated

- [x] 6.1 items-browse-matches-engine and items-only-after-login specs pass alone, then the full suite passes (e2e baseline + delta) — b549aba
- [x] 6.2 Deliberate breaks (waiting as skip, last row dropped, detail allowlisted, proxy 404 check removed) each turn only their own test red and are restored — b549aba
- [x] 6.3 Ports 3102 and 3103 free after the suite — b549aba
- [x] 6.4 Local gate green including e2e — b549aba

#### Manual

- [x] 6.5 [reviewer] Role-based locators, state waits, no sleeps; expected ids and counts from readItemList; no test-only product path — e2bae37
- [x] 6.6 [reviewer] (CI at ship) gate log Test Files passed with none failed and Compiled successfully; image log ALL PASSED with the read-only engine line — CI ci-local@73ffa33 (gate: Test Files 79 passed (79), ✓ Compiled successfully; image: ALL PASSED with „PASS: portal reads the idle engine database read-only (user_version 8, write refused)”)
- [ ] 6.7 [human] Refresh test-plan.md (items-browse-matches-engine, items-only-after-login) via /10x-test-plan --refresh — 2026-11-18: odłożone do odświeżenia po S-09 (koniec M-2)
