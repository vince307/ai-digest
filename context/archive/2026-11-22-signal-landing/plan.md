# signal-landing Implementation Plan

## Overview

Non-roadmap change `fix:signal-landing` (run `2026-11-22-signal`, owner request 2026-11-22): the owner-accepted Signal
palette enters `src/app/globals.css` as values of the existing role names plus a few new names, and the public landing
(`src/app/landing/`, served for a logged-out `GET|HEAD /` by the proxy rewrite) is rebuilt from the local-only package
`designs/signal/dist/` (header, hero, product preview with three tabs, topics, workflow, deep-dive questions, disabled
newsletter with a „wkrótce” note, beta `mailto:` contact, footer). The logged-in views keep their layout; only their
colour values move a few steps (restyle is the next change, `signal-portal`). No database, route, Server Action or proxy
change.

## Current State Analysis

- Tokens: `src/app/globals.css` sets role values in `:root, .light` and `.dark`, derives shadcn aliases in
  `:root, .light, .dark` (`--primary: var(--accent)`, `--muted: var(--surface)`, `--ring: var(--accent)`), publishes
  them in `@theme inline` and the scale in `@theme`; its header comment names
  `context/archive/2026-11-14-portal-theme-refresh/theme-values.md` as the value source. `.panel-reveal` carries
  `160ms cubic-bezier(0.2, 0, 0, 1)` as literals; a global `@media (prefers-reduced-motion: reduce)` block disables
  motion. Research § 1 maps every Signal value onto the existing names (table there is the contract for Phase 1).
- Theme: the root layout renders `<html class="dark">`; `THEME_SCRIPT` (`src/components/reading-desk/theme.ts`) swaps it
  to a stored `light` before paint; `@custom-variant dark` matches only outside `.light`.
- Landing today: `src/app/landing/page.tsx` `LandingPage` — one card, `BrandMark`, h1 „AI Digest”, `STEPS`, a
  `Link href="/login"` „Zaloguj” inside `main`, `metadata.robots` noindex, a DESIGN-GAP comment the package resolves.
- Guards: `src/app/landing/landing-imports.test.ts` `violations` allows only the `ALLOWED` specifiers in landing files
  (a relative `./x` or `./landing.css` would fail) and follows local imports transitively, banning `src/core/**` and
  `src/app/**` outside the landing. `scripts/ui-literals.test.ts` `scan` reads only `.tsx` under `src/app` and
  `src/components/reading-desk`; `src/app/**/*.css` (today `globals.css`, `fonts.css`) is not scanned.
- Login contract (smoke + E2E): `scripts/portal-local.sh` smoke requires `>Zaloguj<` in `GET /`;
  `scripts/portal-local.test.ts` fakes `<a>Zaloguj</a>`; `scripts/image-smoke.sh` prints `root 200 landing` on
  `includes(">Zaloguj<")` (CI `image` job only, `PASS: portal / renders the landing` in `.ci-local/<sha>/image.log`);
  `tests/e2e/auth.setup.ts` asserts h1 „AI Digest” then clicks the page-wide `getByRole("link", { name: "Zaloguj" })`
  (every logged-in spec depends on it); h1 „AI Digest” is also asserted in `tests/e2e/portal-landing.anon.spec.ts`
  (tests 1 and 4; test 1 also clicks `main` → link „Zaloguj”), `tests/e2e/run-and-source-status.anon.spec.ts` and
  `tests/e2e/portal-boundary.anon.spec.ts` (replay).
- Public surface: `src/proxy.ts` `config.matcher` passes only `_next/static`, `_next/image`, `icon.svg`, `fonts/`
  ungated; any new `public/*` asset would 307 to `/login` for a logged-out visitor. Fonts (`src/app/fonts.css`,
  `public/fonts/`) are byte-identical to the package.
- Next.js 16 (`node_modules/next/dist/docs/01-app/01-getting-started/11-css.md`): global CSS imported by a page is not
  removed on client navigation → every landing rule must be scoped.
- No lessons file exists in the foundation folder (checked); no lesson applied.

## Desired End State

- A logged-out visitor at `/` sees the Signal landing in its fixed dark look at 390 and 1440 px without horizontal
  overflow, whatever theme is stored; `html` keeps the stored class and `localStorage` is never written by the landing.
- The header carries the brand link, the two anchor links and one exact „Zaloguj” link to `/login`; the hero CTA scrolls
  to the newsletter, „Zobacz przykład” to the preview; the preview's three tabs switch by mouse and by
  ArrowRight/ArrowLeft/Home/End with ARIA tab semantics; the newsletter fieldset is disabled with a visible „wkrótce”
  note and sends/stores nothing; „Napisz w sprawie testów ↗” is `mailto:hello@ariom.cloud?subject=Chc%C4%99%20przetestowa%C4%87%20AI%20Digest`;
  a skip link leads to `#main`; reduced motion turns off transitions and smooth scroll.
- The logged-in portal renders with the Signal values of the same roles (no change of shape, radius or role).
- `globals.css` is the one home of literal colours; `landing.css` uses only `var(--…)` and every selector is scoped under
  `.signal-landing`; the landing's module graph still reaches no `src/core`, `session` or `logout`.
- `AGENTS.md` names the Signal decision (owner 2026-11-22) as the UI value source and describes the landing files.

Verify: Vitest = baseline + delta, full E2E = baseline + delta, smoke 3100, the visual gate rows, the owner rows.

