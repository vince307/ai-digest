<!-- PLAN-REVIEW-REPORT -->
# Plan Review: signal-portal Implementation Plan

- **Plan**: context/changes/signal-portal/plan.md
- **Mode**: Deep (claims checked inline against the code, no sub-agent — see Autonomous decisions)
- **Date**: 2026-11-22
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 1 critical, 4 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, F3, F5 — fixed in plan) |
| Plan Completeness | WARNING (F1, F4 — fixed in plan) |

## Grounding

Grounding: 9/9 paths ✓ (`app-shell.tsx`, `theme-toggle.tsx`, `nav.ts`, `item-row.tsx`, `pager.tsx`, `filters.tsx`,
`queue-sentences.tsx`, `run-summary.tsx`, `landing-header.tsx`), 12/12 symbols ✓ (`EXCEPTIONS` 4+1+2 entries as
described, `formatWeekLabel`, `ItemQuery`, `--container-reading`/`--container-chat`/`--text-body`/`--motion-fast`,
`signal-primary`/`signal-feature`, `--nav-active`, `--spacing-sidebar: 232px`, `--border-strong #655b77`, `rounded-sm` 0
uses, dashboard icons imported by `page.tsx`, `run-summary.tsx`, `source-row.tsx`), brief↔plan ✓, Progress↔Phase ✓
(6 phases, 32 rows, one-to-one; no checkboxes in phase bodies).

Spec surface checked (tests/e2e): `auth.setup.ts` (landing `link „Zaloguj”`, `button „Wyloguj”`) — O4 keeps the role
and name; `seed.spec.ts` (nav „Główna nawigacja” links, `main` max-width 1200px, `page.getByLabel("Werdykt")`,
`status /materiał/`) — kept by `max-w-page`, chips outside the form; `items.spec.ts` (first `<a>` per `article`, `h2`
set = week groups, single `status` in `main`, `filters.getByLabel(...)`, page-wide „Wyczyść filtry”) — covered by the
Critical Implementation Details; `run-and-source-status.spec.ts` (`status „Ostatnie przebiegi”` with `listitem`s,
`region „Źródła”` substring match, queue sentence via `toContainText`) — `StatTile` stays a `div`, rows stay `li`;
`theme.spec.ts` (≤10 Tabs to the switch, both theme names); `portal-sources.spec.ts:47` (`link „Źródła”.first()`, nav
first in DOM); `item-page`, `item-chat`, `usage`, `team-summary-share` (regions „Rozmowa”, „Podsumuj i wyślij”,
„Zużycie Claude”, „Historia wątku”, `data-chat-*`) — kept by P5's contract. No Server Action, query parameter, route,
proxy or read model changes: `itemsHref` reproduces `Pager`'s param order exactly (q, source, verdict, week, tag, page
>1). Orchestrator split (change.md decision 10) respected: `/sources`, `/settings`, prompts change only by inheritance
of shared primitives; follow-ups name `signal-portal-settings`.

Gate lines: every phase has `Driver:` and `Full e2e in phase gate:`; P1/P3/P4/P5 impl + yes, P2 tdd (was `no`, F1),
P6 e2e + yes, after the P5 seam sweep ✓. New components per phase: 0/0/2/3/0 (≤3) ✓.

## Findings

### F1 — P2 skipped full E2E while editing a rendered component

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 — `Full e2e in phase gate:`
- **Detail**: P2 said `Full e2e in phase gate: no`, but it moves `src/app/items/pager.tsx` (rendered UI on `/items`)
  onto `itemsHref`. The contract runs E2E for phases that touch rendered UI.
- **Fix**: `Full e2e in phase gate: yes` with the reason in `Driver why`; criterion 2.3 and Progress row 2.3 now run
  the full E2E.
- **Decision**: FIXED (in plan)

### F2 — P3 deliberate break would stay green

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 — Automated Verification, row 3.2
- **Detail**: `run-and-source-status.spec.ts` asserts the queue sentence with `toContainText` on `main` (a substring).
  Counters prepended inside the same `<p>` keep the substring intact, so the break proves nothing.
- **Fix**: break = the counters row inserted between the first and second term of the sentence; meta-check explains
  why.
- **Decision**: FIXED (in plan)

