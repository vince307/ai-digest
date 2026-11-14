---
change_id: item-browse-and-page
title: Lista materiałów z filtrami i strona materiału ze streszczeniem, linkiem i transkryptem
status: archived
created: 2026-11-13
updated: 2026-11-14
archived_at: 2026-11-14T00:18:04Z
---

## Notes

Roadmap M-2, slice **S-03** (`context/foundation/roadmap.md` § Slices › S-03, Backlog Handoff row S-03). Outcome: the
owner can browse and filter the materials (source, verdict, week, text) and open one: the summary with its verdict, the
link to the source, the transcript. PRD refs (`context/foundation/prd-v2.md`): FR-003 (the view), US-01 (the item half:
"dla materiału jego streszczenie z werdyktem, link do źródła i transkrypt — bez logowania na serwer"; the state half
shipped in S-02), Success Criteria › Primary step 3 (closes the first, read-only increment), Wymagania jakościowe na
granicy portalu (no content without a session; < 1 s; readable on a phone), Business Logic Changes (processing state and
verdict stay independent: one item is in exactly one digest, the portal invents no verdict).

Read-only slice: no action buttons that write (no „Ponów podsumowanie”, no retry, no chat, no shares). It is the entry
to S-04 (chat pane of the item page) and S-05 (shares), which add their parts to the page this slice builds.

### Roadmap claim vs repo now (checked 2026-11-13 on `feat/item-browse-and-page` at `5427696`)

