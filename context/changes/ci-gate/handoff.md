# Handoff — `ci-gate` (slice non-roadmap, carved out of F-02)

Written by the ship step (archive + PR, no merge) of run `2026-11-07-ci-gate`, on top of the `/10x-impl-review` handoff. Final pre-merge state: the change is archived at `context/archive/2026-11-07-ci-gate/`, `feat/ci-gate` is pushed and a PR to `main` is open. The one thing the next agent must not miss: the standing authorisation (profile § 5) stops the run at an open PR; the maintainer merges.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-gate`, cut from `main` at `e73e5a8` |
| Commits | review commit `3bda9ed`, then this handoff, the archive commit `chore(archive): close ci-gate` and the CI-evidence commit `docs(ci-gate): dowody z CI` (row 1.9) |
| Pushed / PR / merged | PR and CI recorded in context/runs/2026-11-07-ci-gate/run-log.md; merge by the maintainer |
| `change.md` status | `archived` (folder `context/archive/2026-11-07-ci-gate/`) |
| `## Progress` rows remaining | 1.9 `[reviewer] (CI at ship)` ticked by the ship step from the `gate` job log; 2.9 `[human]` stays open (post-run checklist, not a blocker) |
| Working tree | clean after each ship commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/archive/2026-11-07-ci-gate/reviews/impl-review.md` | Full-plan review, phases 1, 2: APPROVED, 0 critical, 0 warnings, 4 observations; ends `MERGE: CLEAR — …` |
| `context/archive/2026-11-07-ci-gate/change.md` | `status: archived` |
| `context/archive/2026-11-07-ci-gate/plan.md` | Progress, row 1.9 ticked ` — CI run <id>` |
| `context/archive/2026-11-07-ci-gate/handoff.md` | this file |

## 3. Verification

Observed in this step on `feat/ci-gate` at `76e7e51`. E2E skipped (profile E2E=off).

| Command | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 8 files, 85 tests (baseline 85, +0) |
| `pnpm build` | exit 0 |
| actionlint 1.7.12, checksum OK, on `.github/workflows/ci.yml` | exit 0, no output |
| Deliberate break A: actionlint on scratch copy with `pull_requests:` | exit 1, unknown webhook event. Meta: actionlint reads the file; input names covered separately by the `action.yml` check |
| `with:` keys vs `action.yml` at used majors | `setup-node@v7` `node-version-file`, `cache` exist |
| Workflow `run:` lines vs `GATE_*` in `autonomous-run.env` | each exactly 1 match, no drift |
| Fresh clone (OS temp, no `.env`, no `data/`, `YOUTUBE_API_KEY` unset), every workflow `run:` step | install, lint, typecheck, test (85 passed), build all exit 0; tree clean |
| Deliberate break B in the clone: `.next/` + `next-env.d.ts` moved aside, old typecheck | exit 2 `TS2304 LayoutProps` in `RootLayout`; new command exit 0. Meta: the typegen half is what fixes a fresh checkout |
| `CI_WORKFLOW|CI_JOBS` vs workflow | `CI|gate` = `name: CI`, job id `gate` (no `name:`, no matrix); read by `preflight.sh` (`--workflow`) and gates.md ship row (`jobs[].name`) |
| Authorisation row, profile § 5 | not widened; Limits row unchanged |
| Hook bypass / `.claude/` edits | none found (no `--no-verify`; settings and hook mtimes predate the run base) |

## 4. Next command

`none — PR open, merge by the maintainer`

## 5. Open

- Human checklist: 1.9 `[reviewer] (CI at ship)` — job `gate` of workflow `CI` `success` on the PR head, log matches `Tests\s+[0-9]+ passed` at 85 + 0 (unless PR #5 merged first); 2.9 `[human]` — widen the standing authorisation in profile § 5 or not, after the first green `CI` on `main`.
- Risk (review F2): Linux install / `pnpm/action-setup@v6` with `packageManager: pnpm@12.18.0` proven only by the first CI run; fix in `pnpm-workspace.yaml` `allowBuilds` if the install step is red.
- Follow-ups in `follow-ups/review-fixes.md`: test-plan refresh, Stop hook `end-of-turn.sh` without typegen, widen authorisation, Google Fonts at build (each with `Trigger:`).
- Carried: follow-up "Confirm the server's `better-sqlite3` prebuild" (Trigger: F-02); PR #5 unmerged.
- ARTIFACT GAP (carried): only one archived change on `main`; the second is in PR #5.
- Leftover temp files: the fresh clone `ci-gate-fresh.kckK`, `al-bin-67170`, `actionlint-dl-67170` in the OS temp dir (`/var/folders/.../T/`) and `albreak` in the sandbox temp; `rm -rf` was refused by the permission check. Outside the repo; the maintainer may delete them.

## 6. Autonomous decisions

- **Ship step: archive despite 2 pending manual rows.** Chosen: `Continue archiving (Recommended)` (0 automated, 2 manual pending). 1.9 is ticked after archive from the CI log (step prompt); 2.9 `[human]` is the maintainer's post-run decision on widening the authorisation, not a blocker. Would change: an automated row pending.
- **Ship step: no SHA repointing.** The Progress SHAs `d3c87c7`, `09ffb57` are on `feat/ci-gate`; no merged implementation PR exists, so no integration commit to map to. Chosen: archive without repointing. Would change: a squash merge before archiving.
- **Ship step: no roadmap edit.** No roadmap row has Change ID `ci-gate`; F-02 stays `proposed` and keeps its deploy half.

- **Inline review, no subagents.** Rejected: the skill's two parallel subagents. Why: 5 small changed files, no `src/` change. Would change: a diff with product code.
- **Triage decided in place.** 0 CRITICAL, 0 WARNING; 4 observations ACCEPTED (existing plan decisions or follow-ups). Would change: a CRITICAL/WARNING finding.
- **Continuation option "Done"** (report saved, no interactive triage). Why: nothing to fix. Would change: pending findings.
- **Commit message** `docs(ci-gate): przegląd implementacji` as given by the step prompt.
- **Temp cleanup not forced** after the permission check refused `rm -rf`; recorded in § 5 instead of working around it. Would change: the maintainer approving the removal.