### F3 — P4 deliberate break would stay green

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 — Automated Verification, row 4.2
- **Detail**: `items.spec.ts` compares `h2`s only on the unfiltered `/items`, where `FilterChips` renders nothing. An
  `h2` inside the chips' non-empty branch never appears there.
- **Fix**: the `h2` goes before the empty-list return; meta-check states it.
- **Decision**: FIXED (in plan)

### F4 — P2 helper contracts contradicted their callers

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 §1, row 2.4
- **Detail**: `itemsHref(query: ItemQuery, …)` needed a full `ItemQuery`, but P3 calls
  `itemsHref({ verdict: "watch", week: "none" })`. Row 2.4 forbade runtime `src/core` imports in `query-links.ts`,
  while `activeFilterChips` needs `formatWeekLabel` (`src/core/status/format.ts`, pure, already used by `filters.tsx`).
- **Fix**: signature `itemsHref(query: Partial<ItemQuery>, overrides?: Partial<ItemQuery>)`; row 2.4 allows the type
  and `formatWeekLabel` and forbids client importers.
- **Decision**: FIXED (in plan)

### F5 — Two lint rules the plan walks into

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 4 — `ItemThumb`, `FilterToggle`
- **Detail**: `eslint-config-next` flags `<img>` (`@next/next/no-img-element`) and React's `set-state-in-effect`
  (enforced here: `chat/composer.tsx:62` silences it). A post-mount flag via `useEffect(() => setMounted(true))` and a
  plain `<img>` both trip the hooks mid-phase.
- **Fix**: Critical Implementation Details now prescribe a plain `<img>` with a reasoned disable (not `next/image`:
  it would need `images.remotePatterns` and proxy the third-party image through our server, reversing decision 5's
  privacy shape) and a `useSyncExternalStore` mounted flag (or the composer precedent).
  - Strength: keeps the thumbnail a browser-only request and avoids a config change.
  - Tradeoff: one documented lint disable.
  - Confidence: HIGH — the composer precedent and the eslint config were read.
  - Blind spot: whether the installed `eslint-config-next` reports `no-img-element` as warn or error (either way the hook reports it).
- **Decision**: FIXED (in plan)

### F6 — Filter panel as a titled Card would add an h2 and a region

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 §3
- **Detail**: `Card title=…` renders `h2` + region; „one panel” could be read that way and break the week-heading
  comparison.
- **Fix**: noted in Critical Implementation Details (plain container or untitled `Card`).
- **Decision**: FIXED (in plan)

### F7 — theme.spec Tab budget

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 §5
- **Detail**: `theme.spec.ts` presses Tab at most 10 times to reach the switch; after P1 the path is skip link, brand,
  4 nav links, switch = 7. Safe, with a thin margin.
- **Fix**: recorded under `## Known risks (plan review)`.
- **Decision**: ACCEPTED

### F8 — Nav marker must not use `content-['']`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 1 §5
- **Detail**: A bracketed `before:content-['']` would hit ui-literals; Tailwind 4's `before:` supplies `content`.
- **Fix**: noted in Critical Implementation Details.
- **Decision**: FIXED (in plan)

### F9 — P1 breadth

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Lean Execution
- **Location**: Phase 1
- **Detail**: ≈20 files plus 16 before shots, but 0 new components and mostly class swaps over guards that already
  exist (token parity, ui-literals, full E2E). A fresh agent can finish it; splitting would leave the shell and the
  primitives in different phases with two full-E2E gates for one visual seam.
- **Fix**: not split; recorded under `## Known risks (plan review)` with the `NEEDS_CONTINUATION` path.
- **Decision**: ACCEPTED

## Autonomous decisions

- **Claims verified inline, not by a sub-agent** (skill Step 3 suggests one). Why: the claims were a fixed list of spec
  locators and component files from the step prompt; reading them directly gave file:line evidence without a hand-off.
  Would change: a claim needing a repo-wide caller sweep.
- **Triage done in place** (contract rule 1): CRITICAL and WARNINGs fixed in `plan.md`, OBSERVATIONs fixed in the plan
  text or recorded under `## Known risks (plan review)`.
- **Phase count kept at six; no split of P1** (F9).

VERDICT: PROCEED — one critical gate line and four warnings fixed in plan.md; spec surface, split and phase gates verified against the code.