### Key Discoveries:

- `designs/signal/tokens/tailwind-v4.css` redefines `--accent`/`--muted` in the shadcn sense and `tokens.css` sets
  `--radius-sm/lg`; taken verbatim they repaint every `bg-accent`/`.timestamp-link`/`::selection` and reshape
  `rounded-*` in the portal (research § 1 „Rejected”). Map values onto existing names instead.
- CSS variables re-scope by class: `<div class="dark signal-landing">` pins every role variable inside the wrapper even
  under `html.light`, but `dark:` utilities do not (custom variant) → the landing uses variables only.
- `html` and `body` lie outside the wrapper: their paint needs a token defined at `:root` (the dark canvas), applied by
  `html:has(.signal-landing)` rules in `globals.css`.
- Playwright `getByRole(…, { name })` is a case-insensitive substring match unless `exact` → the landing may carry
  exactly one link whose name contains „Zaloguj”.
- `designs/signal/dist/app.js` keydown map: ArrowRight `(i+1)%n`, ArrowLeft `(i+n-1)%n` (both wrap), Home 0, End n-1.
- The beta label: `dist/index.html` (18 Nov) „Napisz do hello@ariom.cloud ↗”, screenshots (19 Nov) „Napisz w sprawie
  testów ↗” → the newer label (orchestrator decision).

## What We're NOT Doing

- The logged-in restyle (shell, sidebar 224 px, overview, items, sources, settings, prompts, detail) — `signal-portal`.
- The Signal radius scale 6/10/16 on Tailwind's `--radius-*`, `--shadow` for dialogs, the favicon `src/app/icon.svg`
  swap, dropping the `max-w-[68ch]` exceptions — `signal-portal` follow-ups (Phase 4 records them).
- A newsletter endpoint, route handler, table, `fetch`, validation JS or `config.js` port (owner: disabled; backend is a
  later slice per `designs/signal/BACKEND-HANDOFF.md`).
- Indexing: `robots` noindex/nofollow stays; no Open Graph, no `themeColor`.
- Any edit of `src/proxy.ts`, `src/core/portal/gate.ts`, `context/foundation/` (skill-owned; profile § 6 stays a
  `[human]` row), the roadmap (non-roadmap change), `designs/` (read-only, never committed).
- Animated orbits, cards or numbers (DIRECTION.md § Ruch).
- CSS Modules (unproven under `next.config.ts` `turbopack.rules["*.css"]`).

## Implementation Approach

Tokens first (Phase 1), so the landing builds on the final role values and the logged-in colour shift is reviewed on its
own. Then the guards the landing must pass, test-first, while no landing file exists yet (Phase 2). Then the landing
itself together with every smoke/E2E assertion its copy change touches, so the gate stays green at the phase commit
(Phase 3). Docs and the seam sweep close the implementation (Phase 4, last impl phase). The browser risks of the new
landing are driven last by `/10x-e2e` against the built feature (Phase 5).

## Critical Implementation Details

- **The login label is its own element.** Keep the smoke marker `>Zaloguj<` true in the server HTML: render the CTA as
  `<Link href="/login"><span>Zaloguj</span> <span aria-hidden="true">↗</span></Link>` (shape, not code to copy); a bare
  `Zaloguj ` text node beside an element would serialize as `>Zaloguj <span` and fail all three smoke scripts. No other
  landing link name may contain „zaloguj”.
- **h1 accessible name.** Write the two-line heading as `Mniej szumu.` + a literal space + a `display:block` span
  `Więcej <gradient span>konkretów.</gradient span>`, not a `<br>`, so the name is exactly „Mniej szumu. Więcej
  konkretów.” for `getByRole("heading", { level: 1, name })`.
- **Scope before style.** `landing.css` is global CSS that stays in the document after a client navigation to `/login`:
  every selector starts with `.signal-landing` or `html:has(.signal-landing)`; the prototype's bare `body`, `h1–h4`, `a`,
  `*`, `:focus-visible`, `::selection`, `.skip-link` rules are rewritten under the scope. Unlayered rules beat Tailwind's
  layers, so no `!important` is needed; the global reduced-motion block (with `!important`) still wins.
- **Literals only in `globals.css`.** `color-mix(` and hex are colour literals: tints (`color-mix(in oklab, var(--accent)
  N%, transparent)`) are defined as `--landing-*` tokens in `globals.css`; `landing.css` and every landing `.tsx` use
  `var(--…)` only (gradients via `linear-gradient(… var(--a), var(--b))` are allowed).

## Phase 1: Signal values on the existing role names

Driver: impl
Driver why: a value mapping in one stylesheet whose effect is visual; one structural guard row is the only testable part.
Full e2e in phase gate: yes

### Overview

Signal dark and light values replace today's values of the same role names; new theme-aware names and motion tokens are
added; three Signal component classes become available; the logged-in views change colour values only.

### Changes Required:

#### 1. Before shots (first, before any edit)

**File**: `context/changes/signal-landing/screenshots/before/` (new)

**Intent**: The logged-in colour shift is reviewed as before/after; the „before” exists only before this phase edits.

**Contract**: `/` (Przegląd), `/items`, `/settings` at 1280 px, stored `light` and `dark` (6 PNGs, names
`<view>-<theme>.png`), captured on the phase's base commit through the profile § 9 Playwright fallback
(`.claude/skills/10x-autonomous-run/scripts/visual-capture.mjs`, auth via the `setup` project) on the visual port 3101,
server killed after. The base sha is recorded in handoff §3. If the capture cannot run, the phase records
`ARTIFACT GAP: before shots` in handoff §5 and the visual gate builds them from the base sha instead.

