# Handoff — `portal-feedback-overview` (slice S-04)

Written by the `/10x-plan` step of run 2026-11-28-m3: `plan.md` (5 phases) and `plan-brief.md` exist, `change.md` is
`planned`, the roadmap row is `planning`. The next agent must not get wrong: the message rule is hybrid — only `ok`
results go to the toast „Wynik akcji”; refusals, errors and the stale notice stay inline, so their E2E selectors stay.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-feedback-overview`, cut from `main` at `f032a26` |
| Commits | 3 since `f032a26`: change identity; research; `docs(portal-feedback-overview): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/portal-feedback-overview/plan.md` | 5-phase plan with drivers, criteria, `## Autonomous decisions`, `## Progress` (32 rows) |
| `context/changes/portal-feedback-overview/plan-brief.md` | two-page brief |
| `context/changes/portal-feedback-overview/change.md` | frontmatter `status: planned`, `updated: 2026-11-29` |
| `context/foundation/roadmap.md` | S-04 `ready → planning` (At a glance row and slice block), `updated: 2026-11-29` |
| `context/changes/portal-feedback-overview/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/portal-feedback-overview` |
| `grep -c '^- \[ \]' plan.md` | 32; every phase's Success Criteria map one-to-one to its Progress rows (7/4/7/8/6) |
| `grep -n '^Driver\|^Full e2e' plan.md` | 5 phases: impl yes, tdd no, impl yes, impl yes, e2e yes |
| `metadata-guard.mjs inspect` / `mark-planned` | ok, `changed: true` |
| `.ci-local/7d30bfa…/e2e.log`, `gate.log` | `120 passed (2.6m)`; `Tests 4204 passed | 4 skipped (4208)` — cited in the `(CI at ship)` rows |
| Code facts re-read | `DashboardView`/`SourcesTile`, `SourceList` (only user `dashboard-view.tsx`), `FormMessage`, `AppShell`, `Card` `aside`, `vitest.config.ts` node env, spec selectors on `region "Źródła"` and page-scoped `status` |
| Gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step; baseline on main inherited, unverified |

## 4. Next command

`/10x-plan-review portal-feedback-overview`

## 5. Open

- Manual rows (human checklist): 1.6 `[human]` DESIGN-GAP 1 (title „Źródła z problemem”, link „Wszystkie źródła →”,
  cap 5, tile sentence); 1.7 `[visual]` overview states; 3.6 `[human]` DESIGN-GAP 2/3 (toast name, placement, no
  close control, refusals inline); 3.7 `[visual]` settings states; 4.6 `[reviewer]` seam sweep; 4.7 `[visual]`
  sources/guests/share toasts; 4.8 `[human]` what stays out of the rule; 5.4 `[human]` VoiceOver; 5.5, 5.6
  `[reviewer] (CI at ship)` e2e and gate.
- DESIGN-GAPs: 1 `src/app/dashboard/problem-sources.tsx` `ProblemSources`; 2 `src/components/reading-desk/action-message.tsx`
  `ActionToast`; 3 resolved (refusals inline), `[human]` 3.6.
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
