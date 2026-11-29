# Handoff — `portal-feedback-overview` (slice S-04)

Written by the `/10x-plan-review` step of run 2026-11-28-m3: verdict PROCEED, `change.md` is `plan_reviewed`, plan.md
fixed in place (1 critical, 2 warnings, 3 observations). The next agent must not get wrong: `start()` runs in the
submit event (never inside the `useActionState` action), `settle()` runs on the action path after the await (never in
an effect), and the toast sits after `<main>` with `pointer-events-none` (plan Critical Implementation Details, F1/F2).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-feedback-overview`, cut from `main` at `f032a26` |
| Commits | 4 since `f032a26`: change identity; research; plan; `docs(portal-feedback-overview): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/portal-feedback-overview/reviews/plan-review.md` | the review: F1–F6, all FIXED, `VERDICT: PROCEED` |
| `context/changes/portal-feedback-overview/plan.md` | F1 timing contract (Critical Implementation Details, Phase 2 `start` token, Phase 3 hook/forms, Phase 4 RowButton/ManualRun), F2 toast placement, F3 PF-E2 margins, F4 render-test ADAPT, F5 #11 reason, F6 count wording; new `## Known risks`; one Autonomous decision added |
| `context/changes/portal-feedback-overview/change.md` | `status: plan_reviewed` |
| `context/changes/portal-feedback-overview/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/portal-feedback-overview` |
| `grep -c '^- \[ \]' plan.md` | 32, criteria still 1:1 with Progress rows |
| `scripts/ci-local.sh --log 7d30bfa… e2e` / `gate` (sandbox disabled) | `  120 passed (2.6m)`; `Tests  4204 passed \| 4 skipped (4208)` — the `(CI at ship)` rows cite real lines |
| code reads | `guard-action-scan.test.ts` `CALL` regex (first arg must start `guardAction(`); `guest-actions.tsx` `RowButton` `key={a}`; `AppShell` `<main id="main">`; `items.spec.ts`/`signal-portal.spec.ts` `getByRole("main").getByRole("status")`; `items/page.tsx`, `items/[id]/page.tsx` `role={null}` fallbacks; react 19.3.1, next 16.4.6 |
| Gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step; baseline inherited, unverified |

## 4. Next command

`/10x-implement portal-feedback-overview phase 1`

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
