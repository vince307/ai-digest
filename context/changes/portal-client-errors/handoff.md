# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-plan-review` step of run `2026-11-23-audit-fixes`: the review found 1 critical, 5 warnings and 3
observations, all fixed in `plan.md`; verdict PROCEED, `change.md` is `plan_reviewed`. The next agent must not get wrong:
`guardAction` calls `unstable_rethrow` (from `next/navigation`) first in every catch — `confirmLogin` ends in `redirect()`,
which rejects the client action promise — and the crash probe switches only on `crashMode(env, header)`, which is null
unless `crashAccepted` holds (inertness rows in row 2.1 are part of Phase 2, not Phase 1).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | 4 on this branch after this step: change identity, research, plan, `docs(portal-client-errors): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 38 (unchanged count; rows 2.1, 2.3, 3.2, 3.7, 5.5 reworded by the review) |
| Working tree | clean after the commit (four files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-client-errors/reviews/plan-review.md` | the review report (F1–F9, all FIXED), ends `VERDICT: PROCEED — …` |
| `context/changes/portal-client-errors/plan.md` | review fixes: `unstable_rethrow`, probe in its own Suspense + `crashMode`, inertness and env-name scan rows, generic-form `useActionState` scan, share-composer `reportActionFailure`, `ConfirmDelete` runs `callGuarded`, route check order, null-`error` window events skipped, follow-up dispositions, row 5.5 „Wyloguj” |
| `context/changes/portal-client-errors/change.md` | frontmatter `status: planned → plan_reviewed` |
| `context/changes/portal-client-errors/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-client-errors` |
| `ls -l` of 17 plan paths; new paths absent | all present / `src/instrumentation-client.ts`, `src/app/api/client-error/` absent as expected |
| `grep` `navigation.d.ts` | exports `unstable_isUnrecognizedActionError` and `unstable_rethrow` (Next 16.4.6) |
| read `server-action-reducer.js` | `x-nextjs-action-not-found: 1` → `UnrecognizedActionError`; a redirect rejects the action promise |
| `grep useActionState src/app src/components` | 11 calls in the 9 named files, 10 in generic form (→ F4) |
| `grep` `cmd_runs` head in `deploy/ops/ad-ops-root` | no `client_error`; `run_active=` present (OB-119 2026-11-16 met) |
| `grep -c '^- \[ \]' plan.md` / `grep -c '^Driver: '` | 38 / 6 |
| lint / typecheck / unit / build / smoke / e2e | **not run**: docs step (step prompt forbids builds, servers and suites); baseline in the contract: unit 172 files / 3226 tests, e2e 101 passed at `4d3af82` |

## 4. Next command

`/10x-tdd portal-client-errors phase 1`

## 5. Open

- Human checklist (manual Progress rows): 2.7, 3.6, 5.6 owner copy (DESIGN-GAP sentences listed in `plan.md` and
  `change.md` § Design source); 6.5 reinstall `deploy/` after the verified deploy (runbook § 15) so `ssh ad-ops runs` shows
  `client_error`; 6.6 a production report seen there.
- `[visual]` rows 2.6, 3.5, 5.5 (5.5 now also checks „Wyloguj” in the 400 px top bar, follow-up
  `2026-11-13-item-browse-and-page` 9).
- Known risks in `plan.md` § Open Risks & Assumptions: `logout` form in `src/components/reading-desk/app-shell.tsx`
  falls into `error.tsx` on skew (reported as `kind=boundary`); null-`error` window events skipped in
  `src/instrumentation-client.ts`; in-memory caps reset on restart; anon cap can be spent by one visitor.
- Follow-ups: Phase 5 writes `context/changes/portal-client-errors/follow-ups/review-fixes.md` with the dispositions
  listed in `plan.md` § What We're NOT Doing (signal-portal-settings item 2 YAML part re-armed; OB-145 2026-11-16 closed
  as OB-210). Share clipboard flake (`2026-11-16-chat-share-obs-fixes`) fires in Phase 4: rerun once, not fixed.
- Tell `fix:engine-store-faults`: OB-216 (2026-11-18) is done here (Phase 5 `recipientsView`).

## 6. Autonomous decisions

- Review mode deep, claims verified inline (greps of the code and `node_modules/next`) instead of one sub-agent. Why:
  the risky claims were six targeted lookups. Would change: a claim needing a cross-module caller sweep.
- F2 graded CRITICAL (not WARNING): the step prompt requires a test proving the header does nothing without the env;
  fixed with `crashMode` rows and an env-name scan. Would change: none.
- F5 share-composer: report-only (`reportActionFailure`), copy unchanged. Rejected: the refresh prompt in the share page
  (new copy, E2E selector risk). Would change: owner wanting the prompt there.
- F5 logout: accepted as a known risk. Rejected: wrapping the plain form (needs a client leaf in `AppShell`). Would
  change: `client_error kind=boundary name=UnrecognizedActionError` lines in production.
- F6 `logEvent` keeps `dedup: false` (follow-up item 2 dedup part closed as intended). Would change: repeated identical
  `source_*` lines filling `ssh ad-ops runs`.
- F7 skip window `error` events with `error === null`. Would change: a real crash seen only in that shape.
- Fixes go into the existing `## Open Risks & Assumptions` section (the plan's Known-risks section) rather than a new
  heading. Phase cut and drivers kept (all six lines checked right). Verdict PROCEED; skill's interactive triage
  questions answered in place (every finding fixed in plan).
