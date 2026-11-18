# Screenshots — `digest-recipients-test-mail` visual gate (2026-11-18)

Playwright (the repo's `@playwright/test` Chromium, capture script in the scratchpad, never committed) against the
standalone build on the visual port 3101, 1280 × 900 and 400 × 860, light and dark. Each state was reached ONCE in one
page (one action, one test mail at most) and then shot four times: the viewport resized and the theme class swapped on
`<html>` in place, exactly as the shell's theme switch does (`applyTheme` in `theme-toggle.tsx`, plus `localStorage`
`ai-digest-theme`). This keeps the test-mail cap (5 per Warsaw day) for the cap state itself. Every shot asserted the
`html` theme class and `scrollWidth` ≤ viewport (no horizontal scroll in any of the 56 files) and that the page HTML
does not contain the portal's `MAIL_TO` value. Viewport shots have the card „Adresy digestu” scrolled to the top
(24 px offset); `00-page-*` is the whole page (viewport grown to the page height, no `fullPage` stitch).

Engine root: a scratch root under the scratchpad seeded with `tests/e2e/support/engine-seed.ts` (never `data/`); login
through the UI with the link read from the test-only SMTP sink (`tests/e2e/support/smtp-sink.ts`, port 3102). All
addresses are placeholders (`*.invalid`); `rejected@e2e.invalid` is the sink's `SINK_REJECT_ADDRESS` (550 per RCPT).

Files: `<NN>-<state>-{light,dark}-{desktop,mobile}.png` (four per state, 14 states, 56 files).

| # | State (plan row 3.7) | Files | How reached |
|---|---|---|---|
| 00 | Whole page, server default | `00-page` | fresh root (no `settings.db`), `GET /settings` |
| 01 | Server default (`MAIL_TO` in force) | `01-server-default` | same; card says „Obowiązuje adres z serwera (MAIL_TO).”, reset disabled |
| 02 | Test mail with no saved list (extra) | `02-no-list` | „Wyślij mail testowy” on the server default → „Najpierw zapisz adresy…” (journal `test_mail=refused recipients=0 reason=no_list`) |
| 03 | Validation refusal keeping the typed text | `03-refusal` | `owner-a@vis.invalid, nope, also-bad@` → „Zapisz adresy”; field keeps the text, test button disabled (field ≠ saved) |
| 04 | Saved list | `04-saved` | `owner-a@vis.invalid; OWNER-B@vis.invalid` → „Zapisano. …”, „Zapisane adresy: 2.” |
| 05 | Keyboard focus on the test button (extra) | `05-focus-test-button` | Tab from the field: „Zapisz adresy” → „Przywróć adres z serwera” → „Wyślij mail testowy” (2 px accent outline, 3 px offset) |
| 06 | Sending | `06-sending` | reload, „Wyślij mail testowy” with the action's POST held by `page.route` until the four shots were taken („Wysyłanie…”, button disabled) |
| 07 | Sent | `07-sent` | the same request released → „Przekazano do wysyłki. Serwer SMTP przyjął wiadomość. Nie jest to potwierdzenie dostarczenia.” (`test_mail=sent recipients=2`) |
| 08 | Partial | `08-partial` | list `owner-a@vis.invalid, rejected@e2e.invalid` saved, test → „Serwer SMTP odrzucił część adresów: rejected@e2e.invalid.” (`accepted=1 rejected=1`) |
| 09 | Failed | `09-failed` | list `rejected@e2e.invalid` only, test → „Nie udało się wysłać. Spróbuj później.” (`test_mail=failed recipients=1 smtp=550`) |
| 10 | Uncertain | `10-uncertain` | portal restarted with `SMTP_PORT` on a port nothing listens on, test → „Nie wiadomo, czy wiadomość wyszła. …” (`test_mail=uncertain`) |
| 11 | SMTP not configured | `11-smtp-not-configured` | portal restarted without `SMTP_HOST` (session kept), test → „Portal nie ma konfiguracji SMTP.” |
| 12 | Cap | `12-cap` | portal back on the sink, list `owner-a@vis.invalid`, fifth send of the day → sent, then the sixth click → „Wyczerpano dzisiejszy limit maili testowych (5).” (`test_mail=cap`) |
| 13 | Store unavailable | `13-store-unavailable` | in the scratch root only, `data/settings.db` (and `-wal`/`-shm`) replaced by a non-database text file, portal restarted → card „Niedostępne” (journal `settings_db=unreadable \| SqliteError SQLITE_NOTADB`) |

A live look in Claude-in-Chrome (own tab, closed after) confirmed state 01 on the same server at the window's own width
(1512 px, dark): same layout, no `MAIL_TO` value in the DOM, no horizontal scroll. Chrome screenshots are not files, so
the committed set is Playwright's. Judgement: `../reviews/visual-review.md`.
