# Screenshots — `guest-access` visual gate (rows 5.6 and 6.9, 2026-11-29)

Captured with Claude-in-Chrome (the browser selected at preflight) against the standalone build of the branch
(`pnpm build`, `scripts/portal-local.sh serve 3101`; rebuilt once after the fix `a6e835d`). Engine root seeded by
`tests/e2e/support/engine-seed.ts` under the session scratchpad (never `data/`), portal env as `playwright.config.ts`
sets it (SMTP to the test sink `tests/e2e/support/smtp-sink.ts` on 3103, `PORTAL_LOGIN_EMAIL=owner@e2e.invalid`).
Every login (owner and guest) went through the product: „Wyślij link logowania” or the owner's „Zaproś”, the link read
from the sink's mail file, „Zaloguj”. Guest addresses are `*@e2e.invalid` fixtures.

Method: the Chrome window's viewport is 1512×773 and cannot be resized, so every frame is a same-origin `<iframe>` of
the exact width (1280, 1000 or 400) and 760 px high, placed at the top left of the tab; the PNG is the iframe's
rectangle (desktop frames cropped from the screenshot, 400/1000 px dialog-region frames resampled from the extension's
zoom capture). Theme set by `localStorage` `ai-digest-theme` before the iframe loads; `documentElement.scrollWidth`
equalled the iframe width on every frame (no horizontal scroll). Form fills and clicks inside the iframe were done by
script (React-compatible value setter, `button.click()`); the macOS overlay scrollbar shows in some 400 px frames.

| state | 1280 | 1000 (sidebar) | 400 | how reached |
|---|---|---|---|---|
| `/login` empty | `login-empty-1280-{dark,light}` | — (no sidebar on /login) | `login-empty-400-{dark,light}` | logged out |
| `/login` filled | `login-filled-1280-{dark,light}` | `login-filled-1000-dark` | `login-filled-400-{dark,light}` | typed an unknown `nobodyN@e2e.invalid` |
| `/login` after „Wyślij link logowania” | `login-sent-1280-{dark,light}` | `login-sent-1000-dark` | `login-sent-400-{dark,light}` | submitted the unknown address: neutral reply, field cleared, no mail in the sink |
| guest item list | `guest-items-1280-{dark,light}` | `guest-items-1000-{dark,light}` | `guest-items-400-{dark,light}` | anna activated through the invitation link |
| guest item page, no chat | `guest-item-1280-{dark,light}` | `guest-item-1000-{dark,light}` | `guest-item-400-{dark,light}` | `/items/e2eVidClaim01` as anna |
| `/guests` no guest | `guests-empty-1280-{dark,light}` | `guests-empty-1000-{dark,light}` | `guests-empty-400-{dark,light}` | owner, fresh seed |
| invite result „Zaproszenie wysłane.” | `guests-invited-msg-1280-{dark,light}`, `guests-invited-msg-after-fix-1280-light` | — | `guests-invited-msg-400-{dark,light}` | „Zaproś” with anna, bartek, celina, ewa; filip after the fix |
| invited / active with history / disabled / expired | `guests-list-1280-{dark,light}` | `guests-list-1000-{dark,light}` | `guests-list-400-dark`, `guests-list-history-400-light` (history open) | anna: invite link + a second login by the typed address; celina: „Wyłącz”; darek: invited through `inviteGuest` with a clock 8 days back (see visual-review) |
| login history open + refusal „Podaj jeden poprawny adres e-mail.” | `guests-history-invalid-1280-dark` | — | `guests-invalid-400-{dark,light}` | `<details>` opened; „nie-adres” submitted (after the fix) |
| refusals „Ten adres jest już na liście gości.”, „To jest adres właściciela portalu.” | `guests-exists-1280-dark`, `guests-owner-1280-dark` (form card crop, 480×360) | — | — | anna again; the owner address |
| „Usuń” confirmation | `guests-dialog-1280-{dark,light}` | — | `guests-dialog-400-{dark,light}` | „Usuń” on filip: in-page `alertdialog`, focus on „Anuluj” |
| after a confirmed removal | — | — | `guests-after-delete-400-light` | „Usuń bezpowrotnie”: row gone, focus on the „Goście” heading |
| before the fix (evidence) | `before-fix-exists-field-cleared-1280-dark` (form card crop) | — | — | refused „exists” wiped the typed address; browser's own `type=email` bubble |
