# Screenshots — `newsletter-signup` visual gate (rows 2.7, 3.4, 4.5, 2026-11-29)

Captured with Claude-in-Chrome (the browser selected at preflight) against the standalone build of the branch at
`2c9b06c` (`pnpm build`, `scripts/portal-local.sh serve 3101`), Sunday 2026-11-29. One engine root under the session
scratchpad (never `data/`), seeded by `tests/e2e/support/engine-seed.ts` (which deletes `newsletter.db*`, so the store
starts absent); portal env as `playwright.config.ts` sets it (SMTP to the test sink `tests/e2e/support/smtp-sink.ts` on
3103, `PORTAL_LOGIN_EMAIL=owner@e2e.invalid`, `PORTAL_PUBLIC_URL=http://127.0.0.1:3101`). Owner login through the
product („Wyślij link logowania” → link from the sink's mail file → „Zaloguj”), twice: before the empty frames and
after the public flows (a signed-in owner gets the dashboard at `/`, so the landing frames were taken logged out).

Method (as in the earlier gates of this run): the Chrome viewport is 1512×773 and cannot be resized, so each frame is a
same-origin `<iframe>` of the exact width (1280, 1000 or 400) and 760 px high at the top left of the tab. 1280 and 1000
frames are cut from the saved full screenshot; 400 frames are the saved zoom of the iframe region at 1×. Theme from
`localStorage` `ai-digest-theme` before the iframe loads; `documentElement.scrollWidth` equalled the frame width on every
frame. Landing frames are scrolled to `.newsletter`, `/settings` frames to `#subscribers-heading` (the section is the last
card, so the scroll stops at the page end).

**The landing has no theme switch and always renders dark**: `src/app/landing/page.tsx` wraps it in
`<div className="dark signal-landing">`, so the `--success` / `--destructive` status colours are the dark values even
when `<html>` carries `light` (seen: `<html class="light">` on the first visit, the section still dark).

States were reached through the product: sign-ups through the form (keyboard and mouse) and, for the 10-per-10-minutes
window, eight more real `POST /api/newsletter/subscribe` calls from the page (same origin); confirmations through the
mailed links and the page's button (three more by a same-origin form POST to `/api/newsletter/confirm`); the
unsubscribe through its mailed link and button; the removal through the dialog. Two client-only states used a fetch
stub inside the iframe: **sending** (a never-settling `fetch`) and **error** (a rejecting `fetch`, the browser's own
network-failure path). The confirm/unsubscribe `full` and `error` texts are the door's redirect targets
(`?state=full|error`), opened directly. **Store unavailable**: the temporary root's `newsletter.db` (and its `-wal`/`-shm`)
was moved aside and replaced by a non-SQLite file, then the visual server was restarted (the running process kept its
open handle). No database was written by hand.

| state | 1280 | 1000 | 400 | how reached |
|---|---|---|---|---|
| landing idle (hydrated) | `landing-idle-1280-dark` | — | `landing-idle-400-dark` | `/` logged out |
| landing before hydration / JS off (button disabled, noscript note) | `landing-nojs-1280-dark` | — | `landing-nojs-400-dark` | iframe `sandbox="allow-same-origin"` (scripts off) |
| landing sending | `landing-sending-1280-dark` | — | `landing-sending-400-dark` | pending `fetch` stub |
| landing sent | `landing-sent-1280-dark` | — | `landing-sent-400-dark` | real sign-up `vg-a`, `vg-b` → 202 |
| landing refused: invalid address | `landing-invalid-1280-dark` | — | `landing-invalid-400-dark` | `vg@localhost` → 400 |
| landing refused: limit | `landing-limit-1280-dark` | — | `landing-limit-400-dark` | 11th counted sign-up → 429 |
| landing error | `landing-error-1280-dark` | — | `landing-error-400-dark` | rejecting `fetch` stub |
| confirm ready (token) | `confirm-ready-1280-{dark,light}`, `confirm-ready-focus-1280-dark-zoom` | — | `confirm-ready-400-{dark,light}` | mailed link of `vg-a` |
| confirm ok | `confirm-ok-1280-dark` | — | — | button (keyboard Tab + Enter) |
| confirm already (same link again) | — | — | `confirm-already-400-light` | button on the used link → `state=ok` |
| confirm invalid (unknown/expired) | `confirm-invalid-1280-light` | — | `confirm-invalid-400-dark` | unknown token + button → `state=invalid` |
| confirm full | `confirm-full-1280-dark` | — | `confirm-full-400-light` | `?state=full` |
| confirm error | — | — | `confirm-error-400-dark` | `?state=error` |
| unsubscribe ready | `unsubscribe-ready-1280-{dark,light}` | — | `unsubscribe-ready-400-dark` | mailed link of `vg-d` |
| unsubscribe done | `unsubscribe-done-1280-dark` | — | `unsubscribe-done-again-400-light` | button; the same link again also answers done |
| unsubscribe error | — | — | `unsubscribe-error-400-dark` | `?state=error` |
| „Subskrybenci” empty (store absent, 0/0) | `settings-empty-1280-{dark,light}` | `settings-empty-1000-dark` | `settings-empty-400-{dark,light}` | fresh seed |
| 7-entry index, horizontal below 800 px | — | — | `settings-index-400-dark` | top of `/settings`, index scrolled to „Subskrybenci” |
| „Subskrybenci” with counts (3 / 6) | `settings-counts-1280-dark` | — | `settings-counts-400-{dark,light}` | after the flows above |
| removal dialog (initial focus „Anuluj”) | `settings-dialog-1280-dark` | — | `settings-dialog-400-dark` | address typed, Tab, Enter |
| after removal (2 / 6, focus on the heading, no toast) | `settings-removed-1280-dark` | — | — | „Usuń bezpowrotnie” for `vg-b` |
| inline refusal in the dialog | `settings-refusal-1280-light` | — | `settings-refusal-400-dark` | unknown address `nikt@e2e.invalid` |
| store unavailable („Niedostępne”) | `settings-unavailable-1280-dark` | — | `settings-unavailable-400-light` | non-SQLite `newsletter.db` on the temporary root |

48 frames. Only test addresses under `e2e.invalid` appear. The kit frames compared against
(`designs/signal/screenshots/landing-desktop.jpg`, `landing-mobile.jpg`, `settings-dark.jpg`, local-only) are not copied
here (`designs/` is never committed).
