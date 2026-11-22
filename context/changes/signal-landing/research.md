---
date: 2026-11-22T18:43:58+01:00
researcher: Claude (autonomous run 2026-11-22-signal, /10x-research step)
git_commit: 0b6fc99b90d13f47d62747bf73ce04bba252ff01
branch: feat/signal-landing
repository: ai-digest
topic: "signal-landing: Signal tokens into globals.css and the new public landing"
tags: [research, landing, tokens, globals-css, tailwind4, proxy, e2e, signal]
status: complete
last_updated: 2026-11-22
last_updated_by: Claude (autonomous run 2026-11-22-signal)
---

# Research: Signal tokens into `globals.css` and the new public landing

**Date**: 2026-11-22T18:43:58+01:00
**Git Commit**: `0b6fc99` (branch `feat/signal-landing`, cut from `main` at `89b3b8e`)
**Sources read**: `context/changes/signal-landing/change.md` (claim table, tests table, decisions 1–6), the run contract,
the profile, the local-only package `designs/signal/` (README, AGENTS, DESIGN, DIRECTION, APP-HANDOFF, `tokens/`,
`dist/index.html`, `dist/style.css`, `dist/app.js`, `dist/config.js`, `dist/mark.svg`, `screenshots/landing-*.jpg`) and
the repo files cited per finding. No lessons file exists in the foundation folder. Nothing here re-checks the claims
`change.md` already verified (fonts byte-identical, test list) beyond what a question needed.

## Research Question

Ground the plan for `signal-landing` (change.md scope (a) tokens + (b) landing): (1) the exact token merge and whether
the logged-in portal changes; (2) sections → components, server vs client leaves, current landing and the tests
asserting it, the „Zaloguj” smoke contract; (3) where the scoped CSS lives under Tailwind 4 CSS-first and the
ui-literals rule; (4) asset paths for logged-out visitors; (5) `landing-imports.test.ts` extension; (6) reduced motion,
focus, skip link, 390/1440 px, no horizontal overflow; (7) metadata; plus a coarse phase cut with drivers.

## Summary

1. **Tokens.** Map the Signal dark/light values of `designs/signal/dist/app/tokens.css` onto the **existing role
   names** in the `:root, .light` and `.dark` blocks of `src/app/globals.css` (table in § 1); keep the app's `--accent`
   (lavender) / `--muted` meanings and the whole Tailwind radius scale; add theme-aware Signal names
   (`--gradient-start/end`, `--gradient-foreground`, `--feature-start/end`, `--highlight-start/end`, motion, reading
   width) and the `.signal-primary`/`.signal-feature`/`.signal-heading` component classes. The logged-in portal
   **does change, in colour values only** (a few RGB steps dark; a warmer, redder accent `#6b4fd8`→`#7250ad` light), with
   no change of shape or role — that is the owner-accepted Signal palette arriving early; layout stays for
   `signal-portal`. Landing-only values (≈ 25 named `--landing-*` tokens consolidating the prototype's 87 distinct hex
   literals) live in a `.signal-landing` block in `globals.css`.
2. **Fixed dark look.** The landing root is `<div class="dark signal-landing">`: CSS variables are inherited from the
   nearest definer, so the `.dark` block re-scopes every role variable inside the wrapper even under `html.light`;
   `html:has(.signal-landing)` (in `globals.css`) paints the canvas and sets `color-scheme: dark`. The landing writes no
   `localStorage` and uses no `dark:` variant (the custom variant excludes anything under `.light`).
3. **CSS location.** Rules go in a plain global stylesheet `src/app/landing/landing.css`, every selector under
   `.signal-landing`, imported by `src/app/landing/page.tsx`; values only through `var(--…)`. `scripts/ui-literals.test.ts`
   is extended to scan `src/app/**/*.css` except `globals.css` and `fonts.css` (hex + colour functions), so the
   stylesheet cannot become a literal loophole. Utility classes are rejected (the prototype's 7–11 px type and odd
   paddings would need bracketed values the rule forbids); a CSS Module is the fallback, not the default, because the
   repo's `turbopack.rules["*.css"]` loader rule (`next.config.ts`) has never carried a `.module.css`.
