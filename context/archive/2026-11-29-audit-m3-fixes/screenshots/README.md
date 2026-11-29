# Screenshots — `audit-m3-fixes` visual gate (row 5.8, 2026-11-29)

Subject: the plan tiles („Plan: okno 5 h”, „Plan: okno 7 dni”) of the dashboard card „Zużycie Claude” in every store
state of `readPlanStatus`: ok (fresh, and stale beside fresh), none, busy, unavailable.

Captured with Claude-in-Chrome (the browser selected at preflight, own tab) against the standalone build of the branch
at `893f7a4` (`pnpm build`, `scripts/portal-local.sh serve 3101`). One engine root under the session scratchpad
(`…/scratchpad/vgam3/root`, never `data/`), seeded by `tests/e2e/support/engine-seed.ts` (no `plan.db`, no
`usage.db`); portal env as `playwright.config.ts` sets it (`AI_DIGEST_CHAT_FAKE=1`, `AI_DIGEST_E2E_DIR` holding the
root, SMTP to the test sink `tests/e2e/support/smtp-sink.ts` on 3103). Owner login through the product („Wyślij link
logowania” → link from the sink's mail file → „Zaloguj”).

Method (as in the earlier gates of run 2026-11-28-m3): the Chrome viewport is 1512×773, so each frame is a same-origin
`<iframe>` of `/` at the exact width (1280 or 400) and 760 px high at the top left of the tab, theme from
`localStorage` `ai-digest-theme` before the iframe loads. 1280 frames are cut from the full screenshot (the card is the
last on the page, so the scroll stops at the page end); 400 frames are the saved 2× zoom of the iframe region (796×1512)
scrolled so both plan tiles are in view. `documentElement.scrollWidth` equalled the frame width on every frame, and the
tile wrappers' `data-plan-window` / `data-plan-freshness` / `data-plan-store` were read on every load (review).

| state | 1280 | 400 | how reached |
|---|---|---|---|
| none („brak odczytu”) | `none-1280-dark`, `none-1280-light` | `none-400-dark`, `none-400-light` | fresh seed: `plan.db` absent (usage absent too, so the card shows the „Brak pomiarów” tile above the plan tiles) |
| ok, fresh | `fresh-1280-dark`, `fresh-1280-light` | `fresh-400-dark`, `fresh-400-light`, `fresh-400-dark-top` (top of the card) | one question in the chat pane of `/items/e2eVidClaim01` („Odpowiedź gotowa.”): the fake query's rate-limit event wrote two readings (5 h 42 %, 7 days 17 %) at 21:14:48Z |
| busy („Silnik pracuje”) | `busy-1280-dark`, `busy-1280-light` | `busy-400-dark`, `busy-400-light` | portal stopped, a Python `sqlite3` connection on the scratch `plan.db` took `PRAGMA locking_mode=EXCLUSIVE` + `BEGIN EXCLUSIVE` (no write; the plain `sqlite3 -readonly` reader then got `database is locked`), portal restarted; released by stopping the holder (rolled back), after which the tiles read fresh again |
| ok, stale beside fresh (5 h „nieaktualny odczyt sprzed 30 min”, 7 days still fresh) | `stale-1280-dark`, `stale-1280-light` | `stale-400-dark`, `stale-400-light` | the same reading, waited past the 30 min bound of `PLAN_STALE_MS.five_hour` (captured 21:45:23Z, reading 21:14:48Z); the 7-day bound is 6 h |
| unavailable („Niedostępne”) | `unavailable-1280-dark`, `unavailable-1280-light` | `unavailable-400-dark`, `unavailable-400-light` | portal stopped, the scratch `plan.db` (and its `-wal`/`-shm`) moved aside and replaced by a non-SQLite text file, portal restarted (a running process keeps its open handle); journal `portal: plan_db=unavailable \| SQLITE_NOTADB` |

21 frames.

No database was written by hand: the readings come from the product's chat turn, the busy state from a held lock that
wrote nothing, the unavailable state from a replaced file on the scratch root. Kit frames are not copied here
(`designs/` is never committed).
