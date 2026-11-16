# Visual review — `portal-sources`, 2026-11-16

Scope: plan row 4.6 (`/sources`: list, channels-unavailable note, pending, refusals, duplicate, channel unavailable,
dialog, dialog error, after removal, engine database unavailable, nav at 400 px) plus a regression check of the
dashboard „Źródła” card, whose row was extracted to `src/components/reading-desk/source-row.tsx`. Screenshots:
`../screenshots/` (12 states × 2 themes × 2 widths = 48 files, index in `../screenshots/README.md`).

## Method

- **Capture: Playwright, not Claude-in-Chrome**, as in the accepted `item-chat`, `portal-audit-fixes` and
  `portal-theme-refresh` gates: Chrome's screenshot tool returns the image to the agent only and cannot write the PNG
  files this gate commits. Repo `@playwright/test` Chromium, the capture script in the scratchpad (never committed).
- **Server:** `pnpm build` + `scripts/portal-local.sh serve 3101` (visual port only), env as `playwright.config.ts`
  sets it (`SMTP_*` → the test-only sink `tests/e2e/support/smtp-sink.ts` on 3102, `PORTAL_LOGIN_EMAIL`,
  `PORTAL_PUBLIC_URL`), `AI_DIGEST_ROOT`/`AI_DIGEST_ENGINE_ROOT` in a fresh scratchpad directory seeded with
  `tests/e2e/support/engine-seed.ts` (never `data/`). `portal-local.sh` unsets `YOUTUBE_API_KEY`;
  `/api/health/ready` showed `sources_channels=disabled`. The removals wrote `data/sources.yaml` in that seeded root only.
  Engine-unavailable: same session root, `AI_DIGEST_ENGINE_ROOT` on a second root holding only the seed's
  `sources.yaml` (`engine_db=SQLITE_CANTOPEN`).
- **Login:** through the UI (profile § 9): „Wyślij link logowania”, link from the sink's mailbox, „Zaloguj”;
  `storageState` reused.
- **States through the product only:** every refusal through the form, every removal through the dialog; the dialog
  error is the product's own `last_channel` refusal; the pending state by holding the Server Action POST in the browser
  for 3 s (`page.route`; no server or guard change). No real network: the only URLs typed were loopback (refused by the
  SSRF guard before any connection) and `.invalid` hosts already in the list (refused as duplicates before any fetch).
  Nothing written to a database by hand.
- **Comparison:** the accepted `context/archive/2026-11-14-portal-theme-refresh/screenshots/01-overview-full-*`
  (dashboard and its „Źródła” card) and `theme-values.md` tokens; the kit's `ConfirmDelete`
  (`designs/src/components/reading-desk/primitives.tsx`) for the dialog. The board has no sources screen (DESIGN-GAP 10).

## Findings

- **V1 — the „Usuń” button jumped between rows (fixed, `562292a`).** `SourceRow` put the action in the same
  `flex-wrap` line as the text (`ml-auto`), so on a row with a date or a reason the button wrapped onto its own line:
  at 1280 px three of five rows had „Usuń” on a second line, in different places, and „Jeszcze nie sprawdzono” moved
  from line 1 to line 2 between two otherwise identical rows. Fix: the text wraps in its own `min-w-0 flex-1` column
  and the action sits in a `shrink-0` column, right and centred, on every row. A row without an action (dashboard)
  renders as before. All 48 shots were taken after the fix.
- **Dashboard (02, 11): no regression.** Same row as the accepted `01-overview-full-*` (avatar, name, „Kanał”/„Blog”,
  state word with icon, „od <data>”, reason); the only differences are the seed's fifth source and the new nav entry.
- **Layout.** 1280 px: two cards side by side („Źródła”, „Dodaj źródło”), the add card's height follows its content.
  400 px: the cards stack inside the 16 px gutter, the top bar keeps the theme switch and „Wyloguj”, the nav row shows
  „Przegląd”, „Materiały”, „Źródła” with „Źródła” active (`aria-current="page"`, logged in every shot). No horizontal
  scroll in any shot (`scrollWidth − clientWidth` = 0, all 48).
- **Tokens.** `Card`, `SourceAvatar`, `Button` (primary „Dodaj”, destructive „Usuń”, outline „Anuluj”), `Input`,
  `text-text-muted` notes, `text-success`/`text-destructive`/`text-warning` for state icons and message tones; the
  dialog uses `bg-popover`, `border-border-strong` and `bg-background/80` overlay. Both themes keep the accepted
  palette (violet accent on „Dodaj”, the field's focus ring).
- **States.** All render as planned: the channels-unavailable note above the field (every shot, no key); „Sprawdzanie…”
  with the button disabled (03); one message line per refusal under the field — invalid input and duplicate,
  blocked address, no key (04–07) — while the list keeps its 5 rows; the dialog with the kit copy verbatim and the
  DESIGN-GAP note about collected items (08); the row gone after the removal (09); the refusal kept inside the dialog
  as `role="alert"` (10); the list without state words and the note „Stan źródeł jest niedostępny…” (12).
- **Keyboard.** The dialog's initial focus is on „Anuluj” (logged as `document.activeElement` in all four 08 shots),
  never on „Usuń bezpowrotnie”. Esc and focus return are Radix `AlertDialog` defaults, not exercised in this gate.
- **Observation (not a fix):** five solid destructive „Usuń” buttons make the list heavy, but the kit's `ConfirmDelete`
  trigger is `variant="destructive"` and this slice copies it; for the owner (row 4.7) if he wants a lighter trigger.
- **Not captured:** a successful add (not in row 4.6; the SSRF guard refuses every local feed by design and has no test
  bypass) and the empty list (not in row 4.6; unreachable, the last channel cannot be removed). Code-reviewed only.

## Hand check of computed values

- **Dashboard tile vs the list (02, 01):** the tile shows „Źródła 5 · 2 z błędem”. The `/sources` list has 5 rows
  (2 channels + 3 blogs in the seed's `sources.yaml`) ✓. `SourcesTile` (`src/app/page.tsx`): bad = failed + empty =
  1 (`@e2e-failing`, „Błąd”) + 1 (`hollow.e2e.invalid`, „Brak wpisów”) = **2**, icon `XCircle` because failed > 0 ✓.
- **After the removals (11):** `gone-soon.e2e.invalid` and `@e2e-failing` removed → 5 − 2 = **3** rows on both pages
  and in `data/sources.yaml` (1 channel, 2 blogs); bad = 0 failed + 1 empty = **1**, icon `AlertTriangle` because
  failed = 0; the tile reads „3 · 1 z błędem” ✓.

## Gate after the fix

`pnpm lint && pnpm format:check` OK; `next typegen && tsc --noEmit` OK; Vitest 96 files / 2189 tests (= the
impl-review step, +0; contract baseline 90 / 2003 + 6 files / +186), `scripts/ui-literals.test.ts` green; `pnpm build`
OK; `scripts/portal-local.sh smoke 3100` `portal-local: ok`; `pnpm exec playwright test` 41 passed (baseline 33 + 8).
Ports 3100–3103 free after.

VISUAL: PASS — 12 states (48 shots) of row 4.6 plus the dashboard card in both themes at 1280 and 400 px; „Usuń” wrapping between rows found and fixed (562292a); source count and „z błędem” hand-checked before and after removal; successful add and empty list not in the row and not reachable (code-reviewed).
