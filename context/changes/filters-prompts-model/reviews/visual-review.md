# Visual review — `filters-prompts-model` `/settings`, 2026-11-17

Scope: plan row 6.4 (default, versions list, unsaved edit, preview running, preview done side by side, preview refused
for budget, run active and disabled, filters out of range, model saved, store unavailable `too_new`, no candidates;
light + dark, 1280 and 400 px), plus the restore question over an unsaved edit, filters saved and the nav entry on
another page. Screenshots: `../screenshots/` (16 states, 64 files, index in `../screenshots/README.md`).

## Method

- **Capture: Playwright.** As in the accepted `portal-landing-page` and `chat-share-obs-fixes` gates, the committed
  PNGs are Playwright's: the Claude-in-Chrome screenshot tool returns images, not files, and a desktop Chrome window
  does not reach 400 px. Chrome was not used for a live look this time (the states needed six server restarts over
  different roots and a login per Chrome session; Playwright covered every state and the keyboard checks).
- **Server:** `pnpm build` + `scripts/portal-local.sh serve 3101` (visual port only), env as `playwright.config.ts`
  sets it (`SMTP_*` → the test-only sink on 3102, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`, `AI_DIGEST_E2E_DIR`,
  `AI_DIGEST_CHAT_FAKE=1` except for the disabled state). Portal root and engine roots in the scratchpad, seeded with
  `tests/e2e/support/engine-seed.ts`; never `data/`.
- **States reached through the product:** saves, restores and previews through the UI; the budget through 30 real
  `POST /api/settings/preview` calls. Two states need a file the product never writes by itself: the wrapper's
  `data/run-active` marker (written by the scheduled wrapper in production) and a `settings.db` with `user_version` 99
  (a newer image's store); both only in throwaway scratchpad roots.
- **Comparison:** no board or kit frame exists for `/settings` (change.md DESIGN-GAP S-07). Checked against
  `designs/DESIGN.md` § Settings (sticky section index at ≥ 1024 px, wrapping anchors below, labels above controls, a
  full-width monospace editor with min-height 240 px) and the accepted shell of the theme-refresh gate.

## Findings — fixed on the branch

1. **Saved prompt never equal to the editor (CRLF).** A form submit sends a textarea's line breaks as CRLF, so every
   saved version stored `\r\n`, the editor (LF) never matched it again: „niezapisane zmiany” stayed on after typing the
   saved text back, the counter overstated the length by one per line (1279 shown for 1261 characters), the `unchanged`
   refusal could never fire, and the prompt reached the model with CRs. Fixed in `src/app/settings/actions.ts`
   `savePromptAction` (CRLF/CR → LF before `savePromptVersion`); unit case in `actions.test.ts` (red without the fix);
   the E2E `settings-prompt-versions` now types the saved text back and asserts the flag clears (it failed on this bug
   first). Commit `4969466`.
2. **Focus lost by the unsaved-edit question.** „Przywróć” (and „Przywróć domyślny”) over an unsaved edit replaced the
   clicked button with the inline question and the focus fell to `body`. Now the question focuses „Anuluj” (never the
   replacing action, as `ConfirmDelete` does) and „Anuluj” hands the focus back to the button it replaced
   (`version-list.tsx`, `prompt-editor.tsx`, ref callbacks, no effect). E2E `settings-prompt-versions` asserts both
   paths; removing `autoFocus` turned it red. Commit `4969466`.
3. **Disabled preview showed the generic failure.** The route sends `disabled` as an `error` frame and
   `previewEndText` mapped it to „Nie udało się dokończyć odpowiedzi.”, not the chat's refusal sentence DESIGN-GAP S9
   promises. Now „Rozmowa niedostępna: portal nie ma dostępu do subskrypcji.” (`copy.ts`; case in `nav.test.ts`, red
   without the fix). Commit `5d54c68`. Shots 13 are after the fix.

## Findings — verified

- **Tokens only.** `scripts/ui-literals.test.ts` green in the full Vitest run; computed colours are the theme tokens
  (light card `rgb(255,255,255)` / text `rgb(28,27,43)`, dark card `rgb(22,24,36)` / text `rgb(236,235,245)`, accent
  button `rgb(107,79,216)` light, `rgb(185,166,255)` dark), the same values the landing gate recorded.
- **Contrast (computed WCAG ratio against the surface):** light — label/editor 16.92, h1 and section index 15.42,
  hints and counter 6.28, button label 5.62, warning message 5.78, saved message 5.35; dark — 14.93, 16.41, 7.33, 8.82,
  10.77, 9.63. All ≥ 4.5.
- **Layout.** 1280: sticky section index (`w-section-index`) left of the form column; filters side by side; preview
  result two equal columns (measured x = 485 and 864, width 363 each). 400: the index becomes a wrapping anchor row,
  filters stack, the preview selects and button wrap, the two summaries stack. No horizontal scroll on any of the 64
  shots (`scrollWidth` = viewport). The editor is monospace, full width, readable in both themes and widths.
- **States.** Every row-6.4 state renders the planned copy (change.md S3–S9): out of range „Wartość poza dozwolonym
  zakresem.”, model „Zapisano model. …”, versions „Wersja n · date · zapisana / przywrócona z wersji 1” with „aktywna”,
  running „Generowanie podglądu…” with „Zatrzymaj”, done with „Obecne streszczenie” / „Podgląd z nowym promptem”,
  budget „Dzisiejszy limit rozmów wykorzystany.”, run active „Rozmowa wstrzymana: biegnie przebieg z harmonogramu.”,
  `too_new` keeps the filters and shows „Niedostępne” in the three settings sections (journal `settings_db=too_new`),
  no candidates „Brak materiałów z gotowym tekstem. …”.
- **Nav entry.** „Ustawienia” after „Źródła” on `/sources` (sidebar at 1280, wrapping top nav at 400), active on
  `/settings`.
- **No prompt text where it does not belong.** With two saved versions carrying a marker string, `/`, `/items`,
  `/items/e2eVidClaim01`, `/sources` and `/landing` answer 200 without it, and the portal journal (19 lines:
  `settings_save=ok|refused kind=… reason=…`, `settings_preview=done|refused reason=…`) has no prompt text.

## Observations for owner row 6.5 (not fixed)

- After a refused filters save the field shows the stored value again (React resets the form after the action), so
  „Wartość poza dozwolonym zakresem.” stands under 180, not under the refused 99999. Follow-up #14.
- „Przywróć mimo to” is a primary button, „Przywróć domyślny mimo to” an outline one.
- The refusal copy is the chat's („Rozmowa wstrzymana…”, „Rozmowa niedostępna…”), as S9 chose; the preview is not a
  conversation.
- `too_new`: the heading „Niedostępne” repeats in the sentence under it.
- The reserved status lines (`min-h-5` each) leave a visible gap between „Zapisz prompt” and „Wersje”.
- „Model streszczeń” (`FilterSelect`) is a muted label, the filter labels are bold.

## Hand check of computed values

Hint text, light: L(`#5f5e75`) = 0.1172, L(white) = 1 → (1 + 0.05) / (0.1172 + 0.05) = **6.28** ✓ (the script's
value). Counter after the fix: the seeded built-in prompt is 1259 characters; typing „\nX” gives 1261 and the counter
says 1261 (before the fix the saved version read 1279 = 1261 + 18 line breaks as CRLF).

## Gate

After fix 1–2: lint, format, typegen + tsc, Vitest 132 files / 2701 passed (handoff 2700 + 1), build, smoke 3100, full
Playwright 60 passed (spec extended, count unchanged). After fix 3: the same, Vitest 2701 passed, Playwright 60 passed.
Ports 3100–3103 free after.

VISUAL: PASS — /settings, 16 states light + dark at 1280 and 400 px (64 shots); three discrepancies fixed (CRLF prompt save, lost focus on the restore question, generic text for a disabled preview); tokens only, contrast ≥ 5.3, no horizontal scroll, no prompt text outside /settings.
