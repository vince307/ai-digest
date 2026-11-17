# Screenshots — `portal-sources` visual gate (2026-11-16)

Playwright (repo `@playwright/test` Chromium, script outside the repo), standalone build on the visual port 3101,
desktop 1280 × 900 (viewport grown to the page height, so the sticky sidebar is drawn as on screen) and mobile 400 × 860
(full page; the dialog shots are viewport-only, because a full-page stitch cuts the fixed overlay). Theme from
`localStorage` `ai-digest-theme` (init script, or the theme switch's own class swap in place for the live states 09
and 10); every capture asserted the `html` class equals the theme and logged `scrollWidth − clientWidth` (0 in all 48).
Login through the UI with the link read from the test-only SMTP sink (port 3102). Engine roots seeded with
`tests/e2e/support/engine-seed.ts` under the scratchpad, never `data/`. The portal ran through
`scripts/portal-local.sh serve`, which unsets `YOUTUBE_API_KEY` (`/api/health/ready`: `sources_channels=disabled`), so
no step reached YouTube or the network. All 48 files were taken after the fix `562292a`. Each state has four files:
`<name>-{dark,light}-{desktop,mobile}.png`. Judgement: `../reviews/visual-review.md`.

| # | State (plan row 4.6) | Files | How reached |
|---|---|---|---|
| 01 | List with all four state words (OK, Błąd, Brak wpisów, Jeszcze nie sprawdzono), channels-unavailable note, „Źródła” active in the nav, „Wyloguj” visible at 400 px | `01-list-*` | `/sources` on the fresh seed (5 sources) |
| 02 | Dashboard „Źródła” card and tile (regression check of the extracted `source-row.tsx`) | `02-dashboard-*` | `/` on the fresh seed |
| 03 | Add pending: „Sprawdzanie…”, button disabled | `03-pending-*` | `http://127.0.0.1:3103/feed` submitted while the browser held the Server Action POST for 3 s (`page.route`, client side only) |
| 04 | Refused: invalid input | `04-refused-invalid-*` | „to nie jest adres” |
| 05 | Refused: blocked address | `05-refused-blocked-*` | `http://127.0.0.1:3103/feed` (the SSRF guard refuses loopback) |
| 06 | Duplicate | `06-duplicate-*` | `https://hollow.e2e.invalid/feed` (already listed) |
| 07 | Channel unavailable (no key) | `07-channel-unavailable-*` | `@e2e-new` |
| 08 | Confirm dialog open, initial focus on „Anuluj” | `08-dialog-*` | „Usuń” on `gone-soon.e2e.invalid` |
| 09 | List after a removal | `09-after-removal-*` | „Usuń bezpowrotnie” on `gone-soon.e2e.invalid` |
| 10 | Dialog error: „Nie można usunąć ostatniego kanału YouTube.” | `10-dialog-error-*` | `@e2e-failing` removed through the dialog, then „Usuń bezpowrotnie” on `@e2e-steady` (the last channel) |
| 11 | Dashboard after the removals: tile 3, „1 z błędem” | `11-dashboard-after-*` | `/` |
| 12 | Engine database unavailable: list without state words, note under it | `12-engine-unavailable-*` | server restarted with `AI_DIGEST_ENGINE_ROOT` on a second root holding only the seed's `sources.yaml` (`engine_db=SQLITE_CANTOPEN`) |

Not captured: a successful add („Dodano źródło…”) — not named in row 4.6, and every local feed is refused by the SSRF
guard by design (the guard has no test bypass; the add stays covered in Vitest). An empty list — not named in row 4.6,
and unreachable through the product (the last YouTube channel cannot be removed, state 10); its `EmptyState` is
code-reviewed only.
