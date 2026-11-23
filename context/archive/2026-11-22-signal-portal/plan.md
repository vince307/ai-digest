# signal-portal Implementation Plan

## Overview

Non-roadmap change `fix:signal-portal` (run `2026-11-22-signal`, owner request 2026-11-22, second of two changes; the
first, `signal-landing`, shipped as PR #103, `main` at `b9bfae7`): the logged-in portal takes the owner-accepted Signal
package (`designs/signal/`, local-only, read-only, never referenced from code) in its narrowed scope — shared
components and the `AppShell`/sidebar, Przegląd (`/`), Materiały (`/items`, incl. the ≤540 px „Filtry” toggle,
removable chips, the tldr line and YouTube thumbnails), item detail + chat (`/items/[id]`; the share page only by
inheritance), and the F2 dark `--border-strong` fix. Źródła, Ustawienia and prompts are the next change
`signal-portal-settings` (orchestrator decision, `change.md` decision 10). No database, store, route handler, Server
Action, query parameter or proxy change.

## Current State Analysis

From `research.md` (authoritative; not re-explored):

- **Tokens** (`src/app/globals.css`): Signal colours are in (signal-landing P1). Missing: `--radius-sm` 6 px (today
  `--radius-sm` = `--radius-md` = 10 px; `rounded-sm` has 0 uses), a dialog shadow (only `--shadow-card`), breakpoints
  540/800/1150 (Tailwind defaults apply), sidebar 224/190 (today `--spacing-sidebar: 232px`), active-nav values
  (`--nav-active` dark `#1c1e2c`), F2 (`.dark --border-strong #655b77`, 2.87:1 on `--surface`).
- **Shared components**: `Card`/`StatTile` are `rounded-2xl … shadow-card`; `Button` base `rounded-md`; `BrandMark`
  a flat `bg-accent` tile; two icon modules (`reading-desk/icons.tsx`, `src/app/dashboard/icons.tsx`); favicon
  `src/app/icon.svg` in Reading Desk colours; `EmptyState` has a fixed heading level and `max-w-[68ch]`.
- **Shell** `AppShell`: `md:` (768) switch, mobile two-row grid with the `grid-cols-[minmax(0,1fr)_auto]` exception,
  label „Menu”, active row without a marker, outline „Wyloguj”; „Wyloguj” off-screen at 400 px (item-browse
  follow-up #9). No skip link.
- **Przegląd** `src/app/page.tsx` `Dashboard`: four boxed `StatTile`s, `RunSummary` with boxed `ROW`s,
  `QueueSentences` (the first sentence and the waiting sentence are asserted verbatim by
  `run-and-source-status.spec.ts`), `SourceList`, `ManualRun`, `UsageCard`. `counts.watch` equals the list total of
  `/items?verdict=watch&week=none` (research § 3: pending videos never yield `watch`).
- **Materiały**: `Filters` (GET form `role=search` „Filtry materiałów”), `ItemRow` with four bracketed exceptions, no
  thumbnail, `Pager` with a private `href` builder; `ItemView` carries `tldr`, `state`, `kind`, `durationSec`; a
  video's `id` is its YouTube id. No CSP; Caddy sends `Referrer-Policy: no-referrer`.
- **Detail + chat**: three `max-w-[68ch]` in `item-detail.tsx`, two columns from `xl:` (1280); user and assistant
  messages look alike.
- **Guards**: `scripts/ui-literals.test.ts` `EXCEPTIONS` — a stale entry fails the test, so each entry leaves in the
  same commit that removes its literal; `src/app/globals-tokens.test.ts` requires name parity of the two theme blocks.
- No lessons file exists in the foundation folder (checked 2026-11-22); no lesson applied.

## Desired End State

- Every logged-in view sits in the Signal shell: sidebar 224 px (190 px from 800 to 1149 px), active row on the
  lavender tint with a left marker, the theme switch and „Wyloguj” quiet at the bottom; below 800 px a top bar with the
  brand, the theme switch and „Wyloguj” visible at 400 px, links in one scrollable row; a skip link to `#main`.
- Przegląd: one gradient block „N materiał(y/ów) wart(y/ych) Twojej uwagi.” linking to
  `/items?verdict=watch&week=none` (a neutral line when N is 0), a single bordered strip of four metrics, run rows as
  lines, the queue with three verdict counters above the unchanged sentences, compact sources, the production-only
  manual-run and usage panels below.
- Materiały: search + four filters in one panel, removable chips for the applied filters (every width), a „Filtry”
  button at ≤540 px that collapses the fields only after hydration; rows with a 76×48 desaturated thumbnail (icon box
  underneath; blog = document icon), title, the one-sentence tldr (1 line desktop, 2 at ≤540), meta, tags, verdict
  separate from the processing state.
- Detail: the article on a solid reading surface at `max-w-reading`, two columns from 1150 px, calm chat (user message
  on the lavender tint, „Claude” as a mono accent eyebrow, no gradient).
- `src/app/globals.css` is still the one home of literal values; `ui-literals` `EXCEPTIONS` has no `item-row.tsx`,
  `app-shell.tsx` or `max-w-[68ch]` entry; `AGENTS.md` describes the new structure.

Verify: Vitest = baseline (167 files / 3185 tests) + delta, full E2E = baseline 90 + delta, smoke 3100, the visual and
owner rows.

### Key Discoveries:

- `getByLabel(…)` matches `aria-label` too, and Playwright names are case-insensitive substrings: a chip inside the
  `search` form labelled „Usuń filtr Werdykt …” would make `filters.getByLabel("Werdykt")` ambiguous
  (`items.spec.ts`). Chips live outside the form and their names never contain a field label or „Wyczyść filtry”.
- `items.spec.ts` reads the first `<a>` of each `article` as the item link (`listedIds`), compares every `h2` in
  `main` with the week groups and reads the single `role=status` in `main`.
- `StatTile` is a plain `div` (not a region), so renaming its label to „Aktywne źródła” does not collide with
  `region „Źródła”` of `SourceList`.
- Contrast (WCAG, computed for this plan): light `#7250ad` on `--watch-background` `#eee5fc` 4.98:1; dark `#c0a9ff` on
  `#312640` 6.99:1 — the active nav row can use the watch tint with accent text in both themes.
- Tailwind 4 `@theme --breakpoint-*` in rem creates `narrow:`/`nav:`/`wide:` and `max-narrow:` variants without
  bracketed media queries; `w-19`, `h-12`, `min-h-27`, `saturate-35`, `line-clamp-2` need no brackets.

## What We're NOT Doing

- `/sources`, `/settings`, prompts layouts — `signal-portal-settings` (they change here only by inheritance of
  `Card`/`Button`/`Input`/`Textarea`/`FilterSelect`/`SourceRow`/`ConfirmDelete`).
- „Na początek” (top 3 items on the overview), the package's processing-state filter options („W kolejce”, „Brak
  transkryptu”, „Błąd podsumowania”) — read-model changes; DESIGN-GAP / follow-up.
- A YouTube embed/player block on the detail, the package's slogan h1s, the demo strip, the identity block, the
  „↗ Landing page” link (`change.md` decisions 4, 6).
- Remapping `--radius-lg` (would move `settings/preview-pane.tsx`, a next-change file).
- O1 (landing preview tablist semantics) — landing file, left.
- Any edit of `src/proxy.ts`, `src/core/**`, `context/foundation/` (profile § 6 stays `[human]`), the roadmap
  (non-roadmap change), `designs/` (read-only, never committed).
- A client `onError` for thumbnails (research decision 14), a CSP.

## Implementation Approach

Tokens, shared primitives and the shell first, because every later view builds on them and the shell carries the
widest spec surface (P1). Then the pure helpers the views need, test-first, while nothing consumes them (P2). Then the
three views in order of risk: Przegląd (P3, one asserted sentence), Materiały (P4, the densest spec and the only new
client leaf), detail + chat (P5), which also closes the implementation with the docs, follow-ups and the seam sweep.
The browser-only risks are driven last by `/10x-e2e` against the built views (P6).

## Critical Implementation Details

- **Stale exceptions fail.** `scripts/ui-literals.test.ts` fails on an `EXCEPTIONS` entry whose literal is gone and on
  a literal without an entry: the `app-shell.tsx` entry and the `primitives.tsx` `max-w-[68ch]` entry leave in P1, the
  four `item-row.tsx` entries in P4, the `item-detail.tsx` `max-w-[68ch]` entry in P5 — each in the commit that
  removes its literal. The `max-w-[68ch]` entries are built by one `.map` over two files: P1 shrinks that list to
  `item-detail.tsx` only.
- **Queue sentence byte-identical.** `QueueSentences` keeps `"${total} nowych / ${watch} warto obejrzeć / ${skim}
  przejrzeć / ${skip} pomiń[ / ${withoutVerdict} bez werdyktu]"` and the waiting sentence in their own elements; the
  new counters sit in a separate element before them.
- **Chips outside the form, no `h2`, no `status`.** `FilterChips` renders after the `search` form, as a list of links;
  each link's visible text is the value with „×” and its accessible name is „Usuń: <value>” (never containing
  „Werdykt”, „Tydzień”, „Źródło”, „Tag”, „Szukaj w archiwum” or „Wyczyść filtry”). If a value text collides with an
  existing text locator of `items.spec.ts` (e.g. „Warto obejrzeć” after a verdict filter), the spec is scoped to
  `article` in the same phase.
