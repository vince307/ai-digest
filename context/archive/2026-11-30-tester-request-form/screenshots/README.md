# Screenshots — `tester-request-form` visual gate (row 2.5, 2026-11-30)

Captured with Claude-in-Chrome (the browser selected at preflight) against the standalone build of the branch
(`pnpm build`, `scripts/portal-local.sh serve 3101`, started with every `SMTP_*`/`MAIL_*` name unset), Monday
2026-11-30. The landing is public and reads no database: no engine root, no login, nothing written anywhere.

Method (as in the `newsletter-signup` gate): the Chrome viewport is 1512×717 and cannot be resized, so each frame is a
same-origin `<iframe>` of the exact width (1280 or 400) and 717 px high at the top left of a tab opened on
`/api/health`; the frame is scrolled so the bottom of `.beta-contact` sits 60 px above the frame's bottom, and the saved
screenshot is cut to the frame width. `documentElement.scrollWidth` equalled the frame width on every frame. The
landing has no theme switch and always renders dark (`<div className="dark signal-landing">`).

States: the hydrated form was filled from the page (`vg-tester@e2e.invalid`, a short note, consent ticked) and
submitted with the real submit button. The visual server has no SMTP, so the door can only answer 503; every state that
needs another answer was reached by replacing `fetch` inside the iframe for `/api/tester-request` only (plan
„Known risks”): **sending** a never-settling promise, **sent** a `202 {}`, **invalid** a `400` (address `vg@localhost`,
which the browser's own `type=email` check lets through), **limit** a `429`, **error 1280** a `502`. **Error 400** is the
real door answer (`503`, no mail configuration; observed status 503 in the page), and a rejecting `fetch` (network
failure) was checked to give the same error line (not captured separately). **No-JS** is an iframe with
`sandbox="allow-same-origin"` (scripts off): server HTML, submit disabled, `<noscript>` note shown. No request left the
machine and no mail was sent.

| state | 1280 | 400 | how reached |
|---|---|---|---|
| idle (hydrated) | `landing-idle-1280-dark` | `landing-idle-400-dark` | `/` logged out |
| sending | `landing-sending-1280-dark` | `landing-sending-400-dark` | pending `fetch` stub |
| sent (field, note and consent reset) | `landing-sent-1280-dark` | `landing-sent-400-dark` | `202` stub |
| invalid (bad address) | `landing-invalid-1280-dark` | `landing-invalid-400-dark` | `400` stub, `vg@localhost` |
| limit | `landing-limit-1280-dark` | `landing-limit-400-dark` | `429` stub |
| error | `landing-error-1280-dark` | `landing-error-400-dark` | `502` stub (1280); real `503` of the door without SMTP (400) |
| JavaScript disabled (submit disabled, noscript note) | `landing-nojs-1280-dark` | `landing-nojs-400-dark` | iframe `sandbox="allow-same-origin"` |
| keyboard focus: consent checkbox, then submit | `landing-focus-consent-1280-dark-zoom`, `landing-focus-submit-1280-dark-zoom` | — | click in the address field, Tab Tab; Space, Tab (2× zoom of the form) |
| defect before the fix (two-column form) | `before-fix-idle-1280-dark` | — | build of `dc31aad`, fixed in `fa29bab` |

All landing frames after the first are of the build with `fa29bab`. 17 frames. Only test addresses under `e2e.invalid`
(and `vg@localhost`) appear. The kit frames compared against (`designs/signal/screenshots/landing-desktop.jpg`,
`landing-mobile.jpg`, local-only) are not copied here (`designs/` is never committed).
