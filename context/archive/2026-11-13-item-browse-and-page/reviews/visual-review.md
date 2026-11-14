# Visual review — `item-browse-and-page` (S-03), 2026-11-14

Step: visual gate of run 2026-11-13-obsfix3-s02, per `.claude/skills/10x-autonomous-run/references/visual-gate.md`.
Scope: plan row 5.8 — `/items` (populated with week groups, filters applied, „Bez werdyktu”, no match, no items, busy,
unavailable, pager) and `/items/[id]` (ready video with transcript closed and open, partial post, no transcript,
summary failure, waiting, not-found 404, busy, unavailable) at 1280 px and 400 px (profile § 9), against the kit
`ItemsSketch` (`/styleguide/screens#items`, `#item-detail`), `designs/DESIGN.md` § Items list / § Item detail and
`designs/docs/SCREENS.md` § Item list and detail variants. Screenshots and the state → file → width table:
`../screenshots/README.md`.

## Setup

- Portal: `pnpm build` + `scripts/portal-local.sh serve 3101`, restarted per engine root, with `AI_DIGEST_ROOT` = one
  scratchpad portal root and `AI_DIGEST_ENGINE_ROOT` = one scratchpad engine root per state (`populated`, `empty` from
  `tests/e2e/support/engine-seed.ts`; `pager` = populated + 60 videos through the engine stores; `unavailable`;
  `busy` under an uncommitted exclusive lock). Mail goes to the test-only sink on 3104. No real SMTP, no `data/`, no
  `.env` value read.
- Kit: the scratchpad copy of `designs/` (identical to `designs/src` and `package.json` by `diff -rq`),
  `npm run dev -- -p 3102`, opened as `localhost:3102` (as `127.0.0.1` the dev client does not hydrate, so the sketch's
  variant select did nothing — decision 2); stopped before the E2E suite.
- Tools: Claude-in-Chrome (the preselected browser, own tab, closed at the end) for the live judgement — login through
  the UI with the sink's link, row metrics, select widths, the disclosure opened by keyboard (Enter) and the computed
  focus outline, the 404 page; Playwright for the PNG files at the exact widths (decision 1).

## Findings

| # | What | Where | Severity | Outcome |
|---|---|---|---|---|
| V1 | Filter order „Źródło / Werdykt / Tydzień / Tag”; DESIGN.md § Items list orders `[Źródło] [Werdykt] [Tag] [Tydzień]` | `src/app/items/filters.tsx` `Filters` | real (minor) | fixed `8f4b4f1`: „Tag” before „Tydzień” (tab order follows) |
| V2 | The source link that replaces the player (DESIGN-GAP 8) sat at the bottom, under the tags; the kit puts the player (video) and „Otwórz oryginalny artykuł” (blog) directly under the title and verdict, before the summary | `src/app/items/[id]/item-detail.tsx` `ItemDetailView` | real | fixed `8f4b4f1`: the link paragraph moved into the player slot, before `Body` |
| V3 | At 400 px the nav row with „Przegląd” + „Materiały” is wider than the screen: „Wyloguj” sits off-screen until the nav row is scrolled sideways (the page itself stays `scrollWidth=400`) | `src/components/reading-desk/top-nav.tsx` `TopNav` (copied kit) | observation | not changed: DESIGN.md § Layout „allow horizontal scroll at small widths” for the top nav, and the kit's `TopNav` has the same `overflow-x-auto`; owner question Q3 |
| V4 | Double rule where a bordered block follows another: the summary-failure `EmptyState` (`border-y`) then the transcript `<details>` (`border-y`); the last list row's `border-b` then the pager's `border-t` | `item-detail.tsx` `Body`/`ItemDetailView`, `src/app/items/pager.tsx` `Pager` | observation | not changed: same pattern as S-02 V4 (each block keeps its own rules); owner question Q4 |
| V5 | Search sits under the heading with a visible label „Szukaj w archiwum”, and the count above the list; the DESIGN.md wireframe puts search at the right of the heading and the count at the end of the filter row | `src/app/items/page.tsx` `ItemList`, `filters.tsx` | observation | not changed: the kit sketch renders no list header, the wireframe is ASCII only; the labelled full-width search keeps „search is never hidden” and the label rule; recorded for Q1 |
| V6 | At ≥ 1024 px DESIGN.md names five columns (`80px minmax(0,1fr) 180px 160px 100px`, tag and date in their own columns); the kit's own `ItemRow` (which the portal copies) uses three columns with tags under the takeaway and the date on the meta line | `src/components/reading-desk/item-row.tsx` `ItemRow` | observation | not changed: the portal follows the kit component, and the kit frame `kit-items-list-desktop.png` matches the portal row for row |
| V7 | The detail title is `text-h1` (36 px) from 640 px; the kit sketch uses `text-h2` | `ItemDetailView` | observation | not changed: DESIGN.md § Item detail asks h2 only below 640 px, which the portal does |

