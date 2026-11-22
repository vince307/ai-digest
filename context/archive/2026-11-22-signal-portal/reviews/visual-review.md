# Visual review — `signal-portal` (2026-11-22)

Gate step of run `2026-11-22-signal`, per `.claude/skills/10x-autonomous-run/references/visual-gate.md`. Capture:
Playwright (the repo's `@playwright/test` Chromium, headless; capture script in the session scratchpad, not committed)
against the standalone build of the branch (`da26430`, then `6afe7d7` for the re-shot sidebar/1100 frames) on the visual
port 3101; test-only SMTP sink on 3102; login through the UI. Three scratch engine roots under `$TMPDIR` (never `data/`):
`pop` = `tests/e2e/support/engine-seed.ts` plus one long-title watch video added through the engine stores (same method
as the seed); `empty` = the seed's `empty` variant (0 items, 0 watch); `broken` = the `empty` variant with
`data/ai-digest.db` overwritten by text (unreadable → „niedostępny”). Chat turns ran through the E2E scripted query
(`AI_DIGEST_CHAT_FAKE=1`), never Claude. Thumbnails: `i.ytimg.com` intercepted — aborted (fallback icon) or answered with
a local stand-in image (`*-thumbs.png`); no request left the machine. Claude-in-Chrome not used (optional; Playwright
gives committed files). 116 PNGs under `screenshots/gate/` (list: `screenshots/README.md`). Every shot asserted
`scrollWidth <= clientWidth`: **no horizontal scroll in any file**, and recorded the `<html>` theme class (matches the
file name in all 116).

## Against the package (`designs/signal/screenshots/`) and `screenshots/before/`

| View | Package frame | What matches | Differences (all decided earlier, none fixed here) |
|---|---|---|---|
| Shell 1280 | `overview-dark.jpg` | 224 px sidebar (measured), brand tile, „TWOJA PRZESTRZEŃ” mono eyebrow, active row on the lavender tint with the 3×16 left marker, quiet „Motyw …”/„Wyloguj” at the bottom | no „↗ Landing page”, no identity block, no „INTERAKTYWNY PROJEKT” strip (`change.md` decisions 4, 6) |
| Shell 1000 | — (package has no mid width) | sidebar 190 px (measured) | **fixed here**: see § Fixes |
| Shell 700 / 400 | `items-mobile.jpg` | top bar: brand, theme icon, „Wyloguj” (visible at 400, unlike before), links in one row with the active pill | package shows „Motyw jasny” as text; ours is the icon with an accessible name (fits 400 with „Wyloguj”) |
| Przegląd | `overview-dark.jpg`, `overview-light.jpg` | eyebrow „TYDZIEŃ 47 · 2026”, „Wszystkie materiały ↗”, gradient block „2 materiały warte Twojej uwagi.” + „Zobacz wybór →”, one bordered 4-metric strip (2×2 at 400), runs as lines, queue with three verdict counters above the unchanged sentences, compact sources, manual-run and usage panels below | heading „Przegląd” instead of the slogan h1; no „Na początek” top-3 (read-model change, plan § Not doing); runs carry reason/step lines and the image tag (product data the package lacks) |
| Przegląd, 0 watch | — | neutral line „Na razie nic nie ma werdyktu „Warto obejrzeć”.” in a bordered strip, no gradient, no button (`overview-empty-*`) | copy is the DESIGN-GAP proposal — owner row 3.5 |
| Materiały | `items-dark.jpg`, `items-mobile.jpg` | one panel: search + four selects, „Filtruj”/„Wyczyść filtry”; rows 76×48 thumb box (video icon / document icon for the blog post), title, one-line tldr, meta, tags, verdict at the right; at 400 search + „Filtry” toggle, fields folded, verdict under the row | no „ARCHIWUM WIEDZY” eyebrow/subtitle/week badge; „Wyczyść filtry” under the selects instead of beside; week group headings and state lines („W kolejce — …”, „Nie udało się podsumować — …”, „Bez transkryptu — …”) are product structure; title clamps at 2 lines (same as before the change, `ItemRow`) |
| Materiały chips | — (package has no chips frame) | „Warto obejrzeć ×”, „agenty-e2e ×” under the fields in the panel, at both widths | — |
| Detail + chat | `detail-dark.jpg` | article on the solid surface, verdict badge + reason, summary sections, tags, transcript disclosure; chat beside from 1150 px (one column at 1100, measured), user message on the lavender tint with „Ty”, „Claude” mono accent eyebrow, no gradient, usage meter lines | no YouTube embed block and no slogan h1 (decisions 4, 6); item title is the h1 at display size, so a very long title takes 7 lines at 1280 (`chat-answer-1280-light.png`) — wraps cleanly, no overflow |
| Sources, settings (1280) | — (next change) | inherit the new `Card`/`Button`/`Input`, nothing broken, layout as before | restyle is `signal-portal-settings` |

Before → after (`screenshots/before/`): boxed `StatTile`s become one strip; boxed run rows become lines; the item rows gain
the thumbnail box and verdict pill; the 400 px top bar now keeps „Wyloguj” and the theme switch on screen (item-browse
follow-up #9 closed); detail keeps its sections but drops `max-w-[68ch]` for the reading width.

## States captured

Overview watch / 0-watch / unavailable; items unfiltered, two chips, filters folded and unfolded at 400, empty result
(„Brak materiałów dla tych filtrów” + „Wyczyść filtry”), empty archive („Brak materiałów”), unavailable („Stan jest
niedostępny”), long title, blog row, thumbnail served and failed; detail at 1280/1100/400, transcript open; chat idle
(no thread), saved thread, generating (mid-stream, „Zatrzymaj”), finished answer („Odpowiedź gotowa.”), error line
(„Nie udało się dokończyć odpowiedzi.”), paused line („Rozmowa wstrzymana: limit subskrypcji (do 22:58).”, dark 400);
share page glance (all four); sources + `ConfirmDelete`, settings.

**Not captured**: the engine **busy** (`SQLITE_BUSY`) placeholder — reachable only by holding a write lock on the live
file; the unavailable placeholder (same `EngineState` component) is shown instead, busy is code-reviewed only. The
**loading** state of `/items` — streamed for a few ms on a local build; not captured.

## Numbers (hand-checked)

Seed `pop`: watch summaries = `e2eVidWatch1`, `e2eVidClaim01`, `vgLongTitle01` = 3; `e2eVidClaim01` is claimed in the
W46 digest, so the `week=none` population is 3 − 1 = **2**. The block says „2 materiały warte Twojej uwagi.”, the
queue counter says 2, and its link `/items?verdict=watch&week=none` lists 2 articles with status „2 materiały”
(`items-watch-from-overview-1280-dark.png`). Queue: 10 unclaimed accepted items = 2 watch + 3 skim (`e2eVidSkim01`,
post, `e2eVidGone001`) + 0 skip + 5 without verdict (`SumWt1`, `TrWait`, `Blockd`, `Failed1`, `NoCap01`): 2+3+0+5 = 10 ✓,
and „Do następnego digestu 10 · 2 warto obejrzeć” ✓. Empty root: 0 / 0 / „Brak” ✓.

## Focus and keyboard

- Skip link: first Tab focuses „Przejdź do treści”, shown as an accent pill top-left at 1280 and 400 in both themes;
  Enter moves to `#main`, the next Tab lands on „Wszystkie materiały ↗” inside `main` (checked in both themes).
- Nav focus ring: 2 px solid `--ring` outline — light `rgb(114,80,173)`, dark `rgb(192,169,255)` — on the brand link
  and on „Materiały” (`focus-nav-link-1280-*`), with offset, clearly visible on the active-tint row next to it.
- `ConfirmDelete` on `/sources`: initial focus on „Anuluj”, never on „Usuń bezpowrotnie”; Escape closes.

## F2 — dark input border (shown, owner decision 1.6)

The change applies `.dark --border-strong #6f6585`: the `ConfirmDelete` dialog border measures `rgb(111,101,133)` =
`#6f6585` (3.35:1 on `--surface`, above WCAG 1.4.11's 3:1; package value `#655b77` was 2.87:1). The filter selects show a muted
violet outline, findable on the dark panel (`f2-input-dark.png`, visual check; only the dialog border was measured);
light keeps `#91869f`.
Owner accepts or reverts (row 1.6).

## Thumbnails (shown, owner decision 4.5)

`items-*-thumbs.png`: a served image fills the 76×48 box desaturated over the icon; `items-*.png` (request failed):
the video icon alone; the blog post never has an `img`. Requests go from the owner's browser to `i.ytimg.com` without a
referrer — owner row 4.5.

## Fixes made

1. **Sidebar labels wrapped at 190 px** (`sidebar-1000-*`, `detail-1100-*` before the fix): at 800–1149 px
   „TWOJA PRZESTRZEŃ” and „Motyw ciemny” broke into two lines — `nav:not-sr-only` resets `white-space` to `normal`,
   and the eyebrow had no `nowrap`. `6afe7d7` `fix(signal-portal): etykiety paska bocznego w jednej linii przy 190 px`:
   `whitespace-nowrap` on the eyebrow in `AppShell` and `nav:whitespace-nowrap` on both labels in `ThemeToggle`.
   Measured after: eyebrow one line (right edge 173 px in the 190 px column), toggle label one line (right 167 px).
   Gate: lint + format, typecheck, Vitest 170 files / 3214 tests, build, smoke 3100, full E2E 96 passed.

## Observations (not fixed)

- Detail h1 at display size makes a 160-character title seven lines tall at 1280 — readable, no overflow; the package
  uses a smaller item title under a slogan h1, which this change dropped (decision 4). A size step-down is a
  `signal-portal-settings`/follow-up question, not a port defect.
- At 1000 px the queue's third counter („Pomiń 0”) wraps under the first two — flex wrap, intended.

VISUAL: PASS — shell, Przegląd, Materiały and detail + chat match the Signal package in both themes at 1280 and 400 (plus 1000/700/1100), no horizontal scroll in 116 shots, watch number hand-checked (3 − 1 claimed = 2 = list total), one real defect (sidebar labels wrapping at 190 px) fixed in 6afe7d7; F2, thumbnails and copy shown for the owner
