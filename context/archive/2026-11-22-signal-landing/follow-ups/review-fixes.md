# Follow-ups — signal-landing

## Favicon in Signal colours
Trigger: signal-portal
`src/app/icon.svg` still carries the Reading Desk colours.

## Signal radius scale and dialog shadow
Trigger: signal-portal
Radius scale 6/10/16 and the dialog `--shadow` were not taken in this change (every Tailwind radius stayed).

## Drop the `max-w-[68ch]` exceptions
Trigger: signal-portal
Remove the `EXCEPTIONS` entries of `scripts/ui-literals.test.ts` through a `--container-reading` token.

## Autonomous-run profile still names the 2026-11-14 board
Trigger: [human] next `/10x-autonomous-run --setup`
`context/foundation/autonomous-run.md` § 6 names the board as the design source; it is a foundation document, so the setup interview must change it, not this change.

## „Otwórz aplikację” design label
Trigger: owner decides the word
The landing says „Zaloguj”; changing the CTA means changing it and the three smoke scripts together.

## Newsletter backend
Trigger: later slice (`designs/signal/BACKEND-HANDOFF.md`)
The form is disabled with a „wkrótce” note; no endpoint, nothing sent or stored.

## Dark border-strong contrast (impl-review F2)
Trigger: visual gate of signal-landing, or signal-portal
`src/app/globals.css` `.dark` `--border-strong` `#655b77` (package value) is 2.87:1 on `--surface` `#14151f`, below WCAG 1.4.11 3:1; it feeds `--input`. Owner decides: lighten (about `#6f6585`) or accept.

## Host name in the branch history (impl-review F1)
Trigger: owner, before or at the ship of signal-landing
RESOLVED 2026-11-22 by the orchestrator before the first push: history scrubbed (local `git filter-branch`, branch never pushed), shas repointed. Nothing left for the owner.

## Preview tablist semantics (impl-review O1)
Trigger: signal-portal, or the visual gate of signal-landing
`src/app/landing/product-preview.tsx` `ProductPreview`: move the „3 wybrane materiały” span out of the `role="tablist"` element (check the `.preview-tabs` layout) and give the tabpanel `tabIndex={0}`.

## CSS scoping guard gaps (impl-review O2)
Trigger: the next change that edits src/app/landing/landing.css
`src/app/landing/landing-css.test.ts` `unscopedSelectors`: refuse `.signal-landing ~`/`+` sibling selectors and `@font-face`/`@property` blocks, with rows.

## Landing canvas rule leaks into /login after client navigation (visual gate, O4 measured)
Trigger: signal-portal
Next 16 keeps the landing mounted and hidden (`style="display: none !important"` on `.signal-landing`) after „Zaloguj” → `/login`, so `src/app/globals.css` `html:has(.signal-landing)` still applies there: dark `html`/`body` background, `color-scheme: dark`, `scroll-behavior: smooth`, even with stored `light`. Nothing visible today (`screenshots/after/login-after-landing-nav-light.png`: the login screen paints its own canvas). Fix: a selector that ignores the hidden landing, or a plain `<a>` for „Zaloguj” in `src/app/landing/landing-header.tsx` `LandingHeader` (then re-check the smoke scripts and `auth.setup.ts`).

## Newsletter text runs together at ≤540 px (visual gate)
Trigger: the next change that edits src/app/landing/newsletter.tsx
`src/app/landing/newsletter.tsx` `Newsletter`: „developera.Konkretne” — the `<br>` is hidden at ≤540 px (as in the package, which has the same glitch). Put a space before the `<br>`.
