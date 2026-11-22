<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: signal-landing Implementation Plan

- **Plan**: context/changes/signal-landing/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-22
- **Verdict**: APPROVED (after triage: the one CRITICAL, F1, is fixed in this step; at review time it would have been REJECTED)
- **Findings**: 1 critical, 1 warning, 6 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (after triage; FAIL before the F1 fix) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (observed in this review, branch at d50b63a plus the F1 fix)

| Gate | Result |
|---|---|
| `pnpm lint && pnpm format:check` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` | 167 files / 3185 tests passed = baseline 164 / 3168 + 3 files (`globals-tokens.test.ts`, `landing-css.test.ts`, `tabs.test.ts`) / +17 tests; matches the expected 167 / 3185 |
| `pnpm build` | exit 0 |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` (`>Zaloguj<` still read from `GET /`) |
| `pnpm exec playwright test` (full) | 90 passed = baseline 80 + 10 (`signal-landing.anon.spec.ts`); no flake this run (`team-summary-share.spec.ts:114` passed first time) |
| Ports 3100, 3101, 3102, 3103 | free after |

Deliberate breaks re-executed:
- tdd phase (Phase 2, break c): `src/app/landing/probe.tsx` importing `@/core/portal/gate` → `landing-imports.test.ts` real-tree row red (`app/landing/probe.tsx: @/core/portal/gate`); probe deleted → 4/4 green.
- e2e phase (Phase 5, break c): `<fieldset disabled>` → `<fieldset>` in `newsletter.tsx` `Newsletter` → `signal-landing: the newsletter form is disabled…` red on `toBeDisabled` (email input); restored with `git checkout`, rebuilt (`pnpm build` exit 0) so `.next` holds the clean tree.

Safety checks:
- Landing isolation: `ALLOWED` is `next/link`, `next`, `react` only; a relative specifier is allowed only when it resolves inside the landing dir and is still followed; the transitive `src/core`/`src/app` ban holds (break above). No `localStorage`, `fetch(`, `action=` or `dangerouslySetInnerHTML` under `src/app/landing/`.
- Proxy behaviour: `src/proxy.ts`, `src/core/**`, `public/`, `next.config.ts` untouched (empty diff). Logged-out `/` → landing, direct `/landing` → 307, `HEAD /`/`POST /` (portal-landing.anon.spec.ts tests 2–3) and logged-in `/` → Przegląd (auth.setup + every dashboard spec) all green in the full run. Fonts: matcher still passes `fonts/`.
- Newsletter: `<fieldset disabled>` around input, consent and submit; „Wkrótce —” note; no action/handler. Mailto exactly `mailto:hello@ariom.cloud?subject=Chc%C4%99%20przetestowa%C4%87%20AI%20Digest` (`newsletter.tsx` `BETA_HREF`).
- Addresses/hosts in the diff: `hello@ariom.cloud` (allowed), `ty@example.com` (RFC 2606 reserved placeholder, O5), the claude.ai board URL (already in AGENTS.md on main, moved), and the production host name in `change.md` (F1, fixed). No IP. `designs/` appears only in AGENTS.md prose, never in code.
- Hook bypass: `.claude/settings.json` unchanged since 10 Oct, three hook entries present, hook scripts unchanged since 6–7 Nov; no lint/test config in the diff; no `--no-verify` trace. None found.
- Rollback: no migration, no store, no route, no Server Action; the previous image (89b3b8e) needs no data change.

Logged-in visible change (tokens before → after, no layout/radius/role change; radius scale untouched):
- Light: accent / ring / primary / nav-active text `#6b4fd8` → `#7250ad` (bright violet → muted plum-violet: buttons, links, focus rings, active nav), sidebar white → faint lavender `#faf8fc`, text `#1c1b2b` → `#251e30` and muted `#5f5e75` → `#695f76` (slightly warmer), destructive `#c23b3b` → `#a83040` (darker red), success `#1b7a48` → `#256a48`, verdict badges a step more muted.
- Dark: near-identical — surface `#161824` → `#14151f`, text/accent a step lighter (`#ecebf5` → `#f0eef8`, `#b9a6ff` → `#c0a9ff`), accent foreground `#14111f` → `#211831`, skip badge `#1e2030` → `#262736`, border-strong `#686d8a` → `#655b77` (more purple, lower contrast: F2).
- Before shots: `context/changes/signal-landing/screenshots/before/` (6 PNG); after shots are the visual gate's (rows 1.5, 3.5).

## Findings

### F1 — Production host name written into the repo

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: context/changes/signal-landing/change.md (claim table, row „Login link”)
- **Detail**: The row quoted the package's absolute login URL with the portal's production host name. AGENTS.md (deploy § 17 rule) and the run contract say no address or host name is ever written in the repo; `git grep` on main (89b3b8e) finds the domain nowhere. The row's own text says „the repo never writes a host name”.
- **Fix**: Replace the URL with „the package's absolute production URL (host deliberately not written here)”.
- **Decision**: FIXED (this step, commit `fix(signal-landing): poprawki z przeglądu implementacji`). Residual: the string stays in the branch history (commit 60a33ea); the contract forbids rewriting, and the ship merges with `--merge`, so it reaches main's history. Recorded as a follow-up for the owner (`follow-ups/review-fixes.md` „Host name in the branch history”). Update (orchestrator, 2026-11-22): the branch was never pushed, so the orchestrator scrubbed the string from every branch commit before the first push (`git filter-branch` over 89b3b8e..HEAD, a local rewrite, no force-push); the commit shas in this change's docs were repointed to the rewritten commits. No residual in history.

