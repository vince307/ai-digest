# Screenshots — `item-chat-below` visual gate (rows 1.7 and 3.8, 2026-11-29)

Captured with Claude-in-Chrome (the browser selected at preflight) against the standalone build of the branch at
`a09087e` (`pnpm build`, `scripts/portal-local.sh serve 3101`). Engine root seeded by `tests/e2e/support/engine-seed.ts`
under the session scratchpad (never `data/`); portal env exactly as `playwright.config.ts` sets it (SMTP to the test
sink `tests/e2e/support/smtp-sink.ts` on 3103, `PORTAL_LOGIN_EMAIL=owner@e2e.invalid`, `AI_DIGEST_CHAT_FAKE=1` with
`AI_DIGEST_E2E_DIR` holding the root, so `/api/health/ready` read `chat=fake`). Every login went through the product
(„Wyślij link logowania” → link from the sink's mail file → „Zaloguj”; the guest `anna@e2e.invalid`, a fixture address,
invited on `/guests` with „Zaproś”, then the owner logged out and the guest opened the invitation link). Every chat
turn went through the composer („Wyślij”) to the scripted fake; nothing was written to a database by hand.

Method (as in the `guest-access` and `portal-feedback-overview` gates): the Chrome viewport is 1512×773 and cannot be
resized, so each frame is a same-origin `<iframe>` of the exact width (1280, 1000 or 400) and 760 px high at the top
left of the tab, cut out of the extension's zoom capture of that rectangle (resampled to the exact size). Theme from
`localStorage` `ai-digest-theme` before the iframe loads; `documentElement.scrollWidth` equalled the frame width on
every frame. Typing and clicks were scripted inside the iframe (React-compatible value setter, `button.click()`); the
scroll-up of the streaming state is a `wheel` event with a negative `deltaY` on the frame's window (the hook's intent
signal) followed by `scrollBy(0, -400)`, the same two signals ICB-E2 produces with the mouse wheel. All shots are
viewport-sized; the item is `e2eVidClaim01` („E2E łańcuch dostaw agentów”).

| state | 1280 | 1000 (sidebar) | 400 | how reached |
|---|---|---|---|---|
| owner, top of the page: „← Materiały”, the jump „Rozmowa ↓”, the article | `owner-top-jump-1280-{dark,light}` | `owner-top-jump-1000-{dark,light}` | `owner-top-jump-400-{dark,light}` | `/items/e2eVidClaim01`, fresh seed |
| owner, no thread yet (empty pane: „Wątki tego materiału (0)”, „Nie ma jeszcze rozmów…”, meter at 0) | `owner-empty-1280-{dark,light}` | `owner-empty-1000-{dark,light}` | `owner-empty-400-{dark,light}` | same page, scrolled to the pane |
| owner, thread with two answers | `owner-thread-1280-{dark,light}`, `owner-thread-end-1280-dark` (composer) | `owner-thread-1000-{dark,light}` | `owner-thread-400-{dark,light}` | two questions through the composer; `?thread=2` |
| owner after the jump „Rozmowa” (heading focused, ring visible) | `owner-jump-focus-heading-1280-dark` | — | — | click on the jump link at the top |
| streaming `[e2e:long]`, scrolled up, „↓ do najnowszej” shown | `streaming-scrolled-up-1280-{dark,light}` | `streaming-scrolled-up-1000-{dark,light}` | `streaming-scrolled-up-400-{dark,light}` | „Wyślij” with `[e2e:long]`, at „Linia 10” wheel up + scroll 400 px |
| streaming, pinned (no button, „Zatrzymaj” in view) | `streaming-pinned-1280-{dark,light}` | `streaming-pinned-1000-{dark,light}` | `streaming-pinned-400-{dark,light}` | „Wyślij” with `[e2e:long]`, no scroll, captured at „Linia 14–15” |
| after „↓ do najnowszej” (back at the end, focus on „Zatrzymaj”) | — | — | `streaming-after-jump-focus-stop-400-dark` | scrolled-up state, then the button |
| guest item page: no jump, no pane | `guest-top-1280-{dark,light}`, `guest-end-1280-{dark,light}` | `guest-top-1000-{dark,light}` | `guest-top-400-{dark,light}`, `guest-end-400-dark` | `anna@e2e.invalid` through the invitation link |

Chat budget used: 15 turns of `CHAT_DAILY_TURNS` 30 on the scratch root (2 short, 13 long).
