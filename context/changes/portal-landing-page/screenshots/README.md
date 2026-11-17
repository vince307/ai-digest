# Screenshots — `portal-landing-page` visual gate (2026-11-17)

Playwright (repo `@playwright/test` Chromium, capture script in the scratchpad, never committed), standalone build on the
visual port 3101, 1280 × 900 and 400 × 860, the viewport grown to the page height (no `fullPage` stitch). Theme from
`localStorage` `ai-digest-theme` (init script); every capture asserted that the `html` class equals the theme and that
`scrollWidth` ≤ the viewport width (no horizontal scroll in any shot). Engine root seeded with
`tests/e2e/support/engine-seed.ts` under the scratchpad (never `data/`), so the landing was checked against a root that
holds data. Login through the UI with the link read from the test-only SMTP sink (`tests/e2e/support/smtp-sink.ts`,
port 3102). Claude-in-Chrome was used for a live look and the „Zaloguj” click (dark, 1512 px window); its screenshots are
not files, so the committed PNGs are Playwright's. Judgement: `../reviews/visual-review.md`.

| # | State (plan row 2.13) | Desktop 1280 | Mobile 400 | How reached |
|---|---|---|---|---|
| 01 | Landing, logged out | `01-landing-{light,dark}-desktop.png` | `01-landing-{light,dark}-mobile.png` | fresh context without a session, `GET /` |
| 02 | `/login` frame (comparison: the landing reuses its frame and tokens; no board/kit landing view) | `02-login-frame-{light,dark}-desktop.png` | `02-login-frame-{light,dark}-mobile.png` | same context, `GET /login` |
| 03 | Signed-in `/`: the dashboard „Przegląd” | `03-signed-in-dashboard-{light,dark}-desktop.png` | `03-signed-in-dashboard-{light,dark}-mobile.png` | „Wyślij link logowania” → link from the sink → „Zaloguj” on `/login/verify` → `GET /` |
