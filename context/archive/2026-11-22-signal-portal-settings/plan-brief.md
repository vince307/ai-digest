# Signal restyle of Źródła, Ustawienia and the prompt editor — Plan Brief

> Full plan: `context/changes/signal-portal-settings/plan.md`
> Research: `context/changes/signal-portal-settings/research.md`

## What & Why

The owner accepted the Signal design package (2026-11-22). The landing (`signal-landing`, PR #103) and the daily views
(`signal-portal`, PR #104) already wear it; this change brings the three remaining views — Źródła, Ustawienia and the
two prompt editors — onto the same look, so the whole portal reads as one product, and takes the small follow-ups
whose triggers fire on the files it edits.

## Starting Point

Tokens (breakpoints 540/800/1150, `--radius-sm`, `--shadow-dialog`) and restyled primitives exist. `/sources` is two
equal columns from 1024 px with a red „Usuń” per row; `/settings` has a wrapping 6-link index and cards with inline
buttons; the prompt editor shows versions and the preview explanation always open. A refused filters save resets the
fields; focus falls to `body` after a delete; E2E specs can reach `i.ytimg.com`; one settings.anon check races.

## Desired End State

`/sources`: list left (1.7fr) and add form right from 1150 px, rows with the name dominant and the state secondary, a
quiet „Usuń”, a 440 px dialog that names the source, says the archive stays, focuses „Anuluj” and returns focus to the
list heading. `/settings`: index left from 800 px (horizontal row below), numbered sections with in-form footers.
Prompt editor: editor bar, 300 px mono editor, „449 / 32 000 znaków”, „Cofnij zmiany”, closed `<details>` for versions
and the preview explanation, „Sprawdź na materiale” under the editor. Every behaviour, action and asserted name kept.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
|---|---|---|---|
| Dashboard source list | `SourceRow layout="list"` only on `/sources`, default unchanged | the dashboard passed signal-portal's visual gate | Research |
| Layout values | tokens (`--grid-template-columns-sources`, `--container-dialog`, index widths, editor height, `--leading-editor`) | `ui-literals` keeps `EXCEPTIONS` empty | Research |
| Shared props | `Card` `kicker`/`aside`/`focusableHeading`, `Button` `quiet-destructive`, `ConfirmDelete` `eyebrow`/`afterDelete` — in P1 | Źródła needs them first; additive, other callers unchanged | Plan |
| Spec-asserted copy | kept („Źródła”, „Dodaj”, „Usuń bezpowrotnie”, labels with units, „Treść promptu”) | package copy only where true and unasserted | change.md decision 3 |
| Index active state | hover/focus only | no client JS, `:target` goes stale | Research |
| Section numbers | 01–06 on all sections, `aria-hidden`, outside `h2` | region names stay the titles | Plan |
| „N aktywnych źródeł” pill | left out (DESIGN-GAP, follow-up) | count lives inside Suspense; plurals ours | Plan |
| Versions `<details>` | closed by default; `settings.spec.ts` opens it in P3 | package „zwijane” | change.md decision 4 |
| Counter grouping | pure `groupDigits` in `src/lib/` | no server/client locale mismatch | Plan |
| Filters #14 | controlled fields, no action change | smallest fix; spec gains an assertion | Research |
| Offline E2E | `tests/e2e/support/test.ts` context abort, all 26 files swap the import, self-test via `blockedbyclient` | page routes still win; the next spec cannot forget | Research + Plan |
| Mail race | drop the global `mailCount`, keep the 3xx proof | no attributable mail exists for an anonymous caller | Research |

## Scope

**In scope:** tokens; `Card`, `SourceRow`, `Button`, `ConfirmDelete` options; `/sources` page, add form, remove dialog;
`/settings` page head, index, four sections, filters #14; `PromptEditor`, `PreviewPane`, `groupDigits`; spec updates
(`settings.spec.ts`, `settings.anon.spec.ts`, `portal-sources.spec.ts`, import swap); `AGENTS.md`; follow-ups; one new
E2E spec.

**Out of scope:** the pill; a prompts route or tabs; scroll-spy; `--radius-lg` remap; F9 actions/core parts; any
`src/core`, proxy, route or Server Action change; `context/foundation/`; the roadmap; `designs/`.

## Architecture / Approach

Values only in `globals.css`, views on token utilities; shared primitives change additively (absent prop = today's
output). No new client leaf; „Cofnij zmiany” and `<details>` are local state over the existing revalidation + `seen`
re-sync. New components: none (one helper, one fixture module).

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Tokens, shared props and Źródła (impl) | before shots, tokens, primitive options, `/sources` layout, dialog, focus after delete | dashboard source list must not move (visual-only guard) |
| 2. Ustawienia sections (impl) | page head, index (horizontal ≤800), numbered sections, footers, filters #14 | strict one-`status`-per-card spec rule |
| 3. Prompt editor (impl) | editor bar, counter, „Cofnij zmiany”, `<details>`, preview panel, spec opens versions | `<details>` state across a restore's revalidation |
| 4. Test infra, docs, follow-ups, sweep (impl) | offline fixture + self-test, import swap, race fix, F6, AGENTS.md, follow-ups, greps | 27 test files touched mechanically |
| 5. E2E (e2e) | `signal-portal-settings.spec.ts`: 1150/800 switches, dialog focus round-trip, undo, closed versions | layout assertions by box geometry |

**Prerequisites:** branch `feat/signal-portal-settings` at `1a4587b`; baseline unit 170 files / 3214 tests, e2e 96 at
`45e7dab`.
**Estimated effort:** 5 implementation steps plus plan review, impl review, visual gate and ship.

## Open Risks & Assumptions

- Focus after delete depends on Radix close vs row unmount order; `afterDelete` + one rAF retry; pinned in P5.
- A user-opened `<details>` is assumed to survive a restore; P3's spec verifies it, fallback a controlled `open`.
- DESIGN-GAP copy (tags, numbers, „Adresy digestu”, non-OK source states) awaits the owner row.

## Success Criteria (Summary)

- Local gate green in every phase with full E2E; each phase's deliberate break went red and was restored.
- `ui-literals` `EXCEPTIONS` empty; no `rounded-lg`/`max-w-lg`/`lg:` left in the three views.
- Visual gate over the three state matrices, light and dark, 1280 and 400 px; owner accepts the look.
