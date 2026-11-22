---
change_id: signal-portal
title: Przestylowanie zalogowanego portalu do pakietu Signal
status: archived
created: 2026-11-22
updated: 2026-11-22
archived_at: 2026-11-22T21:01:05Z
---

## Notes

NON-ROADMAP change `fix:signal-portal` (run `2026-11-22-signal`, second of two changes; the first, `signal-landing`, is
shipped: PR #103, `main` at `b9bfae7`), branch `feat/signal-portal`. No roadmap status edit (no slice for it).

Source (owner request 2026-11-22, `context/runs/2026-11-22-signal/agent-contract.md` line 4): apply the owner-accepted
Signal package in the local-only folder `designs/signal/` (read-only, never committed, never referenced from code;
values are copied into `src/app/globals.css`). Signal supersedes the Reading Desk palette and the 2026-11-14 board for
these views. The tokens are already in `globals.css` (signal-landing P1, role names kept); this change restyles the
**logged-in portal** per `APP-HANDOFF.md` and `DESIGN.md`:

- **Shell / sidebar** (`AppShell`): 224 px, 190 px on a narrower desktop; active row lavender background + left
  marker; theme switch and „Wyloguj” quiet at the bottom; gradient only on the brand mark; ≤800 px a top bar.
- **Przegląd** (`/`): one gradient block with the watch-worthy count linking to the filtered list; a compact strip of
  the 4 metrics (96–112 px); run rows 48–56 px separated by lines, not boxed; the queue as small labelled counters
  (sign + text) with a neutral „Nic nie czeka” state; sources secondary and compact.
- **Materiały** (`/items`): search + four filters in one compact panel; rows = type/thumbnail, title, the one-sentence
  summary line (1 line desktop, 2 on phone), source · type · duration · date, tags, verdict separate from processing
  state, blog document icon, YouTube thumbnails 76×48 (`object-fit: cover`, `saturate(.35)`, thin border, radius 6,
  colour back on hover); ≤540 px a „Filtry” button beside the search with removable applied-filter chips („Archiwum —
  wariant do wdrożenia”).
- **Źródła** (`/sources`): list left, add form right, one column under 1150 px; quiet text „Usuń”, red only in the
  dialog.
- **Ustawienia** (`/settings`): index left → horizontal on phone; recipients/filters/model/pool sections, each with its
  own save; **prompts**: mono editor, 32 000 counter, undo unsaved changes, save active only on change, collapsible
  versions and preview explanation, preview (item + model + result) directly under the editor.
- **Item detail + chat** (`/items/[id]`): a solid reading surface at 60–70ch, calm chat (accent on the question and
  code, no glow).
- Breakpoints 1150 / 800 / 540 px, reduced motion, visible focus, `role=status` on save/result announcements.

Hard keeps: auth, `src/proxy.ts`, Server Actions, query params and pagination, every behaviour and state (empty,
error, loading, busy, disabled, engine busy/unavailable), the production theme storage (`ai-digest-theme`, head
script), no `src/core` import in client components, the ui-literals rule (values → tokens in `globals.css`), every
E2E selector/role/text the specs rely on unless the same phase updates the spec. Not copied: prototype data, sample
prompts, the demo strip („INTERAKTYWNY PROJEKT”), the identity block, the „↗ Landing page” link (decision 4).

### Package claims checked against the repo now (`feat/signal-portal` at `b9bfae7`, 2026-11-22)

| Claim (package) | Repo now | Correction |
|---|---|---|
| „Scal wartości z `tokens.css` i adapter do `globals.css`” (APP-HANDOFF step 2) | done by signal-landing P1: Signal values on the existing role names, `--accent`/`--muted` meanings kept, gradient/feature/highlight/motion tokens, `--container-reading: 68ch` published | nothing to merge for colours; what remains is the **radius scale 6/10/16 and the dialog `--shadow`** (follow-up „Signal radius scale”), `--spacing-sidebar` 232 → 224 (+190 step), `--border-strong` dark contrast (F2) |
| Radius 6/10/16, 16 only for large highlights and the dialog | `@theme inline` `--radius-sm` = `--radius-md` = 10 px, `--radius-lg` 12, `--radius-xl`/`2xl` 16; `Card` is `rounded-2xl` (16) with `shadow-card` | `Card` becomes radius 10 without shadow („bez cienia na każdym panelu”); 16 + `--shadow` only on the gradient block and `ConfirmDelete`. Research counts every `rounded-*` use before remapping the scale (29 lines at signal-landing time) |
| Sidebar 224 px / 190 px; active row lavender + marker; theme + logout quiet at the bottom; „TWOJA PRZESTRZEŃ” label | `AppShell`: `md:w-sidebar` (232 px), label „Menu”, active `bg-nav-active` without a marker, `ThemeToggle` + outline „Wyloguj” button at the bottom; below `md` (768 px) a brand row with links wrapping under it | width/marker/quiet controls hold as restyle; package breakpoint for the top bar is **800 px**, ours `md` = 768 → a custom breakpoint token (`--breakpoint-*` in `@theme`) or accept 768 (research). Label copy „Menu” vs „TWOJA PRZESTRZEŃ”: no spec asserts it; take the package label. `getByRole("navigation", { name: "Główna nawigacja" })` (items.spec, seed.spec) and `button „Wyloguj”` (many specs) must stay |
| Nav icons: „Symbole tekstowe nawigacji prototypu zastąp obecnymi ikonami SVG projektu” (step 4) | `reading-desk/icons.tsx` (LayoutGrid, AlignLeft, List, Sliders, LogOut) and a second set `src/app/dashboard/icons.tsx` | keep ours; merging the two icon sets is the open theme-refresh follow-up (F5) — fits P1 |
| Brand: gradient tile `mark.svg` | `BrandMark` = flat `bg-accent` tile, same glyph; landing uses an inline gradient variant; favicon `src/app/icon.svg` still Reading Desk | `BrandMark` takes the gradient (tokens `--gradient-start/end`, glyph `--gradient-foreground`); favicon in Signal colours (follow-up „Favicon”, `icon.svg` is outside `ui-literals` scope — literal hex allowed there, it is an asset) |
| Przegląd: „N materiały warte Twojej uwagi” → filtered list (uses the existing verdict, no new function) | `readEngineStatus().counts.watch` = watch items of the **next digest** (unclaimed); the „Do następnego digestu” tile already shows it | data exists. The link must show the same set: `/items?verdict=watch&week=none` (week `none` = „Jeszcze nie w digeście”), not the archive-wide `verdict=watch` of the prototype — research verifies the two counts agree on the seed; zero → a neutral line instead of the block (DESIGN-GAP: copy for 0) |
| 4-metric strip: Następny digest · Do następnego digestu · Ostatni digest · Aktywne źródła | the same four `StatTile`s (order: Ostatni, Następny, Do następnego, Źródła; label „Źródła”) with busy/unavailable placeholders | restyle into one bordered strip, package order; keep every placeholder state. Label „Aktywne źródła” vs „Źródła”: `run-and-source-status.spec.ts` reads the `region „Źródła”` (the `SourceList` card), not the tile — research confirms before renaming |
| Run rows 48–56 px with lines, mono run id secondary | `RunSummary`: `Card title="Ostatnie przebiegi" role="status"`, rows `<li>` with details lines (warnings), app tag mono | restyle only; `status „Ostatnie przebiegi”` + `listitem` locators (run-and-source-status.spec) stay |
| Queue as small labelled counters (Watch/Skim/Skip pills), „Nic nie czeka” neutral | `QueueSentences`: two sentences (digest counts incl. „bez werdyktu”, waiting terms) | data exists (`counts`, `waiting`); pills reuse `VerdictBadge` look with counts; the waiting sentence stays as a helper line |
| „Na początek” — first 3 items on the overview (screenshot only; not in DIRECTION/DESIGN text) | not on the dashboard | **out of scope** (not in the spec text; would add a second engine read on `/`). Follow-up |
| (production only) „Ręczny przebieg” and „Zużycie Claude” cards | `ManualRun` (client leaf, polling), `UsageCard` | not in the package → DESIGN-GAP: restyle as secondary panels below, behaviour untouched (manual-run.spec, usage.spec) |
| Materiały: search + 4 filters in one compact panel | `Filters`: GET form `role="search"` „Filtry materiałów”, label „Szukaj w archiwum” above the input, 4 `FilterSelect`, „Filtruj” button + „Wyczyść filtry” **link** | restyle into one panel; the visible label may become `aria-label` only if `getByLabel("Szukaj w archiwum")` still resolves (it does with `aria-label`). „Wyczyść filtry” stays a link (items.spec `link „Wyczyść filtry”`); package „Wyczyść” is a reset button — production copy kept |
| Verdict filter options incl. „W kolejce”, „Brak transkryptu”, „Błąd podsumowania” | `parseItemQuery` knows `watch|skim|skip|none` („Bez werdyktu”) | a state filter would change `src/core/status/item-query.ts`/`items.ts` (read model) → **out of scope**, DESIGN-GAP; the 4 production options stay |
| Row: type/thumbnail, title, summary line, source·type·duration·date, tags, verdict separate from state, blog icon | `ItemRow`: icon box (video/file icon), title link, `SourceAvatar` + „source · Film · mm:ss · date”, `tldr` line when ready else a state line with a warning icon („W kolejce — …”, „Bez transkryptu — brak werdyktu”, „Nie udało się podsumować — brak werdyktu”), tags, `VerdictBadge` when not `none` | **all data exists** (`ItemView.tldr`, `state`, `durationSec`, `kind`, `partial`). Restyle: summary line clamped 1/2 lines, state as a quiet pill/line beside the verdict slot, never a verdict. The `item-row.tsx` bracketed literals (`min-h-[76px]`, `grid-cols-[80px_…]`, `h-[45px]`) become tokens (follow-up) |
| YouTube thumbnails 76×48 in production; prototype uses placeholders | no thumbnail (DESIGN-GAP 8; item-browse follow-up 2: third-party requests from the owner's browser) | data exists (video id → `https://i.ytimg.com/vi/<id>/mqdefault.jpg`, no backend, `images.unoptimized`, no CSP today). It adds a **third-party request per row** from the owner's browser. Decision 5: in scope with `referrerPolicy="no-referrer"`, `loading="lazy"`, `alt=""`, icon box behind the image; research checks CSP/Caddy headers and the E2E (offline seed: the image fails, the icon must still show) |
| ≤540 px: „Filtry” button beside search, removable applied-filter chips, visible when collapsed | none (all fields always visible) | new client leaf (toggle + chips) **or** a no-JS `<details>`; chips are links to the same URL minus one param (server-rendered, no JS needed). Must keep the GET form working without JS and `getByLabel("Werdykt")` etc. at the E2E viewport |
| Result count `role=status` | `<p role="status">{countMaterials(total)}</p>` + week group `h2`s („Tydzień N · RRRR”, „Jeszcze nie w digeście”) + `Pager` | keep (items.spec asserts both `h2` forms and `status`); the package's flat list without week groups is **not** taken |
| Źródła: list left / form right, one column <1150, quiet „Usuń”, red only in the dialog, dialog names the source | `/sources`: `region „Źródła”` list of `SourceRow` + `RemoveSource` („Usuń” red button → `ConfirmDelete` `alertdialog`, „Usuń bezpowrotnie”/„Anuluj”), `region „Dodaj źródło”` with label „Adres kanału (@nazwa) lub kanału RSS/Atom”, button „Dodaj”, YouTube-key-missing note | restyle only; copy of production kept („Dodaj”, „Usuń bezpowrotnie”, field label) — the specs assert them; package copy „Dodaj źródło +”/„Usuń źródło” is prototype. The archive sentence („Dotychczasowe materiały pozostają w archiwum”) is true (`remove-source` keeps items) and may join the dialog text (owner-accepted copy). Dialog width token (sources follow-up 5) fires only if a second dialog appears — none planned |
| Ustawienia: index left → horizontal on phone; filters/model/pool own save; index „Ogólne / Prompt filmów / Prompt wpisów” | one page, `nav „Sekcje ustawień”` of 6 anchors (Adresy digestu, Filtry, Model, Pula czatu, Prompt filmów, Prompt wpisów) as underlined links, `Card`s with own forms; labels „Minimalna długość filmu (sekundy)”, „Maksymalny wiek materiału (dni)” | restyle: index as a quiet vertical list with active/hover rows (no scroll-spy needed; anchors stay), horizontal scrollable row ≤800 px. **No new `/settings/prompts` route** (package's separate prompts view = our two prompt sections). Labels with units stay (settings.spec `getByLabel`); package helper lines may be added. „Adresy digestu” (production only) keeps its card — DESIGN-GAP |
| Prompts: mono editor, 32 000 counter, undo unsaved, save only on change, versions + explanation collapsible, preview under the editor | `PromptEditor`: label „Treść promptu”, counter (`-count`), save disabled when `!dirty`/too long/empty, `VersionList` (`list „Zapisane wersje”`, „Przywróć”, „Przywróć domyślny”), `PreviewPane` (item + model selects, `role=status`, stored vs candidate result) | counter/save-on-change exist. **New**: „Cofnij zmiany” (reset local state to the stored text; client only). Versions in `<details>`: settings.spec clicks „Przywróć”/reads `list „Zapisane wersje”` → open by default when versions exist, or the spec opens it in the same phase |
| Detail: solid reading surface 60–70ch, chat calm, no gradient behind transcript/code | `ItemDetail` with `max-w-[68ch]` (×6, ui-literals exceptions), `SummaryView`, transcript `<details>`, `ChatPane` `Card title="Rozmowa"` (`region „Rozmowa”`), share page | restyle; `max-w-[68ch]` → `max-w-reading` (token exists) and drop the 7 exceptions (follow-up). Package two-column detail (reading + chat side by side ≥1150) vs today's order — research reads `item-detail.tsx`/page layout. The package's player block and „Od nowości do wdrożenia” h1 are prototype; the item title stays the h1 (item-page.spec) |
| „Werdykty mają znak i tekst” | `VerdictBadge` has an icon + text | holds; signs ✓ ≋ − may replace icons only if the label text stays |
| Hover 160 ms, reduced motion off, visible focus | `--motion-fast`, `--motion-ease` tokens; global reduced-motion and `:focus-visible` rules | holds |
| Light theme keeps dark text, no light gradient text on white | light tokens set by signal-landing (`--highlight-*` dark stops) | holds; the visual gate checks both themes |

### View-by-view binding (package view → production route / components)

| Package (`dist/app/#…`, screenshot) | Production route | Components touched |
|---|---|---|
| shell (every screenshot) | all logged-in routes | `src/components/reading-desk/app-shell.tsx` `AppShell`, `nav.ts`, `brand-mark.tsx` `BrandMark`, `theme-toggle.tsx` `ThemeToggle`, `icons.tsx` (+ merge of `src/app/dashboard/icons.tsx`), `src/app/icon.svg` |
| `#overview` (`overview-dark/light`) | `/` → `src/app/page.tsx` `Home`/`Dashboard` | `primitives.tsx` `StatTile`/`Card`, `dashboard/run-summary.tsx`, `queue-sentences.tsx`, `source-list.tsx` + `source-row.tsx` `SourceRow`, `manual-run.tsx`, `usage-card.tsx`, new feature block (server, in `page.tsx` or `dashboard/`) |
| `#items` (`items-dark`, `items-mobile`) | `/items` → `src/app/items/page.tsx` `ItemList` | `filters.tsx` `Filters`, `pager.tsx`, `reading-desk/item-row.tsx` `ItemRow`, `primitives.tsx` `FilterSelect`/`EmptyState`/`SourceAvatar`, `ui/verdict-badge.tsx`, `ui/tag-chip.tsx`, `ui/input.tsx`; optional client leaf for the ≤540 toggle |
| `#detail` (`detail-dark`) | `/items/[id]` (+ `/items/[id]/share`) | `items/[id]/item-detail.tsx`, `summary-view.tsx`, `chat/chat-pane.tsx`, `message-list.tsx`, `composer.tsx`, `thread-picker.tsx`, `usage-meter.tsx`, `ui/textarea.tsx`, share page restyle by inheritance only |
| `#sources` (`sources-dark`) | `/sources` | `sources/page.tsx`, `add-source-form.tsx`, `remove-source.tsx`, `reading-desk/confirm-delete.tsx` `ConfirmDelete`, `source-row.tsx` |
| `#settings` (`settings-dark`, `settings-mobile`) | `/settings` (sections recipients, filters, model, pool) | `settings/page.tsx`, `recipients-form.tsx`, `filters-form.tsx`, `model-form.tsx`, `pool-form.tsx`, `form-message.tsx` |
| `#prompts`, `#prompts-blog` (`prompts-dark`) | `/settings#prompt-summarise`, `#prompt-summarise-post` | `prompt-editor.tsx` `PromptEditor`, `version-list.tsx`, `preview-pane.tsx` |
| landing (`/`), demo strip, identity block, „↗ Landing page” | — | not ported |

### Tests that assert current text/selectors per view (update in the phase that changes them)

| View | Test | Asserts today |
|---|---|---|
| shell | `tests/e2e/seed.spec.ts` | `navigation „Główna nawigacja”`, links „Przegląd”/„Materiały”/„AI Digest”, `h1 „Przegląd”`, `button „Wyloguj”`, `main` `max-width: 1200px`, `body` background, `status` |
| shell | `theme.spec.ts`, `theme.anon.spec.ts` | `button „Motyw jasny”` / „Motyw ciemny” (`/Motyw/`), `html` class `light`/`dark` |
| shell | `portal-boundary.anon.spec.ts`, `manual-run.anon.spec.ts`, `run-and-source-status.anon.spec.ts`, `auth.setup.ts` | `button „Wyloguj”` presence/absence, `heading „Przegląd”`/„Materiały” |
| shell | `src/app/settings/nav.test.ts` | `NAV_LINKS` order and `/settings` href |
| Przegląd | `run-and-source-status.spec.ts` | `status „Ostatnie przebiegi”` + `listitem`s, `region „Źródła”` + `listitem`s, `region „Zużycie Claude”`, `main` text |
| Przegląd | `manual-run.spec.ts` | `status „Ręczny przebieg”`, buttons „Pobierz teraz”/„Zbuduj digest teraz”, `details „Dziennik przebiegu”`, „Zobacz dziennik”, „Trwa: Dzienny od …” |
| Przegląd | `usage.spec.ts` | `region „Zużycie Claude”`, „Dziś (czat, notatki, podglądy)”, USD disclaimer text |
| Przegląd | `src/app/dashboard/usage-card.test.ts`, `manual-copy.test.ts`, `manual-imports.test.ts`, `src/app/usage-imports.test.ts` | copy and import boundaries |
| Materiały | `items.spec.ts` (+ `support/items-expected.ts`) | `search „Filtry materiałów”`, labels „Szukaj w archiwum”/„Werdykt”/„Tydzień”, button „Filtruj”, link „Wyczyść filtry”, `article` rows, `h2` „Tydzień N · RRRR” / „Jeszcze nie w digeście”, `status`, title links |
| detail | `item-page.spec.ts` | `h1` = item title, link „← Materiały”, „Otwórz na YouTube”, „Transkrypcja”/„Treść artykułu”, `DETAIL_DISCLOSURE` `details`, tldr text, „Nie ma takiego materiału” |
| detail | `item-chat.spec.ts`, `team-summary-share.spec.ts`, `usage.spec.ts` | `region „Rozmowa”`, `list „Historia wątku”`, label „Twoje pytanie”, buttons „Wyślij”/„Zatrzymaj”/„Wygeneruj ponownie”/„Nowy wątek”, link „Podsumuj i wyślij”, `data-chat-*`/`data-share-state` attributes, „Generowanie odpowiedzi…”, „Poprzednie wersje (1)”, „Ten wątek jest jeszcze pusty.” |
| detail | `summary-view.test.ts`, `chat/status-copy.test.ts`, `usage-meter.test.ts` | copy |
| Źródła | `portal-sources.spec.ts`, `portal-sources.anon.spec.ts` | `h1 „Źródła”`, `region „Źródła”`/„Dodaj źródło”, label „Adres kanału (@nazwa) lub kanału RSS/Atom”, buttons „Dodaj”/„Usuń”/„Usuń bezpowrotnie”/„Anuluj”, `alertdialog`, `listitem`s, `status`; anon: no `link „Usuń”` |
| Ustawienia | `settings.spec.ts`, `settings.anon.spec.ts` | labels „Treść promptu”, „Minimalna długość filmu (sekundy)”, „Maksymalny wiek materiału (dni)”, „Odbiorcy …”, `region „Prompt streszczania filmów”`, `list „Zapisane wersje”`, buttons „Przywróć”/„Przywróć domyślny”/„Przywróć adres z serwera”/„Anuluj”, many `status` |
| Ustawienia | `settings-props.test.ts`, `actions.test.ts`, `settings-imports.test.ts` | props/actions/import boundary |
| all views | `scripts/ui-literals.test.ts` | no literal colour/bracketed value in views; `EXCEPTIONS` must lose the stale entries the change removes (the test fails on a stale exception) |
| tokens | `src/app/globals-tokens.test.ts` | token presence/values from signal-landing |

### Migration

**None expected.** No table, store, migration, route handler or Server Action is added; the read models
(`readEngineStatus`, `readItemList`, `readItem`, settings props) are read as they are. New client behaviour is local
only („Cofnij zmiany”, the ≤540 filter toggle). Rollback to `b9bfae7` is safe (styles only).

### Open follow-ups with `Trigger: signal-portal` (and other portal-UI triggers) — take

| Source | Item | Take |
|---|---|---|
| `archive/2026-11-22-signal-landing/follow-ups/review-fixes.md` „Favicon in Signal colours” | `src/app/icon.svg` Reading Desk colours | **take** (P1, shell) |
| same, „Signal radius scale and dialog shadow” | 6/10/16 + `--shadow` | **take** (P1); count `rounded-*` uses first |
| same, „Drop the `max-w-[68ch]` exceptions” | `--container-reading` exists | **take** (detail phase); remove the 7 `EXCEPTIONS` rows |
| same, „Dark border-strong contrast (F2)” | `.dark --border-strong #655b77` 2.87:1 | **take with a proposed value**: lighten to about `#6f6585` (≥3:1 on `--surface`, compute in research) — it feeds `--input`, every form field of this change; owner may veto at the visual gate |
| same, „Preview tablist semantics (O1)” | landing `ProductPreview` | **leave** — landing file, not a portal view; does not block (next change that edits `product-preview.tsx`) |
| same, „Landing canvas rule leaks into /login after client navigation (O4)” | `html:has(.signal-landing)` | **take, small**: guard the selector (e.g. `html:has(.signal-landing:not([style*="display: none"]))` or the plain `<a>` for „Zaloguj”); research picks one; nothing visible today |
| same, „Autonomous-run profile still names the 2026-11-14 board” `[human]` | `autonomous-run.md` § 6 | not this change (skill-owned) — still `[human]` |
| `archive/2026-11-14-portal-theme-refresh/change.md` follow-ups | `item-row.tsx` literals → tokens; two icon sets → one; `EmptyState` heading level as a prop | **take** all three (Materiały row redraw, P1 icons, `EmptyState` while restyling primitives) |
| `archive/2026-11-13-item-browse-and-page/follow-ups/review-fixes.md` #2 | thumbnails + YouTube embed | thumbnails **take** (decision 5); embed **leave** (Caddy `Referrer-Policy no-referrer` breaks it) |
| same, #6 | verdict labels written twice | **take** if the filter options or badge change: export once from `verdict-badge.tsx` |
| same, #9 | „Wyloguj” off-screen at 400 px | **take** (shell redraw; package top bar keeps it visible) |
| same, #10 | double rules where bordered blocks meet | **take** (run rows with lines, no boxed rows) |
| same, #11, #12 | English mode word in run line; removed source raw id | check state in research (12 is already handled: `REMOVED_SOURCE_LABEL`); #11 take if still present |
| `archive/2026-11-16-portal-sources/follow-ups/review-fixes.md` #5 | dialog width token on a second dialog | does not fire (no second dialog); `ConfirmDelete` restyle may publish the token anyway |

### Size and split (recommendation)

Coarse phases if done as one change: P1 foundation (radius/shadow/border-strong/sidebar tokens, icon merge, favicon,
`Card`/`StatTile`/`EmptyState`/`Button`/`Input`/`VerdictBadge` restyle, `AppShell`, O4 guard); P2 Przegląd; P3
Materiały (panel, rows, thumbnails, ≤540 toggle + chips); P4 item detail + chat; P5 Źródła; P6 Ustawienia + prompts
(„Cofnij zmiany”, collapsible versions); P7 E2E additions + docs (`AGENTS.md` § Phase 2 / Project Structure). That is
**7 phases**, over the ~6 limit, and P6 alone touches the riskiest spec (`settings.spec.ts`, 8 tests).

**Recommended split into two changes, shipped in order in this run:**

1. `signal-portal` (this change): P1 foundation + shell, P2 Przegląd, P3 Materiały, P4 item detail + chat, P5 E2E +
   docs — the daily-use views and every shared primitive.
2. `signal-portal-settings` (new, `fix:`): Źródła, Ustawienia, prompts — built on the primitives of (1), 3 phases
   (sources, settings sections, prompts + E2E/docs).

Fallback if the orchestrator keeps one change: 6 phases by merging P5 Źródła into P1's primitives phase is not
sensible; merge instead Źródła + Ustawienia (both are list/form restyles, no new behaviour) and keep prompts with E2E.

### Scope after the split (orchestrator, 2026-11-22)

**In this change:** shared components + `AppShell`/sidebar, Przegląd (`/`), Materiały (`/items`: list, filters incl.
the ≤540 px „Filtry” button + removable chips, rows with the tldr line, thumbnails per decision 5), item detail + chat
pane (`/items/[id]`; the share page only inherits the restyled shared components), the F2 dark `--border-strong` fix
(proposed `#6f6585`, ≥3:1 — research § 1), E2E + docs. Phases: `research.md` § Phase shape.

**Inherited by the next change `signal-portal-settings`** (not planned here): `/sources` layout (list left / form
right, one column <1150, quiet text „Usuń”, red only in the dialog, dialog text naming the source + archive sentence,
`ConfirmDelete` trigger restyle), `/settings` (index left → horizontal ≤800, recipients/filters/model/pool sections
with own save, „Adresy digestu” DESIGN-GAP), prompts (`PromptEditor` mono editor, „Cofnij zmiany”, collapsible
`VersionList` and preview explanation vs `settings.spec.ts`, `PreviewPane` layout incl. its two `rounded-lg` uses),
and their E2E/docs. It builds on this change's tokens (`--radius-sm` 6 px, `--shadow-dialog`, breakpoints `narrow`/
`nav`/`wide`), restyled `Card`/`Button`/`Input`/`Textarea`/`FilterSelect`/`VerdictBadge`/`SourceRow`, and the
`AppShell`. Those views change only by inheritance here.

### DESIGN-GAPs known now (research may add)

- Copy for zero watch-worthy items on the overview block; the feature block copy itself („N materiały warte Twojej
  uwagi”, „Zobacz wybór →”) is owner-accepted package copy, Polish plural forms chosen here.
- „Ręczny przebieg”, „Zużycie Claude”, „Adresy digestu”: production-only sections, no Signal layout.
- Processing-state filter options („W kolejce”, „Brak transkryptu”, „Błąd podsumowania”) — needs a read-model change;
  out of scope.
- Package page kickers and description lines (e.g. „ARCHIWUM WIEDZY”, „Mniej przeglądania…”) may be used as eyebrow
  + description; the h1 stays the screen name (decision 6).

## Autonomous decisions

1. **Next step `/10x-research signal-portal`** (step prompt fixes it), not the skill's default `/10x-plan`. Why: the
   scope spans 6 views, ~40 components and 15 specs; the radius count, the 800 px breakpoint, the overview link set and
   the thumbnail exposure need grounding. Would change: nothing — fixed by the prompt.
2. **Recommend splitting into `signal-portal` + `signal-portal-settings`.** Chosen over one 7-phase change. Why: the
   contract's ~6-phase ceiling, and settings/prompts carry the densest spec surface and the only new client behaviour
   besides the filter toggle. Would change: research showing Źródła + Ustawienia are pure class swaps (≤1 phase
   together) → keep one change at 6 phases. The orchestrator decides; research/plan should cut phases for (1) only
   unless told otherwise.
3. **Production copy and accessible names win over package copy wherever a spec asserts them** („Wyczyść filtry” link,
   „Dodaj”, „Usuń bezpowrotnie”, labels with units, „Główna nawigacja”). Package copy is used where nothing asserts
   it and it is not prototype-only text („TWOJA PRZESTRZEŃ”, kickers, helpers). Rejected: rewriting specs to the
   prototype's words (churn, and the prototype calls its own copy illustrative). Would change: the owner asking for
   the package wording.
4. **No „↗ Landing page” sidebar link.** Why: the landing is the logged-out face of `/`; a signed-in owner reaching
   `/landing` is an unplanned path through the proxy, and the link points at the prototype's own static page.
   Rejected: a link to `/landing`. Would change: the owner asking to preview the public page from the portal.
5. **YouTube thumbnails in scope** (DESIGN.md names the production values), as plain `<img>` from `i.ytimg.com` with
   `referrerPolicy="no-referrer"`, `loading="lazy"`, `alt=""`, the icon box underneath. Why: the data (video id)
   exists and no backend is added; the prompt lists thumbnails in scope. Cost: one third-party request per visible
   video row from the owner's browser (item-browse follow-up 2 named this). Would change: a CSP or the owner refusing
   third-party requests → keep the icon box (DESIGN-GAP stays).
6. **h1 stays the screen name** („Przegląd”, „Materiały”, „Źródła”, „Ustawienia”, the item title); the package's
   gradient slogans („Dobry moment na nowy pomysł.”) are not used as h1. Why: specs and the nav/heading pairing rely on
   them; slogans are landing tone. Would change: owner wanting the slogan as a subtitle (it could become the
   description line).
7. **No new routes** (`/settings/prompts` from the package's separate prompts view is mapped to the existing anchors).
   Why: hard keep „Server Actions, query params, every behaviour”; anchors already deep-link. Would change: the owner
   asking for a separate prompts page.
8. **„Na początek” (top 3 items on the overview) out of scope.** In the screenshot only, not in DIRECTION/DESIGN text;
   it adds an engine read to `/`. Follow-up. Would change: owner asking for it.
9. **Overview block links to `/items?verdict=watch&week=none`**, so the number equals the list it opens (the count is
   the next digest's). Would change: research finding `week=none` ≠ the `counts` population (then show the archive-wide
   count from the list instead, or drop the number).
10. **Orchestrator decision (2026-11-22, recorded by the research step): the split is ACCEPTED.** This change covers
    shell + shared components, Przegląd, Materiały, item detail + chat (share by inheritance), F2, E2E + docs; Źródła,
    Ustawienia and prompts go to the separate next change `signal-portal-settings` (§ Scope after the split). Decided
    by the orchestrator, not this step. Would change: the orchestrator or owner merging the changes again.
11. **Research step: radius remap limited to `--radius-sm` → 6 px** (0 current uses) instead of remapping `--radius-lg`
    to 16 px (would move `settings/preview-pane.tsx`, a next-change file). Would change: the settings change wanting
    the full 6/10/16 scale — then remap `lg` there.
12. **Research step: O4 fixed by a plain `<a href="/login">` in `LandingHeader`** (precedent `global-error.tsx`), not
    an attribute selector on Next's inline hidden style. Would change: a smoke/E2E needing client navigation there.
13. **Research step: ≤540 toggle as a client leaf that collapses only after hydration**, not `<details>` (a closed
    `<details>` hides fields at every width; E2E runs at 1280). Would change: owner accepting no-JS-collapsed filters.
14. **Research step: thumbnail fallback without client code** (image laid over the icon box, `alt=""`). Would
    change: the visual gate showing a broken-image glyph — then a client `onError` leaf.
15. **Plan step: six phases** (P1 foundation + shell impl, P2 helpers tdd, P3 Przegląd impl, P4 Materiały impl, P5
    detail + chat + docs + seam sweep impl, P6 E2E); 0-watch state = neutral line (DESIGN-GAP copy ours), chips at every
    width outside the search form, skip link added. Details and reversal conditions: `plan.md` § Autonomous decisions.
