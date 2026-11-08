# Handoff — `ci-local` (slice fix:ci-local)

The `/10x-new` step wrote this: the change folder exists with `change.md` (identity, source, claim table, triggered follow-ups, decisions); nothing else is written yet. The next agent must not reuse any CoiledSpring name (label `ci-local`, image `ci-local-app:*`, lock `~/.cache/ci-local.lock`, volumes `ci-local-*`): CoiledSpring's cleanup deletes them.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local` (cut from `main` at `53c7bb4`) |
| Commits | 1 on this branch: `docs(ci-local): change identity (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local/change.md` | identity, verbatim source, 12-row "source claim / repo now / CoiledSpring / correction" table, migration (none), design (none), triggered follow-ups, autonomous decisions |
| `context/changes/ci-local/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/ci-local` |
| kebab-case + uniqueness of `ci-local` | no `context/changes/ci-local/` or archive entry before this step |
| Repo reads (`ci.yml`, `image.yml`, `scripts/`, `vitest.config.ts`, `.gitignore`, `AGENTS.md`, `deploy/README.md`, profile md + env, `preflight.sh`/`ci-status.sh` grep) | basis of the claim table |
| CoiledSpring reads (local CI script, job folder, test file size, README § 13, profile env CI slots, `ci.yml` head, commit `8aaddb1` = its PR #127) | read-only, nothing run |
| Gate suites (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research ci-local`

## 5. Open

- Research questions (from `change.md` corrections 2, 3, 5, 9): pnpm 12 via corepack in a Node 22 bookworm runner; emulated `linux/amd64` build time on this arm64 Mac; Docker Desktop file sharing for a tree extracted under `$TMPDIR`; how to label/clean `scripts/image-smoke.sh`'s bare `docker run` containers; shellcheck file list derived vs. shared with `.github/workflows/image.yml`; whether `CI_WORKFLOW`/`CI_JOBS` stay set next to `CI_STATUS_CONTEXT` (read `preflight.sh`, `ci-status.sh`); lanes or serial.
- Follow-ups: close `context/archive/2026-11-07-ci-gate/follow-ups/review-fixes.md` "Widen the standing authorisation" at archive; "Google Fonts fetched at build" stays open and now applies to the local `gate` job.
- Bootstrap: `main` has no `ci-local` status; preflight of the next run needs the ship step's run on the merge sha.

## 6. Autonomous decisions

- Next step `/10x-research` (step prompt fixes it; would change: nothing in this run).
- `image` job on the host daemon, no dind (CoiledSpring's dind reason — compose project and port 4321 — does not apply; would change: research showing the smoke cannot be isolated on the host).
- Namespace `ad-ci*`, lock `~/.cache/ad-ci-local.lock`, status context `ci-local` (contract; would change: maintainer wants one cross-repo lock).
- `image.yml` keeps `workflow_dispatch` + `publish` as the only GHCR path until F-02 (source forbids publish on push only; would change: maintainer retiring GHCR before F-02).
- Profile § 5/§ 8 edited in place incl. the standing-authorisation wording (precedent: ci-gate, vps-agent-ops; would change: a rule that only `--setup` writes the profile).
- No clipboard copy (`pbcopy`) in an unattended run.