No new DESIGN-GAP: every copy string seen on screen is one of DESIGN-GAPs 1–8 in `change.md` (or the reused S-02
`EngineState` copy, gap 7).

## Judgement against the kit and the plan

- **Rows**: same grid as the kit `ItemRow` (80 px fallback icon box 80×45, title, avatar + meta line, takeaway or warning
  line, tags, 180 px verdict column at ≥ 1024 px, verdict below the text at 400 px); row height content-driven (97 px
  plain, 142 px with tags; min 76 px). The waiting row („W kolejce — …”, gap 2) uses the kit's warning-line pattern; the
  partial post carries „Artykuł · tylko fragment wpisu” (gap 3); no row without a summary shows a verdict
  („Missing/error content must not become `skip`”).
- **Week groups**: textual headings, no cards: „Jeszcze nie w digeście”, „Tydzień 45 · 2026”, „Tydzień 41 · 2025”.
- **Filters**: native selects in the kit's `FilterSelect` (visible labels, 44 px), plain GET form; „Wyczyść filtry” as a
  text link; applied filters keep their values (`04-list-filtered-*`). No match and no items are different empty states
  (kit: „distinguish no matching filters from not-yet-configured sources”).
- **Detail**: meta line, serif title, verdict badge + muted reason, the source link in the player slot (after V2), „W
  skrócie”, „Co nowego”, „Dla kogo”, „Fragmenty” (video: `01:05 — Ważny moment` links to `…&t=65s`, 44 px), tags, then
  the closed `<details>` „Transkrypcja” / „Treść artykułu”; reading copy `max-w-[68ch]`; one page scroll, no nested
  scroll. The non-ready states use the kit's `EmptyState` with no destructive colour; the kit's retry buttons are out of
  scope (read-only slice).
- **Keyboard / focus**: Tab order logo → „Przegląd” → „Materiały” → „Wyloguj” → search → four selects → „Filtruj” →
  „Wyczyść filtry” → first row (12 Tabs, `14-list-focus-row-*`); the `<summary>` takes focus with Chrome computed outline
  `solid 2px rgb(213, 172, 115) 3px`, is 44 px high, and Enter opens it (`open=true`, text „hello” shown). Nothing
  destructive on these pages.
- **404**: `/items/doesNotExist1` answers status 404 with „Nie ma takiego materiału” and „← Materiały”, nav kept
  (Chrome and Playwright).
- **Busy / unavailable**: list and detail both render S-02's `EngineState` („Silnik właśnie pracuje”, „Stan jest
  niedostępny”), status 200, no stack trace, nothing created in the unavailable root.
- **400 px**: `scrollWidth=400` in every state; selects wrap one per line under their labels; titles and meta wrap.

## Hand-checked number

