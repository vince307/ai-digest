# Handoff — `portal-feedback-overview` (slice S-04)

Written by the `/10x-research` step of run `2026-11-28-m3` (2026-11-29): `research.md` answers the change's open
questions, no product code changed. The next agent must not get wrong: the recommended rule is **success → one page
toast (5 s), refusal/error/stale → stays inline in the form's existing region**, with one shared reducer clearing both
on any new action — so only success E2E assertions move, and every refusal and stale selector stays.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-feedback-overview`, cut from `main` at `f032a26` |
| Commits | 2 since `f032a26`: change identity; `docs(portal-feedback-overview): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | no `plan.md` yet |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/portal-feedback-overview/research.md` | inventory of 13 action-result sites with E2E readers, message-rule recommendation, a11y/focus, overview layout, shadow token, specs that change, follow-up verdicts, 5-phase shape |
| `context/changes/portal-feedback-overview/change.md` | frontmatter only: `status: new → preparing` |
| `context/changes/portal-feedback-overview/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/portal-feedback-overview` |
| `grep` live regions / `useActionState|guardAction|callGuarded` over `src/app`, `src/components` | 13 action-result files (research §1) |
| `grep` `getByRole("status"|"alert")`, success copy over `tests/e2e` | specs listed in research §6 |
| `metadata-guard.mjs inspect` / `mark-researched` | ok, `changed: true` |
| Gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed; baseline on main inherited, unverified |

## 4. Next command

`/10x-plan portal-feedback-overview`

## 5. Open

- Proposed phases (research „Proposed phase shape”): 1 overview card `impl` (UI `/`), 2 message reducer `tdd`,
  3 provider + toast + settings forms `impl` (UI), 4 remaining surfaces + AGENTS.md/docs `impl` (UI), 5 browser risks `e2e`.
- Specs that change: `settings.spec.ts`, `usage.spec.ts`, `team-summary-share.spec.ts` (success → toast),
  `run-and-source-status.spec.ts`, `portal-sources.spec.ts` `/` part (overview); `guest-access.spec.ts` optional.
- DESIGN-GAPs: 1 overview card title/link/row cap (proposal „Źródła z problemem”, „Wszystkie źródła →”, 5 rows) —
  `src/app/dashboard/dashboard-view.tsx` `DashboardView`; 2 toast name „Wynik akcji” and 400 px placement —
  `src/components/reading-desk/app-shell.tsx` `AppShell`; 3 refusals inline (resolved by the recommendation). Each needs a `[human]` row in the plan.
- New token `--shadow-toast` (same values as `--shadow-dialog`) in `src/app/globals.css`; AGENTS.md sentence on `--shadow-dialog` extended.
- Follow-ups: `2026-11-23-portal-client-errors` #11 (focus to body) fires — fix in the shared hook; #9 skew sentence ride-along;
  `2026-11-16-portal-sources` #8 F6 fires on the `portal-sources.spec.ts` edit; `2026-11-17-filters-prompts-model` #14 closed in code
  (`FiltersForm` controlled); `not_listed` revalidate already done (`removeSourceAction`).
- `[human-review]` decisions 2 and 5 of `change.md` carried; decision 5 is now resolved toward the hybrid (§6 below).

## 6. Autonomous decisions

1. **Hybrid message rule over the single toast (change.md decision 5 lean).** Chosen: success in one toast, refusals
   inline, one shared reducer. Rejected: kit toast for everything (PRD keeps errors → permanent corner overlay at 400 px,
   field-bound lists lose context, more spec churn); per-form regions for successes (kit binds `#toast`). Would change it:
   the owner wanting refusals in the toast too (renderer switch only). `[human-review]`
2. **Inline refusal regions keep `role="status"`** (polite, selectors unchanged); `role="alert"` stays where it is.
   Would change it: an accessibility review asking assertive errors.
3. **Toast stays mounted (no `hidden`)** so the live region announces at once (FR-018). Would change it: none foreseen.
4. **Overview card full-width under the two-column row, capped at 5 rows**; PRD silent on a cap. Would change it: owner cap choice.
5. **No migration, journal word or `deploy/` change** (confirmed). Would change it: a server-side message record.
