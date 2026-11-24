# Handoff — `landing-gates` (slice fix:landing-gates)

Written by `/10x-tdd landing-gates phase 3` (run `2026-11-23-audit-fixes-2`), continued as impl. Phase 3 is committed after the
full local gate incl. E2E. Must not be got wrong: the five props-only views hold the moved JSX verbatim; E2E 112 passed proves the markup.
Phase 5 (`ad-ops-root` `portal_landing`) must still use the P2 Cache-Control token rule (§5).

## 1. State

| | |
|---|---|
| Branch | `feat/landing-gates`, cut from `main` at `b78b981` |
| Commits | docs commits, `bdd1799` (p1), `3da16cb` (p2), the p3 commit `df3f12c` (`test(landing-gates): testy renderu stanów zdegradowanych (p3)`), this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged by this step) |
| `## Progress` rows remaining | 28 (`grep -c '^- \[ \]' plan.md`): 3.1-3.4 ticked with the p3 sha; 3.5 `[reviewer]` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/dashboard/dashboard-view.tsx` | `DashboardView` (tiles, run summary, engine card, usage); `manualRun` leaf passed as a prop |
| `src/app/items/items-view.tsx` | `ItemListView` (state switch, groups) |
| `src/app/items/[id]/item-body.tsx` | `ItemBody` (state, `detail` and `chat` slots) |
| `src/app/sources/sources-view.tsx` | `SourcesView` |
| `src/app/settings/settings-sections.tsx` | `SettingsSections` (index and six cards) |
| the five matching `*.test.ts` | render rows (degraded copy plus absence of 0 / empty-list text, one ok row each) |
| the five `page.tsx` | keep reads, `connection()`, `requireSession()`; call the view |
| `context/changes/landing-gates/plan.md`, `handoff.md` | Progress, driver line, this file |

## 3. Verification

| Command | Result |
|---|---|
| RED: the five new test files before the views | all five suites failed on `Cannot find module './dashboard-view'` (and the four siblings); no assertion could run yet |
| GREEN: same files after the extraction | 17 files / 109 tests green |
| Break (a) `value={0}` for „Do następnego digestu” when busy | dashboard rows red: `AssertionError: expected '<div><div class="grid grid-cols-2 gap…' not to contain '>0<'`; restored |
| Break (b) `SourcesView` never takes the unavailable branch | red, but as `TypeError: Cannot read properties of undefined (reading 'length')` (the list has no `sources`), not an assertion on „Brak źródeł”; restored. Meta-check: the break edits the view the page renders, so the test guards production code; it proves the unreadable branch is needed, not that the empty text is absent |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox off) | 199 files / 3602 tests (baseline 191 / 3558; after P2 194 / 3588; P3 +5 files, +14) |
| `pnpm build` | OK |
| `scripts/portal-local.sh smoke 3100` | all PASS, `portal-local: ok` |
| `pnpm exec playwright test` | 112 passed (baseline 112); 3100-3103 free afterwards |
| `scripts/ui-literals.test.ts` | green inside the full Vitest run |

## 4. Next command

`/10x-tdd landing-gates phase 4`

## 5. Open

- ARTIFACT GAP carried from P2: the served `Cache-Control` is Next's `private, no-cache, no-store, max-age=0, must-revalidate`, the proxy's
  header never reaches the client; Phase 5 uses the token rule, not an exact string. Row 2.3 stays unticked for the reviewer.
- Manual rows: 1.5 `[visual]`; 2.6, 2.7, 3.5, 4.6, 5.6, 6.8, 6.9 reviewer; 5.7, 5.8 `[human]`.
- Engine image: P3 changes only `src/app`; no `src/core`, `src/lib` or `deploy/` import changed, Dockerfile copies unaffected.
- Items ok row covers `empty: "no_items"` (an `ItemView` fixture with rows was not built); the settings ok row has filters and model readable, the other four unavailable.
- DESIGN-GAPs: none; follow-up carried unchanged (noscript thumbnail un-hide, owner design choice).

## 6. Autonomous decisions

- **Driver**: the plan said `tdd`; the degraded branches already render today, so the line is `Driver: tdd → impl (...)`. The tests still went red (missing module) before the extraction. Would change: nothing.
- **Slots**: `ManualRun` (dashboard) and the item `detail`/`chat` panes are props of the views, so no client chain loads in the tests; the other leaves (forms, `Filters`, `AddSourceForm`) import fine under Vitest node and stay inside the views.
- **Commit message** proposed form accepted; set = the five pages, five views, five tests, plan.md. Interactive skill steps (manual gate, next-phase question, dirty paths) decided in place: stop after this phase.
