# Screenshots — `demo-account` visual gate (rows 3.9, 4.8, 5.8, 2026-12-04)

Captured with Claude-in-Chrome (the browser selected at preflight) against the standalone build of the branch
(`pnpm build`, `scripts/portal-local.sh serve 3101`; rebuilt twice, after each fix of this step). Engine root seeded
by `tests/e2e/support/engine-seed.ts` under the session scratchpad (never `data/`), portal env as
`playwright.config.ts` sets it (`PORTAL_DEMO=1`, SMTP to the test sink `tests/e2e/support/smtp-sink.ts` on 3103,
`PORTAL_LOGIN_EMAIL=owner@e2e.invalid`, `PORTAL_PUBLIC_URL=http://127.0.0.1:3101`, the chat fake). The private
markers of the E2E (`tests/e2e/support/demo-markers.ts set`: a stored digest recipient and a stored prompt body) were
planted before the demo frames, through the same settings operations `/settings` runs.

Method (as in the earlier gates): the Chrome viewport is 1512×773 and cannot be resized, so each frame is a
same-origin `<iframe>` of the exact width (1280 or 400) and 760 px high at the top left of a tab on `/api/health`; the
PNG is the iframe's rectangle cut from the saved full screenshot. Theme from `localStorage` `ai-digest-theme` before
the iframe loads; `documentElement.scrollWidth` equalled the frame width on every frame. The landing has no theme
switch and always renders dark (`<div className="dark signal-landing">`), so its frames are dark only.

How states were reached (all through the product):

- **Landing**: the hydrated form filled from the page (React value setter, consent ticked, the real submit button).
  **sent 1280** is the real door (`202`, the link mail landed in the sink); **sent 400**, **full** and **error** use a
  `fetch` stub inside the iframe for `POST /api/demo/request` only (`202`, `429`, a rejecting `fetch`).
  **Door closed**: the portal restarted without `PORTAL_DEMO` (`GET /api/demo/request` → `{"open":false}`).
- **Demo login**: the mailed link (`/login/verify?token=…`) opened in the iframe, „Zaloguj” clicked.
- **Demo views**: `/`, `/sources`, `/settings`, `/guests`, `/items`, `/items/e2eVidClaim01` as that demo session.
- **Sample**: „no edition yet” before any edition; then a Tuesday edition built and sent through the engine CLI
  (`tests/e2e/support/edition-send.ts` `sendTuesdayEdition`, sink only). **uncertain**: the sink stopped (the transport
  answered `ESOCKET`, which `isCertainlyUndelivered` does not count as certain). **sent (toast)** and **already sent
  today**: a second contact. **demo full** (`global`, 5 per 24 h): three more contacts each sent one, the sixth was
  refused. Six demo contacts in all, each through the real door, mail and confirm page.
- **Owner**: owner login through „Wyślij link logowania” with the field empty (owner path), link from the sink.
  Removal through the dialog; the remaining five contacts removed with `pnpm run demo remove <address>` (the CLI twin)
  for the empty list and the tile at 0. **niedostępne**: `demo.db` (and `-wal`/`-shm`) moved aside, a non-SQLite file
  put in its place, the portal restarted; restored afterwards.

