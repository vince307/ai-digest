# Signal tokens and the public landing — Plan Brief

> Full plan: `context/changes/signal-landing/plan.md`
> Research: `context/changes/signal-landing/research.md`

## What & Why

The owner accepted the Signal design package (2026-11-22). This change brings its palette into `src/app/globals.css`
and rebuilds the public landing that a logged-out visitor sees at `/`. It is the first of two changes; the logged-in
restyle is `signal-portal`.

## Starting Point

`globals.css` holds the 2026-11-14 Reading Desk role values in two theme blocks; the landing is one card with h1
„AI Digest” and a „Zaloguj” link, which three smoke scripts and five E2E files assert. Guards keep the landing's imports
isolated and views free of literal colours, but only for a single-file landing and `.tsx` files.

## Desired End State

A logged-out `/` shows the Signal landing (hero, three-tab preview, workflow, questions, disabled newsletter with
„wkrótce”, beta `mailto:` contact, footer) in a fixed dark look at 390 and 1440 px, keyboard-accessible, with one exact
„Zaloguj” link to `/login`. The logged-in portal keeps its layout with Signal colour values. `AGENTS.md` names the Signal
decision as the UI value source.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Token merge | Signal values on existing role names; adapter not verbatim; radius untouched | The adapter repaints `accent` and reshapes `rounded-*` | Research |
| Logged-in colour shift | Accepted now, reviewed before/after at the visual gate + owner row | One palette, no copy for `signal-portal` to undo | Research / orchestrator |
| Login CTA | Exact „Zaloguj” (not „Otwórz aplikację”) | Keeps all three smoke scripts valid; `image-smoke.sh` runs only in CI | Orchestrator (lower risk) |
| Beta label | „Napisz w sprawie testów ↗”, `mailto:hello@ariom.cloud` | Newer screenshots; address owner-approved | Orchestrator / owner |
| Newsletter | Disabled fieldset + „wkrótce” note, no JS, no endpoint | Owner decision; backend is a later slice | Owner |
| Landing CSS | Plain `landing.css` scoped under `.signal-landing`, values via tokens | Next keeps global CSS after navigation; literals only in `globals.css` | Research + plan |
| Fixed dark | Wrapper `dark signal-landing` + `html:has(.signal-landing)` canvas | Re-scopes variables without touching the stored theme | Research |
| Mark | Inline SVG + CSS gradient, no `public/` file | A public asset would be gated by the proxy | Research |
| Guards | Multi-file import scan, CSS in ui-literals, a new CSS scoping test, pure `nextTab` | Make the new shape safe before it exists | Plan |

## Scope

**In scope:** token values and new names in `globals.css`; landing components, `landing.css`, inline mark, metadata;
guard tests; updates of the four E2E specs and `auth.setup.ts`; a new anon E2E spec; `AGENTS.md`; follow-ups.

**Out of scope:** logged-in restyle, radius scale, favicon, newsletter backend, indexing, proxy/gate edits,
`context/foundation/` and roadmap edits, committing `designs/`.

## Architecture / Approach

`globals.css` stays the one home of literal colours (role values, new Signal names, `--landing-*` tokens, `color-mix`
tints). The landing is server components under `src/app/landing/` with one client leaf (`ProductPreview` over the pure
`nextTab`) and a scoped stylesheet using only `var(--…)`. Public surface (proxy matcher, landing module graph) is
unchanged.

## Phases at a Glance

| Phase | Driver | What it delivers | Key risk |
| --- | --- | --- | --- |
| 1. Signal values on role names | impl, e2e yes | Signal palette app-wide, new names, parity test, before shots | Logged-in colour shift rejected |
| 2. Landing guards first | tdd, e2e no | Import scan, CSS literal scan, CSS scoping test, `nextTab` | Weakening a guard while widening it |
| 3. Signal landing + login contract | impl, e2e yes | New landing; E2E/auth assertions updated | Fidelity of 87→~25 token consolidation; exact `>Zaloguj<` |
| 4. Docs and seam sweep | impl, e2e no | AGENTS.md rules, follow-ups, greps | Stale board sentence left |
| 5. E2E of the landing | e2e, e2e yes | Anon spec: fixed dark, tabs, disabled form, mailto, skip link, overflow, reduced motion | Flaky computed-style reads |

**Prerequisites:** branch `feat/signal-landing`; local-only `designs/signal/` present; ports 3100–3103 free.
**Estimated effort:** ~5 agent sessions, one per phase, plus the visual gate.

## Open Risks & Assumptions

- Token consolidation fidelity is judged by eye against the package screenshots.
- Before shots must be captured before Phase 1 edits (else the visual gate rebuilds the base sha).
- Profile § 6 still names the 2026-11-14 board (skill-owned; `[human]` follow-up).

## Success Criteria (Summary)

- Logged out, `/` is the Signal landing, dark under either stored theme, usable by keyboard, no horizontal scroll.
- Logged in, every view looks the same in layout with Signal colours, owner-accepted.
- Unit and E2E suites = baseline (164 files / 3168 tests; 80 E2E) + delta, smoke green, guards prove isolation and no literals.
