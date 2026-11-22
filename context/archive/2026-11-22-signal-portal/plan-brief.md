# Signal restyle of the logged-in portal — Plan Brief

> Full plan: `context/changes/signal-portal/plan.md`
> Research: `context/changes/signal-portal/research.md`

## What & Why

The owner accepted the Signal design package (2026-11-22). The landing already wears it (`signal-landing`, PR #103);
this change brings the daily-use logged-in views — shell, Przegląd, Materiały, item detail + chat — onto the same
look, so the portal reads as one product: compact lists, one gradient highlight, solid reading surfaces.

## Starting Point

Signal colours are already in `src/app/globals.css` on the existing role names. The shell, primitives and views still
have the Reading Desk shape: 232 px sidebar switching at 768 px, boxed tiles with shadows, no thumbnails, a 1280 px
detail split, literal `max-w-[68ch]` and grid values held by `ui-literals` exceptions.

## Desired End State

A 224/190 px sidebar with an 800 px top bar that keeps „Wyloguj” visible on a phone; an overview with a gradient
„N materiałów wartych Twojej uwagi” block linking to the matching list, one metric strip and line-separated runs; a
Materiały list with one filter panel, removable chips, a „Filtry” toggle at ≤540 px, desaturated YouTube thumbnails and
the one-sentence summary per row; a detail on a solid 68ch surface with a calm chat. No behaviour, route or data
change; every E2E-asserted name stays.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
|---|---|---|---|
| Scope | shell + primitives, Przegląd, Materiały, detail + chat, F2; settings/sources/prompts → `signal-portal-settings` | ~6-phase ceiling; settings carry the densest spec | Research (orchestrator split) |
| Radius | only `--radius-sm` → 6 px | 0 current uses, nothing moves by itself | Research |
| Breakpoints | `narrow` 540 / `nav` 800 / `wide` 1150 as `@theme` tokens | no bracketed media queries | Research |
| F2 dark border | `#6f6585` (≥3:1 on all four dark surfaces) | `#655b77` fails 3:1 on surface | Research; owner may veto |
| Overview link | `/items?verdict=watch&week=none` | equals `counts.watch` (next digest) | Research |
| 0 watch items | neutral muted line, copy ours (DESIGN-GAP) | owner sees why it is empty | Plan |
| Chips | every width, outside the search form, name „Usuń: <value>” | avoids `getByLabel("Werdykt")` collisions | Plan |
| ≤540 toggle | client leaf, collapses after hydration | GET form works without JS; E2E runs at 1280 | Research |
| Thumbnails | `i.ytimg.com` `mqdefault`, lazy, no-referrer, icon underneath | data exists; owner row decides | Research; owner row |
| Skip link | added to `AppShell` | DIRECTION.md asks; no spec counts links | Plan |
| Docs + seam sweep | folded into P5 (last impl phase); E2E alone in P6 | run ordering rule | Step prompt |

## Scope

**In scope:** tokens (radius-sm, `--shadow-dialog`, breakpoints, sidebar widths, nav-active, F2); `Button`, `Input`,
`Textarea`, `TagChip`, `VerdictBadge` (+ `VERDICT_LABELS`), `Card`, `StatTile`, `EmptyState`, `FilterSelect`,
`ConfirmDelete`, `BrandMark`; icon merge; favicon; `AppShell`; O4 landing login link; Przegląd; Materiały; detail +
chat; AGENTS.md; follow-ups; one new E2E spec.

**Out of scope:** `/sources`, `/settings`, prompts layouts; „Na początek”; processing-state filters; YouTube embed;
slogan h1s; `--radius-lg` remap; any `src/core`, proxy, route or Server Action change.

## Architecture / Approach

Values only in `globals.css`, views on token utilities. Server components throughout; one new client leaf
(`FilterToggle`). Pure helpers (`itemsHref`, `activeFilterChips`, `youtubeThumbnailUrl`, `watchHeadline`) are proven
test-first before the views use them. New components: `WatchFeature`, `MetricStrip` (P3); `ItemThumb`, `FilterToggle`,
`FilterChips` (P4).

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Foundation and the Signal shell (impl) | tokens, primitives, icons, favicon, `AppShell`, O4, before shots | touches every logged-in view at once |
| 2. Pure helpers (tdd) | URL builder + chips, thumbnail URL, Polish plural | param order drift (Pager moves onto it) |
| 3. Przegląd (impl) | watch block, metric strip, run lines, queue counters | asserted queue sentence must stay byte-identical |
| 4. Materiały (impl) | filter panel, chips, ≤540 toggle, row with thumbnail + tldr | `items.spec.ts` structural rules (first `<a>`, `h2`s, one status) |
| 5. Detail, chat, docs, sweep (impl) | reading surface, calm chat, AGENTS.md, follow-ups, greps | chat names asserted by three specs |
| 6. E2E (e2e) | `signal-portal.spec.ts`: 400 px shell, toggle, chips, thumb fallback, count = list | count row may not separate the two links on this seed |

**Prerequisites:** branch `feat/signal-portal` at `125ddd8`; baseline unit 167 files / 3185 tests, e2e 90 at `b9bfae7`.
**Estimated effort:** 6 implementation steps plus plan review, impl review, visual gate and ship.

## Open Risks & Assumptions

- The owner may veto F2 `#6f6585` or the thumbnails; each is a one-token / one-component reversal.
- Seed ids are fake: i.ytimg returns a placeholder or nothing; the spec aborts the host.
- A chip text may duplicate an asserted text; the spec gets scoped to `article`, never weakened.

## Success Criteria (Summary)

- Each touched view matches the package screenshots in both themes at 1280 and 400 px, with no horizontal scroll.
- The local gate is green at every phase with baseline + delta counts; all existing E2E specs pass unchanged in intent.
- The owner accepts the portal look, F2 and the thumbnails decision.
