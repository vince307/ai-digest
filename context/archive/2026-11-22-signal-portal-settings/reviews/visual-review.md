# Visual review — `signal-portal-settings` (2026-11-23)

Gate step of run `2026-11-22-signal`, per `.claude/skills/10x-autonomous-run/references/visual-gate.md`. Capture:
Playwright (the repo's `@playwright/test` Chromium, headless; capture script in the session scratchpad, not committed)
against the standalone build of the branch on the visual port 3101; test-only SMTP sink on 3102 (login link and test
mail, never a real host); login through the UI. Scratch engine roots under `$TMPDIR` (never `data/`): **pop** =
`tests/e2e/support/engine-seed.ts` (populated), re-seeded fresh for each theme so the „Domyślny”/„Wbudowany” tags and
the 0-version state are seen in both; **broken** = pop with `data/ai-digest.db` and `data/settings.db` overwritten by
text; **key** = pop with a placeholder `YOUTUBE_API_KEY` (only to render the add card without the callout; nothing
submitted). Previews ran through the E2E scripted query (`AI_DIGEST_CHAT_FAKE=1`), never Claude. `i.ytimg.com` aborted.
Theme set through `localStorage` `ai-digest-theme`. Viewports: `1280` = 1280×900, `1100`/`1000` = that width × 900,
`400` = 400×860. Card shots (`settings-<section>-*`, `prompt-*`, `sources-add-*`, `dashboard-sources-*`) are element
screenshots of the card; `-full` = `fullPage` (content below the fold only). Every shot asserted
`scrollWidth <= clientWidth`: **no horizontal scroll in any file**; the `<html>` theme class matched the file name in
all of them. Files: `screenshots/gate/` (list in `screenshots/README.md`). All files are from the build of `32f7e6c`
except the recipients card and `settings-400-*`, re-shot on `0d83ce1` (see § Fixes).

## Against the package (`designs/signal/screenshots/`) and `screenshots/before/`

| View | Package frame | What matches | Differences (decided earlier — shown, not changed) |
|---|---|---|---|
| Źródła 1280 | `sources-dark.jpg` | kicker „TWÓJ WYBÓR, TWÓJ DIGEST”, h1, description; list card left with „YouTube i blogi” aside, rows: 2-letter avatar, name dominant, kind under it, state right („✓ OK”, „Błąd” + since + reason, „Brak wpisów”, „Jeszcze nie sprawdzono”), quiet „Usuń”; add card right with mono kicker „ROZBUDUJ SWÓJ PRZEGLĄD”, warning callout (left rule on raised surface), full-width gradient button | list title „Źródła” not „Obserwowane źródła” (spec-asserted region name); no „✓ N aktywnych źródeł” pill (owner row 5.6); label „Adres kanału (@nazwa) lub kanału RSS/Atom”, no placeholder/helper, button „Dodaj” not „Dodaj źródło +”, callout above the field (change.md DESIGN-GAP table); no „INTERAKTYWNY PROJEKT” strip, identity block, „↗ Landing page” (signal-portal decisions) |
| Źródła 1100 | — (rule: one column < 1150) | add card below the list (measured: list y 149–623, add y 647); 1000 px not shot separately for /sources: same one-column rule as 1100 | — |
| Źródła 400 | — | one column, no overflow; long state blocks wrap under the name, short ones („OK”, „Błąd”) stay beside it (flex wrap) | uneven alignment between rows is the wrap rule, not a defect |
| Delete dialog | — (DESIGN.md § Źródła) | names the source, archive sentence, „Anuluj” + red „Usuń bezpowrotnie”; **initial focus „Anuluj”** (all 4 frames), Escape returns focus to the row's „Usuń”; after a confirmed delete the focus is on the „Źródła” heading (`sources-after-delete-*`, rows 5 → 4 → 3) | the heading takes focus without a ring (programmatic focus after a mouse click; screen-reader target, by design) |
| Ustawienia 1280 / 1000 | `settings-dark.jpg` | kicker „DOPASUJ DO SWOJEGO WORKFLOW”, h1, description; index left 160 px at 1280 / 130 px at 1000 (measured), sticky (nav y = 24 at page end), quiet rows, hover/focus on the lavender tint; cards with section number, title, aside tag „Domyślny”/„Wbudowany”, two-column fields with helper lines, footer note left + button right | six index entries and six sections (Adresy digestu, Pula czatu, two prompts) vs the package's three; kicker numbers „01”–„06” as plain mono text above the title, not a bordered chip beside it (impl-review F5); no active-row state (no scroll-spy, hover/focus only); index hover uses `bg-watch-background` (F4) — owner row 5.6 |
| Ustawienia 400 | `settings-mobile.jpg` | index one horizontal row that scrolls inside itself (`settings-index-scrolled-400-*`), page has no overflow; fields one column, footer note above a full-width button | package's pill-style active index entry absent (as at 1280) |
| Prompt editor | `prompts-dark.jpg` | editor bar „Treść promptu” / „PL / JSON”, 300 px mono editor, counter „N / 32 000 znaków”, „Cofnij zmiany” / „Zapisz prompt” (save disabled until dirty), two collapsed blocks „Wersje promptu [n]” / „Jak działa podgląd?”, the preview panel „Sprawdź na materiale” (item + model selects) directly under them | editors live as sections 05/06 of /settings, not a separate view with its own slogan h1 (plan); bar label „Treść promptu” not „INSTRUKCJA SYSTEMOWA” (spec label); „Przywróć domyślny”, its question, version rows and the streamed preview are production-only (DESIGN-GAP in `prompt-editor.tsx`, `preview-pane.tsx`); status lines carry no reserved height (F2: a message pushes the blocks down by one line) |
| Dashboard „Źródła” card | `before/dashboard-*` | compact rows unchanged: small avatar, bold name, kind, state inline, reason/since on the next line | — (only the shared type-size fix below touches it: no element in this card changed) |

Before → after (`screenshots/before/`): Źródła gains the page head, the two-column split, avatars, the quiet „Usuń” and
the callout; Ustawienia trades the underlined, wrapping anchor list for a quiet sticky index (horizontal scroll row at
400), numbered cards with footers; the prompt editor gains the bar, counter, „Cofnij zmiany” and collapsed blocks.

## States captured

**Źródła**: list with OK / Błąd + reason / Brak wpisów / Jeszcze nie sprawdzono; state unknown (broken root: words
hidden, note „Stan źródeł jest niedostępny…”); add idle with the key callout, idle with a key (no callout), error
„Podaj @nazwę kanału YouTube…”, YouTube-key refusal; dialog with focus; after Escape; after a delete (focus on the
heading). **Ustawienia**: index desktop, sticky after scroll, hover, keyboard focus („Filtry”), 400 horizontal and
scrolled; recipients none stored / invalid („Niepoprawne: nope”, typed text kept) / saved („Zapisano.”, „Zapisane
adresy: 2.”) / test mail sent / partial („Serwer SMTP odrzucił część adresów: rejected@e2e.invalid”); filters idle,
refused („Wartość poza dozwolonym zakresem.”, typed 99999 kept — browser validation switched off on the form as the
spec does), saved; model idle with „Domyślny”, saved (tag gone); pool idle with today's use, refused, saved; every
section „Niedostępne” on the broken root (filters stay, they come from the sources file). **Prompt editor** (both
prompts unless noted): clean, dirty with counter „· niezapisane zmiany”, after „Cofnij zmiany”, near the limit
(31 950: „31 950 / 32 000”), over the limit (32 500 in the destructive colour, editor border red, save and preview
disabled), empty (save disabled), explanation open, versions open; films only: saved („Zapisano nową wersję…”, tag
„Wbudowany” gone), versions collapsed/expanded with 2 rows, after a restore (block still open, 3 rows, „przywrócona z
wersji 1 · aktywna”), „Przywróć domyślny” question with focus on „Anuluj”, preview idle / streaming („Zatrzymaj”,
„Generowanie podglądu…”) / result (stored summary beside „Podgląd z nowym promptem”) / error („Nie udało się dokończyć
odpowiedzi.”, `[e2e:error]`).

**Not captured**: the **empty source list** — unreachable through the product (`sources.yaml` needs at least one
channel; removing the last one is refused `last_channel`), the `EmptyState` is code-reviewed only. **Saving…**
transient button labels — a local action answers in a few ms; code-reviewed. Preview **paused** (`[e2e:limit]`) not
taken: it writes the chat-wide pause into the root (the spec avoids it for the same reason).

## Numbers (hand-checked)

Counter: the near-limit fill is 31 950 characters → „31 950 / 32 000 znaków” (thin-space grouping by `groupDigits`);
32 500 > 32 000 → destructive colour ✓. Sources after deletes: seed has 5 sources (2 channels + 3 blogs), delete
„gone-soon” → 4 rows, delete „fresh” → 3 rows ✓ (logged by the script). Index widths: `--spacing-section-index`
160 px at ≥1150 (measured 160), `-narrow` 130 px at 800–1149 (measured 130) ✓.

## Fixes made

1. **Mixed button and chip sizes** (`32f7e6c`): `cn` (`src/lib/utils.ts`) used plain `twMerge`, which does not know the
   theme's font sizes and read `text-small` as a colour, dropping it beside `text-foreground`/`text-text-muted`.
   Measured before the fix on /settings: default buttons 13 px, outline/secondary 15 px side by side („Cofnij zmiany”
   15 vs „Zapisz prompt” 13; „Przywróć adres z serwera” 15 vs „Zapisz adresy” 13), quiet „Usuń” 15 px. The package
   draws every button at one size (`.button` 0.875rem). `cn` now extends tailwind-merge with `THEME_FONT_SIZES`
   (the six `@theme` names; `utils.test.ts` keeps the list equal to `globals.css`). Every button is 13 px; the shared
   fix also brings tag chips, verdict badges, `FilterSelect` and the shell's „Motyw …”/„Wyloguj” to their declared
   13 px on the views shipped by `signal-portal` (package: pills/tags/filter selects 0.75rem, so closer than 15) —
   shown in `cn-glance-{overview,items,detail}-{1280,400}-{light,dark}`; no wrap or overflow there.
2. **Empty stretched block** (`32f7e6c`): with „Wersje promptu” open, „Jak działa podgląd?” stretched to the same
   height (grid stretch) — `items-start` on the blocks' grid in `prompt-editor.tsx`.
3. **Recipients buttons at 400** (`0d83ce1`): the row meant its buttons full width (`max-narrow:*:w-full`), but the
   children are forms, so „Przywróć adres z serwera” / „Wyślij mail testowy” stayed narrow under a full-width „Zapisz
   adresy”; `max-narrow:w-full` on both buttons in `recipients-form.tsx`.

Gate after the fixes: see handoff § 3.

## Observations (not fixed)

- The prompt card keeps an earlier status line beside a newer one („Zapisano nową wersję…” stays above „Przywrócono
  wybraną wersję…” and the preview error) — each form owns its live region; behaviour unchanged by this change.
- The unavailable sections read „Niedostępne” as the title and „Niedostępne: nie można odczytać…” as the text — copy
  predates this change (`copy.ts` `UNAVAILABLE_TEXT`).
- The prompt editor footer at 400 keeps „Cofnij zmiany” / „Zapisz prompt” side by side (fits; the package has no
  mobile prompt frame).
- F2 (no reserved height for the prompt status lines), F4 (index hover token), F5 (kicker as plain text) — shown above
  for the owner (row 5.6).

VISUAL: PASS — Źródła, Ustawienia and the prompt editor match the Signal package in both themes at 1280/400 (plus 1100/1000), every [visual] state reachable through the product captured with no horizontal scroll, focus rules hold (dialog „Anuluj”, heading after delete, reset question „Anuluj”), three real defects fixed (type sizes in cn, stretched block, narrow recipients buttons); decided differences and F2/F4/F5 shown for the owner