Since the roadmap was written: F-01, F-02, S-01 and S-02 shipped (main `5427696`, PR #70). S-02 left a read-only engine
read layer, the dashboard at `/` and an E2E engine seed; S-03 builds on all three.

| # | Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|---|
| 1 | Prerequisite S-01 | Done: `src/proxy.ts` gates every path except `/login`, `/login/verify`, `/api/health*` (matcher excludes static assets only); `src/app/session.ts` `requireSession` | None. New routes `/items` and `/items/[id]` are gated by the existing proxy without a new exception; every page still calls `requireSession` itself (S-02 pattern in `src/app/page.tsx` `Dashboard`) |
| 2 | Backlog: "portal otwiera `ai-digest.db` tylko do odczytu przez `src/core/db/read-only.ts`" | True: `readOnlyHandle` (one cached handle per path, `readonly`, `fileMustExist`, 1 s busy timeout), `withReadPass` (one synchronous transaction = one snapshot, `user_version` checked each pass, busy vs unavailable classified by `classifyDbError`), tolerance policy written in its header (exact engine track length or "unavailable") | None. S-03 reads only through `readOnlyHandle` + `withReadPass`, the same as `src/core/status/dashboard.ts` `readEngineStatus`; no second open path (S-02 follow-up #6 trigger then does not fire) |
| 3 | Risk: "odczyt nie może blokować silnika (strona < 1 s, czytelna na telefonie)" | S-02 provides: read-only handle (a reader in WAL never blocks the engine's writer; a short pass only delays checkpoints), `busy`/`unavailable` states with `EngineState` (`src/app/dashboard/engine-state.tsx`) and a `LoadingState` Suspense fallback, request-time render (`connection()`), mobile layout rules from the kit | Partly corrected: the dashboard reads a handful of counts; S-03 reads **lists and big text** (transcripts, post texts, summary JSON). The new risk is the size of one pass: list pages must page/limit and select no transcript text; the item page reads one transcript. A text filter must not scan all transcript text per request without a measured bound (see "Text filter without a migration"). Research measures pass time on a realistic synthetic DB |
| 4 | Outcome: "filtrować materiały (źródło, werdykt, tydzień, tekst)" | No list read exists. `src/core/db/items.ts` `ItemStore` has no list/get; `summaries.ts` has `get(id)` and the waiting queries; `transcripts.ts` `get(id)`; `post-texts.ts` `PostTextStore` has **only `insert`**; `digests.ts` has `entries(week)` (claimed items of one week, with verdict, summary, `summaryFailed`, `textComplete`) and `eligible(now)` (unclaimed ready) | New read methods in `src/core/db/` stores (list with filters + one-item detail, post text `get`), never raw SQL in `src/app/` (AGENTS.md Database access). `digests.entries` is the existing week-scoped list and the model for the row shape; research decides reuse vs a new query |
| 5 | Outcome: "tydzień" filter | Items carry `published_at` and `seen_at`; the digest week exists only for claimed items (`digest_items.week`, label `YYYY-Www`, Europe/Warsaw build week). Unclaimed items (waiting, held, not yet built) have no digest week | "Tydzień" = the digest week an item belongs to (`digest_items.week`), unclaimed items grouped as not yet in a digest (Autonomous decision 3); the kit's week headings „TYDZIEŃ 45” read the same label |
| 6 | Outcome: "werdykt" filter | Verdict lives in `summaries.verdict` (`watch`/`skim`/`skip`); no-transcript and summary-failed items have none; S-02 counts them as „bez werdyktu” (`readEngineStatus` counts loop; also copied in `tests/e2e/support/engine-expected.ts`, S-02 follow-up #7) | Filter values = the three verdicts plus „bez werdyktu” (kit: "Missing/error content must not become `skip`"). One shared classification helper in `src/core/status/` used by the dashboard, the list and the E2E expectation (follow-up #7 in scope) |
| 7 | Outcome: "źródło" filter | Sources come from `sources.yaml` (`loadSources`; S-02 reads it beside the DB); items carry `source_id` (channel id for videos, feed URL for posts); labels: handle for channels, `blogLabel(url)` for blogs | Research maps `items.source_id` to the `sources.yaml` key/label (a channel item's `source_id` may be the channel id, not the handle) and how removed sources are shown |
| 8 | Outcome: "otworzyć materiał: streszczenie z werdyktem, link do źródła, transkrypt" | Summary JSON (`summarySchema`: `tldr`, `whats_new`, `for_whom`, `verdict`, `verdict_reason`, `highlights` `{t, note}`, `tags`); `items.url`; video text in `transcripts.text` (status `ok` only; else status + `detail`); post text in `post_texts.text` with `complete` 0/1; summary failure in `summary_failures` (attempts, reason) | All present in `ai-digest.db` v8; no engine change needed. `detail`/`reason` strings are already sanitized by the engine (`sanitizeDetail`); research confirms nothing secret-shaped is rendered (test-plan risk #7) |
| 9 | Item ids are route-safe (implicit) | Video id = YouTube id; a post id is the feed guid/URL, or "scoped by the feed URL" for a non-URL guid (AGENTS.md `fetch`) — contains `/`, `:`, `?` | `/items/[id]` must encode/decode the id (or use a dynamic catch-all); research checks Next 16 param decoding (`node_modules/next/dist/docs/01-app/`) and pins a round-trip test with a real post id shape |
| 10 | TopNav "Materiały" exists in the portal | `src/app/page.tsx` `LINKS` lists only „Przegląd” (S-02 DESIGN-GAP 8, not yet accepted, row 5.10) | S-03 adds „Materiały” → `/items` to the shared nav (kit `appNavigation` order); the other kit entries stay out (routes do not exist) |
| 11 | Parallel with: S-02, F-02 | Both done | S-03 runs alone in this run (S-08 follows it) |
| 12 | Test plan covers the slice | `context/foundation/test-plan.md` is phase-1 only (#1–#7, updated 2026-11-06); no portal risk ids (S-02 follow-up #1 still open) | Plan names PRD-derived risks descriptively (no content without a session; list/detail match the engine's own stores; filters never drop or duplicate an item; busy state not a 500); `/10x-test-plan --refresh` stays the maintainer's |
| 13 | Unknowns: — | Open technical questions remain (thumbnail/player origin, text-filter bound, source id mapping, id routing) | Research questions, not blockers |

### Migration expected?

**No.** Everything the slice shows is already in `ai-digest.db` v8 (tables `items`, `summaries`, `summary_failures`,
`transcripts`, `post_texts`, `digest_items`, `digests`) and `sources.yaml`. The portal opens the engine DB read-only and
cannot migrate it (`read-only.ts` tolerance policy: exact track length or "unavailable"); an engine migration 0009 would
also break the previous image (`DB_TOO_NEW`, S-02 Autonomous decision 2). No `portal.db` or `runs.db` change is needed
(nothing is written). If research finds an index is needed for < 1 s, that is a flag for the plan (engine track,
rollback-tolerance question), not part of this slice by default.

### Text filter without a migration

No FTS index, no new table, nothing written to `ai-digest.db`:
- **Default:** a parameterised, case-insensitive `LIKE '%…%' ESCAPE` (wildcards in the query escaped) over `items.title`
  and the summary JSON text (`summaries.json`: TL;DR, „Nowe”, „Dla kogo”, highlights, tags) inside the same read pass,
  in a store method in `src/core/db/`. At personal scale (tens of items a week, summaries ~1–3 KB) this is a full scan of
  a few MB at most; research measures it on a synthetic DB sized for a year.
- **Transcript/post text search** (MBs of text) is out by default: it is the expensive part and FR-003 says "tekst", not
  "full text". Research measures it; it enters only if a bounded scan stays well under 1 s, otherwise it is a follow-up.
- Polish diacritics: SQLite `LIKE` folds ASCII case only; research decides between accepting that, JS-side folding over
  the already-limited row set, or `lower()` limits (a filter is never silently wrong: an exact substring always matches).
- **Rejected:** FTS5 virtual table in `ai-digest.db` (a migration, written by the engine, previous image intolerant);
  a portal-owned index file (a second copy of engine data that must be kept in sync, and a portal write path for
  content); an in-memory index per process (stale while the engine writes, memory on the shared server).

### Design kit binding (profile § 6)

Bound (read-only source; `designs/` never committed):
- **List view:** `designs/DESIGN.md` § Layout specifications › „Items list” (heading „Materiały”, search field
  „Szukaj…” never hidden, filters `[Źródło] [Warto obejrzeć / Przejrzeć / Pomiń] [Tag] [Tydzień]` + result count, textual
  week headings „TYDZIEŃ 45”, columns `80px minmax(0,1fr) 180px 160px 100px` at ≥1024 px, tag/date on the meta line at
  640–1023 px, full-width search and wrapped labelled filters below 640 px, no horizontal list scroll); § Density (76 px
  min rows, 12 px vertical padding, 14 px copy; titles may clamp to two lines); § Components (VerdictBadge, TagChip
  static span, Thumbnail 80×45 30 % saturation, Empty state "distinguish no matching filters from not-yet-configured
  sources", Loading state).
- **Detail view:** `designs/DESIGN.md` § „Item detail” (back to materials, serif title + source + verdict, compact 16:9
  player ≤ 480 px, „W skrócie”, „Co nowego / Dla kogo”, timestamp links, transcript disclosure; reading copy ≤ 68ch;
  one column below 1280 px, 24 px section gap and h2 title below 640 px; one page scroll, no nested scroll).
- **Variants and copy:** `designs/docs/SCREENS.md` § „Item list and detail variants” (Ready video, Ready blog with
  „Artykuł” and „Otwórz oryginalny artykuł”, „Treść artykułu” / „Transkrypcja” disclosures, „Bez transkryptu — brak
  werdyktu”, „Nie udało się podsumować — brak werdyktu”, „Limit prób wyczerpany”, verdict column 180 px and labels
  „Warto obejrzeć / Przejrzeć / Pomiń” never shortened), sketch `ItemsSketch` (section id `items`, route
  `/items · /items/[id]`) in `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx`.
- **Components to copy into `src/components/`** (S-01/S-02 pattern, header naming the source):
  `designs/src/components/reading-desk/item-row.tsx` `ItemRow` (typed `ItemSpecimen`, discriminated ready / no-transcript
  / summary-failed, no verdict without a summary), `designs/src/components/ui/verdict-badge.tsx` `VerdictBadge`,
  `ui/tag-chip.tsx` `TagChip`, `ui/input.tsx` (search), `primitives.tsx` `FilterSelect` (native select); already in
  `src/`: `TopNav`, `SourceAvatar`, `EmptyState`, `LoadingState`, `ui/button.tsx`. Tokens: `src/app/globals.css` only.

Not bound here (later slices): the chat pane and „Rozmowa z Claude”, starter prompts, „Przejdź do rozmowy” anchor
(S-04); „Notatki udostępnione z tego materiału”, „Utwórz notatkę…” (S-05); „Ponów podsumowanie” / retry actions (a
write; no slice owns it yet); „Digesty” (FR-004 parked).

DESIGN-GAPs (no kit view or copy; a `DESIGN-GAP` comment in code, minimal neutral wording, never invented beyond it):
1. **Filter semantics and copy**: „bez werdyktu” as a fourth verdict option (kit lists three), the „Tydzień” option for
   unclaimed items (not yet in a digest), the empty-filter option labels („Wszystkie …” appears only for sources in the
   components sketch), and the result-count wording.
2. **Waiting/held items** (transcript or summary not yet attempted or under the attempt limit): the kit has only the
   terminal states; whether they are listed and with which line is a plan choice (row variants cover ready /
   no-transcript / summary-failed only).
3. **Partial post text** („tylko fragment wpisu” in the digest; `post_texts.complete = 0`): no portal copy.
4. **Transcript states other than `ok`** on the detail page (`no_captions`, `unavailable`, `age_restricted`, `blocked`,
   `error` with `detail`): the kit has one „Bez transkryptu” empty state.
5. **Verdict reason** (`verdict_reason`) and the „Pomiń” item's reduced content: not placed in the detail sketch.
6. **Pagination / long lists**: the kit shows no pager or "more" control; the slice needs a bound for < 1 s.
7. **Busy / unavailable / no item found (404)** on the list and the detail: reuse S-02's `EngineState` copy (itself
   still pending owner acceptance, S-02 row 5.10) and Next `notFound()`; the kit has no 404 copy.
8. **Thumbnail and player source**: the kit sketch deliberately embeds no external video („Bez osadzania zewnętrznego
   filmu w próbce”); whether production loads YouTube thumbnails / an embed (third-party requests from the owner's
   browser) or uses the kit's fallback icon and the source link is a research/plan decision (Autonomous decision 5).

DESIGN-GAP copy chosen in code (phases 3 and 4; owner acceptance is plan row 5.10 / 6.7):
- Gap 1: week heading „Tydzień 45 · 2026”, „Jeszcze nie w digeście”; filter options „Wszystkie źródła / werdykty / tygodnie / tagi”, fourth verdict „Bez werdyktu”; count „N materiał / materiały / materiałów”; „Filtruj”, „Wyczyść filtry”; no-match text „Brak materiałów dla tych filtrów” / „Wybierz inny tydzień lub usuń filtr źródła.”; no-items text „Brak materiałów” / „Pierwsze materiały pojawią się po najbliższym pobieraniu.”.
- Gap 2: waiting row „W kolejce — transkrypt lub podsumowanie w toku”.
- Gap 3: „tylko fragment wpisu” in the row meta.
- Gap 6: pager „Nowsze” / „Starsze” / „Strona N z M” (50 per page, hidden for one page).
- Gap 7: busy / unavailable reuse `EngineState`.
- Gap 8: no remote thumbnail; the kit's fallback icons; the nav carries „Przegląd” and „Materiały” only.
- Added to the P2 contract: `ItemView.tldr` for the kit row's one-line takeaway.

### Performance and robustness (roadmap risk)

What S-02 already provides and S-03 reuses: one read-only handle per process; `withReadPass` as one synchronous
snapshot with the version check; `busy` (`SQLITE_BUSY`/`LOCKED` within the 1 s timeout) shown as a visible state, never
a 500; `unavailable` with a coded reason logged once (`portalLog`); Suspense + `LoadingState` fallback; request-time
render behind `requireSession`. What S-03 must add: bounded list passes (limit/page, no transcript text in list
queries), one transcript read on the detail page, a measured text-filter bound, filter state in the URL (search params,
server-rendered; works without client JS and on a phone), and a timing proof (< 1 s on a year-sized synthetic DB) in
research or a test.

### Follow-ups whose `Trigger:` names S-03 / item-browse-and-page

Archives dated 2026-11-07…11 use **M-1** slice IDs; their `Trigger: S-03` meant M-1's S-03 (`video-transcripts`,
archived 2026-11-10), not this slice.

| Follow-up | Trigger | Take |
|---|---|---|
| run-and-source-status #7: `tests/e2e/support/engine-expected.ts` repeats the verdict-counting loop of `readEngineStatus`; extract `digestCounts(eligible, summaries)` into `src/core/status/` | the next change to the dashboard counts sentence (S-03 item list or a new verdict) | **In** — S-03 needs the same "verdict or bez werdyktu" classification per item for its list and filter; one helper in `src/core/status/` used by the dashboard, the list and the E2E expectation removes the copy instead of adding a third |
| run-and-source-status #6: portal `root/data` writable; read-only proof is the handle in code | first portal feature opening an engine handle outside `read-only.ts` | **Out (watch)** — S-03 reads only through `readOnlyHandle`; the trigger fires only if the plan opens another handle, which this change forbids |
| run-and-source-status #1 / #2 / #5: test-plan risk, test-stack § E2E stale, Playwright not in `ci-local.sh` | `/10x-test-plan --refresh`, next `/10x-e2e-setup`, next change to `scripts/ci-local.sh` | **Out** — maintainer-owned skills/scripts; S-03 specs name risks descriptively like S-02 |
| owner-login-link #7: anchor/escape `src/proxy.ts` matcher exclusions, dot-segment `next` case | next change to `src/proxy.ts` or `portal-boundary.anon.spec.ts` | **Out unless touched** — S-03 needs no proxy change (new routes are already gated); if the plan edits `src/proxy.ts` anyway, the item rides along |
| first-video-fetch "YouTube terms for `yt-dlp` and page access" | (M-1) S-03 | **Out** — M-1 ID (transcript fetching). Noted for Autonomous decision 5: embedding/thumbnails are a different, browser-side question |
| server-transcript-probe #2 (VTT de-dup, transcript storage) and #4 (`BLOCK_REASON` age gate vs bot wall) | (M-1) S-03 | **Out** — M-1 ID; engine transcript code, handled by `video-transcripts` |
| transcript-home-proxy #1 (audit P5–P7, P9), #3 (closed), #6 (`cli.ts` top-level error scrub) | (M-1) S-03, S-07 | **Out** — M-1 IDs; engine container/proxy, not the portal |

### Owner decisions binding (PR #68)

S-01 deviations and copy are accepted. S-02's DESIGN-GAP copy (its plan row 5.10: run kinds, source states, waiting
sentence, busy/unavailable texts, nav with only „Przegląd” + „Wyloguj”) is **still pending** owner acceptance: S-03
reuses its patterns (`EngineState`, the nav's „Wyloguj” slot) for consistency but lists them as unaccepted DESIGN-GAPs
here too, so one owner answer can settle both slices.

## Autonomous decisions

1. **Next step `/10x-research`, not the skill's default `/10x-plan`.** Chosen: the step prompt fixes it; open questions
   need code and measurement (source id → `sources.yaml` mapping, post-id routing in Next 16, text-filter cost, pass
   size, store method shape). Rejected: `/10x-plan` (no measured bound), `/10x-frame` (scope is clear). Would change:
   nothing within this run.
2. **No migration; the portal reads `ai-digest.db` v8 read-only through `read-only.ts`.** Chosen: all data exists; the
   read-only tolerance policy forbids a reader-driven schema change; 0009 would break the previous image. Rejected: an
   index or FTS table in the engine track; a portal-owned index. Would change: research measuring > 1 s on a year-sized
   synthetic DB with LIKE over titles + summaries (then a forward-only engine migration with a written tolerance answer
   becomes a plan question for the owner).
3. **„Tydzień” = the digest week of the claim (`digest_items.week`), unclaimed items as their own group.** Chosen:
   matches the digest membership rule (each item in exactly one digest) and the kit's week headings; publication week
   would put one item in a different week than the mail that carried it. Rejected: ISO week of `published_at` or
   `seen_at`. Would change: the owner reading „tydzień” as publication week (DESIGN-GAP 1, row for owner acceptance).
4. **Text filter = title + summary JSON via escaped `LIKE` in a store method; transcript text out by default.** Chosen:
   no migration, bounded cost, covers what the owner reads in the digest. Rejected: FTS5, portal index, in-memory index
   (see "Text filter without a migration"). Would change: research showing a transcript scan stays well under 1 s (then
   in), or > 1 s for summaries (then a paged/limited scan or an owner migration decision).
5. **Thumbnail/player: left to research with a default of no third-party request** (the kit's fallback icon, the
   source link, no embed) until research shows a privacy-safe option (e.g. `youtube-nocookie.com` embed, thumbnail
   URL from the id) and its cost (no CSP in the repo today; `next.config.ts` `images.unoptimized`). Chosen because the
   outcome requires only "link do źródła" and the kit sketch itself embeds nothing. Would change: research finding the
   embed/thumbnail harmless and cheap (then kit-bound and in).
6. **Listed items = accepted items only** (`filter_status = 'accepted'`), all processing states shown with their own
   row variant; `pending`, `too_short`, `too_old` are not materials. Would change: the owner asking to see filtered-out
   items (a later slice, S-07 filters).
7. **Tag filter in, as kit-bound, if the store method carries tags anyway**; the PRD lists four filters, the kit five.
   Would change: research showing tag filtering needs JSON scanning beyond the text-filter bound (then display tags,
   drop the filter, DESIGN-GAP).
8. **Follow-ups in/out as tabled.** In: #7 (same classification). Out: maintainer-owned skills/scripts, M-1 IDs, and
   proxy matcher unless the file is touched. Would change: the plan editing `src/proxy.ts` or opening a non-read-only
   engine handle (then the matching item rides along / the trigger fires).
9. **No roadmap status edit in this step.** `/10x-new` does not change roadmap status (S-01/S-02 precedent kept
   `proposed` until `/10x-archive`); nothing to commit for the roadmap. Would change: an orchestrator rule to mark
   slices in progress.
10. **Title from the roadmap outcome**; no intent string was passed. Would change: an owner-supplied intent.

DESIGN-GAP copy chosen in code (phase 5; owner acceptance is plan row 5.9 / 6.7):
- Gap 7: not found „Nie ma takiego materiału” / „Ten materiał nie istnieje albo nie jest jeszcze na liście.” / „← Materiały”; any other unknown signed-in path „Nie ma takiej strony” / „Ten adres nie istnieje w portalu.”.
- Gap 4: transcript sentences „Film nie ma napisów.”, „Film jest niedostępny.”, „Film ma ograniczenie wiekowe.”, „Limit prób wyczerpany (3).”; the stored `detail` is not shown (follow-up 5).
- Gap 5: `verdict_reason` as muted text beside the badge; highlights link to `<url>&t=<s>s` for videos.
- Gap 3: „tylko fragment wpisu” above the post text; summary failure „Nie udało się podsumować” + „Powód: …”; waiting „W kolejce”.
- Gap 8: „Otwórz na YouTube” / „Otwórz oryginalny artykuł”, no player or thumbnail.