#### 2. Role values

**File**: `src/app/globals.css`

**Intent**: One palette for the whole app; the names every view uses keep their meaning.

**Contract**: In `:root, .light` and `.dark`, the values of research § 1 table „Mapping”: `--background`, `--sidebar`,
`--surface`, `--surface-raised`, `--border`, `--border-strong`, `--text`, `--text-muted`, `--text-faint` (= muted),
`--accent`, `--accent-foreground` (dark `#211831`, light `#ffffff`), `--nav-active`/`--nav-active-foreground`,
`--watch-*`, `--skim-*`, `--skip-*`, `--success`, `--warning`, `--destructive`. Unchanged: `--destructive-foreground`,
`--shadow-card`, the alias block's meanings (`--primary: var(--accent)`, `--muted: var(--surface)`, `--ring`), every
`--radius*` in `@theme inline`.

#### 3. New names and component classes

**File**: `src/app/globals.css`

**Intent**: The gradients, feature surface and heading highlight the landing (and later `signal-portal`) need.

**Contract**: Both theme blocks gain `--gradient-start`, `--gradient-end`, `--gradient-foreground`, `--feature-start`,
`--feature-end`, `--highlight-start`, `--highlight-end` (values research § 1 „New theme-aware names”); `:root` gains
`--motion-fast: 160ms` and `--motion-ease: cubic-bezier(0.2, 0, 0, 1)`; `.panel-reveal` uses them (identical value);
`@theme` gains `--container-reading: 68ch` (published, no view uses it yet); `@layer components` gains `.signal-primary`
(gradient fill, `--gradient-foreground` text), `.signal-feature` (feature gradient surface), `.signal-heading` (gradient
text over `--highlight-*`, solid `--text` fallback). Every new name is published in `@theme inline` only if a utility
needs it (none required by this change). No peach token.

#### 4. Source comment

**File**: `src/app/globals.css` (header comment)

**Intent**: The repo, not `designs/`, records where the values come from.

**Contract**: The comment names the Signal decision (owner, 2026-11-22; the owner's local-only Signal design package,
named without any `designs/` path, because the Phase 4 sweep and row 3.7 require no `designs/` path under `src/`) as the source, says the role names are kept from the 2026-11-14 theme and lists the deliberate
deviations (adapter `--accent`/`--muted`/radius not taken; `--primary-foreground` light white).

#### 5. Token structure test

**File**: `src/app/globals-tokens.test.ts` (new)

**Intent**: A missing light or dark value silently inherits the other theme; pin parity.

**Contract**: Reads `src/app/globals.css`; the blocks are found by their exact headers (`/^:root,\n\.light \{/m` and
`/^\.dark \{/m`, not the alias block `:root,\n.light,\n.dark {`, nor the `:root {` / `.signal-landing {` blocks Phases 1
and 3 add); the set of custom properties declared in the light block equals the set in the dark block; the seven new names are in both; `--motion-fast` and `--motion-ease` are declared once on
`:root`; `.panel-reveal` references `var(--motion-fast)`.

### Success Criteria:

#### Automated Verification:

- Before shots exist (6 files) or the `ARTIFACT GAP` line is recorded
- `globals-tokens.test.ts` green; `scripts/ui-literals.test.ts` green unchanged
- Deliberate break: delete `--gradient-start` from the `.dark` block → the parity row red; restore. Meta-check: the row reads the real stylesheet, so it proves the file, not a copy
- Gate: lint, typecheck, Vitest = baseline (164 files / 3168 tests) + 1 file / its rows, build, smoke 3100, full E2E = baseline 80 passed, green; ports 3100, 3101, 3102, 3103 free after

#### Manual Verification:

