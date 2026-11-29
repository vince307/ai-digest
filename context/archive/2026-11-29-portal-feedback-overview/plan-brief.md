# portal-feedback-overview — Plan Brief

> Full plan: `context/changes/portal-feedback-overview/plan.md`
> Research: `context/changes/portal-feedback-overview/research.md`

## What & Why

S-04 of M-3, PRD v4 FR-017 and FR-018. „Przegląd” lists every source in its right column and leaves an empty area
under the left card; after a portal action an old success line stays until the same form is sent again, even after
another action. The owner wants only the sources with a problem on „Przegląd” (plus a link to „Źródła”) and one
message rule: only the last action's result, a success gone after about 5 s, an error that stays.

## Starting Point

`DashboardView` renders `RunSummary` left and `QueueSentences` + `SourceList` right. Each of 13 client forms keeps its
own `useActionState` result in its own `role="status"` region (`FormMessage` on `/settings`); `guardAction` handles
only the failure path. No shared message state, no toast.

## Desired End State

„Przegląd”: a two-column row „Ostatnie przebiegi” + „Kolejka”, then a full-width card „Źródła z problemem” (at most 5
rows, failed → empty → never, „i N więcej”, or „Wszystkie działają poprawnie”) with „Wszystkie źródła →”. Every action:
start clears the page message; a success shows in one toast „Wynik akcji” for 5 s; a refusal stays inline in its form
until the next action; an older action's late result is dropped.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Message architecture | Hybrid: success → one toast, refusal → inline region | PRD keeps errors; a permanent corner overlay at 400 px and field-bound lists argue against toasting refusals | Research `[human-review]` |
| „Last action” | Latest **started** action wins | A slower earlier action must not overwrite what the user did last | Plan |
| Success duration | 5000 ms | PRD „ok. 5 s” over the kit's 4500 ms | change.md / Plan |
| Out of the rule | Login replies, stream lines, manual-run run line, share autosave and sent block | Not user-action results, or state of a stored row | change.md + Plan `[human-review]` |
| Problem source | `failed | empty | never`, cap 5 | Same predicate as `SourcesTile`; PRD silent on a cap | change.md / Plan |
| Tile copy | „Wszystkie działają poprawnie” | Kit copy bound, no reader of „wszystkie OK” | Plan |
| Toast shadow | New token `--shadow-toast` | `--shadow-dialog` belongs to dialogs (AGENTS.md) | Research |
| Mount point | Provider in `AppShell`, reset on pathname | Reaches every signed-in page, not the login screens | Research / Plan |
| Data | No migration, journal word or `deploy/` change | All client state and a server view | change.md |

## Scope

**In scope:** problem-sources card and layout; `src/lib/action-message.ts` reducer; provider, hook and toast; the six
settings forms, add source, confirm delete, guest invite and row buttons, manual-run refusal, share copy, thread
picker; moved E2E reads; a new spec; AGENTS.md; focus fix (follow-up #11).

**Out of scope:** stream status lines, login screens, toast close control, any Server Action or result sentence,
`usage-card.tsx`, nav, server-side leftovers of `2026-11-16-portal-sources` #11.

## Architecture / Approach

A pure reducer (`start` → token, `settle` with token, `expire(id)`, `reset`) holds one `current` message per page.
`ActionMessageProvider` (client, inside `AppShell`) runs it, owns the single 5 s timer and renders the always-mounted
toast. Forms call `useActionMessage(source)`: `start()` before the action, `settle()` on its state, and render only
`inline` (non-ok of their own source) in their existing region, so refusal selectors stay.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Overview with problem sources only (impl, e2e yes) | Problem-only card, kit row, tile sentence, 2 specs | Region name collision; equal-height row |
| 2. Message rule core (tdd, e2e no) | Reducer with tests | Race semantics |
| 3. Provider, toast and settings forms (impl, e2e yes) | Toast in every page, settings through the rule, 2 specs | 5 s window vs slow steps in specs |
| 4. Every other surface, docs, seam sweep (impl, e2e yes) | Remaining sites, 2 specs, AGENTS.md, follow-ups | Share composer's mixed status line |
| 5. Browser proof (e2e) | `portal-feedback.spec.ts` PF-E1…E4 with `page.clock` | Clock vs server actions |

**Prerequisites:** S-02 shipped (main `f032a26`); E2E on.
**Estimated effort:** ~5 sessions, one per phase.

## Open Risks & Assumptions

- A moved success assertion with a slow step between click and read could miss the 5 s window (each is re-checked in Phase 3/4).
- `page.clock` must not stall the Server Action round trip; PF-E2 installs the clock after the page loads.
- The owner may want refusals in the toast too (kit fidelity) — renderer switch only.

## Success Criteria (Summary)

- „Przegląd” lists only problem sources (or the all-OK sentence) with a link, no empty area at any width.
- After any action only its result is visible; a success disappears after 5 s and is announced; a refusal stays until the next action.
- Unit 224/4208 + delta, E2E 120 → 124, all green.
