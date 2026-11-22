---
date: 2026-11-22T20:16:33+01:00
researcher: Claude (autonomous run 2026-11-22-signal, research step)
git_commit: bd2edcd71d4e2b0fc993116593a142b4d0e76b40
branch: feat/signal-portal
repository: ai-digest
topic: "Signal restyle of the logged-in portal — shell, Przegląd, Materiały, item detail + chat (signal-portal, narrowed scope)"
tags: [research, signal, app-shell, dashboard, items, item-detail, chat, tokens, ui-literals, e2e]
status: complete
last_updated: 2026-11-22
last_updated_by: Claude (autonomous run 2026-11-22-signal)
---

# Research: Signal restyle of the logged-in portal (signal-portal)

**Date**: 2026-11-22T20:16:33+01:00
**Researcher**: Claude (autonomous run 2026-11-22-signal)
**Git Commit**: `bd2edcd` (branch cut from `main` `b9bfae7` + the change-identity commit)
**Branch**: `feat/signal-portal`
**Repository**: ai-digest

## Research Question

How to apply the owner-accepted Signal package (`designs/signal/`, local-only, read-only) to the logged-in portal,
**narrowed by the orchestrator's split decision** to: shared components + `AppShell`/sidebar, Przegląd (`/`),
Materiały (`/items`: filters incl. the ≤540 px „Filtry” button + removable chips, rows with the tldr line,
thumbnails), item detail + chat pane (share page only for shared-component consistency), the F2 dark
`--border-strong` fix, E2E + docs. Źródła, Ustawienia and prompts go to the next change `signal-portal-settings`.
Questions 1–7 of the step prompt, plus a coarse phase shape.

## Summary

1. **Tokens.** Colours are done (signal-landing). Missing in `src/app/globals.css`: the 6 px radius step (today
   `@theme inline` `--radius-sm` = `--radius-md` = `var(--radius)` 10 px), Signal breakpoints (no `--breakpoint-*`
   exists, Tailwind defaults apply), sidebar 224/190 (today `--spacing-sidebar: 232px`), a dialog shadow (only
   `--shadow-card`), the active-nav values (today `--nav-active` dark `#1c1e2c`, not the package's `--watch-bg` +
   lavender text) and the F2 value. Recommended minimal remap: **only `--radius-sm` → 6 px** (0 current
   `rounded-sm` uses, so nothing moves by itself), keep `md` 10 / `2xl` 16; controls move to `rounded-sm`, panels to
   `rounded-md` without shadow, feature block + dialog `rounded-2xl` + a new `--shadow-dialog`.
2. **Shell.** `AppShell` is restyle-only: add `--breakpoint-nav: 50rem` (800 px) and `--breakpoint-wide:
   71.875rem` (1150 px) and swap `md:` for `nav:`; width `nav:w-sidebar-narrow wide:w-sidebar`. `NAV_LINKS`,
   `ThemeToggle` and the „Wyloguj” form stay; below 800 px both sit in the top bar's right slot (fixes the item-browse
   follow-up #9). Every asserted name survives.
3. **Przegląd.** All data exists in `readEngineStatus` / `readRunStatus`; `counts.watch` and
   `/items?verdict=watch&week=none` agree on the watch population (they can differ only in pending videos, which are
   never `watch`). One new server component (the gradient watch block). The queue sentence must stay byte-identical
   (`run-and-source-status.spec.ts` asserts it).