- [visual] Logged-in before/after at 1280 px: `/`, `/items`, `/settings`, light and dark (before = `screenshots/before/`, after = this phase), no change of layout, radius or role; light accent on `--nav-active` and on white readable
- [human] Owner accepts the logged-in colour shift (light accent `#6b4fd8`→`#7250ad`, dark a few RGB steps) as Signal arriving early; otherwise the fallback in `change.md` decision 3 (conflicting roles scoped to `.signal-landing`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Landing guards first

Driver: tdd
Driver why: three guard contracts (multi-file landing imports, CSS literal scan, CSS scoping) and the pure tab-key rule each get a failing row before Phase 3 builds what they guard.
Full e2e in phase gate: no

### Overview

The guards learn the shape the new landing will have, while the landing is still the old single file.

### Changes Required:

#### 1. Import isolation for a multi-file landing

**File**: `src/app/landing/landing-imports.test.ts`

**Intent**: Allow landing files to import each other and their stylesheet, keep the transitive ban.

**Contract**: `violations(roots, landingDir = LANDING)`; a relative specifier is allowed only when it resolves to an
existing file inside `landingDir` (`.ts`, `.tsx`, `.css`; `resolveLocal` already tries the literal path); it is still
queued so the scan continues; every other specifier must be in `ALLOWED`. New rows over fixture files in a temp dir:
sibling `./b` + `./x.css` → no violation (red today); `@/core/portal/gate` → violation; `../session` (resolves outside)
→ violation; a sibling that itself imports `@/core/…` → violation (transitive). The real-tree row stays.

#### 2. CSS in the literal scan

**File**: `scripts/ui-literals.test.ts`

**Intent**: A landing stylesheet must not become a literal loophole.

**Contract**: `scan` also reads `src/app/**/*.css` except `src/app/globals.css` and `src/app/fonts.css`, with the hex and
colour-function patterns only (the Tailwind-class and bracket patterns are TSX-specific). A pure helper (e.g.
`scanText(file, text, patterns)`) gets rows: `color: #12345a` and `color-mix(in oklab, …)` in a `.css` text → hits;
`var(--accent)` and `linear-gradient(105deg, var(--a), var(--b))` → none. Header comment updated.

#### 3. CSS scoping guard

**File**: `src/app/landing/landing-css.test.ts` (new)

**Intent**: Global CSS stays after navigation; an unscoped rule would restyle the portal.

**Contract**: An exported pure `unscopedSelectors(cssText): string[]` (comments stripped; every rule prelude outside
at-rule headers split on commas; each selector must start with `.signal-landing` or `html:has(.signal-landing)`;
selectors inside `@media`/`@supports` checked too; `@keyframes` refused as a hit). Rows: `body {}` → hit; `.signal-landing
h1, .x {}` → hit `.x`; nested `@media (…) { .signal-landing a {} }` → none. A real-files row runs it over every `*.css`
under `src/app/landing/` (none yet → passes; Phase 3 adds `landing.css`).

#### 4. Tab key rule

**File**: `src/app/landing/tabs.ts` (new), `src/app/landing/tabs.test.ts` (new)

**Intent**: The keyboard contract of the preview, testable in the node Vitest environment.

**Contract**: `nextTab(key: string, index: number, count: number): number | null` — ArrowRight `(i+1)%n`, ArrowLeft
`(i+n-1)%n`, Home `0`, End `n-1`, any other key `null`. Rows for each key, both wraps, an unknown key. `tabs.ts` imports
nothing.

### Success Criteria:

#### Automated Verification:

- New rows (sibling + CSS allowed, `@/core` and `../session` and transitive refused; CSS hex and `color-mix` hits; unscoped selector hits; each `nextTab` key) written first, seen red, green after
- Deliberate breaks, each red then restored: (a) a probe `src/app/landing/probe.css` with `color: #123456` → ui-literals real-scan row red; (b) the same probe with `body { color: var(--text) }` → scoping real-files row red; (c) a probe `src/app/landing/probe.tsx` importing `@/core/portal/gate` → import real-tree row red; delete the probes. Meta-check: (a)–(c) hit the real-tree rows, so they prove the wiring of the scans, not only the pure helpers
- Gate: lint, typecheck, Vitest = Phase 1 count + 2 files (`landing-css.test.ts`, `tabs.test.ts`) and the new rows, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] The guards are not weakened: `ALLOWED` still gates every non-relative specifier, the transitive ban still covers `src/core/**` and `src/app/**` outside the landing, no new `EXCEPTIONS` entry in `ui-literals.test.ts`

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: The Signal landing and its login contract

Driver: impl
Driver why: a static page port from the prototype whose behaviour is visual and browser-level; the guards of Phase 2 and the E2E of Phase 5 carry its tests.
Full e2e in phase gate: yes

### Overview

The landing is rebuilt as server components with one client leaf, styled by a scoped stylesheet over tokens; every smoke
and E2E assertion of the old copy changes in this phase so the gate stays green.

### Changes Required:

#### 1. Landing tokens and canvas

**File**: `src/app/globals.css`

**Intent**: The prototype's 87 hex literals become ~25 named tokens; html/body paint dark under the landing.

**Contract**: A `.signal-landing` block with the `--landing-*` names of research § 1 „Landing-only tokens” (dark values;
tints via `color-mix` on role tokens); `:root` gains `--landing-canvas` (= dark `--background`); `html:has(.signal-landing)`
sets `background-color: var(--landing-canvas)`, `color-scheme: dark`, `scroll-behavior: smooth`, and
`html:has(.signal-landing) body` the same background. Near-duplicate literals are merged; fidelity is judged at the
visual gate against `designs/signal/screenshots/landing-desktop.jpg` and `landing-mobile.jpg`.

#### 2. Stylesheet

**File**: `src/app/landing/landing.css` (new)

**Intent**: The prototype's `dist/style.css` layout, breakpoints (1550/1100/800/540) and states, scoped.

**Contract**: Every selector under `.signal-landing` / `html:has(.signal-landing)` (Phase 2 guard); values only through
`var(--…)`; hover lift 2 px over `var(--motion-fast) var(--motion-ease)`; focus ring visible on links, buttons and tabs
(2 px `var(--ring)`, offset as the prototype); `.signal-landing .skip-link` hidden until `:focus`; disabled controls
`cursor: not-allowed`; no animation; `.orbit-label`s hidden ≤ 800 px; long tags and titles wrap (no horizontal overflow
at 390 px). Imported once by `page.tsx`.

#### 3. Components

**File**: `src/app/landing/` — `page.tsx` (rewritten), `landing-mark.tsx`, `landing-header.tsx`, `hero.tsx`,
`product-preview.tsx` (`"use client"`), `preview-examples.ts`, `topics.tsx`, `workflow.tsx`, `deep-dive.tsx`,
`newsletter.tsx`, `landing-footer.tsx` (new)

