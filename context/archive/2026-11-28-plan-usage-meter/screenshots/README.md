# Screenshots — `plan-usage-meter` visual gate (row 4.7, 2026-11-28)

Captured with Claude-in-Chrome (the browser selected at preflight) against the standalone build of the branch head
(`b434727`, `pnpm build`, `scripts/portal-local.sh serve 3101`). Engine root seeded by
`tests/e2e/support/engine-seed.ts` under the session scratchpad (never `data/`), portal env as `playwright.config.ts`
sets it (`AI_DIGEST_CHAT_FAKE=1`, `AI_DIGEST_E2E_DIR` holding the root, SMTP to the test sink
`tests/e2e/support/smtp-sink.ts` on 3103). Login through the product: „Wyślij link logowania”, the link read from
the sink's mail file, „Zaloguj”. Theme set by `localStorage` `ai-digest-theme`, page reloaded, the card scrolled to
the top of the viewport. Viewport height 717 (window 900).

400 px: a desktop Chrome window stops at 500 px, so the 400 px frames are a same-origin `<iframe>` 400×717 of `/`
inside the 500 px window; the PNG is cropped to the iframe's 400 px (`scrollWidth` 400, no horizontal scroll).
Saved as JPEG by the extension, converted to PNG; the mouse cursor is visible in some desktop frames.

| state | 1280 | 1000 (sidebar) | 400 | how reached |
|---|---|---|---|---|
| unknown (no reading) | `unknown-1280-dark.png`, `unknown-1280-light.png` | `unknown-1000-dark.png`, `unknown-1000-light.png` | `unknown-400-dark.png`, `unknown-400-light.png` | fresh seed, no Claude call; `usage.db` and `plan.db` absent, so the card shows the „Brak pomiarów” tile plus both plan tiles |
| fresh (one fake chat turn) | `fresh-1280-dark.png`, `fresh-1280-light.png` | `fresh-1000-dark.png`, `fresh-1000-light.png` | `fresh-400-dark.png`, `fresh-400-light.png` (plan tiles and notes), `fresh-400-dark-top.png` (top of the card) | one question in the chat pane of `/items/e2eVidClaim01` („Odpowiedź gotowa.”), then `/` |

Stale is not reachable through the product without waiting 30 minutes; the card unit row covers it (plan row 4.7).
