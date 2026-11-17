# Visual review — `portal-landing-page`, 2026-11-17

Scope: plan row 2.13 (landing logged out light + dark; signed-in `/` still the dashboard „Przegląd”, light + dark; 1280
and 400 px). Screenshots: `../screenshots/` (3 states × 2 themes × 2 widths = 12 files, index in `../screenshots/README.md`).

## Method

- **Capture: Claude-in-Chrome for a live look, Playwright for the files.** Chrome (the browser selected at preflight,
  own tab, closed after) rendered the landing in dark and the „Zaloguj” click landed on `/login` („Wróć do czytelni”).
  Its screenshot tool returns images, not the PNG files this gate commits, and a desktop Chrome window does not reach
  400 px; so the committed shots are Playwright's, as in the accepted `chat-share-obs-fixes` gate.
- **Server:** `pnpm build` + `scripts/portal-local.sh serve 3101` (visual port only), env as `playwright.config.ts` sets
  it (`SMTP_*` → the test-only sink on 3102, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`), `AI_DIGEST_ROOT` a scratchpad
  root seeded with `tests/e2e/support/engine-seed.ts`.
- **Comparison:** the board (2026-11-14) and `designs/docs/SCREENS.md` have no landing view (DESIGN-GAP in
  `src/app/landing/page.tsx` `LandingPage`, owner row 2.9). The landing was compared with the `/login` frame it reuses
  (shots 02) and with `theme-values.md` tokens; the dashboard with the accepted shots of
  `context/archive/2026-11-14-portal-theme-refresh/screenshots/` (01 overview full).

## Findings

- **No discrepancy to fix.** No code change in this step.
- **Frame and tokens.** The landing is the login page's quiet frame: same `main` classes, the same card (`rounded-2xl
  border bg-surface p-8 shadow-card`), `BrandMark`, display-font heading, the primary `Button` (as a link) full width.
  Only difference: the card is `max-w-lg` against the login form's `max-w-sm`, to hold the description and the three
  steps (at 400 px both fill the gutter). Computed colours are the theme tokens: light card `rgb(255,255,255)` / text
  `rgb(28,27,43)`, dark card `rgb(22,24,36)` / text `rgb(236,235,245)`, accent CTA `rgb(107,79,216)` light and
  `rgb(185,166,255)` dark — the same values the login button shows. `scripts/ui-literals.test.ts` and
  `src/app/landing/landing-imports.test.ts` green (3 tests): no literal colour, no bracketed value, no `src/core` import.
- **Contrast (computed, WCAG ratio against the card):** light — body text 16.92, muted description/steps 6.28, CTA label
  on accent 5.62; dark — 14.93, 7.33, 8.82. All ≥ 4.5 (AA for normal text).
- **No engine data on the landing.** With a seeded root, the landing's text (both themes, both widths) contains none of
  the seeded strings (item titles, `@e2e-steady`, `@e2e-failing`, `hollow.e2e.invalid`, `HTTP 500 e2e`,
  `transcripts-failed`, the seeded app tag, the tag names) and neither „Przegląd” nor „Wyloguj”; no nav, no theme switch.
- **„Zaloguj” reaches `/login`.** `href="/login"` in all four shots; a click in both themes (Playwright) and in Chrome
  ended on `/login` with „Wróć do czytelni”. Keyboard: the first Tab focuses the link (computed `outline: 2px solid`,
  the shared `Button` focus ring), Enter navigates to `/login`.
- **Signed-in `/`.** Both themes and widths show the dashboard „Przegląd” in `AppShell` (sidebar at 1280, top bar with
  theme switch and „Wyloguj” at 400) and no landing link; layout as accepted in the theme-refresh gate.
- **Layout.** 1280: card centred vertically and horizontally. 400: card fills the width minus the 16 px gutter, steps
  wrap cleanly, no horizontal scroll (measured `scrollWidth` = viewport on all 12 shots).
- **Observations for owner row 2.9 (not blocking):** the landing has no theme switch (it follows the stored theme, the
  server renders dark without one) — the same as `/login`; the steps' detail text is `text-small` muted, a step lighter
  than the description above it.

## Hand check of computed values

No numeric view on the landing. Contrast arithmetic, light muted text: L(`rgb(95,94,117)`) ≈ 0.1172, L(white) = 1 →
(1 + 0.05) / (0.1172 + 0.05) = **6.28** ✓ (the script's value).

## Gate

No product change in this step, so the full local gate was not re-run (last green on this branch: impl-review at
`bb75a49`, handoff § 3). `pnpm build` OK for the capture; `vitest run scripts/ui-literals.test.ts src/app/landing` 2 files
/ 3 tests green. Ports 3100–3103 free after.

VISUAL: PASS — landing (light + dark) and signed-in dashboard (light + dark) at 1280 and 400 px, 12 shots; tokens only, contrast ≥ 5.6, no engine data on the landing, „Zaloguj” reaches /login; no discrepancy.
