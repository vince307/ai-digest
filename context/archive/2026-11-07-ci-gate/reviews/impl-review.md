<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: CI Gate Implementation Plan

- **Plan**: context/changes/ci-gate/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-11-07
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (observed in this review step, branch `feat/ci-gate` at `76e7e51`)

| Check | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 8 files, 85 tests passed: baseline 85, +0 |
| `pnpm build` | exit 0 |
| actionlint 1.7.12 (`gh release download`, `shasum -a 256 -c` OK, binary in OS temp, not in repo) on `.github/workflows/ci.yml` | exit 0, no output |
| actionlint on a scratch copy with `pull_requests:` event | exit 1, `unknown Webhook event "pull_requests"`: proves actionlint reads the file |
| `with:` keys vs `action.yml` (`gh api repos/<action>/contents/action.yml?ref=<major>`) | `actions/setup-node@v7`: `node-version-file`, `cache` exist; `actions/checkout@v7` and `pnpm/action-setup@v6`: no `with:` used |
| Workflow `run:` lines vs `autonomous-run.env` (`grep -cxF "        run: $GATE_*"`) | `GATE_LINT`, `GATE_TYPECHECK`, `GATE_UNIT`, `GATE_BUILD`: 1 match each; no drift from profile § 2 |
| Fresh clone of `feat/ci-gate` into OS temp (no `.env`, no `data/`, `YOUTUBE_API_KEY` unset), workflow `run:` steps in order | install, lint, typecheck, test (85 passed), build: all exit 0; `git status --porcelain` empty |
| Deliberate break in that clone: `.next/` and `next-env.d.ts` moved aside, old `pnpm exec tsc --noEmit --pretty false` | exit 2, `src/app/layout.tsx` `RootLayout`: `TS2304: Cannot find name 'LayoutProps'`; new command exit 0. Meta: proves the typegen half fixes a fresh checkout, not the install |
| `preflight.sh` gh block: `gh run list --branch main --workflow "$CI_WORKFLOW"` | `CI_WORKFLOW="CI"` = workflow `name: CI` (gh accepts the name) |
| `gates.md` ship row: jobs in `$CI_JOBS` matched by `jobs[].name` | `CI_JOBS="gate"` = job id `gate`, no `name:` key, no matrix, so the reported name is `gate` |
| Standing authorisation (profile § 5) | grant unchanged: push `feat/*`, open PRs, run stops at an open PR, no merge / hosted db push / deploy; "Limits that always hold" row unchanged. Only the reason clause reworded. Not widened |
| Workflow security | `permissions: contents: read`; no `secrets.*`; trigger `pull_request` (not `pull_request_target`); actions on major tags; `timeout-minutes: 15` |
| Concurrency | `cancel-in-progress` only for `pull_request`; push runs grouped by `github.sha`, so no `main` run is cancelled (preflight reads cancelled as red) |
| Hooks / harness | no commit with `--no-verify`; `.claude/settings.json` mtime 2026-10-10, hooks mtimes before the run base (`e73e5a8`, 2026-11-07 16:25); no `.claude/` path in the diff |
| `git diff --stat main...HEAD -- src` | empty |
| Seam sweep grep (`No CI|none yet: roadmap F-02 adds it|does not exist yet|F-02 must`) over AGENTS.md, CLAUDE.md, README.md, profile .md/.env | no hits |

Plan vs diff: every planned file changed (`.github/workflows/ci.yml`, `.nvmrc`, `autonomous-run.md`, `autonomous-run.env`, `AGENTS.md`, `follow-ups/review-fixes.md`); no unplanned file outside `context/changes/ci-gate/`.

Manual rows: 1.9 `[reviewer] (CI at ship)` stays open; it names job `gate` of workflow `CI` and the log regex `Tests\s+[0-9]+ passed`, which Vitest prints (`Tests  85 passed (85)` observed in the fresh clone). 2.9 `[human]` stays open.

## Findings

### F1 — Actions pinned to major tags, not to a commit sha

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/ci.yml (job `gate`, `uses:` steps)
- **Detail**: `actions/checkout@v7`, `pnpm/action-setup@v6`, `actions/setup-node@v7` float on major tags. Allowed by the plan (no `sha_pinning_required`); the job has only `contents: read` and no secrets, so the blast radius is small.
- **Fix**: none now; pin to shas if the repo turns on `sha_pinning_required`.
- **Decision**: ACCEPTED — plan decision "Actions"

### F2 — Linux install and pnpm 12 support in `pnpm/action-setup@v6` proven only by the first CI run

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: .github/workflows/ci.yml (`pnpm/action-setup@v6`, `pnpm install --frozen-lockfile`)
- **Detail**: the fresh-clone proof ran on macOS with Node 22.22.3 and a local pnpm 12.18.0. A Linux-only build script missing from `pnpm-workspace.yaml` `allowBuilds` or an action that cannot provision `packageManager: pnpm@12.18.0` would surface only in CI (plan Known risks, plan-review F4).
- **Fix**: ship step reads row 1.9; on a red install step, add the package to `allowBuilds` or set the action's `version`.
- **Decision**: ACCEPTED — covered by row 1.9 `(CI at ship)`

### F3 — `build` step depends on Google Fonts network access

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/layout.tsx (`Geist`, `Geist_Mono` from `next/font/google`)
- **Detail**: a transient network failure turns `gate` red. Already carried in `follow-ups/review-fixes.md` ("Google Fonts fetched at build").
- **Fix**: none now; follow-up trigger exists.
- **Decision**: ACCEPTED — existing follow-up

### F4 — Stop hook typecheck still lacks typegen

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: .claude/hooks/end-of-turn.sh (outside the diff, harness-owned)
- **Detail**: the local hook runs `tsc --noEmit` without `next typegen`, unlike the new gate command. Harmless in this checkout; out of scope (no `.claude/` edits). Already carried in `follow-ups/review-fixes.md` ("Stop hook runs tsc without typegen", Trigger: /10x-configure-hook).
- **Fix**: none now; follow-up trigger exists.
- **Decision**: ACCEPTED — existing follow-up

## Autonomous decisions

- **No review subagents.** Chosen: inline review. Rejected: the skill's two parallel subagents. Why: the code diff is 5 small files (36-line workflow, 1-line `.nvmrc`, docs); delegation would cost more than reading them. Would change it: a diff touching product code under `src/`.
- **Triage without asking.** Zero CRITICAL and zero WARNING, so nothing to fix; all four observations recorded as ACCEPTED with their existing plan decision or follow-up.

MERGE: CLEAR — 0 critical, 0 warnings; local gate, actionlint and a fresh-clone run of every workflow step green; CI_WORKFLOW/CI_JOBS match the workflow; authorisation not widened; row 1.9 waits for CI at ship