- **Thumb link first.** In `ItemRow` the thumbnail is wrapped in a link to the item (same `href`, `aria-hidden` +
  `tabIndex={-1}` so the title link stays the one keyboard stop) and comes first in the `article`; the title link
  stays found with `.first()` by name — so the thumb link must not carry the title as its name (`aria-hidden`).
- **Filter collapse after hydration only.** `FilterToggle` hides the fields container under `max-narrow:` only when
  its state says collapsed, and the initial server render is expanded; without JS the GET form is fully usable. The
  toggle button itself is `narrow:hidden`.
- **Lint-clean by design (plan review F5).** `ItemThumb` uses a plain `<img>` (not `next/image`, which would need
  `images.remotePatterns` and fetch the thumbnail through our server) with `// eslint-disable-next-line
  @next/next/no-img-element -- <reason>`; `FilterToggle` gets its „mounted” flag without `setState` in an effect
  (`useSyncExternalStore(subscribeNoop, () => true, () => false)`), or follows the `chat/composer.tsx` precedent
  (`eslint-disable-line react-hooks/set-state-in-effect -- <reason>`). No other rule silenced.
- **The filter panel is not a titled `Card` (plan review F6).** A `Card title=…` renders an `h2` and a region: the
  panel is a plain bordered container (or an untitled `Card`), so `main`'s `h2` set stays the week groups.
- **Nav marker without brackets (plan review F8).** Tailwind 4's `before:` variant supplies `content` itself; the
  3×16 px marker is `before:absolute before:w-0.75 before:h-4 before:bg-accent …`, never `before:content-['']`
  (a bracketed value fails ui-literals).
- **Watch link population.** `WatchFeature` links to `/items?verdict=watch&week=none` and shows `counts.watch` only for
  an ok `EngineStatus`; busy/unavailable render nothing (the existing `EngineState` card already says it).

## Phase 1: Foundation and the Signal shell

Driver: impl
Driver why: token values, a primitives restyle and a layout swap whose effect is visual; the guards that pin it (token
parity, ui-literals) already exist and get rows, not a test-first contract.
Full e2e in phase gate: yes

### Overview

The missing Signal tokens enter `globals.css`, the shared primitives and controls take the Signal look, the icon sets
merge, the favicon and brand mark go Signal, and `AppShell` becomes the 224/190 sidebar with an 800 px top bar.

### Changes Required:

#### 1. Before shots (first, before any edit)

**File**: `context/changes/signal-portal/screenshots/before/` (new)

**Intent**: The restyle is reviewed as before/after; the „before” exists only before this phase edits.

**Contract**: `/` (Przegląd), `/items`, one `/items/<seed id>` (item detail with the chat pane) and `/settings`
(unchanged reference) at 1280 and 400 px, stored `light` and `dark` (16 PNGs, `<view>-<width>-<theme>.png`), on the
phase's base commit, through the profile § 9 Playwright fallback (`.claude/skills/10x-autonomous-run/scripts/visual-capture.mjs`,
auth via the `setup` project) on the visual port 3101 over a scratch engine root (absolute path under the scratchpad,
seeded like the E2E root, never `data/`); server killed after. Base sha in handoff §3. If the capture cannot run:
`ARTIFACT GAP: before shots` in handoff §5 and the visual gate rebuilds them from the base sha.

#### 2. Tokens

**File**: `src/app/globals.css`, `src/app/globals-tokens.test.ts`

**Intent**: The values the portal views need, as tokens.

