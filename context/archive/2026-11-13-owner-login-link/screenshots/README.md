# Screenshots — `owner-login-link` visual gate (2026-11-13)

Captured by Playwright (headless Chromium from `@playwright/test`, a scratchpad script outside the repo) against the
standalone build `scripts/portal-local.sh serve 3101` at `456b286`, with a scratchpad `AI_DIGEST_ROOT` and the five SMTP
names pointing at the test-only sink `tests/e2e/support/smtp-sink.ts` on 3104 (no real SMTP, no `data/`). Desktop
1280×900, mobile 400×812, viewport-sized (no `fullPage`). Every mobile shot measured `scrollWidth=400` (no horizontal
scroll). The portal is dark-only (`<html class="dark">`), so there is no light variant to capture.
Kit frames: the `#login` section of `/styleguide/screens` from a scratchpad copy of `designs/` (`npm run dev -p 3102`).

| State | Desktop | Mobile | How reached |
|---|---|---|---|
| Login idle | `01-login-idle-desktop.png` | `01-login-idle-mobile.png` | GET `/login`, fresh root |
| Login, keyboard focus on the button | `02-login-focus-desktop.png` | `02-login-focus-mobile.png` | Tab once |
| Pending „Wysyłanie…” (disabled) | `03-login-pending-desktop.png` | `03-login-pending-mobile.png` | click; the Server Action POST held 2.5 s by a Playwright route (network delay only) |
| Link sent | `04-login-sent-desktop.png` | `04-login-sent-mobile.png` | the same request after it settled; the mail landed in the sink |
| Throttled | `05-login-throttled-desktop.png` | `05-login-throttled-mobile.png` | 4th and 5th request within 15 min on the same temp DB |
| Verify confirm | `06-verify-confirm-desktop.png` | `06-verify-confirm-mobile.png` | GET the mailed link (consumes nothing) |
| Verify, keyboard focus on „Zaloguj” | `07-verify-focus-desktop.png` | `07-verify-focus-mobile.png` | Tab once |
| Logged-in shell with „Wyloguj” | `08-shell-logged-in-desktop.png` | `08-shell-logged-in-mobile.png` | click „Zaloguj” → redirect to `/` |
| Shell, keyboard focus on „Wyloguj” | `09-shell-logout-focus-desktop.png` | `09-shell-logout-focus-mobile.png` | fresh load of `/` after logging in, Tab once |
| Invalid: used link | `10-verify-invalid-used-desktop.png` | `10-verify-invalid-used-mobile.png` | the consumed link again in a new anonymous context, click „Zaloguj” |
| Invalid: no token | `11-verify-invalid-no-token-desktop.png` | `11-verify-invalid-no-token-mobile.png` | GET `/login/verify` |
| After logout | `12-after-logout-desktop.png` | — (same view as `01-login-idle-mobile.png`) | click „Wyloguj” → `/login`; GET `/` then lands on `/login` |
| Login mail, HTML part | `13-login-mail-html-desktop.png` | `13-login-mail-html-mobile.png` | the sink's last `.eml`, HTML part rendered with `setContent`; token replaced by `REDACTED` |
| Not configured | `14-login-not-configured-desktop.png` | `14-login-not-configured-mobile.png` | second server on 3101 without the SMTP names and `PORTAL_LOGIN_EMAIL`; no mail reached the sink |
| Kit: login sketch idle | `kit-login-idle-desktop.png` | `kit-login-idle-mobile.png` | kit `#login` section |
| Kit: keyboard focus on its button | `kit-login-focus-desktop.png` | `kit-login-focus-mobile.png` | type in the sample field, Tab |
| Kit: error state | `kit-login-error-desktop.png` | `kit-login-error-mobile.png` | submit the sketch |
