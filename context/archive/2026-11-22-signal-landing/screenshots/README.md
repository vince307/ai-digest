# Screenshots — `signal-landing` visual gate (2026-11-22)

Playwright (the repo's `@playwright/test` Chromium, headless; the capture script lived in the scratchpad and is not
committed) against the standalone build of `e9580d4` (`pnpm build`, then `scripts/portal-local.sh serve 3101`) on the
visual port 3101. Engine root: a scratch root under the scratchpad seeded with `tests/e2e/support/engine-seed.ts` (never
`data/`); SMTP: the test-only sink `tests/e2e/support/smtp-sink.ts` on 3102; login through the UI („Wyślij link
logowania”, link read from the sink, „Zaloguj”). Every shot asserted `scrollWidth <= innerWidth` (no horizontal scroll
in any file) and recorded the `<html>` theme class. Themes for the logged-in views were set through `localStorage`
`ai-digest-theme` before load (the same key the shell's switch writes). Servers stopped after; ports 3101–3103 free.

Judgement: `../reviews/visual-review.md`. Package targets (local-only, never committed): `designs/signal/screenshots/landing-desktop.jpg`,
`landing-mobile.jpg`.

## `before/` (Phase 1, base `cfd6017`, 1280 × 900)

| File | View |
|---|---|
| `before/overview-light.png`, `before/overview-dark.png` | `/` Przegląd |
| `before/items-light.png`, `before/items-dark.png` | `/items` Materiały |
| `before/settings-light.png`, `before/settings-dark.png` | `/settings` Ustawienia |

## `after/` (this gate, same seed, 1280 × 900 unless noted)

| File | View | How reached |
|---|---|---|
| `after/overview-light.png`, `after/overview-dark.png` | `/` | signed in, stored theme |
| `after/items-light.png`, `after/items-dark.png` | `/items` | same |
| `after/settings-light.png`, `after/settings-dark.png` | `/settings` | same |
| `after/overview-light-400.png`, `after/overview-dark-400.png` | `/` at 400 × 860 | same, viewport resized |
| `after/f2-input-light.png`, `after/f2-input-dark.png` | crop of the „Odbiorcy” input on `/settings` (F2 border contrast) | same |
| `after/login-after-landing-nav-light.png` | `/login` reached by clicking „Zaloguj” on the landing (client navigation), stored `light` (O4 check) | logged out |

## `landing/` (logged out, `/`; `-1440` = 1440 × 900, `-390` = 390 × 844)

| # | State | Files | How reached |
|---|---|---|---|
| 01 | Whole page | `01-page-1440`, `01-page-390` | `fullPage: true` (the landing has no sticky bar) |
| 02 | Hero | `02-hero-*` | top of the page |
| 03 | Preview, tab 1/2/3 selected | `03-preview-tab1-*`, `03-preview-tab2-*`, `03-preview-tab3-*` | click „Claude Code”, „MCP”, „Agenci” (`aria-selected="true"` checked) |
| 04 | Topics band + workflow start | `04-topics-workflow-*` | scrolled to `.topics` |
| 05 | Workflow | `05-workflow-*` | scrolled to `#jak-dziala` |
| 06 | Deep-dive questions | `06-questions-*` | scrolled to `.deep-dive` |
| 07 | Newsletter (disabled, „Wkrótce” note) | `07-newsletter-*` | scrolled to `#newsletter`; fieldset and input disabled (checked) |
| 08 | Beta contact | `08-contact-*` | scrolled to `.beta-contact`; `mailto:` href checked |
| 09 | Footer | `09-footer-*` | scrolled to the bottom |
| 10 | Focus on the skip link | `10-focus-skip-*` | first Tab |
| 11 | Focus on a nav link | `11-focus-nav-*` | Tab until „Jak to działa” (1440); at 390 the nav is hidden by design (package `@media (max-width:800px) .nav nav{display:none}`), so the ten Tabs walked the page's nine stops and wrapped to the skip link, which the shot shows focused |
| 12 | Focus on a tab | `12-focus-tab-*` | Tab until the „Claude Code” tab; ArrowRight then moved focus and selection to „MCP” |
| 13 | Reduced motion | `13-reduced-motion-*` | context `reducedMotion: "reduce"`; computed `scroll-behavior: auto`, 0 transitions, 0 animations |
| 14 | Stored theme `light` / `dark` | `14-stored-light-*`, `14-stored-dark-*` | `localStorage` `ai-digest-theme` set before load; landing colours identical (dark) in both |