4. **Assets.** The mark is inline (CSS gradient tile + `currentColor` glyph, no `<img>`, no SVG ids): `public/*` paths
   other than `fonts/` go through the proxy and a logged-out visitor would get 307. Fonts already load (`/fonts/` is
   outside the matcher; `fonts.css` ships latin + latin-ext, Inter 400–600, Space Grotesk 500–600, Plex Mono 400/500).
5. **Imports test.** `violations` must allow a relative specifier that resolves inside `src/app/landing/` (`.ts`,
   `.tsx`, `.css`) while keeping the transitive ban on `src/core/**` and `src/app/**` outside the landing.
6. **Login contract.** Recommended: the header CTA keeps the package copy „Otwórz aplikację ↗”; the smoke marker in
   `scripts/portal-local.sh`, `scripts/portal-local.test.ts` and `scripts/image-smoke.sh` moves from `>Zaloguj<` to
   `href="/login"`; `auth.setup.ts` and the four h1 assertions change in the same phase. Fallback (zero script churn):
   the header link reads „Zaloguj” (owner-sanctioned label, contract line 4).
7. **Phases (5).** P1 tokens (impl, rendered UI), P2 guard tests (tdd), P3 landing build + E2E/smoke contract updates
   (impl, rendered UI + route), P4 E2E risks of the new landing (e2e), P5 docs (impl). Detail in § Phase shape.

## Detailed Findings

### 1. Token merge into `src/app/globals.css`

**How it works today** (`src/app/globals.css`): role values are set twice, in `:root, .light` (light) and `.dark`;
a third block `:root, .light, .dark` derives the shadcn aliases (`--foreground: var(--text)`, `--primary: var(--accent)`,
`--primary-foreground: var(--accent-foreground)`, `--muted: var(--surface)`, `--ring: var(--accent)`, `--radius`);
`@theme inline` publishes them as `--color-*`; `@theme` holds spacing, containers and the type scale. The root layout
renders `<html class="dark">` (`src/app/layout.tsx` `RootLayout`, `DEFAULT_THEME` in
`src/components/reading-desk/theme.ts`) and `THEME_SCRIPT` swaps the class to a stored `light` before paint.
`@custom-variant dark` matches `.dark` descendants **not** under `.light`.

**Mapping (Signal `tokens.css` value → existing name).** Every name already used by the app keeps its meaning; only
values move. Δ = today → Signal.

| Existing name | Dark today → Signal | Light today → Signal | Signal source name |
|---|---|---|---|
| `--background` | `#0c0d13` = | `#f4f4f8`→`#f5f3f8` | `--background` |
| `--sidebar` | `#11121a`→`#101119` | `#ffffff`→`#faf8fc` | `--sidebar` |
| `--surface` | `#161824`→`#14151f` | `#ffffff` = | `--surface` |
| `--surface-raised` | `#1e2030`→`#1c1e2c` | `#f0eff6`→`#eeebf3` | `--surface-raised` |
| `--border` | `#272a3b`→`#2a2b3b` | `#e2e1ec`→`#ded9e7` | `--border` |
| `--border-strong` | `#686d8a`→`#655b77` | `#85819e`→`#91869f` | `--border-strong` |
| `--text` | `#ecebf5`→`#f0eef8` | `#1c1b2b`→`#251e30` | `--foreground` |
| `--text-muted` | `#a6a5bb`→`#aba9bd` | `#5f5e75`→`#695f76` | `--muted-foreground` |
| `--text-faint` | = `--text-muted` value (no Signal name) | same | — keep equal to muted |
| `--accent` (lavender role, also `--primary`, `--ring`) | `#b9a6ff`→`#c0a9ff` | `#6b4fd8`→`#7250ad` | `--primary` |
| `--accent-foreground` (also `--primary-foreground`) | `#14111f`→`#211831` | `#ffffff` = | adapter `--primary-foreground` (dark `#211831`, light `#ffffff`) |
| `--nav-active` / `--nav-active-foreground` | `#1e2030`/`#ecebf5` → raised `#1c1e2c` / text `#f0eef8` | `#edeafa`/`#6b4fd8` → keep bg, fg = accent `#7250ad` | none in Signal; follow the roles |
| `--watch-background`/`-foreground` | `#2a2347`/`#cfc3ff`→`#312640`/`#deceff` | `#ece6ff`/`#4c32b5`→`#eee5fc`/`#633d99` | `--watch-bg`/`--watch-fg` |
| `--skim-*` | `#17303a`/`#8fd0e6`→`#193540`/`#9ed5df` | `#e0f0f6`/`#1d5c72`→`#e2f1f3`/`#28616d` | `--skim-bg`/`--skim-fg` |
| `--skip-*` | `#1e2030`/`#a6a5bb`→`#262736`/`#bab8c8` | `#ebebf1`/`#5f5e75`→`#eeebf3`/`#695f76` | `--skip-bg`/`--skip-fg` |
| `--success` / `--warning` / `--destructive` | `#6fd39a`/`#f0c46c`/`#f29494`→`#87d9b0`/`#f0c481`/`#f4aaaa` | `#1b7a48`/`#8f5a00`/`#c23b3b`→`#256a48`/`#875600`/`#a83040` | same names |
| `--destructive-foreground` | keep `#14111f` (Signal has none) | keep `#ffffff` | — |
| `--shadow-card` | keep | keep | Signal `--shadow` is for dialogs (DESIGN.md „cień rezerwujemy dla dialogu”) → `signal-portal` |

