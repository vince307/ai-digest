<!-- PLAN-REVIEW-REPORT -->
# Plan Review: signal-landing Implementation Plan

- **Plan**: context/changes/signal-landing/plan.md
- **Mode**: Deep (claims checked directly against the code; no sub-agent — the risky claims were a handful of targeted reads)
- **Date**: 2026-11-22
- **Verdict**: SOUND (after the fixes below; was REVISE)
- **Findings**: 2 critical, 2 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F1, F3 — fixed) |
| Plan Completeness | WARNING (F2, F4 — fixed) |

## Grounding

Grounding: 7/7 paths ✓ (`src/app/globals.css`, `src/app/landing/page.tsx`, `src/app/landing/landing-imports.test.ts`,
`scripts/ui-literals.test.ts`, `src/proxy.ts`, `tests/e2e/auth.setup.ts`, `tests/e2e/portal-landing.anon.spec.ts`),
symbols ✓ (`violations`, `resolveLocal`, `ALLOWED`, `scan`, `PATTERNS`, `EXCEPTIONS`, `THEME_SCRIPT`, `config.matcher`,
`.panel-reveal`, the global `prefers-reduced-motion` block with `scroll-behavior: auto !important`), brief↔plan ✓.

Checked against the code (not the plan's word):
- `globals.css`: light block header `:root,\n.light {`, `.dark {`, alias block `:root,\n.light,\n.dark {`; the 24 role
  names in the light block are exactly the research § 1 mapping rows; no test or spec reads a computed colour
  (`seed.spec.ts` only checks `body` background is not transparent and `main` max-width) → the Phase 1 value shift
  breaks no assertion.
- Landing assertions: h1 „AI Digest” in `auth.setup.ts`, `portal-landing.anon.spec.ts` (tests 1 and 4),
  `run-and-source-status.anon.spec.ts`, `portal-boundary.anon.spec.ts` (replay) — all four listed in Phase 3;
  `>Zaloguj<` in `scripts/portal-local.sh`, `scripts/portal-local.test.ts`, `scripts/image-smoke.sh` — kept valid by the
  exact „Zaloguj” span; `seed.spec.ts` „AI Digest” assertions are logged-in (title, nav link) → untouched. No landing
  heading of the package contains „przegląd” (the replay test's `heading „Przegląd”` count 0 stays true); no seed value
  appears in the static preview examples.
- Proxy: matcher excludes only `_next/static`, `_next/image`, `icon.svg`, `fonts/` → inline mark, no `public/` file ✓.
- `landing-imports.test.ts`: every landing file is a root and any specifier outside `ALLOWED` is a violation, so
  `./x`/`./landing.css` fail today; `resolveLocal` tries the literal path → `.css` resolves ✓ (Phase 2 contract matches).
- `ui-literals.test.ts` scans only `.tsx`; `color-mix(` is already in `PATTERNS` ✓.
- `next.config.ts` `turbopack.rules["*.css"]` runs `@tailwindcss/turbopack` on every `.css` — plain scoped CSS passes;
  CSS Modules rightly excluded.

Owner decisions (contract line 4): newsletter visible + `<fieldset disabled>` + „wkrótce” note, no fetch/storage/endpoint ✓;
`mailto:hello@ariom.cloud` with the subject percent-encoded correctly ✓; no engine data (static examples labelled
„dane przykładowe”, import isolation kept) ✓; `designs/` never referenced from code — violated by Phase 1 § 4 (F2, fixed),
never committed ✓ (`.git/info/exclude` `/designs/`).

Phases and drivers: P1 impl / e2e yes (global tokens = rendered UI) ✓; P2 tdd / e2e no (`nextTab` and the new guard rows
do not exist; no UI) ✓; P3 impl / e2e yes (UI + spec edits) ✓; P4 impl / e2e no (docs + seam sweep, last impl phase) ✓;
P5 e2e / e2e yes, after the seam sweep, on a feature P3 builds ✓. Five coarse phases, each independently green.
Progress ↔ phase mapping one-to-one (27 rows), no checkboxes inside phase bodies ✓.

## Findings

### F1 — Row 3.2 „no localStorage” cannot pass

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 — Automated Verification, row 3.2
- **Detail**: The root layout renders `<ThemeScript />` in `<head>` for every route, and `THEME_SCRIPT`
  (`src/components/reading-desk/theme.ts`) inlines `localStorage.getItem(...)`; the landing sits under that layout, so
  `curl /` always contains `localStorage` and the row would fail on a correct landing.
- **Fix**: Assert no `localStorage.setItem` in the served HTML and no `localStorage` under `src/app/landing/` (plan body and Progress row 3.2 updated).
- **Decision**: FIXED

### F2 — Phase 1 source comment would put a `designs/` path into `src/`

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 § 4 „Source comment” vs Phase 4 seam sweep and row 3.7
- **Detail**: § 4 told the comment in `src/app/globals.css` to name „package `designs/signal/`”; the Phase 4 sweep
  requires „no `designs/` path under `src/`” and row 3.7 „no `designs/` path in the diff”, and the owner constraint says
  never reference `designs/` paths from code. The plan contradicted itself.
- **Fix**: The comment names the owner's local-only Signal design package without any `designs/` path (Phase 1 § 4 updated).
- **Decision**: FIXED

### F3 — Disabled-control click in the Phase 5 newsletter row would time out

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 — Spec contract, newsletter bullet
- **Detail**: „no request leaves the page on a click attempt”: Playwright's `click()` waits for a disabled element to
  become enabled and times out, so the obvious implementation is red for the wrong reason.
- **Fix**: `toBeDisabled()` assertions plus `click({ force: true })` with a `page.on("request")` collector that must stay empty (contract updated).
- **Decision**: FIXED

### F4 — Token parity test's block selection was ambiguous

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 § 5 `globals-tokens.test.ts`; Phase 2 gate count
- **Detail**: „the `:root,\n.light` block” also prefixes the alias block `:root,\n.light,\n.dark {`, and Phases 1/3 add a
  `:root {` and a `.signal-landing {` block; a loose parser compares the wrong sets. Separately, Phase 2's „baseline + 2
  files” ignored the file Phase 1 adds.
- **Fix**: Exact header patterns `/^:root,\n\.light \{/m` and `/^\.dark \{/m` named in the contract; Phase 2 count reads „Phase 1 count + 2 files”.
- **Decision**: FIXED

### F5 — Hex pattern vs pure-hex id selectors

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 2 § 2 / Phase 3 § 2
- **Detail**: Once `.css` is scanned, an id like `#add` or `#face` (selector or `href`) reads as a colour. The planned ids
  are all safe.
- **Fix**: Recorded under `## Known risks`: keep ids off pure-hex words rather than adding an exception.
- **Decision**: ACCEPTED (Known risks)

### F6 — Phase 3 is the heaviest phase

- **Severity**: 💬 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Lean Execution
- **Location**: Phase 3
- **Detail**: An 18 KB minified stylesheet port with ~87 literals → ~25 tokens, ~11 components and five spec edits in one
  phase. Splitting would leave a gate-red intermediate (copy change without spec edits) or a half-styled landing; the
  phase stays whole.
- **Fix**: Recorded under `## Known risks`: return `NEEDS_CONTINUATION` with a handoff rather than cut the port.
- **Decision**: ACCEPTED (Known risks)

VERDICT: PROCEED — approach is sound and grounded in the code; two self-contradictions (localStorage row, designs/ path in a comment) and two test-mechanics gaps fixed in plan.md, two observations recorded under Known risks.