4. **Materiały.** `ItemView` carries everything (for a video, `id` **is** the YouTube id). Thumbnail URL
   `https://i.ytimg.com/vi/<id>/mqdefault.jpg`; no CSP anywhere, Caddy sends `Referrer-Policy: no-referrer`. The ≤540
   toggle needs one client leaf; chips are server-rendered links built by a new pure URL helper (the only builder
   today is `Pager`'s private `href`). The row can drop all four bracketed `item-row.tsx` exceptions.
5. **Detail + chat.** Restyle only: reading surface `max-w-reading` (token exists), two columns from 1150 px instead
   of `xl` (1280), user message on the lavender tint, no gradient. Drops 4 `max-w-[68ch]` exceptions.
6. **Phases.** 6 coarse phases: P1 foundation + shell (impl), P2 pure helpers (tdd), P3 Przegląd (impl), P4
   Materiały (impl, 3 new components), P5 detail + chat (impl), P6 E2E + docs (e2e).

## Detailed Findings

### 1. Shared components: restyle vs new; Signal values still missing in `globals.css`

**Present** (signal-landing P1, `src/app/globals.css`): all Signal colour roles on the existing names in
`:root, .light` and `.dark`; `--gradient-start/end/foreground`, `--feature-start/end`, `--highlight-start/end`;
`:root` `--motion-fast: 160ms`, `--motion-ease`; `@theme` `--container-page: 1200px`, `--container-chat: 26rem`,
`--container-reading: 68ch`; component classes `.signal-primary`, `.signal-feature`, `.signal-heading`; global
`:focus-visible` outline (`@layer base`, `--ring` = accent) and the `prefers-reduced-motion` block (animation,
transition, scroll-behavior off). `--input` = `var(--border-strong)`.

**Missing / to change** (values from `designs/signal/dist/app/tokens.css` and `app.css`):

| Need | Today | Proposal |
|---|---|---|
| radius 6 / 10 / 16 | `@theme inline` `--radius-sm`/`--radius-md` = `var(--radius)` (0.625rem), `--radius-lg` 0.75rem, `--radius-xl`/`--radius-2xl` 1rem | set `--radius-sm: 6px` only. Use counts (outside `src/app/landing/`, `.tsx`): `rounded-md` 29, `rounded-lg` 4, `rounded-2xl` 4, `shadow-card` 4, `shadow-none` 3; `rounded-sm`/`-xl`/`-full`/bare `rounded` 0. Remapping `--radius-lg` to 16 would also move `settings/preview-pane.tsx` (2 uses, next change's file) — rejected; `ConfirmDelete` goes `rounded-lg` → `rounded-2xl` instead, and `run-summary.tsx` `ROW` (the 4th `rounded-lg`) disappears with the boxed rows |
| dialog/toast shadow | `--shadow-card` (light two-layer, dark `0 0 #0000`) | new `--shadow-dialog` (dark `0 16px 50px #00000018`, light `0 16px 50px #36234508`) in both theme blocks (`globals-tokens.test.ts` requires the two blocks to declare the same names), published as `--shadow-dialog` in `@theme inline`; `Card`/`StatTile` drop `shadow-card` („Bez cienia na każdym panelu”, DESIGN.md) |
| breakpoints 1150 / 800 / 540 | Tailwind defaults (`md` 768, `lg` 1024, `xl` 1280) | `@theme` `--breakpoint-narrow: 33.75rem` (540), `--breakpoint-nav: 50rem` (800), `--breakpoint-wide: 71.875rem` (1150). In rem so Tailwind 4 sorts them with the defaults; `max-narrow:` gives the ≤540 variant |
| sidebar 224 / 190 | `--spacing-sidebar: 232px` | `--spacing-sidebar: 224px`, new `--spacing-sidebar-narrow: 190px` |
| active nav row | `--nav-active` dark `#1c1e2c` / fg `#f0eef8`; light `#edeafa` / `#7250ad` | package: bg `--watch-bg`, text `--primary`, a 3×16 px left marker in `--primary`. Point `--nav-active` at the watch background value and `--nav-active-foreground` at the accent in both themes (light accent `#7250ad` on `#eee5fc` — compute at plan time; landing research measured `#7250ad` on `#edeafa` ≈ 5.1:1) |
| F2 dark `--border-strong` | `.dark` `#655b77`: 2.87:1 on `--surface` `#14151f`, 3.06 on `--background`, 2.97 on `--sidebar`, 2.61 on `--surface-raised` (WCAG relative luminance, computed this step) | **`#6f6585`**: 3.35 surface, 3.58 background, 3.47 sidebar, 3.05 raised — the only candidate checked that clears 3:1 on all four with margin (`#685e7a` reaches 3.00 on surface only; `#72688a` 3.51/3.75/3.64/3.20). Owner veto at the visual gate. Light `#91869f` unchanged (≈3.5:1 on white) |
| row / thumb sizes | `item-row.tsx` bracketed `min-h-[76px]`, `h-[45px]`, `grid-cols-[80px_…]` | spacing scale covers them without brackets: 108 px = `min-h-27`, 76×48 = `w-19 h-12`, 46×40 (≤540) = `w-11.5 h-10`; `saturate-35` / `hover:saturate-100` are Tailwind 4 number utilities (35 %) — no new token needed |

**Restyle (no new component)** — every file and symbol below exists and is reused (APP-HANDOFF step 4):

- `src/components/ui/button.tsx` (cva `buttonVariants`): base `rounded-md` → `rounded-sm`; `default` variant onto
  the gradient (`signal-primary` / `--gradient-*`, dark text in both themes, APP-HANDOFF step 3); `outline` = package
  `.secondary`; `ghost` = package `.quiet`. `ui/` is **not** scanned by `scripts/ui-literals.test.ts` (it scans
  `src/app/**/*.tsx` and `src/components/reading-desk/*.tsx` only), but tokens are still the rule.
- `ui/input.tsx`, `ui/textarea.tsx`: `rounded-sm`, `bg-background` (package fields sit on `--background`).
- `ui/tag-chip.tsx` `TagChip`, `ui/verdict-badge.tsx` `VerdictBadge`: `rounded-sm`, package pill/tag sizes (12 px
  text). Verdict labels are written twice today (`verdict-badge.tsx` `verdicts` map and the three `<option>`s of
  `src/app/items/filters.tsx` `Filters`): export one `VERDICT_LABELS` from `verdict-badge.tsx` (item-browse
  follow-up #6) — the chips need it too.
- `src/components/reading-desk/primitives.tsx`: `Card` (`rounded-2xl … p-5 shadow-card` → `rounded-md`, no shadow,
  optional header row with a bottom border as in `.panel-head`); `StatTile` (becomes a cell of the metric strip,
  see § 3); `EmptyState` (heading level as a prop — theme-refresh follow-up — and `max-w-[68ch]` → `max-w-reading`);
  `LoadingState`, `FilterSelect` (`rounded-sm`), `SourceAvatar`.
- `reading-desk/confirm-delete.tsx` `ConfirmDelete`: content `rounded-lg` → `rounded-2xl` + `shadow-dialog`; logic
  untouched (the Źródła restyle of its trigger is the next change).
- `reading-desk/brand-mark.tsx` `BrandMark`: flat `bg-accent` → the `--gradient-start/end` tile with
  `--gradient-foreground` glyph („Gradient tylko na marce”). Also used by the login forms — they inherit it.
- Icons: merge `src/app/dashboard/icons.tsx` (`CheckIcon`, `AlertTriangle`, `XCircle`; importers
  `dashboard/run-summary.tsx`, `src/app/page.tsx`, `reading-desk/source-row.tsx`) into `reading-desk/icons.tsx`
  (which already has `AlertTriangleIcon`, a near-duplicate), then delete the dashboard module (theme-refresh
  follow-up). `src/app/icon.svg` still carries Reading Desk colours (`#1C1A17`, `#E9E3D8`, `#D5AC73`, title „AI Digest
  — Reading Desk”): redraw from `designs/signal/dist/mark.svg` values (an asset, outside ui-literals scope).
- O4 (landing canvas leaking into `/login` after client navigation): make „Zaloguj” in
  `src/app/landing/landing-header.tsx` `LandingHeader` a plain `<a href="/login">` so the landing unmounts. Keep the
  inner `<span>Zaloguj</span>` (`scripts/portal-local.sh` and `scripts/image-smoke.sh` grep `>Zaloguj<`; E2E reads
  `link „Zaloguj”` in `auth.setup.ts` and `portal-landing.anon.spec.ts`, role and name unchanged). ESLint
  `@next/next/no-html-link-for-pages` is silenced the same way `src/app/global-error.tsx` already does (comment +
  `eslint-disable-next-line`). Rejected: an attribute selector on the inline `display: none` style (depends on a
  Next.js internal). `landing-imports.test.ts` allows `next/link`; dropping the import is safe.

**New components across the change: 4** (≤3 per phase holds): `WatchFeature` (P3), `ItemThumb`, `FilterToggle`
(client), `FilterChips` (all P4).

### 2. `AppShell` / sidebar: 224 / 190 px, 800 px top bar, theme + logout

`src/components/reading-desk/app-shell.tsx` `AppShell` today: root `div.min-h-screen md:flex`; `<nav
aria-label="Główna nawigacja">` is the whole sidebar (no `<aside>`); below `md` a two-row bar (`grid
grid-cols-[minmax(0,1fr)_auto]`: brand + controls, then wrapping links); from `md` `md:sticky md:h-screen
md:w-sidebar md:flex-col`; label „Menu” (`md:block`); rows `min-h-11 rounded-md px-3`, active `bg-nav-active
font-semibold text-nav-active-foreground` + `aria-current="page"`; bottom controls `md:mt-auto`: `ThemeToggle` and
`<form action={logout}>` with `Button variant="outline"` „Wyloguj”; `<main class="mx-auto w-full max-w-page …">`.
`nav.ts` `NAV_LINKS` (Przegląd, Materiały, Źródła, Ustawienia; order pinned by `src/app/settings/nav.test.ts`),
icons by `LINK_ICON`. `ThemeToggle` (`theme-toggle.tsx`, client) renders „Motyw jasny”/„Motyw ciemny”, label
`sr-only md:not-sr-only`; `useStoredTheme` is also used by `global-error.tsx`.

Target (package `.sidebar` and its `@media (max-width: 800px)`): `md:` → `nav:`; width `nav:w-sidebar-narrow
wide:w-sidebar`; label „TWOJA PRZESTRZEŃ” (mono eyebrow; no spec asserts „Menu”); active row lavender + marker
(`before:` pseudo with tokens, no brackets); foot controls quiet (ghost-style) at the bottom. Below 800 px: brand
left, controls right (theme + „Wyloguj”), links in one horizontally scrollable row (`overflow-x-auto`, nowrap) —
the package keeps only the theme there; we keep „Wyloguj” too (item-browse follow-up #9; every logged-in spec reads
`button „Wyloguj”`). Replacing the mobile grid with flex removes the `app-shell.tsx` `grid-cols-[minmax(0,1fr)_auto]`
exception (it must leave `EXCEPTIONS` in the same commit — `ui-literals.test.ts` fails on a stale entry). The
`ThemeToggle` label switch moves from `md:` to `nav:` (labels stay rendered; names unchanged). Not ported: the
identity block, „↗ Landing page” (change.md decision 4), the demo strip.

Kept for the specs: `navigation „Główna nawigacja”`, links „Przegląd” (`aria-current`), „Materiały” (`href=/items`),
„AI Digest” (`seed.spec.ts`), `main` max-width 1200 px (`max-w-page`), non-transparent body background, both theme
button names (`theme.spec.ts`, focus stays on the toggle).

### 3. Przegląd: composition from the existing read models

`src/app/page.tsx` `Home` → `Dashboard` (`connection()`, `requireSession()`, then `readEngineStatus`,
`readRunStatus`, `readUsageStatus`, `readManualStatus` → `toWire`, `nextDigestAt`). Today: eyebrow `WeekLabel`
(„Tydzień 47 · 2026”), h1 „Przegląd”, 4 `StatTile`s (Ostatni, Następny, Do następnego, Źródła), then a 2-col grid
`RunSummary` | `QueueSentences` + `SourceList` (or an `EngineState` card), then `Card „Ręczny przebieg”` →
`ManualRun`, then `UsageCard`.

Read models (`src/core/status/dashboard.ts` `readEngineStatus` → `EngineStatus | busy | unavailable`):
`counts {watch, skim, skip, withoutVerdict, total, invalid}`, `waiting {videos, exhausted, forSummary, noTranscript,
posts, postsExhausted, postsDeferred}`, `held {total, oldest}`, `lastDigest {week, builtAt, sentAt, send}`,
`sources: SourceState[]`. `src/core/status/runs.ts` `readRunStatus` → `ok {runs: Partial<Record<RunMode,
RunView>>} | none | busy | unavailable`, `RunView.stale` from `isStale`.

Target (DIRECTION.md § „Co poprawić”, `app.css` `.feature`, `.metrics`, `.two-col`, `.run-row`):

- **Gradient watch block** (new server component `WatchFeature`, in `src/app/dashboard/`): `.signal-feature`-style
  surface, `rounded-2xl`, `border-border-strong`; text „N materiał(y/ów) wart(y/ych) Twojej uwagi.” and link „Zobacz
  wybór →” to `/items?verdict=watch&week=none`. Rendered only for `EngineStatus` ok and `counts.watch > 0`; zero →
  one neutral muted line or nothing (DESIGN-GAP: copy for 0). **Population check** (question from change.md
  decision 9): dashboard `createDigestStore(db).eligible(now)` (`src/core/db/digests.ts`) takes unclaimed videos with
  `filter_status IN ('pending','accepted')` and unclaimed accepted posts; the list
  (`src/core/db/item-browse.ts` `createItemBrowseStore` `rows`, `week=none` = no `digest_items` row) takes accepted
  items only. Both use `classifyVideo`/`classifyPost` and `itemVerdict` (`src/core/status/verdict.ts`). Pending videos
  are classified held/pending and never yield `watch`, so on the inspected paths the watch count equals the list
  total for `verdict=watch&week=none` (modulo the two reads being separate passes). Decision 9 holds; an E2E can
  assert it (P6).
- **Metric strip**: one bordered `rounded-md bg-surface` strip of 4 cells with dividers (2×2 below 800 px), package
  order Następny digest · Do następnego digestu · Ostatni digest · Aktywne źródła. `StatTile` gains a strip-cell
  form (or the strip is markup in `page.tsx` reusing `StatTile` without its frame); every placeholder (`PLACEHOLDER`
  „Silnik pracuje”/„Niedostępne”, `LastDigestTile` states, `SourcesTile` details) stays. Tile labels are not asserted
  by E2E (the `region „Źródła”` in `run-and-source-status.spec.ts` is `SourceList`'s `Card`), so „Aktywne źródła” is
  safe.
- **Runs** (`src/app/dashboard/run-summary.tsx` `RunSummary`): keep `Card title="Ostatnie przebiegi" role="status"
  aria-label`, `KINDS` and `detailLines`; rows become 48–56 px lines (`divide-y`), no `ROW` box (item-browse
  follow-up #10, double rules); app tag mono, secondary, right-aligned. Follow-up #11 (English mode word) is already
  fixed (`KINDS` labels only, comment in `RunLine`).
- **Queue** (`queue-sentences.tsx` `QueueSentences`, `Card title="Kolejka" id="queue"`): add three small
  `VerdictBadge`-look labels with counts above the text; the first sentence must stay exactly `"${total} nowych /
  ${watch} warto obejrzeć / ${skim} przejrzeć / ${skip} pomiń[ / ${withoutVerdict} bez werdyktu]"` and the waiting
  sentence (`"N czeka na transkrypt"`, `"N czeka na streszczenie"`, „Nic nie czeka.”) unchanged —
  `run-and-source-status.spec.ts` asserts them via `main` `toContainText`, numbers from
  `tests/e2e/support/engine-expected.ts`. Pills must not split that string (put them in a separate element before
  it).
- **Sources** (`source-list.tsx` `SourceList`, `Card title="Źródła" id="sources"`; rows `reading-desk/source-row.tsx`
  `SourceRow`): compact, secondary, in the right column under the queue; texts „OK”, „Błąd” + reason, „Brak wpisów”,
  „Jeszcze nie sprawdzono” stay (asserted). `SourceRow` is shared with `/sources` (next change) — restyle without
  changing props (`hideState`, `action`).
- **Production-only** `ManualRun` (client, `status „Ręczny przebieg”`, buttons, `details „Dziennik przebiegu”`) and
  `UsageCard` (`region „Zużycie Claude”`): secondary panels below, behaviour untouched (DESIGN-GAP, no Signal layout).
- Header: h1 stays „Przegląd” (decision 6); the eyebrow can take the package's mono style; an optional
  „Wszystkie materiały ↗” secondary link to `/items` is package copy (not asserted).

Not in scope: „Na początek” (decision 8).

### 4. Materiały: rows, thumbnails, filters, ≤540 px chips

`src/app/items/page.tsx` `ItemList` (server; `parseItemQuery` → `readItemList`): `Filters`, `<p role="status">
{countMaterials(total)}</p>`, week sections (`<section aria-labelledby>` + `h2` „Tydzień N · RRRR” / „Jeszcze nie w
digeście”), `ItemRow`s, `Pager`. Every file under `src/app/items/` except `[id]/chat/*` and `[id]/share/*` is a
server component; `ItemRow` too.

**`ItemView`** (`src/core/status/items.ts`): `id, title, url, kind ("video"|"post"), source, sourceKey,
publishedAt, durationSec, week, state ("ready"|"no_transcript"|"summary_failed"|"waiting"|"invalid"), verdict,
tags, tldr, partial`. For `kind === "video"` the `id` is the YouTube id (`src/core/collect.ts` sets `id: v.id` and
the watch URL from it); post ids are `post-<16 hex>` (`collect-blogs.ts` `postId`).

**Row** (`reading-desk/item-row.tsx` `ItemRow`, package `.item-row` + „Archiwum — wariant do wdrożenia”): flex row,
`min-h-27`, line separators inside one bordered panel; left a 76×48 thumb box (46×40 at ≤540), then title link,
the tldr line (`line-clamp-1`, `max-narrow:line-clamp-2`, `text-foreground`) only for `ready`, else today's state
line (texts asserted by `items.spec.ts`: „Bez transkryptu — brak werdyktu”, „W kolejce — transkrypt lub
podsumowanie w toku”, „Nie udało się podsumować — brak werdyktu”) restyled as a quiet line, never a verdict; meta
`source · Film · mm:ss · date` / `Artykuł[ · tylko fragment wpisu]`; tags; `VerdictBadge` on the right (under the
meta at ≤540). Constraints from `items.spec.ts`: the row is an `article`; the **first `<a>` in the article must be the
item link** (`listedIds` reads `querySelector("a").href`) — the thumb link (same `aria-label`) keeps that; the
title link is found with `.first()`; texts „Usunięte źródło”, „Warto obejrzeć”, the tldr, the tag. All four
`item-row.tsx` bracketed exceptions go (sizes in § 1).

**Thumbnail** (new `ItemThumb`, server): video → `<img src="https://i.ytimg.com/vi/<id>/mqdefault.jpg" alt=""
loading="lazy" referrerPolicy="no-referrer" decoding="async">`, `object-cover`, `saturate-35`,
`group-hover:saturate-100` + `transition` on `--motion-fast`, `rounded-sm border`, laid **over** the icon box
(`VideoIcon`) so the icon stays when the image fails; post → `FileTextIcon` box only („Blog otrzymuje ikonę dokumentu
bez udawanej miniatury”). URL built by a pure `youtubeThumbnailUrl(id)` that returns null unless the id matches the
item-id pattern (`item-query.ts` `itemIdFromParam` uses `/^[A-Za-z0-9_-]{1,64}$/`) — TDD seed. Headers: no CSP
anywhere (`next.config.ts` has no `headers()`, `images: { unoptimized: true }`; `src/proxy.ts` sets only
`Cache-Control` on the landing rewrite); `deploy/caddy/sites/ai-digest-portal.caddy` sends `Referrer-Policy:
no-referrer` (pinned by `deploy/caddy/caddy.test.ts`), which i.ytimg.com does not need. No `<img>` exists in
`src/app` or `src/components` today. E2E: the seed ids (`tests/e2e/support/seed-constants.ts`, e.g. `e2eVidWatch1`)
are fake, so live requests get i.ytimg's 404 placeholder or fail offline; no spec checks the network. Inference (to
verify at the visual gate): with `alt=""` a failed image paints nothing in Chromium and the icon underneath shows;
i.ytimg's grey 404 placeholder would cover it — acceptable, since a deleted real video looks the same. The P6 spec can
`page.route("https://i.ytimg.com/**", r => r.abort())` to pin the fallback and keep the suite off the internet. A
client `onError` handler is not needed.

**Filters panel** (`src/app/items/filters.tsx` `Filters`: GET form `role="search" aria-label="Filtry
materiałów"`, `key={JSON.stringify(query)}`, label „Szukaj w archiwum” on `Input#items-q`, four `FilterSelect`s
Źródło/Werdykt/Tag/Tydzień, `Button` „Filtruj”, `Link` „Wyczyść filtry” → `/items`): one panel (`.toolbar`) —
search row with icon on top, selects + „Filtruj” + „Wyczyść filtry” in a row under a divider. The search label may
become `aria-label` (`getByLabel` still resolves). All names asserted by `items.spec.ts` stay. Verdict options stay
the four production values (`parseItemQuery` `VERDICT_VALUES` = watch/skim/skip/none); the package's processing-state
options are a DESIGN-GAP (read-model change, out of scope).

**≤540 px** („Przy szerokości do 540 px filtry otwiera przycisk obok wyszukiwarki. Zastosowane filtry mają osobne
przyciski usunięcia widoczne także po zwinięciu formularza.”):
- `FilterToggle` (client leaf): button „Filtry” with `aria-expanded` + `aria-controls` the fields container; hidden
  from 541 px up (`narrow:hidden`); fields hidden only under `max-narrow:` **and** only after hydration (collapse
  state applied by the leaf, so without JS the fields stay visible and the GET form works). E2E runs at 1280×720
  (`playwright.config.ts`, `devices["Desktop Chrome"]` for every project; no spec changes the viewport except the
  landing), so desktop specs never meet the collapsed state. Rejected: a `<details>` wrapper — a closed `<details>`
  hides its content at every width, and forcing it open on desktop needs `::details-content` CSS (Chrome 131+) or an
  `open` attribute that also opens it on phones.
- `FilterChips` (server): one link per applied filter among source/verdict/tag/week, text `<label> ×`,
  `aria-label="Usuń filtr <label>"`, `href` = the same query minus that key (page reset). Labels: source from
  `list.sources` option label, verdict from `VERDICT_LABELS` (+ „Bez werdyktu” for `none`), week via
  `formatWeekLabel` or „Jeszcze nie w digeście”, tag as is. Visible at every width or only `max-narrow:` (plan
  decides; package shows `#active-filters` whenever not empty). Must add **no** `h2` and **no** `role=status` inside
  `main` (`items.spec.ts` compares all `h2`s with the weeks and reads the single `status`).
- Pure helpers (new, TDD): `itemsHref(query, overrides)` extracted from `pager.tsx`'s private `href` (same param
  order q, source, verdict, week, tag, page>1; `Pager` switches to it) and `activeFilterChips(query, list)` →
  `{key, label, href}[]`. Location: `src/app/items/` (server-only use) or `src/lib/` if a client leaf ever needs it.

### 5. Item detail + chat

`src/app/items/[id]/page.tsx` `Detail`: link „← Materiały”, then `flex flex-col gap-8 xl:flex-row xl:items-start`:
`ItemDetailView` (`min-w-0 flex-1`) and `ChatPane` (`xl:max-w-chat`, 26rem). `item-detail.tsx` `ItemDetailView`
(`article.space-y-6`): meta, h1 (`max-w-[68ch]`), `VerdictBadge` + reason, source link „Otwórz na YouTube” / „Otwórz
oryginalny artykuł”, `Body` (`div.max-w-[68ch]` + `summary-view.tsx` `SummarySections`, else a `StateCard`), tags,
`<details>` „Transkrypcja”/„Treść artykułu” (`div.max-w-[68ch]`). Exceptions to drop: 3 × `max-w-[68ch]` in
`item-detail.tsx` + 1 in `primitives.tsx` `EmptyState` → `max-w-reading` (the `ui-literals` entries leave in the
same commit).

Target (`.detail-grid` 1.35fr / minmax(300px, 1fr), one column below 1150; `.reading`; `.chat-message.user`):
the article on a solid `bg-surface border rounded-md` reading surface with `p-7` (`p-5` at ≤540), prose `text-body`
16 px; two columns from `wide:` (1150) instead of `xl:` (1280) with the chat keeping `max-w-chat` (or a
`basis`-token) — no bracketed grid. Chat (`chat/chat-pane.tsx` `ChatPane` = `Card title="Rozmowa" id="chat"`,
`message-list.tsx` `MessageList`, `LiveAnswer` in `chat-pane.tsx`, `composer.tsx`, `thread-picker.tsx`,
`usage-meter.tsx`): today user and assistant look alike (muted „Ty”/„Claude” label + `whitespace-pre-wrap`); target:
user message on `bg-watch-background` with the package's asymmetric radius approximated by `rounded-md`, „Claude”
as a mono accent eyebrow, assistant text plain (no glow, no gradient); answers are plain text (no Markdown/code
rendering today, so „akcent przy kodzie” has nothing to style). Kept: `region „Rozmowa”`, `list „Historia wątku”`,
label „Twoje pytanie”, buttons „Wyślij”/„Zatrzymaj”/„Wygeneruj ponownie”/„Nowy wątek”, link „Podsumuj i wyślij”,
the pane's single `role=status`, `data-chat-*`, „Poprzednie wersje (1)” (`item-chat.spec.ts`,
`team-summary-share.spec.ts`, `usage.spec.ts`); h1 = title, „← Materiały”, „Otwórz na YouTube”, the first
`details:not(#chat details)` closed (`item-page.spec.ts`). The package's player block and slogan h1 are prototype
(not ported; YouTube embed stays out — item-browse follow-up #2). Share page (`share/page.tsx`,
`share-composer.tsx`): only inherits the restyled `Card`, `Button`, `Input`, `Textarea`, `FilterSelect`; no layout
change.

### 6. Responsive, motion, focus, status

- 1150: sidebar 190 px, detail one column (`wide:` variant). 800: top nav (`nav:` variant), metric strip 2×2, overview
  two-col → one column, feature block stacks. 540: filter toggle + chips, row wraps (verdict + duration under the
  title), thumb 46×40, page head stacks, h1 29–30 px.
- Reduced motion: the global block in `globals.css` already disables transitions; new hover transitions use
  `duration-(--motion-fast)`-style token references (no brackets) and need nothing else. No number/list animation.
- Focus: global `:focus-visible` rule covers `button, a, input, textarea, select, summary`; `Button`/`Input` carry
  their own outline classes. Chips (links) and the toggle (button) inherit it.
- `role=status`: today's announcers stay (items count, `RunSummary`, `ManualRun`, chat pane, `LoadingState`); the
  new components add none (the chips/toggle must not, § 4).
- Package also asks for a skip link (DIRECTION.md „link do pominięcia nawigacji”): `AppShell` has none today; a
  `sr-only focus:not-sr-only` link to `#main` adds one `link` to every page — no spec counts links globally, but
  `items.spec` `listedIds` scopes to `article`s, so it is safe. Optional; plan decides.

### 7. ui-literals constraints

`scripts/ui-literals.test.ts` scans `src/app/**/*.tsx` (landing included), `src/components/reading-desk/*.tsx`
(not recursive) and `src/app/**/*.css` (colours only, `globals.css` and `fonts.css` exempt); forbids hex, colour
functions, palette classes (+ `black`/`white`), bracketed arbitrary values not followed by `:`, bare `[prop:value]`;
`EXCEPTIONS` entries carry a reason and **a stale entry fails** („has no stale exceptions”). Entries this change
removes: `item-row.tsx` × 4 (P4), `app-shell.tsx` `grid-cols-[minmax(0,1fr)_auto]` (P1, if the bar goes flex),
`max-w-[68ch]` in `item-detail.tsx` and `primitives.tsx` (P1 for `EmptyState`, P5 for detail). Rules for new code:
`saturate-35`, `min-h-27`, `w-19`, `w-11.5`, `line-clamp-*`, `before:` pseudo with token classes, and
`(--token)` shorthand references are not bracketed and pass. `src/components/ui/` is outside the scan (e.g.
`TagChip`'s `[overflow-wrap:anywhere]`), but the token rule of AGENTS.md still applies.
`src/app/globals-tokens.test.ts` checks name parity of the two theme blocks, the Signal gradient/feature/highlight
names and single `:root` motion tokens — new theme-aware tokens (`--shadow-dialog`) go into **both** blocks;
breakpoints/spacing/radius live in `@theme`/`@theme inline` and are not checked by value.

## Phase shape (coarse, for `/10x-plan`)

| # | Phase | Driver | UI / routes | New components | Full e2e in gate |
|---|---|---|---|---|---|
| 1 | Foundation + shell: tokens (`--radius-sm` 6 px, `--shadow-dialog`, 3 breakpoints, sidebar 224/190, nav-active values, F2 `#6f6585`), icon merge + `icon.svg`, `BrandMark` gradient, restyle `Button`/`Input`/`Textarea`/`TagChip`/`VerdictBadge` (+ `VERDICT_LABELS`)/`Card`/`StatTile`/`EmptyState` (level prop, `max-w-reading`)/`FilterSelect`/`ConfirmDelete`, `AppShell` (800 px bar, quiet foot, „Wyloguj” kept), O4 plain `<a>` | impl | yes — every logged-in route + landing header | 0 | yes |
| 2 | Pure helpers: `itemsHref` (+ `Pager` on it), `activeFilterChips`, `youtubeThumbnailUrl`, watch-block copy (Polish plural) | tdd | no | 0 | no |
| 3 | Przegląd: `WatchFeature`, metric strip, run rows with lines, queue labels (sentence byte-identical), compact sources, secondary manual/usage panels, 800/540 layout | impl | `/` | 1 | yes |
| 4 | Materiały: filter panel, `FilterToggle` (client), `FilterChips`, `ItemRow` redraw with tldr line + `ItemThumb`, drop 4 `item-row` exceptions | impl | `/items` | 3 | yes |
| 5 | Detail + chat: reading surface, `wide:` two columns, calm chat, share inherits, drop `max-w-[68ch]` exceptions | impl | `/items/[id]`, `/items/[id]/share` | 0 | yes |
| 6 | Seam sweep + E2E + docs: specs for the 390 px shell („Wyloguj” and nav visible), the ≤540 toggle and chip removal, the thumbnail fallback with `i.ytimg.com` aborted, watch count = list total; `AGENTS.md` Project Structure (new components, breakpoints, `--shadow-dialog`, icon module) | e2e | specs only | 0 | yes |

## Code References

- `src/app/globals.css` — `@theme` / `@theme inline` (`--radius-*`, `--spacing-sidebar`, `--container-*`), `.dark`
  `--border-strong`, `--nav-active*`, `html:has(.signal-landing)`, `.signal-primary`/`.signal-feature`, reduced-motion block
- `src/components/reading-desk/app-shell.tsx` `AppShell`, `LINK_ICON`; `nav.ts` `NAV_LINKS`; `theme-toggle.tsx` `ThemeToggle`; `brand-mark.tsx` `BrandMark`; `icons.tsx`; `src/app/dashboard/icons.tsx`; `src/app/icon.svg`
- `src/components/reading-desk/primitives.tsx` `Card`, `StatTile`, `EmptyState`, `LoadingState`, `FilterSelect`, `SourceAvatar`; `confirm-delete.tsx` `ConfirmDelete`; `item-row.tsx` `ItemRow`; `source-row.tsx` `SourceRow`
- `src/components/ui/button.tsx` `buttonVariants`; `input.tsx`; `textarea.tsx`; `tag-chip.tsx`; `verdict-badge.tsx` `verdicts`
- `src/app/page.tsx` `Home`, `Dashboard`, `LastDigestTile`, `SourcesTile`; `src/app/dashboard/run-summary.tsx` `RunSummary`, `KINDS`, `ROW`; `queue-sentences.tsx` `QueueSentences`; `source-list.tsx` `SourceList`; `manual-run.tsx` `ManualRun`; `usage-card.tsx` `UsageCard`
- `src/core/status/dashboard.ts` `readEngineStatus`; `runs.ts` `readRunStatus`; `src/core/db/digests.ts` `eligible`; `src/core/db/item-browse.ts` `createItemBrowseStore`; `src/core/status/verdict.ts` `itemVerdict`
- `src/app/items/page.tsx` `ItemList`; `filters.tsx` `Filters`; `pager.tsx` `Pager`, private `href`; `src/core/status/item-query.ts` `parseItemQuery`, `itemIdFromParam`, `countMaterials`; `src/core/status/items.ts` `ItemView`, `readItemList`
- `src/app/items/[id]/page.tsx` `Detail`; `item-detail.tsx` `ItemDetailView`; `summary-view.tsx` `SummarySections`; `chat/chat-pane.tsx` `ChatPane`, `LiveAnswer`; `chat/message-list.tsx` `MessageList`
- `src/app/landing/landing-header.tsx` `LandingHeader`; `src/app/global-error.tsx` (plain-anchor precedent)
- `scripts/ui-literals.test.ts` `EXCEPTIONS`; `src/app/globals-tokens.test.ts`
- `next.config.ts` `images`; `deploy/caddy/sites/ai-digest-portal.caddy`; `deploy/caddy/caddy.test.ts`
- `tests/e2e/seed.spec.ts`, `items.spec.ts` (`listedIds`), `item-page.spec.ts`, `item-chat.spec.ts`, `team-summary-share.spec.ts`, `run-and-source-status.spec.ts`, `manual-run.spec.ts`, `usage.spec.ts`, `theme.spec.ts`, `portal-boundary.anon.spec.ts`, `auth.setup.ts`, `support/engine-expected.ts`, `support/seed-constants.ts`; `playwright.config.ts`
- Package (local-only, never referenced from code): `designs/signal/DESIGN.md`, `DIRECTION.md`, `APP-HANDOFF.md`, `dist/app/app.css`, `dist/app/tokens.css`, `dist/mark.svg`, `screenshots/overview-dark.jpg`, `items-dark.jpg`, `items-mobile.jpg`, `detail-dark.jpg`

## Architecture Insights

- Values live in `globals.css` only; views use Tailwind token classes. Tailwind 4 `@theme --breakpoint-*` creates
  `nav:`/`wide:`/`narrow:` and `max-*` variants, which keeps breakpoints out of bracketed media queries.
- `Card`, `Button`, `Input`, `VerdictBadge`, `SourceRow`, `ConfirmDelete` are shared with `/sources` and `/settings`:
  restyling them here changes those views too (by inheritance, no layout change). The visual gate must glance at
  both; `signal-portal-settings` then does their layouts.
- Server components by default; the only new client leaf is `FilterToggle`. No `src/core` import enters a client
  file (`items` toggle receives plain props).

## Historical Context (from prior changes)

- `context/archive/2026-11-22-signal-landing/research.md` § 1 — token mapping onto existing role names; rejected
  the adapter's `--accent`/`--muted` remap and the `--radius-sm/lg` collision (still valid: this research remaps only
  `--radius-sm`, with 0 uses). Its claim „keep the whole Tailwind radius scale” was scoped to that change — superseded
  here for `sm` only.
- `context/archive/2026-11-22-signal-landing/follow-ups/review-fixes.md` — Favicon, radius/shadow, `max-w-[68ch]`,
  F2, O4 all `Trigger: signal-portal` → taken (§ 1, § 5); O1 (preview tablist) left (landing file).
- `context/archive/2026-11-14-portal-theme-refresh/change.md` follow-ups — `item-row.tsx` literals, two icon sets,
  `EmptyState` heading level → taken.
- `context/archive/2026-11-13-item-browse-and-page/follow-ups/review-fixes.md` — #2 thumbnails (taken; embed left),
  #6 verdict labels once (taken), #9 „Wyloguj” off-screen (taken), #10 double rules (taken), #11 English mode word
  (already fixed in `run-summary.tsx` `KINDS`), #12 removed-source raw id (already handled, `REMOVED_SOURCE_LABEL`).
- `AGENTS.md` § Phase 2 web app already names the Signal decision of 2026-11-22 as the UI value source (updated by
  signal-landing); docs work here is Project Structure entries only.

## Related Research

- `context/archive/2026-11-22-signal-landing/research.md`, `plan.md`

## Open Questions

- Copy when `counts.watch` is 0 (DESIGN-GAP; plan picks hide vs a neutral line).
- Chips visible at every width vs only ≤540 (package shows them whenever non-empty; plan decides).
- Skip link to `#main` (DIRECTION.md asks; not in `app.css` views) — optional.
- Visual gate: thumbnail rendering when i.ytimg fails/returns its placeholder; `#6f6585` in dark forms (owner veto).