**Contract**: `@theme inline` `--radius-sm: 6px` (md 10, 2xl 16 unchanged); both theme blocks gain `--shadow-dialog`
(dark `0 16px 50px #00000018`, light `0 16px 50px #36234508`), published in `@theme inline`; `@theme`
`--breakpoint-narrow: 33.75rem`, `--breakpoint-nav: 50rem`, `--breakpoint-wide: 71.875rem`; `--spacing-sidebar: 224px`,
new `--spacing-sidebar-narrow: 190px`; `--nav-active` = the watch-background value and `--nav-active-foreground` = the
accent value in both themes; `.dark --border-strong: #6f6585` (F2; 3.35 / 3.58 / 3.47 / 3.05 on surface / background /
sidebar / raised). `globals-tokens.test.ts` gains a row: `--shadow-dialog` in both blocks.

#### 3. Controls and primitives

**File**: `src/components/ui/button.tsx`, `input.tsx`, `textarea.tsx`, `tag-chip.tsx`, `verdict-badge.tsx`;
`src/components/reading-desk/primitives.tsx`, `confirm-delete.tsx`, `brand-mark.tsx`

**Intent**: The Signal look on the existing components, without touching their props' meaning (APP-HANDOFF step 4).

**Contract**: `Button` base `rounded-sm`, `default` on the gradient (`signal-primary`), `outline` = package secondary,
`ghost` = package quiet; `Input`/`Textarea` `rounded-sm bg-background`; `TagChip`/`VerdictBadge` `rounded-sm`, 12 px;
`verdict-badge.tsx` exports `VERDICT_LABELS` (watch/skim/skip) used by the badge (and by `Filters` options — the same
three strings, item-browse follow-up #6); `Card` `rounded-md`, no shadow, optional header row with a bottom border;
`StatTile` drops its own frame when rendered as a strip cell (prop, e.g. `variant="cell"`; default unchanged for other
callers); `EmptyState` gains a heading-level prop (default today's level) and `max-w-reading`; `FilterSelect`
`rounded-sm`; `ConfirmDelete` content `rounded-2xl shadow-dialog` (logic untouched); `BrandMark` gradient tile
(`--gradient-start/end`, glyph `--gradient-foreground`).

#### 4. Icons and favicon

**File**: `src/components/reading-desk/icons.tsx`, `src/app/dashboard/icons.tsx` (deleted), its importers
(`dashboard/run-summary.tsx`, `src/app/page.tsx`, `reading-desk/source-row.tsx`), `src/app/icon.svg`

**Intent**: One icon module; the tab icon in Signal colours (theme-refresh follow-up, signal-landing follow-up).

**Contract**: `CheckIcon`, `XCircleIcon` move into `reading-desk/icons.tsx`; `AlertTriangle` callers use the existing
`AlertTriangleIcon`; the dashboard module is deleted. `icon.svg`: gradient tile + glyph from the Signal mark values
(asset, outside ui-literals scope), title „AI Digest”.

#### 5. AppShell

**File**: `src/components/reading-desk/app-shell.tsx`, `theme-toggle.tsx`

**Intent**: The Signal sidebar and the 800 px top bar; „Wyloguj” visible at 400 px.

**Contract**: `md:` → `nav:`; width `nav:w-sidebar-narrow wide:w-sidebar`; mono eyebrow „TWOJA PRZESTRZEŃ” (replaces
„Menu”); active row `bg-nav-active text-nav-active-foreground` + a 3×16 px `before:` marker in the accent;
`aria-current="page"` kept; `ThemeToggle` and the „Wyloguj” form quiet (`ghost`) at the bottom (`nav:mt-auto`); below
`nav:` a flex bar: brand left, theme + „Wyloguj” right, links in one `overflow-x-auto` nowrap row (the grid and its
`EXCEPTIONS` entry go); `ThemeToggle` label switch `md:` → `nav:`. A skip link „Przejdź do treści” (`sr-only
focus:not-sr-only`) first in the shell, `<main id="main">`. Kept: `nav „Główna nawigacja”`, `NAV_LINKS`, link „AI
Digest”, `max-w-page`, both theme button names.

#### 6. O4: landing login link

**File**: `src/app/landing/landing-header.tsx`

**Intent**: The landing canvas rule must not stay in the document after a client navigation to `/login`.

**Contract**: „Zaloguj” becomes a plain `<a href="/login">` with the inner `<span>Zaloguj</span>` kept (smoke marker
`>Zaloguj<`), `@next/next/no-html-link-for-pages` silenced as in `src/app/global-error.tsx`; `link „Zaloguj”` role and
name unchanged.

#### 7. Exceptions

**File**: `scripts/ui-literals.test.ts`

**Intent**: The guard follows the code.

**Contract**: the `app-shell.tsx` entry is removed; the `max-w-[68ch]` `.map` covers `item-detail.tsx` only.

### Success Criteria:

#### Automated Verification:

- Before shots exist (16 files) or the `ARTIFACT GAP` line is recorded
- `globals-tokens.test.ts` (with the `--shadow-dialog` row) and `scripts/ui-literals.test.ts` (two entries fewer) green; `grep -rn "dashboard/icons" src` finds nothing
- Deliberate breaks, each red then restored: (a) put `max-w-[68ch]` back into `EmptyState` → ui-literals red (no exception any more); (b) delete `--shadow-dialog` from `.dark` → the parity row red. Meta-check: both read the real files, so they prove the code, not a copy; (a) also proves the exception really left
- Gate: lint, typecheck, Vitest = baseline 167 files / 3185 tests + the new rows, build, smoke 3100 (`>Zaloguj<` still served), full E2E = baseline 90 passed, green; ports 3100, 3101, 3102, 3103 free after

#### Manual Verification:

- [visual] Sidebar at 1280, 1000 and 700 px, light and dark: 224 / 190 px / top bar; active row tint + marker; theme switch and „Wyloguj” quiet; at 400 px „Wyloguj” and the theme switch visible and the links scroll in one row; skip link visible on first Tab; F2 border visible on inputs and the `ConfirmDelete` dialog in dark; `/sources` and `/settings` glance (inheritance only, nothing broken)
- [human] Owner accepts F2 (`.dark --border-strong` `#655b77` → `#6f6585`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Pure helpers for the views

Driver: tdd
Driver why: four pure functions with exact outputs (URL order, chip set, id pattern, Polish plural) that P3/P4 consume;
each gets failing rows before any view uses it. Full E2E because `pager.tsx` (rendered UI) moves onto `itemsHref` here
(plan review F1).
Full e2e in phase gate: yes

### Overview

The URL builder, the chip set, the thumbnail URL and the watch-block copy are written test-first; `Pager` moves onto
the shared builder.

### Changes Required:

#### 1. Items URL and chips

**File**: `src/app/items/query-links.ts` (new), `src/app/items/query-links.test.ts` (new), `src/app/items/pager.tsx`

**Intent**: One builder for every `/items` link (pager, chips, the overview block), so the param order never drifts.

**Contract**: `itemsHref(query: Partial<ItemQuery>, overrides?: Partial<ItemQuery>): string` (plan review F4: the overview
calls it with `{ verdict, week }` only) — the merged object's params in the
order q, source, verdict, week, tag, page (page only when > 1), empty/null values dropped, `/items` when none;
`activeFilterChips(query, labels): { key: "source"|"verdict"|"week"|"tag"; label: string; href: string }[]` in the
order source, verdict, week, tag; each `href` = `itemsHref` of the query minus that key with the page reset; labels: source from the
option label passed in (fallback the raw key), verdict from `VERDICT_LABELS` or „Bez werdyktu” for `none`, week via
`formatWeekLabel` or „Jeszcze nie w digeście” for `none`, tag as is; `q` is never a chip (the search field shows it).
`Pager` drops its private `href` and calls `itemsHref`. Rows: empty query → `/items`; full query + page 3 → exact
string; page 1 dropped; each chip's href lacks only its key; `none` labels; Polish characters encoded.

#### 2. Thumbnail URL

**File**: `src/lib/youtube-thumbnail.ts` (new), `src/lib/youtube-thumbnail.test.ts` (new)

**Intent**: The only place that names the thumbnail host; refuses anything that is not a video id.

**Contract**: `youtubeThumbnailUrl(id: string): string | null` → `https://i.ytimg.com/vi/<id>/mqdefault.jpg` when `id`
matches `/^[A-Za-z0-9_-]{1,64}$/` and does not start with `post-`, else `null`. Rows: a real-shaped id; `post-<hex>`;
`""`; `../x`; `a/b`; a 65-char id.

#### 3. Watch-block copy

**File**: `src/app/dashboard/watch-copy.ts` (new), `src/app/dashboard/watch-copy.test.ts` (new)

**Intent**: Polish plural of the gradient block's headline.

**Contract**: `watchHeadline(n: number): string` — 1 „1 materiał wart Twojej uwagi.”, 2–4 and 22–24 (not 12–14)
„N materiały warte Twojej uwagi.”, otherwise „N materiałów wartych Twojej uwagi.”; `WATCH_EMPTY` the neutral line for
0 („Na razie nic nie ma werdyktu „Warto obejrzeć”.”, DESIGN-GAP comment: copy ours). Rows: 1, 2, 4, 5, 12, 13, 21,
22, 25, 112.

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red (missing modules), green after; `pager.tsx` has no local URL builder
- Deliberate breaks, each red then restored: (a) swap `week` and `verdict` in `itemsHref` → the exact-string row red; (b) drop the `post-` refusal → the post-id row red; (c) treat 12 like 2 → the 12 row red. Meta-check: (a) also covers `Pager`, which now calls the same function, so the pager's links are proven by the same row
- Gate: lint, typecheck, Vitest = P1 count + 3 files and their rows, build, smoke 3100, full E2E = P1 count, green; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] `query-links.ts` imports from `src/core` only the `ItemQuery` type and the pure `formatWeekLabel` (as `filters.tsx` does) and no client leaf imports it; `src/lib/youtube-thumbnail.ts` imports nothing and is client-safe

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: Przegląd

Driver: impl
Driver why: a composition of existing read models into a new layout; its asserted text is covered by the existing
`run-and-source-status.spec.ts`, and the new browser risk (count = list) is driven in P6.
Full e2e in phase gate: yes

### Overview

The overview gets the gradient watch block, one metric strip, line-separated runs, queue counters and secondary
production panels.

### Changes Required:

#### 1. Watch block

**File**: `src/app/dashboard/watch-feature.tsx` (new, server)

**Intent**: The one gradient highlight of the page (DESIGN.md „Przegląd”).

**Contract**: `WatchFeature({ watch }: { watch: number })`: for `watch > 0` a `signal-feature` surface, `rounded-2xl
border-border-strong`, sparkle icon, `watchHeadline(watch)` as a `p` (not a heading, so the page's heading set is
unchanged), helper line „Przejdź od nowości do czegoś, co możesz wykorzystać w pracy.” and a `Link` „Zobacz wybór →”
(`signal-primary` button look) to `itemsHref({ verdict: "watch", week: "none" })`; for 0 one muted line `WATCH_EMPTY`.
Rendered by `Dashboard` only for an ok `EngineStatus`.

#### 2. Metric strip

**File**: `src/app/dashboard/metric-strip.tsx` (new, server), `src/app/page.tsx`

**Intent**: Four metrics in one bordered strip, package order.

**Contract**: `MetricStrip({ children })`: `rounded-md border bg-surface`, four cells with dividers, 2×2 below `nav:`,
1 column below `narrow:` only if the value wraps (visual); `page.tsx` renders Następny digest · Do następnego digestu
· Ostatni digest · Aktywne źródła as `StatTile variant="cell"`, every placeholder state (`PLACEHOLDER`,
`LastDigestTile`, `SourcesTile` details) kept. Eyebrow `WeekLabel` in the mono style; h1 „Przegląd”; optional
secondary link „Wszystkie materiały ↗” to `/items` in the page head.

#### 3. Runs, queue, sources, production panels

**File**: `src/app/dashboard/run-summary.tsx`, `queue-sentences.tsx`, `source-list.tsx`,
`src/components/reading-desk/source-row.tsx`, `src/app/page.tsx`

**Intent**: Lines instead of boxes (item-browse follow-up #10), counters with sign + text, sources secondary.

**Contract**: `RunSummary` keeps `Card title="Ostatnie przebiegi" role="status"`, `KINDS`, `detailLines`; `ROW` box
removed, rows 48–56 px with `divide-y`, app tag mono, secondary, right-aligned. `QueueSentences` gains a row of three
`VerdictBadge`-look counters (`<VerdictBadge>` + count, separate element) before the unchanged sentences. `SourceList`/
`SourceRow` compact (props unchanged; texts „OK”, „Błąd”, „Brak wpisów”, „Jeszcze nie sprawdzono” unchanged). Layout:
runs | queue + sources two columns from `nav:`, one column below; `ManualRun` card and `UsageCard` below as secondary
panels, behaviour untouched (DESIGN-GAP comment: production-only, no Signal layout).

### Success Criteria:

#### Automated Verification:

- `run-and-source-status.spec.ts`, `manual-run.spec.ts`, `usage.spec.ts`, `seed.spec.ts` green unchanged
- Deliberate break: render the counters row inside the first queue sentence between its first and second term (so „… nowych / Warto obejrzeć 3 … / N warto obejrzeć” no longer contains the asserted run) → `run-and-source-status.spec.ts` red on the sentence; restore. Meta-check: the spec uses `toContainText` (a substring), so counters merely prepended inside the same element would stay green — only a break inside the sentence proves it (plan review F2); the spec reads the rendered `main` with numbers from `support/engine-expected.ts`, so it proves the sentence in the real page
- Gate: lint, typecheck, Vitest = P2 count (no new test file), build, smoke 3100, full E2E = P1 count, green; ports free after

#### Manual Verification:

- [visual] Przegląd at 1280 and 400 px, light and dark, against `designs/signal/screenshots/overview-dark.jpg` / `overview-light.jpg`: gradient block (and the 0 state through a seed with no watch item, or noted as not reachable), metric strip (2×2 at 400), run lines, queue counters, sources, manual-run and usage panels; engine busy and unavailable states keep their placeholders
- [human] Owner accepts the 0-watch neutral line (DESIGN-GAP copy) and the „Aktywne źródła” label

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Materiały

Driver: impl
Driver why: a row redraw, a filter panel and one client toggle whose behaviour is visual or browser-level; the pure
parts were proven in P2 and the browser risks are driven in P6.
Full e2e in phase gate: yes

### Overview

One filter panel with chips and the ≤540 toggle; rows with the thumbnail, the tldr line and the state separate from
the verdict; the four `item-row.tsx` exceptions leave.

### Changes Required:

#### 1. Thumbnail

**File**: `src/components/reading-desk/item-thumb.tsx` (new, server)

**Intent**: 76×48 desaturated YouTube image over the icon box; blog = document icon, no fake thumbnail.

**Contract**: `ItemThumb({ id, kind })`: a `w-19 h-12` (`max-narrow:w-11.5 max-narrow:h-10`) `rounded-sm border` box
with `VideoIcon`/`FileTextIcon`; for a video with a non-null `youtubeThumbnailUrl(id)` an absolutely positioned `<img
alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer">` `object-cover saturate-35
group-hover:saturate-100` with a `--motion-fast` transition over it. No client code.

#### 2. Row

**File**: `src/components/reading-desk/item-row.tsx`, `scripts/ui-literals.test.ts`

**Intent**: The package's „Archiwum — wariant do wdrożenia” row.

**Contract**: `article.group` flex row, `min-h-27`, line separators inside one bordered panel (the list wrapper in
`items/page.tsx`); first child the thumb link (see Critical Implementation Details), then title link, the tldr
(`line-clamp-1 max-narrow:line-clamp-2`) only for `ready`, else the existing state texts as a quiet line with the
warning icon (never a verdict); meta `source · Film · mm:ss · date` / `Artykuł[ · tylko fragment wpisu]`; tags;
`VerdictBadge` on the right (under the meta at ≤540). The four `item-row.tsx` `EXCEPTIONS` entries are removed.

#### 3. Filter panel, toggle and chips

**File**: `src/app/items/filters.tsx`, `src/app/items/filter-toggle.tsx` (new, `"use client"`),
`src/app/items/filter-chips.tsx` (new, server), `src/app/items/page.tsx`

**Intent**: Search + four filters in one panel; the ≤540 „Filtry” button; removable chips at every width.

**Contract**: `Filters` keeps the GET form `role="search" aria-label="Filtry materiałów"`, `key`, the four
`FilterSelect`s, „Filtruj” button and the „Wyczyść filtry” link; the search label may become `aria-label="Szukaj w
archiwum"` with a search icon; verdict options from `VERDICT_LABELS` + „Bez werdyktu”. `FilterToggle({ controls,
children? })`: button „Filtry” `aria-expanded`/`aria-controls`, `narrow:hidden`, collapse applied only after mount
(initial render expanded), imports nothing from `src/core`. `FilterChips({ chips })` renders `activeFilterChips(...)`
after the form as a `ul aria-label="Zastosowane filtry"` of links (Critical Implementation Details), nothing when empty.
`page.tsx` passes source option labels from `list.sources`; the `status` count, week `h2`s and `Pager` unchanged.

#### 4. Specs touched by the copy

**File**: `tests/e2e/items.spec.ts` (only if needed)

**Intent**: Keep the gate green in this phase if a chip text duplicates an asserted text.

**Contract**: a page-wide text locator that now also matches a chip is scoped to `main.getByRole("article")`; no
assertion is weakened or removed.

### Success Criteria:

#### Automated Verification:

- `items.spec.ts`, `item-page.spec.ts`, `seed.spec.ts` green; `scripts/ui-literals.test.ts` green with the four `item-row.tsx` entries removed; `grep -n "src/core" src/app/items/filter-toggle.tsx` finds nothing
- Deliberate break: render an `h2` „Filtry” in `FilterChips` before its empty-list return (so it also renders on the unfiltered `/items`, the only state where the spec compares headings) → `items.spec.ts` red on the week-heading comparison; restore. Meta-check: an `h2` only inside the non-empty branch would stay green (plan review F3); this proves that the spec guards the „no extra `h2` in `main`” rule against the new component, in the real page
- Gate: lint, typecheck, Vitest = P3 count, build, smoke 3100, full E2E = P1 count (± a scoped locator, same test count), green; ports free after

#### Manual Verification:

- [visual] Materiały at 1280 and 400 px, light and dark, against `items-dark.jpg` / `items-mobile.jpg`: panel, filters open and closed at 400 px, chips (one and several), rows with thumbnails (and the fallback icon when the image fails), the tldr line clamp, the three non-ready state lines, a blog row, empty result, error/unavailable state, loading state; long titles wrap without horizontal scroll
- [human] Owner accepts the thumbnails decision: one request to `i.ytimg.com` per visible video row from the owner's browser (no referrer)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 5: Item detail, chat, docs and the seam sweep

Driver: impl
Driver why: a restyle of the detail and chat plus rule-file prose and greps; the asserted names are covered by the
existing detail/chat/share specs.
Full e2e in phase gate: yes

### Overview

The detail reads on a solid surface at `max-w-reading`, two columns from 1150 px, calm chat; then `AGENTS.md`,
follow-ups and the sweep close the implementation.

### Changes Required:

#### 1. Detail

**File**: `src/app/items/[id]/page.tsx`, `item-detail.tsx`, `summary-view.tsx`, `scripts/ui-literals.test.ts`

**Intent**: Solid reading surface; reading measure from the token.

**Contract**: `xl:` → `wide:` for the two columns, chat column `wide:max-w-chat`; the article on `bg-surface border
rounded-md p-7 max-narrow:p-5`, prose `text-body`; the three `max-w-[68ch]` → `max-w-reading`; the last `max-w-[68ch]`
`EXCEPTIONS` entry (and its `.map`) removed. Kept: h1 = title, „← Materiały”, „Otwórz na YouTube”/„Otwórz oryginalny
artykuł”, the closed transcript `details`.

#### 2. Chat

**File**: `src/app/items/[id]/chat/chat-pane.tsx`, `message-list.tsx`, `composer.tsx`, `thread-picker.tsx`,
`usage-meter.tsx`

**Intent**: Calm chat: accent on the question, no glow or gradient.

**Contract**: user message `bg-watch-background rounded-md`; „Claude” a mono accent eyebrow, assistant text plain;
controls on the restyled `Button`/`Textarea`. Kept: `region „Rozmowa”`, `list „Historia wątku”`, label „Twoje
pytanie”, buttons and link names, the pane's single `role=status`, `data-chat-*`, „Poprzednie wersje (N)”. Share page
unchanged (inherits).

#### 3. AGENTS.md

**File**: `AGENTS.md`

**Intent**: Rule files match the code (contract line 4).

**Contract**: § Project Structure: `reading-desk/` adds `item-thumb.tsx` `ItemThumb`, icons in one module (dashboard
icons gone); `src/app/items/` adds `query-links.ts` (`itemsHref`, `activeFilterChips`), `filter-toggle.tsx` (the only
client leaf of the list), `filter-chips.tsx`; `src/app/dashboard/` adds `watch-feature.tsx`, `metric-strip.tsx`,
`watch-copy.ts`; `src/lib/youtube-thumbnail.ts` (the one place naming `i.ytimg.com`); the shell's skip link and 800 px
top bar. § Phase 2 web app: breakpoints `narrow`/`nav`/`wide` (540/800/1150) and `--radius-sm` 6 px /
`--shadow-dialog` (dialog only, panels without shadow) as tokens; the „Check `src/components/ui/` and
`reading-desk/`” line names the new shared pieces. The `next dev` managed block untouched.

#### 4. Follow-ups

**File**: `context/changes/signal-portal/follow-ups/review-fixes.md` (new)

**Intent**: What this change leaves, greppable by trigger.

**Contract**: one entry each with a `Trigger:` line — `/sources`, `/settings`, prompts layouts
(`signal-portal-settings`); remap `--radius-lg` to 16 if the settings change wants the full scale
(`signal-portal-settings`); processing-state filter options and „Na początek” (owner asks / a read-model change); O1
preview tablist (next change editing `src/app/landing/product-preview.tsx`); profile § 6 still names the 2026-11-14
board (`[human]`, next `--setup`); thumbnails off if the owner refuses third-party requests (owner word).

#### 5. Seam sweep

**File**: none (greps)

**Intent**: No stale seam between the old and the new.

**Contract**, each with its expected count in handoff §3: no `max-w-[68ch]` under `src/`; no `item-row.tsx`,
`app-shell.tsx` or `68ch` entry in `scripts/ui-literals.test.ts`; no `src/app/dashboard/icons.tsx` and no import of
it; `--spacing-sidebar: 232px` absent; no `md:` in `app-shell.tsx` and `theme-toggle.tsx`; `pager.tsx` defines no URL
builder; `i.ytimg.com` appears only in `src/lib/youtube-thumbnail.ts` (+ its test); no `shadow-card` in `Card` and
`StatTile`; no `designs/` path under `src/`; exactly one definition of `VERDICT_LABELS`; the verdict option strings in
`filters.tsx` come from it.

### Success Criteria:

#### Automated Verification:

- `item-page.spec.ts`, `item-chat.spec.ts`, `team-summary-share.spec.ts`, `usage.spec.ts` green; seam sweep counts recorded
- Deliberate breaks, each red then restored: (a) leave one `max-w-[68ch]` in `item-detail.tsx` after removing the exception → ui-literals red; (b) rename the chat `Card` title to „Czat” → `item-chat.spec.ts` red on `region „Rozmowa”`; (c) run the sweep grep for `max-w-\[68ch\]` on a scratch copy with the literal → it reports the hit. Meta-check: (a)/(b) are product code read by the real guards; (c) proves the grep pattern matches what it guards
- Gate: lint, typecheck, Vitest = P4 count, build, smoke 3100, full E2E = P4 count, green (`team-summary-share.spec.ts:114` clipboard flake: re-run once); ports free after

#### Manual Verification:

- [visual] Item detail at 1280 and 400 px (and 1100 px for the one-column switch), light and dark, against `detail-dark.jpg`: reading surface, summary sections, transcript closed/open; chat states: empty thread, an answer, generating, stopped/paused/error line, the usage meter; share page glance (inheritance only)
- [reviewer] AGENTS.md § Project Structure and § Phase 2 web app match Phases 1–5; follow-ups each carry a `Trigger:`
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha, 40 hex> gate` shows the Vitest summary and the routes, as `.ci-local/62b79bf917797edb596c838d3ceee75476dbc99b/gate.log`: ` Test Files  167 passed (167)`, `      Tests  3181 passed | 4 skipped (3185)` and `├ ◐ /items`; and `--log <ship sha> image` shows `PASS: portal / renders the landing` and `PASS: portal /items redirects to /login` (as the same sha's `image.log`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 6: E2E — the Signal portal in the browser

Driver: e2e
Driver why: the 400 px shell, the post-hydration filter collapse, chip removal, the thumbnail fallback and the overview
count = list total exist only in a rendered page (built by P1–P5).
Full e2e in phase gate: yes

### Overview

One reviewed spec for the logged-in Signal risks, on the `chromium` project with the saved session.

### Changes Required:

#### 1. Spec

**File**: `tests/e2e/signal-portal.spec.ts` (new)

**Intent**: Prove what only the browser shows; model on `tests/e2e/items.spec.ts` and `seed.spec.ts`.

**Contract** (titles prefixed `signal-portal:`; every test routes `https://i.ytimg.com/**` to `abort()` so the suite
stays off the internet):
- at a 400×800 viewport: `button „Wyloguj”` and the theme button are in the viewport, `nav „Główna nawigacja”` links
  reachable; no horizontal overflow on `/`, `/items` and an item page (`scrollWidth <= clientWidth` on `html`); the
  first Tab focuses „Przejdź do treści”.
- at 400 px on `/items`: after hydration the fields are hidden and „Filtry” has `aria-expanded="false"`; clicking it
  shows `getByLabel("Werdykt")`; with JavaScript disabled (a new context with `javaScriptEnabled: false` and the saved
  storage state) the fields are visible and the form submits.
- chips at 1280 px: after filtering by verdict and tag, two chips; clicking „Usuń: <tag>” keeps the verdict param and
  drops the tag (URL and the select value).
- thumbnail fallback: a video row's icon is visible with the image aborted, and the `img` has `alt=""` and
  `referrerpolicy="no-referrer"`; a blog row has no `img`.
- the overview block's number equals the `status` count of the list it links to (click „Zobacz wybór →”).

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/signal-portal.spec.ts` green
- Deliberate breaks, each red then restored: (a) hide the „Wyloguj” form below `nav:` → the 400 px row red; (b) make `FilterToggle` start collapsed on the server render → the no-JS row red; (c) drop `query.verdict` from a chip's href → the chip row red; (d) render `ItemThumb` without the icon under the image → the fallback row red; (e) link the block to `/items?verdict=watch` → the count row red if the seed holds a claimed watch item, else the meta-check records that the row cannot tell the two links apart on this seed. Meta-check: (a)–(d) change product code read through the page, so the spec proves the rendered portal
- Full suite `pnpm exec playwright test` = P5 count + the new tests, green; ports 3102 and 3103 free after
- Gate: lint, typecheck, Vitest = P5 count, build, smoke 3100 green

#### Manual Verification:

- [reviewer] Spec follows `.claude/skills/10x-e2e/references/e2e-quality-rules.md`: role/text locators, no fixed sleeps, no network beyond the app
- [human] Owner accepts the portal look (both themes, 1280 and 400 px, all touched views)

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Token parity row (`--shadow-dialog`); ui-literals with five fewer exceptions in total; `itemsHref`,
  `activeFilterChips`, `youtubeThumbnailUrl`, `watchHeadline`.

### Integration Tests:

- Smoke `scripts/portal-local.sh smoke 3100` over the real build in every phase (`>Zaloguj<` after O4).

### E2E:

- Existing specs stay green unchanged except a possible `article` scoping in `items.spec.ts` (P4); new
  `signal-portal.spec.ts` (P6).

### Manual Testing Steps:

1. Visual gate: P1 shell widths, P3 overview, P4 items matrix, P5 detail + chat, against the before shots and the
   package screenshots, light and dark.
2. Owner: F2, 0-watch copy, thumbnails, the portal look.

## Performance Considerations

One client leaf (`FilterToggle`); thumbnails are lazy, `mqdefault` (~10 KB each, at most a page of rows); no new font,
no new server read (the overview block uses `counts.watch` already read).

## Migration Notes

None: no database, store, route or Server Action. Rollback to `b9bfae7` restores the old look.

## References

- Research: `context/changes/signal-portal/research.md`; identity, claims and decisions: `context/changes/signal-portal/change.md`
- Package (local-only, read-only): `designs/signal/APP-HANDOFF.md`, `DESIGN.md`, `DIRECTION.md`, `dist/app/app.css`,
  `dist/app/tokens.css`, `dist/mark.svg`, `screenshots/overview-dark.jpg`, `overview-light.jpg`, `items-dark.jpg`,
  `items-mobile.jpg`, `detail-dark.jpg`
- Run contract: `context/runs/2026-11-22-signal/agent-contract.md`
- Format example: `context/archive/2026-11-22-signal-landing/plan.md`
- CI logs cited: `.ci-local/62b79bf917797edb596c838d3ceee75476dbc99b/gate.log`, `image.log`

## Open Risks & Assumptions

- P1 touches every logged-in view at once (shell + primitives); the full E2E gate and the 1280/1000/700/400 visual
  rows are the net. If the agent nears its context limit it writes the handoff and returns `NEEDS_CONTINUATION`.
- With fake seed ids, i.ytimg answers a grey placeholder or nothing; the P6 spec aborts the host, the visual gate
  checks both looks.
- `#6f6585` and the thumbnails can be vetoed by the owner; both are one-token / one-component reversals.
- A chip text may duplicate an asserted text; P4 scopes the spec locator to `article`, never weakens it.
- The P6 count row may not distinguish `week=none` from the archive-wide link on this seed (recorded by its
  meta-check).

## Known risks (plan review)

- `theme.spec.ts` reaches the theme switch with at most 10 Tabs (skip link, brand, four nav links, switch = 7 after
  P1). Any new focusable before the switch in the shell (a link in the eyebrow, a top-bar control) eats the margin
  (plan review F7).
- P1 is the widest phase (≈20 files, 16 before shots, 0 new components); kept whole — it is class swaps over existing
  guards. On context pressure the agent returns `NEEDS_CONTINUATION` (plan review F9).

## Autonomous decisions

- **Six phases impl, tdd, impl, impl, impl, e2e; docs + seam sweep folded into P5** (step prompt ordering: docs and
  the sweep in the last impl phase, E2E alone after it). Rejected: research's P6 „seam sweep + E2E + docs” as one e2e
  phase. Would change: plan review asking for a separate docs phase (7 phases).
- **0-watch state: a neutral muted line** (`WATCH_EMPTY`, copy ours, DESIGN-GAP), not hiding the block. Why: the owner
  sees that the block exists and why it is empty; DESIGN.md calls for a neutral „Nic nie czeka” tone. Would change:
  owner preferring nothing at 0.
- **Chips at every width** (package shows `#active-filters` whenever non-empty), not only ≤540. Why: one rendering
  path and E2E at 1280 can prove removal. Would change: owner finding them noisy on desktop.
- **Skip link added in `AppShell`** (DIRECTION.md asks). Why: cheap, no spec counts links globally. Would change: a
  spec or owner objecting.
- **Chip accessible name „Usuń: <value>”, outside the form** — rejected „Usuń filtr Werdykt …” (collides with
  `getByLabel("Werdykt")`). Would change: nothing short of the spec moving off `getByLabel`.
- **Thumbnails in scope** with `no-referrer`, lazy, `alt=""`, icon underneath (`change.md` decision 5, research
  decision 14); owner `[human]` row. Would change: owner refusing third-party requests → `ItemThumb` icon-only.
- **F2 `#6f6585`** (research). Would change: owner veto → keep `#655b77` and record the contrast gap.
- **New components**: P1 0, P3 2 (`WatchFeature`, `MetricStrip`), P4 3 (`ItemThumb`, `FilterToggle`, `FilterChips`),
  P5 0 — within the ≤3 per phase rule. Rejected: a strip variant inside `page.tsx` only (harder to reuse) — `MetricStrip`
  is a wrapper only.
- **Helper locations**: `src/app/items/query-links.ts` (server-only users), `src/lib/youtube-thumbnail.ts` (client-safe,
  in Vitest's `src/lib/**`), `src/app/dashboard/watch-copy.ts`. Would change: a client leaf needing `itemsHref` → move
  it to `src/lib/`.
- **Before shots: 16 PNGs incl. `/settings` unchanged** (step prompt); taken by P1 before its first edit on a scratch
  root. Would change: the visual gate preferring to rebuild the base sha.
- **Active nav row on `--watch-background` + accent text** (contrast 4.98 light / 6.99 dark, computed here). Would
  change: owner preferring the old `--nav-active` tint.
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run
  (contract rule 1); answers from research, `change.md`, the handoff and the step prompt.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Foundation and the Signal shell

#### Automated

- [x] 1.1 Before shots exist (16 files) or the ARTIFACT GAP line is recorded — 0141de2
- [x] 1.2 globals-tokens.test.ts (shadow-dialog row) and ui-literals.test.ts (two entries fewer) green; no dashboard/icons import — 0141de2
- [x] 1.3 Deliberate breaks: max-w-[68ch] back in EmptyState, --shadow-dialog removed from .dark — each red then restored — 0141de2
- [x] 1.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline 90 green; ports free — 0141de2

#### Manual

- [x] 1.5 [visual] Sidebar at 1280/1000/700 px and top bar at 400 px, light and dark; Wyloguj visible at 400; skip link; F2 border visible; /sources and /settings glance — visual gate 6afe7d7 (sidebar labels fixed)
- [x] 1.6 [human] Owner accepts F2 (.dark --border-strong #655b77 → #6f6585) — decyzja właściciela 2026-11-23: F2 #6f6585 przyjęte

### Phase 2: Pure helpers for the views

#### Automated

- [x] 2.1 New rows written first, seen red, green after; pager.tsx has no local URL builder — 843336d
- [x] 2.2 Deliberate breaks: itemsHref param order, post- refusal, plural of 12 — each red then restored — 843336d
- [x] 2.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — 843336d

#### Manual

- [x] 2.4 [reviewer] query-links.ts imports only the ItemQuery type and formatWeekLabel from src/core, no client leaf imports it; youtube-thumbnail.ts client-safe — impl-review b185faa

### Phase 3: Przegląd

#### Automated

- [x] 3.1 run-and-source-status, manual-run, usage, seed specs green unchanged — 91de546
- [x] 3.2 Deliberate break: counters between the first and second term of the queue sentence → run-and-source-status.spec red; restored — 91de546
- [x] 3.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — 91de546

#### Manual

- [x] 3.4 [visual] Przegląd at 1280 and 400 px, light and dark: gradient block (+0 state), metric strip, run lines, queue counters, sources, manual-run and usage panels, busy/unavailable — visual gate 6afe7d7 (busy not reachable without a write lock: unavailable shown, busy code-reviewed)
- [x] 3.5 [human] Owner accepts the 0-watch neutral line and the Aktywne źródła label — decyzja właściciela 2026-11-23: przyjęte w ocenie całego wyglądu

### Phase 4: Materiały

#### Automated

- [x] 4.1 items, item-page, seed specs green; ui-literals green without the four item-row entries; filter-toggle.tsx imports no src/core — aa951ce
- [x] 4.2 Deliberate break: h2 in FilterChips before its empty return → items.spec red; restored — aa951ce
- [x] 4.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — aa951ce

#### Manual

- [x] 4.4 [visual] Materiały at 1280 and 400 px, light and dark: panel, filters open/closed at 400, chips, thumbnails and fallback, tldr clamp, state lines, blog row, empty/error/loading, long titles — visual gate 6afe7d7 (loading state not captured: streams for milliseconds locally)
- [x] 4.5 [human] Owner accepts the thumbnails decision (i.ytimg.com requests from the browser, no referrer) — decyzja właściciela 2026-11-23: miniatury z i.ytimg.com zostają
- [x] 4.6 Orchestrator addition: desktop AppShell sidebar fills the full page height (nav column stretches, content sticky h-dvh); / and /items checked at 1280 on long pages, <=800 px top nav unchanged — aa951ce

### Phase 5: Item detail, chat, docs and the seam sweep

#### Automated

- [x] 5.1 item-page, item-chat, team-summary-share, usage specs green; seam sweep counts recorded — 7a74917
- [x] 5.2 Deliberate breaks: leftover max-w-[68ch], chat region renamed, sweep grep on a scratch copy — each red then restored — 7a74917
- [x] 5.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — 7a74917

#### Manual

- [x] 5.4 [visual] Item detail at 1280, 1100 and 400 px, light and dark: reading surface, summary, transcript, chat states, usage meter; share page glance — visual gate 6afe7d7
- [x] 5.5 [reviewer] AGENTS.md § Project Structure and § Phase 2 web app match Phases 1–5; follow-ups carry Trigger lines — impl-review b185faa
- [ ] 5.6 [reviewer] (CI at ship) ci-local gate log shows the Vitest summary and ├ ◐ /items; image log shows PASS: portal / renders the landing and PASS: portal /items redirects to /login
- [x] 5.7 Orchestrator addition (a): the four /items filter selects fill their grid column (FilterSelect w-full), checked at 1280 and 400 px — 7a74917
- [x] 5.8 Orchestrator addition (b): YouTube's 120 px placeholder hides the thumbnail image and the row keeps its icon (ThumbImage, isPlaceholderThumbnail; items.spec thumbnail test red without the check) — 7a74917

### Phase 6: E2E — the Signal portal in the browser

#### Automated

- [x] 6.1 signal-portal.spec.ts green — 0d9b3c8
- [x] 6.2 Deliberate breaks: Wyloguj hidden below nav, toggle collapsed on server render, chip href drops verdict, thumb without icon, block linked archive-wide — each red then restored (or meta-check recorded) — 0d9b3c8
- [x] 6.3 Full suite P5 count + new tests green; ports 3102 and 3103 free — 0d9b3c8
- [x] 6.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green — 0d9b3c8

#### Manual

- [x] 6.5 [reviewer] Spec follows e2e-quality-rules: role/text locators, no fixed sleeps, no network beyond the app — impl-review b185faa
- [x] 6.6 [human] Owner accepts the portal look (both themes, 1280 and 400 px, all touched views) — decyzja właściciela 2026-11-23: wygląd portalu przyjęty
