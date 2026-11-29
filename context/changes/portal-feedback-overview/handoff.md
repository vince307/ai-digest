# Handoff — `portal-feedback-overview` (slice S-04)

Written by the `/10x-tdd` Phase 2 step of run 2026-11-28-m3: Phase 2 (message rule core, FR-018 reducer) committed `411a617`, gate green. Phase 1 is `22bc711`.
The next agent must not get wrong: `start()` runs in the submit event (never inside the `useActionState` action),
`settle()` on the action path after the await, the toast after `<main>` with `pointer-events-none` (plan Critical
Implementation Details, F1/F2).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-feedback-overview`, cut from `main` at `f032a26` |
| Commits | docs x4, `22bc711` feat p1, `411a617` feat p2, docs postęp p2 and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 23; manual rows 1.6, 1.7 open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/app/dashboard/problem-sources.tsx` | new `ProblemSources` card + pure `problemSources(sources, cap)`; DESIGN-GAP 1 comment |
| `src/app/dashboard/source-list.tsx` | deleted |
| `src/app/dashboard/dashboard-view.tsx` | two-column row `RunSummary` + `QueueSentences`, full-width problem card below, tile „Wszystkie działają poprawnie” |
| `src/app/dashboard/dashboard-view.test.ts` | +5 tests (problem-only, order, cap 5 + „i 2 więcej”, all-OK + link, degraded engine) |
| `tests/e2e/run-and-source-status.spec.ts`, `tests/e2e/portal-sources.spec.ts` | region „Źródła z problemem”, steady absent, link href; the „Anuluj” case already counted `next-action` POSTs = 0 (no change needed) |
| `context/changes/portal-feedback-overview/change.md` | `implementing`, `## DESIGN-GAPs` note |
| `src/lib/action-message.ts` + `.test.ts` | new: `reduceMessage`, `expiryOf`, `toastText`, `inlineFor`, `SUCCESS_MS` 5000, 10 tests |
| `plan.md` | Progress 1.1–1.5 with `22bc711`, 2.1–2.4 with `411a617` |

## 3. Verification

| command | result |
|---|---|
| RED (stubs returned wrong values) | 8 of 10 failed on assertions, e.g. `AssertionError: expected +0 to be 2` (latestStart), `expected 'x' to be 'Zapisano'` (toastText), `expected +0 to be 5000` (SUCCESS_MS) |
| GREEN | 10 passed |
| lint, format:check, typegen + tsc, build, smoke 3100 | pass |
| `vitest run` (sandbox disabled, last run after final edit) | 225 files / 4223 tests (baseline 224/4213, +1 file, +10) |
| Full e2e in phase gate | no (skipped, per plan) |
| Deliberate breaks | settle without the `token < latestStart` guard: `drops a superseded settle` red; expire ignoring the id: `expire clears only the matching id` red; both restored. Meta-check: each break turns exactly its own row red, so the rows pin the guards; the import scan was not broken (a plain source regex) |
| ports 3100-3103 | empty |

## 4. Next command

`/10x-implement portal-feedback-overview phase 3`

## 5. Open

- Manual rows (human checklist): 1.6 `[human]` DESIGN-GAP 1 (title „Źródła z problemem”, link „Wszystkie źródła →”,
  cap 5, tile sentence); 1.7 `[visual]` overview states; 3.6 `[human]` DESIGN-GAP 2/3 (toast name, placement, no
  close control, refusals inline); 3.7 `[visual]` settings states; 4.6 `[reviewer]` seam sweep; 4.7 `[visual]`
  sources/guests/share toasts; 4.8 `[human]` what stays out of the rule; 5.4 `[human]` VoiceOver; 5.5, 5.6
  `[reviewer] (CI at ship)` e2e and gate.
- DESIGN-GAPs: 1 `src/app/dashboard/problem-sources.tsx` `ProblemSources`; 2 `src/components/reading-desk/action-message.tsx`
  `ActionToast`; 3 resolved (refusals inline), `[human]` 3.6.
- Plan-review F1–F6 fixed in plan.md; `## Known risks` lists the 5 s window, `page.clock` scope and the Suspense fallbacks.
- Risk: a moved success assertion with a slow step between click and read can miss the 5 s window (Phase 3/4 re-check).
- Follow-ups to record in Phase 4 (`follow-ups/review-fixes.md`): `2026-11-23-portal-client-errors` #9 (partial) and #11,
  `2026-11-16-portal-sources` #8, `2026-11-17-filters-prompts-model` #14 (closed in code).

## 6. Autonomous decisions

1. **Hybrid rule** (success → toast, refusal inline) `[human-review]`. Rejected: everything in the toast (kit), per-form
   success regions. Would change it: the owner wanting refusals toasted — renderer switch only.
2. **„Last action” = latest started**; a superseded late result is dropped. Would change it: the owner wanting every error kept.
3. **5000 ms** (PRD over the kit's 4500). Would change it: the owner picking the kit timing.
4. **Share autosave, login replies, stream lines, manual-run run line, share sent block out of the rule** `[human-review]`
   (narrows PRD FR-018 „jedna zasada w całym portalu”; departs from change.md decision 2 for autosave), `[human]` row 4.8.
   Would change it: the owner wanting any of them under the timer.
5. **Problem = failed|empty|never, order by severity, cap 5** (PRD silent on a cap), `[human]` 1.6. Would change it: the owner's cap.
6. **Tile adopts „Wszystkie działają poprawnie”**. Would change it: wrapping in the tile at 1280 px.
7. **`--shadow-toast`** new token. Would change it: the owner merging shadows into one token.
8. **Provider in `AppShell`, reset on pathname, hook inline-only fallback outside a provider.** Would change it: a signed-in page without `AppShell`.
9. **5 coarse phases**, the step prompt's shape; overview first because it is independent; seam sweep in Phase 4 (last impl). Would change it: plan-review finding Phase 4 too wide for one agent.
10. **No AskUserQuestion**: complexity MEDIUM judged from research; every skill question decided from the artifacts (contract rule 1).
11. **Plan review triaged without asking** (contract rule 1): F1 fixed by moving `start` to the submit event and
    `settle` to the action path. Rejected: `useOptimistic`/`flushSync` inside the action (more machinery, still inside
    the scan's literal). Would change it: React committing in-action updates at once.
12. **5 phases kept**: Phase 2 thin but its driver (tdd) differs from Phase 3; Phase 4 wide but uniform. Would change
    it: the Phase 4 agent running out of context — split the share/thread-picker part off.
13. **Phase 2 gate decisions**: no manual confirmation gate, commit set = the two new files; driver stayed `tdd` (no redirect). Would change it: nothing.
