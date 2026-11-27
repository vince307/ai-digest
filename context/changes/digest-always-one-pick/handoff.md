# Handoff — `digest-always-one-pick` (slice fix:digest-always-one-pick)

Written by the `/10x-impl-review` step of run `2026-11-27-one-pick`: full plan reviewed (phases 1, 2), verdict APPROVED,
`MERGE: CLEAR`. One AGENTS.md phrase fixed; row 2.7 must be checked at ship against THIS slice's head sha, not the
`fa0b82e…` named in the row (follow-up 1).

## 1. State

| | |
|---|---|
| Branch | `feat/digest-always-one-pick`, cut from `main` at `74b8780` |
| Commits | `3878686`..HEAD: docs, `ded2f50` Phase 1, `4de0df6` Phase 2, docs, plus this step's `docs(digest-always-one-pick): impl review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 4 (`grep -c '^- \[ \]' plan.md`): 2.7 [reviewer] (CI at ship); 2.8, 2.9, 2.10 [human] |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-always-one-pick/reviews/impl-review.md` | the review report, ends with the MERGE line |
| `context/changes/digest-always-one-pick/reviews/sample-auto-pick.md` | fixture-rendered all-„Pomiń” digest (Markdown + HTML + subject) for owner row 2.8 |
| `context/changes/digest-always-one-pick/follow-ups/review-fixes.md` | follow-ups 1–3, each with `Trigger:` |
| `context/changes/digest-always-one-pick/plan.md` | rows 1.5 and 2.6 ticked (impl-review) |
| `context/changes/digest-always-one-pick/change.md` | `status: impl_reviewed` |
| `AGENTS.md` | `deploy.yml` bullet: „so while the workflow is enabled a green `ci-local` … deploys it” (F1) |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check`; typegen + `tsc --noEmit` | OK (observed) |
| `vitest run --passWithNoTests` (sandbox off) | 207 files / 3970 tests = baseline 206 / 3938 + 1 / + 32, all pass (observed) |
| `pnpm exec playwright test` | 113 passed = baseline 113 + 0 (observed; first full E2E run on the slice) |
| `pnpm build` (inside the Playwright webServer), `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` (observed) |
| Break A: `autoPick` pool `entries.filter(readable)` → section-only filter (BSD sed, `git diff` showed the line) | red 4, incl. `never picks an unreadable skip entry`; restored, `src/core/digest` 65 passed. Meta: proves the candidate filter, not just the render |
| Break B (Phase 2 break 2 re-executed): `auto_pick=` moved after ` sources_failing=` (diff shown) | red 7 in `run-build-digest.test.ts` (handoff had said 9), incl. both `automatic pick on the build line` rows; restored, 33 passed |
| Rollback | main's `SUMMARY_LINE` matches the new sample digest; 74b8780 wrapper grep matches a pick line with `skipped=1`, not `skipped=0` |
| `gh workflow list --all` | `Deploy disabled_manually` (AGENTS.md clause true) |
| Seam greps | one `function autoPick`, one `PICK_SUFFIX` (compose.ts), no stale „planned” wording; wrapper, `deploy/ops`, PRD, migrations, `.claude/` absent from the diff |
| AGENTS.md edit after the suites | doc text only (no code); not re-gated |

## 4. Next command

`/10x-archive digest-always-one-pick`

## 5. Open

- [reviewer] (CI at ship) row 2.7: read `scripts/ci-local.sh --log <slice head sha> e2e` for `113 passed` — not the `fa0b82e…` sha in the row (`follow-ups/review-fixes.md` § 1).
- [human] 2.8 Polish copy (read `reviews/sample-auto-pick.md`), 2.9 ranking (`src/core/digest/auto-pick.ts` `autoPick`), 2.10 PRD FR-009 departure.
- Follow-ups: § 2 `deploy/README.md` still names `Deploy` as the live path; § 3 summary-line „pomiń” count includes the pick (`render.ts` `renderDigest`).
- Known risk: pick line beside unreadable watch/skim items (`renderDigest` pick block).
- Carried for archive: portal pick mark (DESIGN-GAP), model-score hybrid (c), PRD update through `/10x-prd`.

## 6. Autonomous decisions

- **Triage without asking**: F1 fixed (cheap doc phrase); F2, F3 to follow-ups (row title not renamed per progress format; README outside the plan's scope); F4–F7 recorded. Would change: the owner wanting the runbook updated in this PR.
- **Row 1.5 ticked** on the fixture sample (Markdown and HTML read well); **row 2.6 ticked** on the seam greps and the doc/code comparison. Would change: the owner finding the sample wrong in row 2.8.
- **AGENTS.md fix not re-gated** with the full suite: text only, no test reads that phrase. Would change: a test asserting AGENTS.md text (none found).
- **`lessons.md` absent**: nothing applied.
