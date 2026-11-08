# Handoff — `ci-local` (slice fix:ci-local)

The `/10x-research` step wrote this: `research.md` answers every open question from `change.md` with measured container runs of all three jobs on `daa3c27`'s tree (all green, ~2–3 min serial). The next agent must not reuse any CoiledSpring name (label `ci-local`, image `ci-local-app:*`, lock `~/.cache/ci-local.lock`) and must never pass `--platform` to a shared base image (`ubuntu:24.04`, `node:*`): on this daemon it re-points the maintainer's local tag.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local` (cut from `main` at `53c7bb4`) |
| Commits | 2 on this branch: `docs(ci-local): change identity (autonomous run)`, `docs(ci-local): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local/research.md` | CoiledSpring script/test anatomy and what to drop; per-job container recipe with timings; isolation; offline test design; workflow triggers; profile/env edits vs `preflight.sh`/`ci-status.sh`; docs list; 9 plan decisions with recommendations; 5-phase proposal; experiment log |
| `context/changes/ci-local/change.md` | frontmatter `status: new → preparing` only |
| `context/changes/ci-local/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/ci-local` |
| `gate` in `node:22.22.3-bookworm` on `git archive daa3c27` (corepack pnpm 12.18.0, install, lint, typegen+tsc, Vitest, build) | green; Vitest 15 files / 225 tests = baseline + 0; ≈ 4 + 14 + 22 s |
| `koalaman/shellcheck:stable` (0.11.0) on the 7 files of `image.yml` | exit 0 |
| installer test in `ubuntu:24.04`, tree bind-mounted from `/private/tmp` | `ALL PASSED`, 29 s |
| `docker buildx build --platform linux/amd64 … --load -` from the tar + `scripts/image-smoke.sh` | build 44 s (no cache), smoke `ALL PASSED` 7 s |
| Leftovers | `docker ps -a --filter label=ad-ci-research` empty; research image removed; `tonistiigi/binfmt` and amd64 `ubuntu:24.04` I pulled removed, original `ubuntu:24.04` (`95d16dfcd4ab`, arm64) re-tagged; no volumes; no CoiledSpring object touched |
| lint / typecheck / host Vitest / build on the branch | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan ci-local`

## 5. Open

- Plan decisions listed in `research.md` "Open Questions" (Node image source, shellcheck image, file-list derivation, pnpm store volume, reuse predicate vs code under `context/`, host-side time limit, unreachable `image` job in `image.yml`, `CI_JOBS` value).
- The gate container needs a throwaway git repo of the tree (new `scripts/ci-local.test.ts` reads `git rev-parse HEAD`), as CoiledSpring's `start_runner` does.
- Tests: `image-smoke.sh` calls `docker` from `PATH`, so the stub dir goes first on `PATH` as well as in `DOCKER`.
- Human checklist: maintainer may add `scripts/ci-local.sh *` to `sandbox.excludedCommands` (skill `references/permissions.md`); the run never edits `.claude/settings*`.
- Follow-ups: close `context/archive/2026-11-07-ci-gate/follow-ups/review-fixes.md` "Widen the standing authorisation" at archive; "Google Fonts fetched at build" stays open, checkable through `CI_LOG_CMD … gate`.
- Bootstrap: `main` has no `ci-local` status; the ship step runs the script on the PR head and on the merge sha (reuse allowed).

## 6. Autonomous decisions

- Research scope taken from `change.md` corrections and the step prompt; no `AskUserQuestion` (contract). Would change: a maintainer scope note.
- Ran the three jobs for real in labelled throwaway containers instead of only reading (step prompt allows read-only experiments; timings decide lanes). Would change: nothing.
- Recommend serial jobs, no lanes (whole run ~2–3 min). Would change: a job growing past ~10 min.
- Recommend no dind for `image` (smoke publishes no port, runs no compose; host daemon proven). Would change: a smoke that needs compose or a fixed port.
- Recommend `CI_JOBS="gate ops-check image"`, keep `CI_WORKFLOW="CI"` (inert when `CI_STATUS_CONTEXT` is set per `preflight.sh`/`ci-status.sh`). Would change: the skill starting to read `CI_JOBS` alongside a status context.
- Restored the maintainer's `ubuntu:24.04` tag after my `--platform linux/amd64` probe re-pointed it (my experiment's side effect, undone). Would change: nothing.
- No sub-agents: the scope was readable directly and the experiments needed one serial Docker session.