| state | 1280 | 400 | how reached |
|---|---|---|---|
| landing block idle | `landing-demo-idle-1280-dark` | `landing-demo-idle-400-dark` | `/` logged out, door open |
| landing block sent | `landing-demo-sent-1280-dark` | `landing-demo-sent-400-dark` | real door (1280), `202` stub (400) |
| landing block full („Demo chwilowo pełne, spróbuj jutro”) | `landing-demo-full-1280-dark` | `landing-demo-full-400-dark` | `429` stub |
| landing block error | `landing-demo-error-1280-dark` | `landing-demo-error-400-dark` | rejecting `fetch` |
| landing, door closed (no block, no gap) | `landing-door-closed-1280-dark` | `landing-door-closed-400-dark` | portal without `PORTAL_DEMO` |
| defect before the fix: form under the intro | `before-fix-landing-idle-1280-dark` | — | build before this step's CSS fix |
| demo link confirm page | `demo-confirm-1280-dark` | — | mailed link |
| demo dashboard with the strip | `demo-dashboard-1280-dark`, `demo-dashboard-1280-light` | `demo-dashboard-400-dark` | demo session |
| defect before the fix: strip wrapped, mono button | `before-fix-demo-strip-1280-dark` | — | build before this step's strip fix |
| manual-run card read-only | `demo-dashboard-manual-1280-dark` | — | scrolled |
| usage card (no USD) | `demo-dashboard-usage-1280-dark` | — | scrolled; no usage rows in the root |
| `/sources` read-only (inactive form, „Usuń” disabled) | `demo-sources-1280-dark` | `demo-sources-400-light`, `demo-sources-form-400-light` | demo session |
| `/settings` recipients example rows „przykład”, test mail | `demo-settings-recipients-1280-dark` | `demo-settings-400-light` | demo session |
| `/settings` filters, model | `demo-settings-filters-model-1280-dark` | — | scrolled |
| `/settings` pool, video prompt description | `demo-settings-pool-prompt-1280-dark` | `demo-settings-prompt-400-light` | scrolled |
| `/settings` post prompt description | `demo-settings-post-prompt-1280-dark` | — | scrolled |
| `/settings` subscribers counts | `demo-settings-subscribers-1280-dark` | — | scrolled to the end |
| `/guests` example rows | `demo-guests-1280-dark` | `demo-guests-400-light` | demo session |
| `/items` with the strip | `demo-items-1280-dark` | — | demo session |
| item page with the strip | `demo-item-1280-dark` | — | demo session |
| item page example chat („PRZYKŁAD”) | `demo-item-chat-1280-dark` | `demo-item-chat-400-light` | scrolled to the end |
| sample: no edition yet | `demo-sample-none-1280-dark` | — | before the edition was sent |
| sample: uncertain | — | `demo-sample-uncertain-400-dark` | sink stopped |
| sample: sent (toast) | `demo-sample-sent-toast-1280-dark` | — | contact 2 |
| sample: already sent today | — | `demo-sample-contact-400-light` | contact 2, second press |
| sample: demo full | `demo-sample-global-1280-light` | — | contact 6 after five samples |
| owner dashboard, tile „Demo: nowych w 7 dni” = 6 | `owner-dashboard-demo-tile-1280-dark` | — | owner, six contacts |
| owner dashboard, tile = 0 | — | `owner-dashboard-demo-tile-0-400-light` | after every removal |
| owner `/guests` „Kontakty demo”, six rows | `owner-guests-contacts-1280-dark` | `owner-guests-contacts-400-light` | owner |
| removal dialog (focus on „Anuluj”) | `owner-contact-remove-dialog-1280-dark` | — | „Usuń” on vg-demo6 |
| after the removal (focus on the heading) | `owner-contact-removed-1280-dark` | — | „Usuń bezpowrotnie” |
| contacts empty | `owner-guests-contacts-empty-1280-light` | — | CLI removal of the rest |
| contacts „niedostępne” | `owner-guests-contacts-unavailable-1280-dark` | — | non-SQLite `demo.db` |

47 frames. Only test addresses under `e2e.invalid` and the product's `@przyklad.pl` examples appear. Not captured:
the sample's **sending** state (the action settles in well under a frame against the local sink) and its certain
**failed** state (a certain SMTP refusal needs a relay that refuses the contact's own address, which then could not
have received its login link); both are code-reviewed (`src/lib/demo-sample.ts` `TEXT`,
`src/components/reading-desk/demo-sample.tsx` `DEMO_SAMPLE_PENDING`). The kit frames compared against
(`designs/signal/screenshots/overview-dark.jpg`, `landing-desktop.jpg`, `detail-dark.jpg`, `settings-dark.jpg`,
`designs/signal/dist/app/app.css` `.demo-strip`; local-only) are not copied here (`designs/` is never committed).