**Intent**: Research § 2 „Proposed tree”: server components, one client leaf, copy from `dist/index.html`.

**Contract**:
- `page.tsx` `LandingPage`: `metadata` = title „AI Digest — Mniej szumu. Więcej konkretów.”, description from
  `dist/index.html` `<head>`, `robots: { index: false, follow: false }`; renders `<div className="dark signal-landing">`
  → skip link „Przejdź do treści” (`#main`, first focusable) → header → `<main id="main">` → footer. The old `STEPS`, card
  and DESIGN-GAP comment are removed. No `localStorage`, no `dark:` variants, no `fetch`.
- `LandingMark`: CSS gradient tile (`--landing-mark-start/end`) + inline SVG glyph `M7 5v14M11 8h8M11 12h6M11 16h4`
  (24 box) with `stroke="currentColor"`, `aria-hidden`; no `<img>`, no SVG ids, no `public/` file.
- Header: brand link `href="/"` with `aria-label="AI Digest — strona główna"` and „BETA”; `nav aria-label="Nawigacja
  główna"` (`#jak-dziala` „Jak to działa”, `#podglad` „Zajrzyj do środka”); the login CTA per Critical Implementation
  Details (exact „Zaloguj”, relative `/login`, `next/link`).
- Hero: h1 per Critical Implementation Details; CTA „Zapisz się na newsletter ↗” → `#newsletter`, „Zobacz przykład ↓” →
  `#podglad`; hero art static and `aria-hidden`.
- `ProductPreview` (client): `useState` index over the three examples of `preview-examples.ts` (copied from
  `dist/app.js` `examples`, static, labelled „INTERAKTYWNY PODGLĄD · DANE PRZYKŁADOWE” and the caption kept);
  `role="tablist"` `aria-label="Przykładowe materiały"`, buttons `role="tab"` with `aria-selected`, roving `tabIndex`,
  `aria-controls="sample-panel"`; panel `role="tabpanel"` `aria-labelledby` the selected tab; keydown through `nextTab`
  with `preventDefault` and focus moved to the new tab; click selects.
- Topics, Workflow (`#jak-dziala`, three steps; verdict pills are illustrative spans with sign + text, not
  `VerdictBadge`), DeepDive (three prompt cards).
- `Newsletter` (`#newsletter`): `<form>` with no `action`/handler; a `<fieldset disabled>` around the label „Twój adres
  e-mail”, the email input, the consent checkbox with its label, and the submit button „Zapisz mnie ↗”; a visible note
  „Wkrótce — zapisy na newsletter jeszcze nie działają. Formularz niczego nie wysyła ani nie zapisuje.” (DESIGN-GAP:
  owner decision 2026-11-22, wording ours). Beta block „EARLY ACCESS”, „Chcesz przetestować AI Digest?”, link „Napisz w
  sprawie testów ↗” with the exact `mailto:` href of Desired End State; no status element.
- Footer: brand, „Mniej kart. Więcej pomysłów.”, „PROJEKT SIGNAL / 2026”.
- `ALLOWED` in `landing-imports.test.ts` loses the entries the landing no longer uses (`@/components/ui/button`,
  `brand-mark`, `primitives` if unused).

#### 4. Assertions of the old copy

**File**: `tests/e2e/portal-landing.anon.spec.ts`, `tests/e2e/auth.setup.ts`, `tests/e2e/run-and-source-status.anon.spec.ts`,
`tests/e2e/portal-boundary.anon.spec.ts`

**Intent**: The old h1 „AI Digest” no longer exists; the login link moved from `main` to the header.

**Contract**: Every `heading level 1 „AI Digest”` assertion becomes `name: "Mniej szumu. Więcej konkretów."`; test 1 of
`portal-landing.anon.spec.ts` clicks `page.getByRole("banner").getByRole("link", { name: "Zaloguj", exact: true })`; test 4
keeps `html` class `light`, no „Wyloguj”, no `/motyw/i` button; `auth.setup.ts` keeps the page-wide
`getByRole("link", { name: "Zaloguj" })` (exactly one such link). `scripts/portal-local.sh`, `scripts/portal-local.test.ts`,
`scripts/image-smoke.sh` stay unchanged (`>Zaloguj<` still rendered).

### Success Criteria:

#### Automated Verification:

- Phase 2 guards green over the real landing: import isolation, ui-literals (now scanning `landing.css`), CSS scoping; `tabs.test.ts` green
- `curl -s` of the gate server's `/` (logged out) contains `>Zaloguj<`, `href="/login"`, the exact `mailto:` href and `disabled` on the fieldset; contains no `localStorage.setItem` (the root layout's `THEME_SCRIPT` legitimately inlines `localStorage.getItem` in `<head>`), and `grep -rn localStorage src/app/landing/` finds nothing
- Deliberate breaks, each red then restored: (a) render the CTA text as a bare `Zaloguj ` text node beside the arrow → `scripts/portal-local.sh smoke 3100` fails `GET / does not render >Zaloguj<`; (b) add an unscoped `h2 { color: var(--text) }` to `landing.css` → the scoping row red; (c) import `../session` from `hero.tsx` → the import row red. Meta-check: (a) goes through the real build and the real smoke script, so it proves the server HTML, not the JSX
- Gate: lint, typecheck, Vitest = Phase 2 count + 0 files (rows only where `ALLOWED` shrinks), build, smoke 3100, full E2E = baseline 80 passed (the four edited specs and `auth.setup.ts` green), green; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [visual] Landing at 1440 and 390 px against `designs/signal/screenshots/landing-desktop.jpg` / `landing-mobile.jpg`: hero, preview with each of the three tabs selected, workflow, deep-dive questions, newsletter disabled with the „wkrótce” note, beta contact, footer; focus visible on a nav link, a tab and the skip link; with reduced motion no transition and no smooth scroll; under stored `light` and stored `dark` the landing looks identical (dark) and no horizontal scroll
- [human] Owner accepts the landing copy: „Zaloguj” instead of the design's „Otwórz aplikację”, the beta label „Napisz w sprawie testów ↗”, the „wkrótce” note wording, the static preview examples labelled „dane przykładowe”
- [reviewer] No `designs/` path, host name or address other than `hello@ariom.cloud` in the diff; no `public/` asset added; `src/proxy.ts` and `src/core/portal/gate.ts` untouched

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Docs and the seam sweep