Contrast of the new pairs: the package's `tokens/CONTRAST.md` lists foreground/muted on background/surface and the
three verdict pairs for both themes, all ≥ 5.09:1. Pairs it does not list, computed here with the WCAG formula:
light `#ffffff` on accent `#7250ad` ≈ 6.1:1; dark `#211831` on accent `#c0a9ff` ≈ 8.4:1; light accent `#7250ad` on
`--nav-active` `#edeafa` ≈ 5.1:1. `--border-strong` light `#91869f` on `#ffffff` ≈ 3.5:1 (≥ 3:1 for a control
border). Inference: no pair drops below the level the 2026-11-14 values met; the visual gate confirms.

**Rejected:** (i) the adapter `tokens/tailwind-v4.css` verbatim — it sets `--accent: var(--watch-bg)`,
`--accent-foreground: var(--watch-fg)`, `--muted: var(--surface-raised)` (shadcn meaning) in `:root, .dark, .light`,
which repaints every `bg-accent`/`text-accent`, `.timestamp-link` and `::selection` (all in `globals.css` or views
using the lavender role) to the watch purple; and its `tokens.css` `:root` sets `--radius-sm: 6px`, `--radius-lg: 16px`,
which collide with the Tailwind theme variables of `@theme inline` (`--radius-sm: var(--radius)`, `--radius-lg:
0.75rem`) and would reshape `rounded-sm|lg` in the portal. (ii) Signal values only inside `.signal-landing` — a second
palette copy that `signal-portal` would have to undo.

**New theme-aware names** (both blocks, values from `tokens.css`): `--gradient-start` `#c0a6ff`, `--gradient-end`
`#dec0f0` (both themes), `--gradient-foreground` `#211831` (adapter, both themes), `--feature-start/end` (dark
`#2c223c`/`#241e27`, light `#eee4fa`/`#f7ece7`), `--highlight-start/end` (dark `#c5acff`/`#f6c3a8`, light
`#7046ad`/`#9d5042`). Theme-independent in `:root`: `--motion-fast: 160ms`, `--motion-ease: cubic-bezier(0.2, 0, 0, 1)`
(then `.panel-reveal` uses them — the literal is identical, no visual change), and optionally `--container-reading:
68ch` in `@theme` (lets `signal-portal` drop the two `max-w-[68ch]` exceptions in `scripts/ui-literals.test.ts`
`EXCEPTIONS`). Component classes from the adapter's `@layer components`: `.signal-primary`, `.signal-feature`,
`.signal-heading` (theme-aware via the names above). **Peach** (`#f2baaa`, DIRECTION.md palette) is used by
`dist/style.css` only in `.beta-contact .contact-status`, which this change does not render (the beta link is a plain
`mailto:`, no JS status); the peach in the hero/newsletter gradient text is `--highlight-end`. So no `--peach` token is
needed; add it only if the plan renders a status in peach.

