<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: digest-always-one-pick

- **Plan**: context/changes/digest-always-one-pick/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-11-27
- **Verdict**: APPROVED
- **Findings**: 0 critical, 3 warnings (1 fixed, 2 follow-ups), 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (observed in this step)

- Diff `main...HEAD`: code only in `src/core/digest/auto-pick.ts` (new), `render.ts`, `src/core/mail/compose.ts`,
  `src/core/run-build-digest.ts`, their tests, `deploy/engine-line-fixtures.ts` (comment), `deploy/systemd/ai-digest-run.test.ts`
  (fixture lines), `AGENTS.md`, `deploy/README.md` § 15. Every file is in the plan; nothing extra. No migration, no change
  to `deploy/systemd/ai-digest-run.sh`, `deploy/ops`, the PRD, `summarySchema` or the prompts (`git diff --stat` empty).
  No `.claude/` in the diff; no hook bypass seen.
- Owner scope (contract line 4): `autoPick` returns one entry for the whole pool (videos + posts, `section` `summary|post`
  with `summary.ok`), and `null` as soon as any readable entry is not `skip`; empty, no-transcript-only, summary-failed-only
  and unreadable-only weeks give `null` (`auto-pick.test.ts` rows). A sent or sending week returns early in
  `runBuildDigest` before rendering (pre-existing `already sent` / `send started` rows), so its file is never re-rendered.
- Rollback to the previous image (main `74b8780`): its `SUMMARY_LINE` `/^\d+ nowych · (\d+) warto obejrzeć · /m`
  (read from `git show main:src/core/mail/compose.ts`) matches the new sample digest (count `0`); its wrapper grep
  `'^build-digest: week=[0-9]{4}-W[0-9]{2} .* skipped=[1-9]'` (`git show 74b8780:deploy/systemd/ai-digest-run.sh`)
  matches a pick-week line with `skipped=1` and not with `skipped=0`. `ad-ops-root` does not read the line. The previous
  image never writes a pick and composes a new-image file with the plain subject.
- `gh workflow list --all`: `Deploy disabled_manually` — the AGENTS.md clause is true.
- Sample all-„Pomiń” digest printed from a fixture through `renderDigest` + `composeDigestMail`:
  `reviews/sample-auto-pick.md` (subject `AI Digest W49 — 0 warto obejrzeć, 1 wybór automatyczny`). Markdown and HTML
  read well: section first, full entry, item gone from „⏭ Pomiń”, summary line suffix last.

## Findings

### F1 — AGENTS.md `deploy.yml` bullet contradicts itself

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md, `.github/workflows/deploy.yml` bullet
- **Detail**: the new clause says the workflow is disabled since 2026-11-27, while the same bullet still says `DEPLOY_ENABLED` is set „so a green `ci-local` on the `main` head deploys it”, which is false while the workflow is disabled.
- **Fix**: qualify it: „so while the workflow is enabled a green `ci-local` on the `main` head deploys it”.
- **Decision**: FIXED (commit `docs(digest-always-one-pick): impl review`, one AGENTS.md phrase).

### F2 — Row 2.7 cites the previous slice's ci-local sha

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md `## Progress` row 2.7
- **Detail**: the row names the CI job (`e2e`) and the log line (`113 passed`, regex `^\s+[0-9]+ passed`) correctly, but the sha `fa0b82e601fe…` is PR #131's head, not this slice's. Ticking it from that log would prove nothing about this branch. Row titles are not renamed (progress format).
- **Fix**: the ship step reads `scripts/ci-local.sh --log <slice head sha> e2e`; recorded in `follow-ups/review-fixes.md` § 1 (`Trigger: ship`).
- **Decision**: DEFERRED to ship (follow-up 1).

### F3 — deploy/README.md still names `Deploy` as the normal path

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/README.md header, file table row `.github/workflows/deploy.yml`, § 13
- **Detail**: the plan only asked for the AGENTS.md clause; the runbook still describes the workflow as live. Not in this change's scope and not wrong about this change's code.
- **Fix**: update the runbook when it is next touched or when the owner settles the workflow's future; `follow-ups/review-fixes.md` § 2.
- **Decision**: DEFERRED (follow-up 2).

### F4 — The summary line still counts the pick in „pomiń”

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/digest/render.ts `renderDigest` (`counts.skip`)
- **Detail**: by plan (stored verdicts). The sample reads „2 pomiń” with one video left under „⏭ Pomiń”. Owner judges in row 2.8; `follow-ups/review-fixes.md` § 3.
- **Decision**: RECORDED.

### F5 — Pick line beside unreadable watch/skim items (plan-review F4)

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/digest/render.ts `renderDigest` pick block; src/core/digest/auto-pick.ts `autoPick`
- **Detail**: known risk carried; behaviour as designed and tested (`still picks when only an unreadable watch is present`).
- **Decision**: RECORDED (owner row 2.8).

### F6 — Phase 2 break 2 count differs from the handoff

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/core/run-build-digest.ts `runBuildDigest` build line
- **Detail**: re-executed with a shown diff (`auto_pick=` moved after ` sources_failing=`): 7 red rows in `run-build-digest.test.ts`, including both `automatic pick on the build line` rows; the handoff said 9. The break proves the placement; the count claim was not observed.
- **Decision**: RECORDED.

### F7 — Two `readable` helpers with different scope

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/digest/auto-pick.ts `readable`; src/core/digest/render.ts local `readable`
- **Detail**: `autoPick`'s also filters `section`, the render one does not; both are local and correct for their use. No shared helper needed.
- **Decision**: RECORDED.

## Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 207 files / 3970 tests passed = baseline 206 / 3938 + 1 / + 32 |
| `pnpm exec playwright test` (3102 + 3103, builds itself) | 113 passed = baseline 113 + 0 |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| Break A (`autoPick` pool without the `readable` filter, BSD sed, diff shown) | 4 red incl. `never picks an unreadable skip entry`; restored, 65 passed |
| Break B (Phase 2 break 2, `auto_pick=` after ` sources_failing=`, diff shown) | 7 red incl. `prints auto_pick=1 before sources_failing=…`; restored, 33 passed |

MERGE: CLEAR — no open CRITICAL, every automated criterion observed green (Vitest, full E2E 113, smoke), owner scope and rollback hold; warnings are fixed or carried as follow-ups.
