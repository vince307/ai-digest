# Screenshots — `two-weekly-editions` visual gate (row 4.8, 2026-11-29)

Captured with Claude-in-Chrome (the browser selected at preflight) against the standalone build of the branch at
`9e7214d` (`pnpm build`, `scripts/portal-local.sh serve 3101`), Sunday 2026-11-29 about 07:50 Warsaw. Two engine roots
under the session scratchpad (never `data/`), each seeded by `tests/e2e/support/engine-seed.ts` (which deletes
`editions.db*`); portal env as `playwright.config.ts` sets it (SMTP to the test sink `tests/e2e/support/smtp-sink.ts` on
3103, `PORTAL_LOGIN_EMAIL=owner@e2e.invalid`). Login through the product („Wyślij link logowania” → link from the sink's
mail file → „Zaloguj”), once per root. The edition states were reached through the engine's own CLI on the temporary
root, never by writing to a database by hand:

- root A: fresh seed (store absent) → `pnpm run build-digest` (edition `2026-W48-5`, unsent).
- root B: `tsx src/core/cli.ts record-run --mode friday --started <Tue 2026-11-24 05:00 UTC> …` (a Tuesday-slot digest
  run, the „Wtorkowy” row) → `pnpm run build-digest --tuesday` (edition `2026-W48-2`) → `pnpm run send 2026-W48-2`
  through the sink (sent) → `pnpm run build-digest` (edition `2026-W48-5`, unsent).

Method (as in the earlier gates of this run): the Chrome viewport is 1512×773 and cannot be resized, so each frame is a
same-origin `<iframe>` of the exact width (1280, 1000 or 400) and 760 px high at the top left of the tab, cut from the
saved full-resolution screenshot. Theme from `localStorage` `ai-digest-theme` before the iframe loads;
`documentElement.scrollWidth` equalled the frame width on every frame. 1280 and 1000 frames are the page top; 400 frames
are scrolled so the tile grid sits at the top, with „Ostatnie przebiegi” under it.

| state | 1280 | 1000 (sidebar) | 400 | how reached |
|---|---|---|---|---|
| store absent → legacy week row `W47`, next Friday (`pt, 4 gru`, `piątek 06:00 · …`) | `absent-1280-{dark,light}` | `absent-1000-dark` | `absent-400-{dark,light}` | root A, fresh seed |
| Tuesday timer off (production default): last `W48 · pt` unsent, next Friday | `friday-off-1280-{dark,light}` | `friday-off-1000-dark` | `friday-off-400-{dark,light}` | root A after `build-digest` |
| Tuesday on: last `W48 · wt` sent, next Tuesday (`wt, 1 gru`, `wtorek 06:00 · …`), „Wtorkowy” run row | `tuesday-on-last-wt-1280-{dark,light}` | `tuesday-on-last-wt-1000-dark` | `tuesday-on-last-wt-400-{dark,light}` | root B after `build-digest --tuesday` + `send` |
| Tuesday on: last `W48 · pt` unsent (after a sent Tuesday edition), next Tuesday | `tuesday-on-last-pt-1280-{dark,light}` | — | `tuesday-on-last-pt-400-{dark,light}` | root B after the Friday `build-digest` |

19 frames. The kit frame compared against (`designs/signal/screenshots/overview-dark.jpg`, local-only) and the accepted
`context/archive/2026-11-22-signal-portal/screenshots/gate/overview-*` frames are not copied here (`designs/` is never
committed).