**Landing-only tokens.** `dist/style.css` carries 87 distinct hex literals (counted with
`grep -oiE '#[0-9a-f]{3,8}\b' | sort -u`), 83 of them used once. They cluster into roles; consolidating near-duplicates
(≤ a few RGB steps, judged at the visual gate against `screenshots/landing-desktop.jpg`/`landing-mobile.jpg`) gives a
set of about 25 names in one `.signal-landing` block (dark values only, the landing is always dark):

| Proposed token | Prototype literals it replaces |
|---|---|
| role tokens via the `.dark` scope | `#0c0d13` bg, `#14151f` surface, `#1c1e2c` raised, `#2a2b3b` border, `#f0eef8` text, `#aba9bd` muted, `#c0a9ff` accent, `#87d9b0` mint = `--success`, `#10111a`/`#11121a` = `--sidebar` |
| `--gradient-*`, `--highlight-*`, `--feature-*` | button `#c0a6ff`→`#dec0f0` + `#211831`; heading `#c5acff`→`#f6c3a8`; insight `#30243f`/`#25212e`/`#2d2429` |
| `--landing-highlight-mid` | `#d8bbf2` (middle stop of `.gradient-text`) |
| `--landing-mark-start/end` | `mark.svg` `#c8b6ff`→`#ab8ef4` |
| `--landing-text-soft`, `--landing-text-dim` | `#c6c3d2`×3, `#cbc8d8`, `#c3b5cf`, `#d9cfe7` / `#aaa0ba`, `#928c9f`, `#9583b1`, `#4e485d` |
| `--landing-label` | `#b6a0cf`, `#cfbbec`, `#c6b3ed`, `#c9b0f0`, `#dfd1ff` |
| `--landing-line`, `--landing-line-strong`, `--landing-line-accent` | `#3b314a`×2, `#3a304a`, `#383141`, `#3b374a`, `#494052`, `#484052` / `#514168`, `#514466`, `#504459`, `#55415f`, `#4d3d62` / `#655080`, `#8e73b4` |
| `--landing-panel`, `--landing-panel-raised` | `#171722`, `#0f1018`, `#1a1722`, `#242431` / `#252032`, `#2f2938`, `#262033`, `#1e1b2b`, `#303040` |
| `--landing-card-start/end` | `#201c2c`/`#16151e`, `#211d2b`/`#15141e`, `#302641`/`#11121a`, `#191621`/`#15141d`/`#211a22` |
| `--landing-dot`, `--landing-dot-alert` | `#494453`, `#aa7c84` (window dots) |
| tints (defined in `globals.css` with `color-mix(in oklab, var(--accent) N%, transparent)`) | `#b9a6ff12`×2, `#bba6ff18`, `#bba6ff15`, `#b397ef09`, `#9d74ff20`, `#a174ff18`, `#9671d714`, `#70559125`, `#5e456353`, `#55415f70`, `#87d9b014`, `#0c0d1380` |
| `--landing-shadow` | `#0003`×2 |
| dropped with the form/status JS | `#f4b4ae` (error), `#bfa6ef`/`#20162a` composer send → `--gradient-*` |

`color-mix(` is a colour function, so it may appear only in `globals.css` (not scanned by `scripts/ui-literals.test.ts`
`scan`); the stylesheet then references `var(--landing-tint-…)`.

### 2. Sections → components; current landing; tests

**Current landing** (`src/app/landing/page.tsx` `LandingPage`): one card in `main`, `BrandMark`, h1 „AI Digest”, a
description, `STEPS` list, a `Button asChild` link „Zaloguj” to `/login` inside `main`; `metadata.robots`
noindex/nofollow; a DESIGN-GAP comment that the Signal package now resolves. Everything is replaced.

**Proposed tree** (all server components unless marked; one directory `src/app/landing/`):

