<!-- PLAN-REVIEW-REPORT -->
# Plan Review: CI Gate Implementation Plan

- **Plan**: context/changes/ci-gate/plan.md
- **Mode**: Deep (claims verified inline against the code and the actions' `action.yml`/README at the used majors; no sub-agent, see Autonomous decisions)
- **Date**: 2026-11-07
- **Verdict**: SOUND
- **Findings**: 0 critical, 1 warning, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | PASS |

## Grounding

Grounding: 6/6 paths ✓ (`AGENTS.md`, `context/foundation/autonomous-run.md`, `context/foundation/autonomous-run.env`, `tsconfig.json`, `src/app/layout.tsx`, `pnpm-workspace.yaml`; `.github/` and `.nvmrc` absent as the plan says), 5/5 symbols ✓ (`LayoutProps` in `RootLayout`, `CI_WORKFLOW="CI"`, `CI_JOBS=""`, "No CI workflow exists yet" in `AGENTS.md`, `next-env.d.ts`/`.next/` gitignored), brief↔plan ✓.

Checked against the actions (`gh api`, 2026-11-07):

- Latest tags: `actions/checkout` v7.0.1, `actions/setup-node` v7.1.0, `pnpm/action-setup` v6.1.1 — the plan's majors exist.
- `setup-node@v7` `action.yml` has `node-version-file` (accepts `.nvmrc`) and `cache` (npm, yarn, pnpm; "Package manager should be pre-installed"); v6+ auto-caches only npm, so `cache: pnpm` is required and must come after `pnpm/action-setup` — the plan's order is right.
- `pnpm/action-setup@v6` `action.yml`: `version` optional, `package_json_file` default `package.json` (reads `packageManager: pnpm@12.18.0`); "pnpm v12 uses the plain pnpm package's native executable"; `runs.using: node24`.
- `checkout@v7` takes no `with:` in the plan.

Checked against the run machinery (read only):

- `CI_JOBS="gate"`: `gates.md` ship row compares `$CI_JOBS` with `gh run view --json jobs` names; a job without `name:` is reported by its job id (GitHub docs `jobs.<job_id>.name`), so `gate` matches. The plan forbids `name:` and a matrix, which would rename it.
- Row 1.9 regex: Vitest 5.1.0 run with `CI=true GITHUB_ACTIONS=true` prints `      Tests  85 passed (85)` uncoloured; `grep -Ec 'Tests\s+[0-9]+ passed'` = 1. `gh run view --log` prefixes job, step and timestamp; the regex is unanchored, so the prefix does not matter.
- Typecheck gate change: `profile.sh` `run_gate` runs `bash -c "$cmd"`, so `next typegen && tsc …` works in `baseline.sh` and the orchestrator's `bash -c "$GATE_TYPECHECK"` re-run; `PARSE_TYPECHECK` stays empty. The Stop hook `.claude/hooks/end-of-turn.sh` calls `node_modules/.bin/tsc --noEmit --pretty false` directly and is untouched; in this checkout `.next/` exists and every gate run regenerates it, so the hook stays green (fresh-checkout gap carried as a follow-up). Hooks not edited.
- Standing authorisation: the plan keeps the grant (stops at an open PR), rewords only the stale reason clause, checks "not widened" in 2.3, and names the decision in `[human]` row 2.9.
- Progress: one `## Progress`, `## Phase 1/2` ↔ `### Phase 1/2`, 8+1 and 8+1 rows matching the bullets, no checkboxes in phase blocks, each phase has `Driver: impl` and `Full e2e in phase gate: no`.

## Findings

### F1 — A shared `main` concurrency group can still cancel a `main` run

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Workflow contract; Critical Implementation Details
- **Detail**: The plan claims `cancel-in-progress: ${{ github.event_name == 'pull_request' }}` means `main` runs are never cancelled. GitHub concurrency keeps at most one running and one pending run per group and cancels an existing pending run when a newer one queues, regardless of `cancel-in-progress`. With `group: ${{ github.workflow }}-${{ github.ref }}`, two pushes to `main` while a run is in progress cancel the middle sha's run — a `cancelled` run on a merge sha, which the ship gate (`gate` = `success` on the merge sha) and preflight read as red.
- **Fix**: Group push runs by sha: `group: ${{ github.workflow }}-${{ github.event_name == 'pull_request' && github.ref || github.sha }}`; keep `cancel-in-progress` for PRs only.
- **Decision**: FIXED — plan.md Phase 1 contract, Critical Implementation Details and Autonomous decisions updated; plan-brief table updated.

### F2 — Row 1.9 log match should tolerate ANSI colour

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Manual Verification (1.9)
- **Detail**: Observed uncoloured under `CI=true GITHUB_ACTIONS=true`, so the regex matches today. A runner or Vitest change that turns colour on would put escape codes between `Tests` and the count and break the match silently.
- **Fix**: Strip ANSI (`perl -pe 's/\e\[[0-9;]*m//g'`) before the grep — added to the 1.9 bullet; Progress title unchanged.
- **Decision**: FIXED

### F3 — Profile § 2 edit goes beyond the source's named § 5 edits

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 1 — Change 3; Autonomous decisions
- **Detail**: The source names profile § 5 (`CI_WORKFLOW`, `CI_JOBS`); the plan also changes § 2 `GATE_TYPECHECK`. It is justified (a fresh checkout fails `tsc` with `TS2304 LayoutProps`; CI must run the profile's command verbatim), safe for `baseline.sh` and the hook (Grounding), and the profile header allows in-place edits. The orchestrator must paste the new line into the run contract after Phase 1 (gates.md implement row) — the handoff already says so.
- **Fix**: None needed; recorded.
- **Decision**: ACCEPTED

### F4 — Fresh-clone proof runs on macOS, CI installs on Linux

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Automated Verification (1.5)
- **Detail**: `pnpm-workspace.yaml` `allowBuilds` lists `sharp`, `unrs-resolver`, `esbuild` as `false`; a Linux-only optional dependency with a build script would surface only in CI's `pnpm install --frozen-lockfile`. `better-sqlite3@13.0.3` has no install script (prebuilds in the package), so the known native dependency is fine.
- **Fix**: Added to `## Known risks` with the remedy (add to `allowBuilds`).
- **Decision**: FIXED (Known risks)

## Autonomous decisions

- **No sub-agent for Step 3.** Chosen: verify the 5 riskiest claims inline (action majors/inputs, `packageManager` read, cache ordering, concurrency, `CI_JOBS`/regex, gate-command safety). Why: each is one `gh api` call or one local command; the step prompt names them. Would change: claims spread across many modules.
- **Triage without asking.** CRITICAL → fix, WARNING → fix when obvious, OBSERVATION → record (step prompt). Would change: an attended run.

VERDICT: PROCEED — 0 critical; the one warning (main-run concurrency) is fixed in plan.md, and action versions, inputs, `CI_JOBS="gate"` and the 1.9 regex were verified against the actions and Vitest output.