### F2 — Dark `--border-strong` below 3:1 on surfaces

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/app/globals.css (`.dark` block, `--border-strong`)
- **Detail**: The Signal value `#655b77` (taken verbatim from the package) has 2.87:1 against the dark `--surface` `#14151f` (3.06:1 on the canvas); the old `#686d8a` had 3.48:1 on `#161824`. `--border-strong` feeds `--input` and control borders in the logged-in portal, so dark input borders fall below WCAG 1.4.11 (3:1 for UI components).
- **Fix**: Follow-up for the visual gate / `signal-portal` (lighten toward ~`#6f6585` with the owner's word, or accept).
  - Strength: keeps the owner-accepted package value until the owner sees it in the visual gate.
  - Tradeoff: dark input borders are a touch fainter until then.
  - Confidence: HIGH — contrast computed; the value is the package's own.
  - Blind spot: whether any view relies on `--border-strong` as the only boundary of a control (inputs also have a focus ring).
- **Decision**: FOLLOW-UP (`follow-ups/review-fixes.md` „Dark border-strong contrast”); not fixed — changing an owner-accepted design value is the owner's call.

### O1 — Non-tab element inside `role="tablist"`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/landing/product-preview.tsx (`ProductPreview`, the `.preview-tabs` tablist's „3 wybrane materiały” span)
- **Detail**: ARIA allows only `tab` children in a `tablist`; the counter span sits inside it (as in the prototype). The panel also has no `tabIndex={0}` (APG recommends it when the panel has no focusable content).
- **Fix**: Move the span out of the tablist (needs a CSS layout check) and give the panel `tabIndex={0}`; recorded as a follow-up for the visual gate.
- **Decision**: FOLLOW-UP

### O2 — CSS scoping guard gaps

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/landing/landing-css.test.ts (`unscopedSelectors`)
- **Detail**: It accepts `.signal-landing ~ x` / `.signal-landing + x` (they style siblings outside the wrapper) and does not flag `@font-face`/`@property`. `landing.css` uses none of them today (checked).
- **Fix**: Refuse a sibling combinator right after the scope and the two global at-rules, with rows.
- **Decision**: FOLLOW-UP

### O3 — Newsletter „sends nothing” row waits on `networkidle`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: tests/e2e/signal-landing.anon.spec.ts (`signal-landing: the newsletter form is disabled…`)
- **Detail**: Playwright discourages `networkidle`; a viewport prefetch of a `next/link` scrolled into view by the forced click could land in the collector. Green 3× in Phase 5 and here.
- **Fix**: Count only non-GET or document requests in the collector.
- **Decision**: RECORDED (fix if it ever flakes)

### O4 — Smooth scroll and Next 16 navigation

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/globals.css (`html:has(.signal-landing)` rule)
- **Detail**: Next 16 no longer resets `scroll-behavior` on navigation without `data-scroll-behavior="smooth"` on `<html>`; leaving the landing for `/login` may animate the scroll-to-top once. Rule stops matching after unmount; reduced motion sets `auto`.
- **Fix**: Check at the visual gate; add the attribute only if visible.
- **Decision**: RECORDED

### O5 — Second address string `ty@example.com`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/landing/newsletter.tsx (`Newsletter`, email input placeholder)
- **Detail**: An RFC 2606 reserved example domain, copied from the package; not a real address, so not an exception to the owner rule. Disabled field.
- **Fix**: none needed.
- **Decision**: ACCEPTED

### O6 — Small notes

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/app/globals.css (`:root` `--landing-canvas`), scripts/ui-literals.test.ts (`CSS_PATTERNS = PATTERNS.slice(0, 2)`), src/app/landing/landing.css (footer `.mono` 7–8 px)
- **Detail**: `--landing-canvas` is declared on every page (harmless, needed because `html` lies outside the wrapper); `CSS_PATTERNS` depends on the order of `PATTERNS`; very small mono text in the footer (visual gate). Guards are otherwise stronger than on main (every landing file now checked, the old `startsWith(LANDING)` prefix bug gone).
- **Fix**: none now; visual gate judges the type size.
- **Decision**: RECORDED

## [reviewer] rows

- 2.4 PASS (ticked): `ALLOWED` = `next/link`, `next`, `react`; non-relative specifiers gated; transitive ban intact (break re-run); no `EXCEPTIONS` line added in `scripts/ui-literals.test.ts`.
- 3.7 PASS after F1 (ticked): no `designs/` path in code, no host/other address in the tree (history scrubbed before push), no `public/` asset, `src/proxy.ts` and `src/core/portal/gate.ts` untouched.
- 4.4 PASS (ticked): AGENTS.md Hard Rules, § Phase 2 web app and § Project Structure `landing/` sentence match the code; every follow-up carries `Trigger:`.
- 4.5 OPEN (CI at ship): names `scripts/ci-local.sh --log <sha> gate` (seen in `.ci-local/5a5ae54…/gate.log`: ` Test Files  164 passed (164)`, `├ ◐ /landing`) and `… image` (seen: `PASS: portal / renders the landing`). At ship expect `Test Files  167 passed (167)`.
- 5.5 PASS (ticked): role/text locators (one attribute locator for `tabindex`, no role equivalent), no fixed sleeps, no engine data.

MERGE: CLEAR — all suites green (unit 167/3185 = baseline +3/+17, E2E 90 = 80+10), the one CRITICAL (host name in change.md) fixed in the tree, F2 is an owner-design contrast follow-up, no migration; visual/human rows and row 4.5 remain for the visual gate and ship.