| File / component | Prototype source (`dist/index.html`) | Notes |
|---|---|---|
| `page.tsx` `LandingPage` | `<body>` | `metadata`, imports `./landing.css`; renders `<div className="dark signal-landing">` → skip link, header, `<main id="main">`, footer |
| `landing-mark.tsx` `LandingMark` | `mark.svg` | gradient tile in CSS + glyph `M7 5v14M11 8h8M11 12h6M11 16h4` (24 box; `mark.svg` uses the same glyph on a 48 box: `M17 15v18…`) with `stroke="currentColor"`; `aria-hidden` |
| `landing-header.tsx` | `header.nav` | brand link `href="/"` (prototype `href="#"`; `/` re-serves the landing logged out); nav `aria-label="Nawigacja główna"` (`#jak-dziala`, `#podglad`); CTA `next/link` `/login` |
| `hero.tsx` | `section.hero` | h1 „Mniej szumu. Więcej konkretów.” with `.signal-heading`-style span; actions `#newsletter` / `#podglad`; `hero-art` `aria-hidden`, static (DIRECTION.md: no orbit animation) |
| `product-preview.tsx` **`"use client"`** | `section#podglad` | the only client leaf: `useState` index; three examples as a static array copied from `dist/app.js` `examples`; `role="tablist"`, roving `tabIndex`, `aria-selected`, `aria-controls`/`aria-labelledby`; keys ArrowRight/ArrowLeft/Home/End (`dist/app.js` keydown map); „INTERAKTYWNY PODGLĄD · DANE PRZYKŁADOWE” and the caption stay |
| `tabs.ts` (pure) + `tabs.test.ts` | `dist/app.js` keys map | `nextTab(key, index, count)` — unit-testable in the node Vitest env (`vitest.config.ts` `environment: "node"`, no jsdom or Testing Library in `package.json`) |
| `topics.tsx`, `workflow.tsx`, `deep-dive.tsx` | `section.topics`, `#jak-dziala`, `.deep-dive` | static; verdict pills are illustrative spans, not `VerdictBadge` |
| `newsletter.tsx` | `section#newsletter` | `<form>` with no `action`, a `<fieldset disabled>` around label/input/checkbox/button, a visible „wkrótce” note; no handler, no client JS (change.md decision 6) |
| beta contact (inside `newsletter.tsx`) | `.beta-contact` | `<a href="mailto:hello@ariom.cloud?subject=Chc%C4%99%20przetestowa%C4%87%20AI%20Digest">` (exact href from `dist/index.html` `#beta-link`) |
| `landing-footer.tsx` | `footer` | brand, „Mniej kart. Więcej pomysłów.”, „PROJEKT SIGNAL / 2026” |

Splitting into files is optional; one `page.tsx` plus one client file also satisfies README step 2. The import test
(§ 5) must accept whichever the plan picks.

**Tests asserting the current landing** — verified against change.md § Tests and re-grepped here:
`tests/e2e/portal-landing.anon.spec.ts` tests 1 and 4 (h1 „AI Digest” inside `main`; test 1 also `main` link
„Zaloguj” → `/login`), `tests/e2e/auth.setup.ts` (h1 „AI Digest”, then page-wide `getByRole("link", { name: "Zaloguj" })`
— every logged-in spec depends on it), `tests/e2e/run-and-source-status.anon.spec.ts` and
`tests/e2e/portal-boundary.anon.spec.ts` (h1 „AI Digest”), `scripts/portal-local.sh` smoke (`>Zaloguj<`),
`scripts/portal-local.test.ts` (fake body `<a>Zaloguj</a>`), `scripts/image-smoke.sh` (`includes(">Zaloguj<")` →
`root 200 landing`). `tests/e2e/seed.spec.ts` asserts `toHaveTitle("AI Digest")` on the **signed-in** shell: the
landing's own title does not reach it (page-level metadata applies to the rewritten `/landing` render only).

**Login link contract.** Playwright `getByRole(…, { name })` matches a substring case-insensitively unless `exact`,
so the page-wide locator in `auth.setup.ts` needs exactly one link whose name contains „Zaloguj” — or a new locator.
Recommended: header CTA „Otwórz aplikację ↗” (design), smoke marker `href="/login"` in the three scripts (a logged-out
`GET /` body containing a login link is what `>Zaloguj<` proved; the smoke fetches only `/` for this check and curl
does not follow redirects, so the marker can only come from the landing — note `src/app/login/verify/confirm-form.tsx`
does link to `/login`, so the marker is not unique across pages, only for that request). Cost: three script edits; `scripts/image-smoke.sh` is exercised only by the `image` job of
`scripts/ci-local.sh` (Docker), so the plan must name that check. Fallback: CTA text „Zaloguj” (contract line 4 names
both labels) and no script change.

