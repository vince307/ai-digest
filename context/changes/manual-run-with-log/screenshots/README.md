# Screenshots — `manual-run-with-log` visual gate (2026-11-17)

The dashboard's „Ręczny przebieg” section (`/`, signed in). Playwright with the repo's `@playwright/test` Chromium (the
capture script stays in the scratchpad and is never committed). The server is the standalone build from
`scripts/portal-local.sh serve 3101` (visual port only), with env as `playwright.config.ts` sets it: `SMTP_*` point at
the test-only sink on 3102, plus `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL` and `AI_DIGEST_E2E_DIR`. Viewports are
1280 × 900 and 400 × 860. The theme comes from `localStorage` `ai-digest-theme` (an init script).

Every capture asserted three things: the `html` class equals the theme, `scrollWidth` ≤ the viewport width (no
horizontal scroll on all 84), and the `role="status"` line („Ręczny przebieg”) has the expected text.

Shots are viewport-sized, with the section scrolled into view. `18-scheduled-run-top` shows the top of the page with
the runs card. The engine root is seeded with `tests/e2e/support/engine-seed.ts` under the scratchpad, never `data/`.
Login goes through the UI, with the link read from the sink. Spool states are set with the test-only helpers in
`tests/e2e/support/manual-pickup.ts` (the wrapper's grammar). Every request was written by a click on the product's own
button, except where the table says otherwise. Judgement: `../reviews/visual-review.md`.

Files: `<state>-{light,dark}-{desktop,mobile}.png` (21 states × 2 themes × 2 widths = 84; all captured after fix
`8ccd948`).

| # | State (plan row 4.10) | Status line | How reached |
|---|---|---|---|
| 01 | (a) idle | (empty) | empty spool |
| 02 | (b) queued | „Czeka na serwer” | click „Pobierz teraz”, then reload |
| 03 | (c) running, log open with the start line, both buttons disabled | „W toku” | click, then `pickupRunning` |
| 04 | (d) done, fetch | „Zakończono · 17 lis, HH:MM” | click, then `pickup(done)`; the log is opened by a click on its summary |
| 05 | (d) done, build | „Zakończono · …” | click „Zbuduj digest teraz”, then `pickup(done)` |
| 06 | (e) partial („Zobacz dziennik”) | „Częściowo · …” | build click, then `pickup(partial)` |
| 07 | (f) failed („Zobacz dziennik”) | „Błąd · …” | fetch click, then `pickup(failed)` |
| 08 | failed, `timeout` (exit 124) | „Błąd · …” | `pickup(failed, timeout)` |
| 09 | (g) refused `scheduled-run-active` | „Odmówiono: trwa przebieg z harmonogramu” | `pickup(refused, …)` |
| 10 | (h) refused `schedule-soon` | „Odmówiono: za chwilę rusza przebieg z harmonogramu” | same |
| 11 | refused `schedule-unknown` | „Odmówiono: nie udało się odczytać harmonogramu” | same |
| 12 | refused `cooldown` | „Odmówiono: poprzedni ręczny przebieg skończył się przed chwilą” | same |
| 13 | refused `stale` | „Odmówiono: żądanie czekało zbyt długo na serwer” | same |
| 14 | portal-side refusal `busy` | „Czeka na serwer” + „Poprzednie żądanie jeszcze trwa.” (warning) | idle page loaded, a request file written behind it (a second tab), then a click |
| 15 | (i) not picked up | „Serwer nie podjął żądania.” | request file 600 s old (as `manual-run.spec.ts` writes it) |
| 16 | stale running → unknown | „Stan nieznany” | request plus `pickupRunning` 1300 s ago (over the 1200 s fetch bound) |
| 17 | (j) not installed | (empty) + „Ręczne uruchamianie nie jest włączone na serwerze.” | spool directory renamed away |
| 18 | (k) scheduled run in progress | (empty) + „Trwa przebieg z harmonogramu.”; runs card „Trwa: Dzienny od …” | `writeRunActive(daily, now−120)` |
| 19 | (l) truncated log, max-height 256 px, scrolled to the end | „Zakończono · …” | `pickup(done)` with 398 lines and `log: truncated lines=512` |
| 20 | keyboard focus on „Pobierz teraz” | (empty) | Tab from the top of the page |

There is no board or kit frame for this section (change.md DESIGN-GAP 1–6). The comparison is the kit's text sketch and
interaction contract in `designs/docs/SCREENS.md` § Dashboard, plus the accepted shell of the theme-refresh gate.