Driver: impl
Driver why: rule-file prose, follow-up bookkeeping and greps; nothing to drive test-first.
Full e2e in phase gate: no

### Overview

`AGENTS.md` stops naming the 2026-11-14 board as the UI value source and describes the new landing; follow-ups for
`signal-portal` are recorded; the sweep proves no stale seam is left.

### Changes Required:

#### 1. AGENTS.md

**File**: `AGENTS.md`

**Intent**: Rule files must not contradict the code (contract line 4).

**Contract**: § Phase 2 web app: the „UI values come from the owner's decision of 2026-11-14 (board …)” line names the
Signal decision (owner 2026-11-22) with `src/app/globals.css`'s header comment as the record of values, the board kept
for role names only; the „`designs/` is a historical, read-only kit” line names `designs/signal/` as the owner's current
local-only source (never committed, never referenced from code; copy and values are copied into the repo). Hard Rules
`designs/` bullet consistent with it. § Project Structure `landing/` sentence: the Signal sections, the one client leaf
`product-preview.tsx` over `tabs.ts` `nextTab`, `landing.css` scoped under `.signal-landing` and scanned by
`scripts/ui-literals.test.ts` and `landing-css.test.ts`, the disabled newsletter (no endpoint), the beta `mailto:`, the
exact „Zaloguj” link the smoke scripts read. Views rule: `.css` under `src/app` other than `globals.css`/`fonts.css` is
scanned too. The `next dev` managed block untouched.

#### 2. Follow-ups

**File**: `context/changes/signal-landing/follow-ups/review-fixes.md` (new)

**Intent**: What this change leaves to `signal-portal` and the owner, greppable by trigger.

**Contract**: One entry each with a `Trigger:` line — favicon `src/app/icon.svg` in Signal colours (`signal-portal`);
Signal radius scale 6/10/16 and dialog `--shadow` (`signal-portal`); drop the `max-w-[68ch]` `EXCEPTIONS` via
`--container-reading` (`signal-portal`); profile `context/foundation/autonomous-run.md` § 6 still names the 2026-11-14
board (`[human]`, next `/10x-autonomous-run --setup`); „Otwórz aplikację” design label (owner word → change CTA and the
three smoke scripts together); newsletter backend (`designs/signal/BACKEND-HANDOFF.md`, a later slice).

#### 3. Seam sweep

**File**: none (greps)

**Intent**: No stale seam between the old landing/theme and the new.

**Contract**: grep finds no `designs/` path under `src/`; no `theme-values.md` as value source in `globals.css`; no
„AI Digest” h1 assertion left in `tests/e2e/`; exactly one `nextTab` definition; no `localStorage`, `fetch(` or `action=`
under `src/app/landing/`; no hex or colour function in `src/app/landing/`; no stale `ALLOWED` entry (each used by some
landing file); `AGENTS.md` mentions of the board are only the role-name history.

### Success Criteria:

#### Automated Verification:

- Seam sweep greps as in the Contract, each with its expected count, recorded in handoff §3
- Deliberate break: re-add the old „UI values come from the owner's decision of 2026-11-14” sentence verbatim to a scratch copy and run the sweep grep against it → it reports the hit; discard. Meta-check: proves the grep pattern matches the sentence it guards
- Gate: lint, typecheck, Vitest = Phase 3 count, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] AGENTS.md § Phase 2 web app, Hard Rules and § Project Structure match the code of Phases 1–3; follow-ups each carry a `Trigger:`
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha, 40 hex> gate` shows the Vitest summary and the `/landing` route, as `.ci-local/5a5ae54eb604891c30171bd71fb9612b58a6fe49/gate.log`: ` Test Files  164 passed (164)` and `├ ◐ /landing`; and `scripts/ci-local.sh --log <ship sha> image` shows `PASS: portal / renders the landing` (as `.ci-local/5a5ae54…/image.log`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 5: E2E — the public landing in the browser

Driver: e2e
Driver why: fixed dark look under a stored theme, keyboard tabs, disabled form, skip link and overflow exist only in a rendered page (built by Phase 3); the anon project covers logged-out risks.
Full e2e in phase gate: yes

### Overview

One reviewed anonymous spec for the landing's logged-out risks.

### Changes Required:

#### 1. Spec

**File**: `tests/e2e/signal-landing.anon.spec.ts` (new)

**Intent**: Prove what only the browser shows; model on `tests/e2e/portal-landing.anon.spec.ts`.

**Contract** (titles prefixed `signal-landing:`):
- under a stored `light` (init script sets `ai-digest-theme`), the landing wrapper's computed background equals the dark
  canvas and `html` keeps class `light`; `localStorage` still reads `light` after load; same page under stored `dark`.
- the preview tabs: click „MCP” selects it and the panel title changes; from „Claude Code” ArrowRight → „MCP”, End →
  „Agenci”, Home → „Claude Code”, ArrowLeft wraps to „Agenci”; `aria-selected` and focus follow; exactly one tab has
  `tabIndex=0`.
- the newsletter: email input, consent and „Zapisz mnie” are disabled (`toBeDisabled()`), the „wkrótce” note is visible,
  no request leaves the page on a click attempt (a plain `click()` on a disabled control waits for it to enable and times
  out: use `click({ force: true })` with a `page.on("request")` collector, then assert the collector stayed empty).
- the beta link's `href` equals the exact `mailto:` of Desired End State; the header „Zaloguj” is the only link whose name
  contains „zaloguj”.
- the first Tab focuses „Przejdź do treści”; Enter moves to `#main`.
- no horizontal overflow (`scrollWidth <= clientWidth` on `html`) at 390 and 1440 px.
- with `reducedMotion: "reduce"`, `html` computed `scroll-behavior` is `auto`; without it `smooth`.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/signal-landing.anon.spec.ts` green
- Deliberate breaks, each red then restored: (a) drop `dark` from the wrapper class → the stored-light row red; (b) remove the keydown handler from `ProductPreview` → the keyboard row red; (c) remove `disabled` from the fieldset → the newsletter row red; (d) give `.signal-landing .hero` a fixed `width: 1500px` → the 390 px overflow row red. Meta-check: all four are product code read through the page, so the spec proves the rendered landing, not a fixture
- Full suite `pnpm exec playwright test` = baseline 80 + the new tests, green; ports 3102 and 3103 free after
- Gate: lint, typecheck, Vitest = Phase 4 count, build, smoke 3100 green

#### Manual Verification:

- [reviewer] Spec follows `.claude/skills/10x-e2e/references/e2e-quality-rules.md`: role/text locators, no fixed sleeps, no engine data needed

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Token parity (`globals-tokens.test.ts`); import isolation over a multi-file landing; CSS literal scan; CSS scoping;
  `nextTab` keys.

### Integration Tests:

- Smoke `scripts/portal-local.sh smoke 3100` over the real build (`>Zaloguj<`); CI `image` job's `image-smoke.sh`.

### E2E:

- Existing landing/auth specs updated in Phase 3; new `signal-landing.anon.spec.ts` in Phase 5.

### Manual Testing Steps:

1. Visual gate: Phase 1 logged-in before/after, Phase 3 landing matrix.
2. Owner: Phase 1 colour shift, Phase 3 copy.

## Performance Considerations

One client leaf (tabs); no images, no new font files; CSS ~ the prototype's size, shipped only with the landing route
(and kept in the document after navigation, scoped).

## Migration Notes

None: no database, store or route. Rollback to `89b3b8e` serves the old landing and the old token values.

## References

- Research: `context/changes/signal-landing/research.md`; identity and claim table: `context/changes/signal-landing/change.md`
- Package (local-only, read-only): `designs/signal/README.md`, `DESIGN.md`, `DIRECTION.md`, `APP-HANDOFF.md`,
  `dist/index.html`, `dist/style.css`, `dist/app.js`, `dist/app/tokens.css`, `tokens/CONTRAST.md`, `screenshots/landing-*.jpg`
- Run contract: `context/runs/2026-11-22-signal/agent-contract.md`
- Format example: `context/archive/2026-11-18-digest-recipients-test-mail/plan.md`
- Precedent: `context/archive/2026-11-17-portal-landing-page/` (landing, `LANDING_HEADER`, import scan)

## Open Risks & Assumptions

- Consolidating 87 literals into ~25 tokens may lose fidelity; the visual gate compares against the package screenshots.
- The light accent shift touches every logged-in view now; the owner row decides, the fallback is in `change.md`.
- `image-smoke.sh` runs only in the `ci-local` `image` job; keeping „Zaloguj” keeps it valid without a local run.
- Before shots depend on the Playwright fallback working on the visual port; if not, the visual gate rebuilds the base.

## Known risks

From the plan review (`reviews/plan-review.md`):

- Phase 3 is the largest phase (an 18 KB minified stylesheet port into ~25 tokens, ~11 components, five spec edits); if
  the agent nears its context limit it writes the handoff and returns `NEEDS_CONTINUATION` rather than cutting the port.
- The hex pattern of `scripts/ui-literals.test.ts` would read an id selector or `href="#…"` made only of 3/4/6/8 hex
  letters (`#add`, `#face`) as a colour; the planned ids (`#main`, `#podglad`, `#jak-dziala`, `#newsletter`,
  `#sample-panel`, `#preview-heading`) are safe — keep new ids off pure-hex words instead of adding an exception.

## Autonomous decisions

- **Login CTA keeps an exact „Zaloguj”** (orchestrator: the lower-risk option). Rejected: the design's „Otwórz
  aplikację ↗” with the smoke marker moved to `href="/login"` — it would change three smoke scripts, one of which
  (`image-smoke.sh`) runs only in the CI `image` job and is not exercised by any phase gate. Would change: the owner asks
  for „Otwórz aplikację” → CTA and the three scripts in one phase (follow-up recorded).