**Beta label.** `dist/index.html` (18 Nov) reads „Napisz do hello@ariom.cloud ↗”; `screenshots/landing-*.jpg` (19 Nov,
newer) read „Napisz w sprawie testów ↗”. Recommendation: the newer screenshot label; the address stays public through
the `mailto:` href (owner decision).

### 3. Scoped CSS, Tailwind 4 CSS-first, ui-literals

- Tailwind is wired through `next.config.ts` `turbopack.rules["*.css"]` with `@tailwindcss/turbopack` (no PostCSS
  config in the repo root). A plain `landing.css` passes through the same loader as `globals.css`; plain CSS needs no
  `@reference`, which only `@apply` would require.
- Next.js (`node_modules/next/dist/docs/01-app/01-getting-started/11-css.md`, „Good to know” under Global CSS):
  global styles may be imported in any page, but are **not removed** on client navigation. Consequence: after the
  landing's `next/link` to `/login`, `landing.css` stays in the document — harmless only if every selector is under
  `.signal-landing` (or `html:has(.signal-landing)`), which the plan must make a rule. The prototype's bare `body`,
  `h1…h4`, `a`, `*`, `:focus-visible`, `::selection`, `.skip-link` rules must all be rewritten under the scope;
  Tailwind preflight already covers `box-sizing`, margins and `a { color: inherit }`.
- Cascade: rules in an unlayered stylesheet beat Tailwind's `@layer base/components/utilities`, so `landing.css` wins
  over the base `:where(...):focus-visible` and `body` rules without `!important`; the global
  `@media (prefers-reduced-motion: reduce)` block in `globals.css` uses `!important` and still wins.
- Next recommends CSS Modules for scoped custom CSS (same doc). Not chosen as default: the `as: "*.css"` rule may rename
  `*.module.css` and drop module semantics — unproven here; a module also needs a global class for
  `html:has(...)`. Would change: a build proving modules work under that rule.
- `scripts/ui-literals.test.ts` `scan` reads `.tsx` under `src/app` (recursive) and `src/components/reading-desk`
  only. Extension: also `src/app/**/*.css` minus `src/app/globals.css` and `src/app/fonts.css`, with the hex and
  colour-function `PATTERNS` (the Tailwind-class and bracket patterns are TSX-specific; the bracket pattern would not
  match CSS attribute selectors such as `[aria-selected=true]` anyway, since it needs `-[`). `linear-gradient(` and
  `radial-gradient(` are not in `PATTERNS` and are allowed with `var()` stops.
- `src/components/ui/` is **not** scanned (only `reading-desk`), so landing components must live under `src/app/landing/`
  to be covered.
- The landing `.tsx` may not carry `stopColor="#…"` or `viewport.themeColor` literals (hex pattern). `themeColor` is
  dropped (or added as an `EXCEPTIONS` entry with a reason) — recommended: drop; `color-scheme` comes from CSS.

### 4. Proxy and static assets for logged-out visitors

`src/proxy.ts` `config.matcher` excludes only `_next/static/`, `_next/image`, `icon.svg` and `fonts/`; every other path
(including any new `public/mark.svg`) reaches `proxy`, and a logged-out non-`/` GET is redirected to `/login`.
Therefore: inline mark (no file), no new public asset. `src/app/fonts.css` (imported first by `globals.css`) declares
Inter `400 600`, Space Grotesk `500 600`, IBM Plex Mono 400 and 500 — every weight `dist/style.css` uses (400, 500,
600). The favicon stays the root `src/app/icon.svg` (Reading Desk colours); swapping it touches every page → follow-up
for `signal-portal`. `src/proxy.ts` and `src/core/portal/gate.ts` need no edit (gate.ts Prettier follow-up does not fire).

### 5. `landing-imports.test.ts` extension