„11 materiałów” (populated seed, `/items`). Rule (`readItemList`): accepted items. Seed (`engine-seed.ts`
`seedEngineRoot`): `e2eVidWatch1`, `e2eVidSkim01`, `e2eVidSumWt1`, `e2eVidTrWait`, `e2eVidBlockd` (5) +
`SEED_ITEMS` `claimedThisYear`, `claimedLastYear`, `postPartial`, `exhausted`, `noCaptionsOld`, `gone` (6) = **11**,
and Chrome counted 11 `article` rows ✓. „Bez werdyktu” = TrWait, SumWt1, Blockd (waiting) + exhausted (summary
failed) + noCaptionsOld (no transcript) = **5** = „5 materiałów” ✓; 11 − 5 = 6 with a verdict (watch 2, skim 3, skip 1).
Week label: `thisWeek = isoWeek(now − 7 days)`, now = Sat 14 Nov 2026 → Sat 7 Nov 2026 = ISO week **45** ✓;
`now − 400 days` = 9 Oct 2025 → ISO week **41** ✓. Duration 600 s → „10:00” ✓; published `now − 3 days` → „11 lis 2026”
✓. Pager: 11 + 60 = 71 items, `PAGE_SIZE` 50 → ⌈71/50⌉ = **2** pages = „Strona 1 z 2” ✓.

## Verification after the fix (`8f4b4f1`, observed in this step)

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 79 files / 1738 tests (slice baseline 79 / 1738; main baseline 73 / 1686: +6 / +52) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | `portal-local: ok`; 3100 free |
| `pnpm exec playwright test` (cold, 3102/3103 free first) | 20 passed (baseline 20); 3102/3103 free after |
| Screenshots | all 42 portal PNG captured from the build with both fixes (kit PNG separate) |

No deliberate break for V1/V2: they move markup, no test asserts order or position, and the specs that find these
elements by role and name stayed green (decision 3).

## Owner questions (rows 5.9–5.11 stay open)

- **Q1 (row 5.9)**: Accept the list copy and layout chosen for the gaps — week headings „Tydzień 45 · 2026” and
  „Jeszcze nie w digeście”, the four „Wszystkie …” options and „Bez werdyktu”, the count „N materiałów” above the list,
  the labelled search under the heading (V5), the waiting line „W kolejce — transkrypt lub podsumowanie w toku”, the pager
  „Nowsze / Strona N z M / Starsze” — or give the wording/placement you want (`01-list-populated-*`, `17-list-pager-*`).
- **Q2 (row 5.9)**: Accept the detail copy — „Otwórz na YouTube” / „Otwórz oryginalny artykuł” in the player slot, the
  transcript sentences („Film nie ma napisów.”, „Limit prób wyczerpany (3).”), „Podsumowanie nie powstało. Powód: …”, „W
  kolejce”, „tylko fragment wpisu”, „Nie ma takiego materiału” (`07`–`13`)?
- **Q3 (row 5.10)**: At 400 px „Wyloguj” is off-screen until the nav row is scrolled (V3); acceptable as the kit's
  scrolling nav, or should the sign-out move (e.g. wrap below) on phones?
- **Q4 (row 5.10)**: The doubled rules (summary failure above the transcript, last row above the pager, V4) — keep, or
  drop one rule?
- **Q5 (row 5.10)**: Confirm the deviations — no player or thumbnail, text filter without transcripts, tag filter,
  waiting items under „Bez werdyktu”, „Tydzień” = digest week, the removed source shown as its raw channel id
  (`UCe2egone…` in `02-list-weeks-*`).
- **Q6 (row 5.11)**: After the deploy, open `/items` and one `/items/<id>` on the server cold and warm: each under 1 s?

VISUAL: PASS — every row-5.8 state (list populated, week groups, filtered, Bez werdyktu, no match, no items, pager, busy, unavailable; detail ready video closed and open, partial post, no transcript, summary failure, waiting, 404, busy, unavailable) captured at 1280 and 400 px against the kit ItemsSketch frames; two real discrepancies (filter order, source link position) fixed in `8f4b4f1`; DESIGN-GAP copy and the nav overflow at 400 px stay with the owner (rows 5.9–5.10)