- **Beta label „Napisz w sprawie testów ↗”** (orchestrator; newer screenshots). Would change: an owner word.
- **Newsletter disabled with a „wkrótce” note** (owner), wording ours with a DESIGN-GAP comment. Would change: owner copy.
- **Signal values on the existing role names, adapter not verbatim, radius untouched** (research § 1). Would change: a
  logged-in regression at the visual gate → scope the conflicting roles to `.signal-landing`.
- **Plain `landing.css` scoped under `.signal-landing`, scanned by ui-literals, plus a scoping test** (research § 3; the
  scoping test is this plan's addition, because Next keeps global CSS after navigation). Rejected: utilities (need
  bracketed values), CSS Modules (unproven loader rule). Would change: a build proving modules under the `*.css` rule.
- **Token parity test in Phase 1** (plan's addition) to give an impl phase a real deliberate break. Would change: plan
  review judging it redundant.
- **Before shots taken by the Phase 1 agent before its first edit** — the only moment they exist without rebuilding the
  base. Would change: the visual gate preferring to build the base sha itself.
- **Five phases impl, tdd, impl, impl, e2e**: docs + seam sweep (Phase 4) is the last impl phase and E2E follows it
  (orchestrator ordering). Rejected: E2E folded into Phase 3. Would change: plan review asking a merge.
- **Landing widths 1440/390** (package) for the landing rows, profile 1280 for the logged-in rows. Would change: nothing.
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run
  (contract rule 1); answers from research, `change.md`, the handoff and the step prompt.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Signal values on the existing role names

#### Automated

- [x] 1.1 Before shots exist (6 files) or the ARTIFACT GAP line is recorded — 79e6d9e
- [x] 1.2 globals-tokens.test.ts green; ui-literals.test.ts green unchanged — 79e6d9e
- [x] 1.3 Deliberate break: --gradient-start deleted from .dark → parity row red; restored — 79e6d9e
- [x] 1.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline 80 green; ports free — 79e6d9e

#### Manual

- [x] 1.5 [visual] Logged-in before/after at 1280 px: /, /items, /settings, light and dark; no change of layout, radius or role — visual gate (reviews/visual-review.md)
- [x] 1.6 [human] Owner accepts the logged-in colour shift (light accent #6b4fd8→#7250ad, dark a few RGB steps) — decyzja właściciela 2026-11-23: zmiana kolorów (#7250ad, lawendowy pasek) przyjęta

### Phase 2: Landing guards first

#### Automated

- [x] 2.1 New guard and nextTab rows written first, seen red, green after — 49ac9bb
- [x] 2.2 Deliberate breaks: probe.css hex, probe.css unscoped body, probe.tsx importing @/core — each red then restored — 49ac9bb
- [x] 2.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — 49ac9bb

#### Manual

- [x] 2.4 [reviewer] Guards not weakened: ALLOWED still gates non-relative specifiers, transitive ban intact, no new EXCEPTIONS entry

### Phase 3: The Signal landing and its login contract

#### Automated

- [x] 3.1 Phase 2 guards green over the real landing; tabs.test.ts green — 0413cc7
- [x] 3.2 Logged-out / HTML contains >Zaloguj<, href="/login", the exact mailto href, disabled fieldset; no localStorage.setItem, no localStorage under src/app/landing — 0413cc7
- [x] 3.3 Deliberate breaks: bare Zaloguj text node (smoke fails), unscoped h2 rule, ../session import — each red then restored — 0413cc7
- [x] 3.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline 80 green; ports free — 0413cc7

#### Manual

- [x] 3.5 [visual] Landing at 1440 and 390 px: hero, each preview tab, workflow, questions, newsletter disabled, contact, footer, focus visible, reduced motion, stored light and dark (landing stays dark), no horizontal scroll — visual gate (reviews/visual-review.md)
- [x] 3.6 [human] Owner accepts the landing copy: Zaloguj label, beta label, wkrótce note, static examples — decyzja właściciela 2026-11-23: teksty strony startowej przyjęte
- [x] 3.7 [reviewer] No designs/ path, host or other address in the diff; no public/ asset; proxy.ts and gate.ts untouched

### Phase 4: Docs and the seam sweep

#### Automated

- [x] 4.1 Seam sweep greps with expected counts recorded — acc283b
- [x] 4.2 Deliberate break: old board sentence in a scratch copy → sweep grep reports it; discarded — acc283b
- [x] 4.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — acc283b

#### Manual

- [x] 4.4 [reviewer] AGENTS.md § Phase 2 web app, Hard Rules and § Project Structure match Phases 1–3; follow-ups carry Trigger lines
- [ ] 4.5 [reviewer] (CI at ship) ci-local gate log shows the Vitest summary and the /landing route; image log shows PASS: portal / renders the landing

### Phase 5: E2E — the public landing in the browser

#### Automated

- [x] 5.1 signal-landing.anon.spec.ts green — 65f1fdd
- [x] 5.2 Deliberate breaks: wrapper without dark, no keydown handler, fieldset not disabled, fixed 1500px hero — each red then restored — 65f1fdd
- [x] 5.3 Full suite baseline 80 + new tests green; ports 3102 and 3103 free — 65f1fdd
- [x] 5.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green — 65f1fdd

#### Manual

- [x] 5.5 [reviewer] Spec follows e2e-quality-rules: role/text locators, no fixed sleeps, no engine data