`violations` today: for each root (every non-test `.ts/.tsx` under `src/app/landing/`), any specifier not in `ALLOWED`
is a violation; `resolveLocal` follows `@/` and relative specifiers to `.ts/.tsx` files; a file reached outside the
landing under `core/` or `app/` is a violation. With a multi-file landing, `./product-preview` (relative, resolving
inside `LANDING`) and `./landing.css` fail the `ALLOWED` check. Required change: a relative specifier whose resolved
path lies inside `LANDING` is allowed (for `.css`, resolve the literal path; `resolveLocal` currently tries only
`base`, `.ts`, `.tsx`, `index.*` — `base` already covers `./landing.css`), still pushed to the queue so the transitive
scan continues. `ALLOWED` may shrink (`@/components/ui/button`, `brand-mark`, `primitives` become unused if the landing
stops using them); a stale-allow check is optional. Deliberate breaks for the plan: a landing file importing
`@/core/portal/gate`, and one importing `../session` (relative, outside the landing) — both must go red.

### 6. Accessibility, motion, widths

- Skip link „Przejdź do treści” → `#main` as the first focusable element inside the wrapper (prototype `.skip-link`,
  shown on `:focus`).
- Focus: `globals.css` base rule `:where(button, a, input, textarea, select, summary):focus-visible` draws a 2 px
  `var(--ring)` outline; under `.dark` scope `--ring` = accent. The prototype uses `outline-offset: 5px`; tabs need the
  same visible ring.
- Motion: hover lift 2 px over `var(--motion-fast)`; `html:has(.signal-landing) { scroll-behavior: smooth }` for the
  anchor links; the global reduced-motion block (`*` includes `html`) already forces `scroll-behavior: auto` and
  disables transitions. No orbit or card animation (DIRECTION.md § Ruch).
- Widths: prototype breakpoints 1550/1100/800/540 px (`dist/style.css`); README reports no horizontal overflow at 390 and
  1440 px for the prototype. Risks in a port: the rotated `.prompt-card`s and absolutely placed `.orbit-label`s
  (hidden ≤ 800 px), long tags in the preview. E2E asserts `scrollWidth <= clientWidth` at 390 and 1440. Profile § 9
  screenshot widths are 1280/400; the package targets 390/1440 — the gate can take both.
- Disabled form: `fieldset disabled` disables input, checkbox and button natively; cursor `not-allowed` (prototype's
  `cursor: wait` is for an in-flight submit). The „wkrótce” note is plain text next to the button (no live region
  needed; nothing changes).

### 7. Metadata

`src/app/layout.tsx` `metadata = { title: "AI Digest" }` (plain string, no template). The landing's
`export const metadata` replaces the title for that render: `title: "AI Digest — Mniej szumu. Więcej konkretów."`,
`description: "AI Digest — mniej szumu, więcej konkretów. Filmy i blogi o AI w praktyce, streszczone po polsku."`
(both from `dist/index.html` `<head>`), `robots: { index: false, follow: false }` kept (asserted by
`portal-landing.anon.spec.ts`; indexing is an owner call). No `themeColor` (§ 3), no Open Graph (noindex page).

## Phase shape (coarse, for `/10x-plan`)

| # | Phase | Driver | Touches rendered UI / routes | Full e2e in gate |
|---|---|---|---|---|
| 1 | Signal tokens: value mapping in `:root, .light`/`.dark`, new gradient/feature/highlight/motion/reading names, `.signal-*` classes, `.panel-reveal` on motion tokens, `globals.css` header comment | impl | yes — every logged-in view (colour values); visual check Przegląd + Materiały both themes | yes |
| 2 | Guards first: `landing-imports.test.ts` accepts in-landing relative + CSS specifiers (breaks: `@/core/…`, `../session`); `ui-literals.test.ts` scans `src/app/**/*.css` minus `globals.css`/`fonts.css` (break: a hex in a probe CSS file); `tabs.ts` `nextTab` red→green | tdd | no | no |
| 3 | Landing build: `.signal-landing` token block + `html:has` canvas in `globals.css`, `landing.css`, components, inline mark, metadata; same phase: the four h1 assertions, `auth.setup.ts` locator, smoke marker in `portal-local.sh`/`portal-local.test.ts`/`image-smoke.sh` | impl | yes — `/` logged out (route by rewrite) | yes |
| 4 | E2E risks of the new landing (anon project): renders without engine data under stored `light` and `dark` (wrapper stays dark, `html` class unchanged), header CTA → `/login`, tabs by keyboard (ArrowRight/Left/Home/End, `aria-selected`, panel content), newsletter fieldset disabled with „wkrótce”, exact `mailto:` href, skip link, no horizontal overflow at 390/1440 | e2e | yes | yes |
| 5 | Docs: `AGENTS.md` § Phase 2 web app (board line → Signal + `globals.css` comment as the value record; `designs/` line names `designs/signal/` as the local-only source), § Project Structure `landing/` sentence, Hard Rules `designs/` bullet | impl | no | no |

