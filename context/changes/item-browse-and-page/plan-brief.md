# Item browse and page (M-2 S-03) — Plan Brief

> Full plan: `context/changes/item-browse-and-page/plan.md`
> Research: `context/changes/item-browse-and-page/research.md`

## What & Why

The owner gets „Materiały” (`/items`): every accepted video and post, grouped by digest week, filterable by source,
verdict, week, tag and text, and an item page with the summary, verdict and reason, the source link and the
transcript. It closes the first, read-only increment of phase 2 (PRD FR-003, US-01) and is the page S-04 (chat) and
S-05 (shares) build on.

## Starting Point

S-02 left a read-only engine read layer (`readOnlyHandle`, `withReadPass`), the dashboard at `/`, an E2E engine seed
and copied kit components. No list or detail read exists; the per-item state rules live only inside
`DigestStore.eligible`, and the verdict-counting loop is copied in the E2E helper (S-02 follow-up #7).

## Desired End State

`/items` lists items in week groups with the kit's row variants (ready, no transcript, summary failed, waiting,
partial post), a GET filter form, a count, a pager and two distinct empty states; `/items/[id]` shows the full stored
content or the item's state, and a not-found page for unknown ids. Every number and row equals the engine's own
classifiers; the portal never writes `ai-digest.db`; nothing shows without a session.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Migration / index | None; read v8 read-only | Every filter measured ≤ 36 ms at 5× a year | Research |
| Text filter | JS Polish fold over title + parsed summary; no transcripts | SQL `LIKE` folds ASCII only and matches JSON keys; transcripts reach 0.4–1.3 s at 5× | Research |
| Shared rules | `classifyVideo`/`classifyPost` extracted from `eligible`, `itemVerdict`, `digestCounts` | One rule for digest, dashboard, list and E2E (follow-up #7) | Research |
| Week | Digest week; unclaimed first as „Jeszcze nie w digeście” | One item is in exactly one digest | change.md |
| Listed items | Accepted only; waiting listed under „Bez werdyktu” | Missing content must not become `skip` | Research |
| Thumbnails / player | None; „Otwórz na YouTube” | `no-referrer` breaks embeds; no third-party request | Research |
| Tag filter | In (20 most frequent + current) | Cheap; kit lists it | Plan |
| URL params | `q`, `source`, `verdict`, `week`, `tag`, `page`; 50 per page | English identifiers; server-rendered, no client JS | Plan |
| 404 | Existence check in `src/proxy.ts` for signed-in `/items/<id>` (C), else 200 not-found UI (B), recorded in P5 | With Cache Components a page-level check keeps 200; the docs point to Proxy (plan review F1) | Plan review |
| Channel labels | Moved to bundle-safe `summarise/channel-label.ts` | `input.ts` cannot be bundled into the portal | Research |
| Phases | Six (impl, tdd, impl, impl, impl, e2e); seed extension in P3 | ≤ ~3 new UI components per phase; data for visual checks early | Plan |

## Scope

**In scope:** classifier extraction and parity; item read model and query contract; `/items` list with filters,
search, count, pager, empty states; `/items/[id]` detail and not-found; nav „Materiały”; E2E seed extension and specs.

**Out of scope:** any write (retry, chat, shares); transcript full-text search; thumbnails/embed; „Digesty”; listing
non-accepted items; proxy gate rules (only the signed-in item 404 check is added), Caddy, image, deploy changes; edits to `context/foundation/` test docs.

## Architecture / Approach

`src/core/db/item-browse.ts` holds the only new SQL (rows without text, one row, week list) →
`src/core/status/items.ts` runs one read pass, classifies each row with the extracted classifiers, maps labels
(`channels.json`, `blogLabel`), filters, folds, sorts and pages in memory → server pages in `src/app/items/` render
copied kit components inside Suspense after `connection()` and `requireSession()`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Shared classification (impl, e2e yes) | Classifiers, verdict mapper, counts; dashboard rewired; channel labels moved | `eligible` behaviour drifting — parity test first |
| 2. Item read model (tdd) | Store reads, query parsing, fold, paging, read-only and timing proofs | Dropped/duplicated rows across pages |
| 3. List rows + nav + seed (impl, e2e yes) | `/items` rows in week groups, „Materiały”, every variant seeded | Seed change moving dashboard expectations |
| 4. Filters, pager, empty states (impl, e2e yes) | GET form, count, pager, „no items” vs „no match” | DESIGN-GAP copy |
| 5. Detail + not-found + seam sweep (impl, e2e yes) | `/items/[id]`, 404 placement, follow-ups, AGENTS.md | 404 status under Cache Components |
| 6. Items E2E (e2e) | `items-browse-matches-engine`, `items-only-after-login` specs | Specs copying seed literals instead of engine reads |

**Prerequisites:** S-01, S-02 shipped (main `5427696`); E2E on (Playwright, ports 3102/3103).
**Estimated effort:** six phase steps of one agent each.

## Open Risks & Assumptions

- A page-level 404 is impossible under `cacheComponents` (docs); the proxy answers it (C), variant B is a recorded deviation (`[human]` 5.10 f).
- VPS cold-cache timings unmeasured; `[human]` 5.11 after the deploy.
- DESIGN-GAP copy 1–8 and S-02 row 5.10 await owner acceptance (`[human]` 5.9).

## Success Criteria (Summary)

- The owner finds any accepted item by source, verdict, week, tag or a word from its title or summary, on a phone too.
- The item page shows the summary, verdict, source link and transcript, or why they are missing.
- List, filters and detail match the engine's own data, under 1 s, and never without a session.
