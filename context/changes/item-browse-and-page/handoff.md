# Handoff — `item-browse-and-page` (slice S-03)

Phases 1 to 4 are committed (`94b76bf`, `8a3b2ba`, `23e1c49`, `5a6d4b9`). The next agent must not get two things wrong:
- **Row 1.1 stays unticked** (phase 1: classifier/verdict/label cases never seen red).
- **Phase 5 wires the 404 through `src/proxy.ts` `itemExists` (variant C, plan review F1)**; the detail page is not started.

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | `94b76bf` (p1), `8a3b2ba` (p2), `23e1c49` (p3), `5a6d4b9` (p4), plus docs commits and this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | unchanged (`plan_reviewed`); DESIGN-GAP copy now carried in `change.md` |
| `## Progress` rows remaining | 30 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/filters.tsx` | GET form (`q`, `source`, `verdict`, `week`, `tag`), „Filtruj”, „Wyczyść filtry”; server component |
| `src/app/items/pager.tsx` | „Nowsze” / „Starsze” / „Strona N z M”, keeps the params, hidden for one page |
| `src/app/items/page.tsx` | form above the list, count (`role=status`), pager, `no_items` and `no_match` states |
| `src/components/ui/input.tsx`, `reading-desk/primitives.tsx` (`FilterSelect`) | kit copies |
| `src/core/status/item-query.ts` (+test) | `countMaterials` Polish plural |
| `tests/e2e/seed.spec.ts` | new test: „Bez werdyktu” submit puts `verdict=none` in the URL |
| `context/changes/item-browse-and-page/change.md` | chosen DESIGN-GAP copy recorded |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typegen + tsc | OK |
| vitest | 78 files, 1732 tests (baseline 78 / 1731, +1: plural test) |
| `pnpm build`, `portal-local.sh smoke 3100` | OK |
| Full Playwright, cold | 14 passed (baseline 13, +1 filter-form test); ports 3102, 3103 free after |
| Break 1: select `name="verdict"` renamed `verdictx` | seed.spec red: URL had `verdictx=none`; restored via checkout, diff empty |
| Break 2: `countMaterials` returned „materiałów” for 1 (and 2) | unit red: `Expected "1 materiał"`; restored, diff empty |
| Meta-check | Break 1 tests the submitted URL param (behaviour), not a selector. Break 2 proves the singular and the 2 to 4 branch is tested; the teen branch (12 to 14) is covered by assertions but was not broken separately |
| Full e2e in phase gate | yes, run |
| `"use client"` in `src/app/items` | none |

## 4. Next command

`/10x-implement item-browse-and-page phase 5`

## 5. Open

- Row 1.1 unticked; rows 1.6, 2.8, 3.7 and 4.5 are `[reviewer]`; manual 5.8 (visual), 5.9 to 5.11, 6.7 (human), 6.6 (reviewer) unchanged.
- DESIGN-GAPs 1, 2, 3, 6, 7, 8 are now in `change.md` (copy list) and in code comments; owner acceptance pending (rows 5.10 / 6.7).
- The pager and filter do not reach the page when `list.state` is busy or unavailable (the state is shown instead); nothing blocks that.
- Risks carried: the 404 via proxy `itemExists` (P5), VPS cold-cache timing.

## 6. Autonomous decisions

1. **Filter/select defaults** use `defaultValue` (server component, no client JS); search is a `type=search` input labelled „Szukaj w archiwum” as in the kit sketch.
2. **Count** is a `role=status` paragraph (the E2E step asserts it); in `no_match` no count is shown, the empty state with the clear link replaces it.
3. **E2E step** added to `seed.spec.ts` as plan row 4.3 says; break 2 was applied once with a muddled first edit, re-applied cleanly and restored.
4. **Manual-confirmation gate, commit message, next-phase prompt** decided in place: committed the planned set only, stopped after phase 4.