Phase 4 may fold into phase 3 if the plan prefers; kept separate so `/10x-e2e` drives it with the feature built.

## Code References

- `src/app/globals.css` — `:root, .light` / `.dark` role blocks, alias block, `@theme inline`, `@theme`, `@layer base`
  focus rule, `.panel-reveal`, reduced-motion block
- `src/app/layout.tsx` `RootLayout`, `metadata`; `src/components/reading-desk/theme.ts` `DEFAULT_THEME`, `THEME_SCRIPT`
- `src/app/landing/page.tsx` `LandingPage`, `STEPS`, `metadata`
- `src/app/landing/landing-imports.test.ts` `ALLOWED`, `resolveLocal`, `violations`
- `scripts/ui-literals.test.ts` `PATTERNS`, `EXCEPTIONS`, `tsxFiles`, `scan`
- `src/proxy.ts` `proxy`, `config.matcher`; `src/core/portal/gate.ts` `LANDING_PATH`, `landingRewrite`
- `src/components/reading-desk/brand-mark.tsx` `BrandMark` (same glyph path)
- `next.config.ts` `turbopack.rules`; `vitest.config.ts` `environment`
- `tests/e2e/portal-landing.anon.spec.ts`, `tests/e2e/auth.setup.ts`, `tests/e2e/run-and-source-status.anon.spec.ts`,
  `tests/e2e/portal-boundary.anon.spec.ts`, `tests/e2e/seed.spec.ts`
- `scripts/portal-local.sh` (smoke `landing.html` check), `scripts/portal-local.test.ts`, `scripts/image-smoke.sh` (`root … landing`)

## Architecture Insights

- One palette, two scopes: role variables are theme-scoped by class, so any subtree can pin a theme by carrying the
  class (`dark`) — the landing uses that instead of a duplicate palette. `dark:` utilities do not follow (custom
  variant), so a pinned subtree must use variables only.
- The literal ban is enforced per file type: `globals.css` is the single home of literal colour values; any other
  stylesheet under `src/app` must be scanned once it exists.
- Public surface = the proxy matcher + the landing's module graph; both stay unchanged in shape.

## Historical Context (from prior changes)

- `context/archive/2026-11-17-portal-landing-page/` — built the current landing, `LANDING_HEADER`, the import scan;
  follow-up #2 (`LANDING_HEADER` spoofable, Trigger: data on the landing) does not fire: static copy only (supported,
  change.md § Security).
- `context/archive/2026-11-14-portal-theme-refresh/` — current values (`theme-values.md`), the ui-literals rule and the
  Materiały follow-ups (`max-w-[68ch]`, item-row grid literals) — those belong to `signal-portal` (supported).

## Related Research

Not applicable (no earlier research for this change).

## Open Questions

- Owner: header CTA copy („Otwórz aplikację” per design vs „Zaloguj”) — research recommends the design copy with the
  smoke-marker change; either is sanctioned by contract line 4.
- Owner, at the visual gate: logged-in colour shift (light accent `#6b4fd8`→`#7250ad`) and the landing-token
  consolidation fidelity against the screenshots.
- `[human]`: profile § 6 still names the 2026-11-14 board (skill-owned; `--setup` or an owner edit).
- Unproven: CSS Modules under the `*.css` turbopack rule (only matters if the plan picks modules).
