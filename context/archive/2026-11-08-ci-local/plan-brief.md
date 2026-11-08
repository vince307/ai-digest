# Local CI on the Mac (`ci-local`) — Plan Brief

> Full plan: `context/changes/ci-local/plan.md`
> Research: `context/changes/ci-local/research.md`

## What & Why

ai-digest's GitHub Actions minutes come from the pool shared with CoiledSpring. The maintainer decided (2026-11-08) to mirror CoiledSpring's local CI: a script on the Mac runs this repo's jobs in Docker on one commit and posts the GitHub commit status `ci-local`, and the workflows run only on manual dispatch.

## Starting Point

`CI` (job `gate`) runs on every PR and push to `main`; `Image` runs `ops-check`/`image` on PRs touching image/ops paths and publishes to GHCR after `CI` on `main`. Research ran all three jobs in containers on this Mac: green, ~2–3 min serial. The autonomous-run skill already supports a status context (`CI_STATUS_CONTEXT`, `CI_RUN_CMD`, `CI_LOG_CMD`).

## Desired End State

`scripts/ci-local.sh <sha>` runs `gate`, `ops-check` and `image` on exactly that commit's tree and posts `ci-local` pending → success/failure/error; `--no-status`, `--log`, reuse of a green parent for docs-only commits. Its containers, image, label and lock (`ad-ci-*`, `ad-ci-local`, `~/.cache/ad-ci-local.lock`) can never be touched by CoiledSpring's cleanup, and it never re-points a shared base tag. `CI`/`Image` are dispatch-only; the profile gates on `ci-local`; `AGENTS.md` and `deploy/README.md` § 11 describe it.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Isolation | own names `ad-ci-*`, label `ad-ci-local`, own lock; context stays `ci-local` | CoiledSpring removes every `ci-local`-labelled container and `ci-local-app:*` image | Research / contract |
| Shared base images | never `--platform`, pull only when absent | `--platform` on `ubuntu:24.04` re-pointed the maintainer's tag in research | Research |
| Runner | stock `node:<.nvmrc>-bookworm`, no runner Dockerfile, no dind | parity with `CI`'s `setup-node`; the smoke publishes no port | Research |
| Jobs | serial `gate ops-check image`, no lanes | whole run ~2–3 min | Research |
| shellcheck | `koalaman/shellcheck:v0.11.0`, list derived from the commit | new `scripts/**/*.sh` cannot be forgotten | Research |
| Reuse | same tree, or only `context/` non-code files changed, green parent | code under `context/` is read by tsc/ESLint; narrower than source → `[human]` row | Plan |
| Tests | Vitest TS, hermetic fixture repos, `DOCKER`/`GH` stubs | runs on host bash 3.2 and inside the gate container | Plan |
| Proof in phases | `--no-status` on scratch commit objects (`commit-tree`) | no push, no status, no ref moved, breaks never on the branch | Plan |
| Workflows | `on: workflow_dispatch` only; `Image` keeps `publish` on dispatch | the only GHCR path until F-02 | Research / change.md |
| Profile | context `ci-local`, run/log cmds, `CI_JOBS="gate ops-check image"` | `{job}` names; `CI_WORKFLOW`/`CI_JOBS` inert with a context | Research |
| Phases | 4 (plan review split status hardening + reuse out of Phase 1) instead of research's 5 | each sized for one fresh agent; workflows and profile must land together | Plan / plan review |

## Scope

**In scope:** `scripts/ci-local.sh`, `scripts/ci-local/gate.sh`, `scripts/ci-local.test.ts`; `ci.yml`/`image.yml` triggers (+ header, pinned shellcheck image with pathspecs); profile § 5/§ 8/§ 12 + env; `AGENTS.md`; `deploy/README.md` § 1/§ 6/§ 10 + new § 11; `.gitignore` comment; follow-ups.

**Out of scope:** deploy-local / `deploy.sh` / timer (F-02), any server or GHCR contact, edits to CoiledSpring, `.claude/`, `src/`, `deploy/ops/`, `Dockerfile`, `image-smoke.sh`, test-plan, roadmap; dind, DB, e2e, lanes.

## Architecture / Approach

The working checkout's script and job folder run against `git archive <sha>`: the tar is copied into a labelled `node:*-bookworm` container (throwaway git repo, `gate.sh` under `timeout`), extracted on the host for the shellcheck and installer containers (read-only mounts, native `ubuntu:24.04`), and piped to `buildx --platform linux/amd64 -t ad-ci-app:<run> --load -` for the commit's own smoke script. Status through `gh` from the repo root; logs in `.ci-local/<sha>/`; EXIT cleanup by run label, smoke ancestor, own image.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Frame + basic status + `gate` (tdd) | runnable local CI with one job, lock, cleanup, pending → success/failure, tests, real run | bash 3.2 traps |
| 2. Status hardening + reuse (tdd) | commit-known check, retry, `error` after pending, `CI_LOCAL_CONTEXT`, reuse predicate; stubs only | reuse narrowing correctness |
| 3. `ops-check` + `image` (tdd) | all three jobs, full real `--no-status` run | `$TMPDIR` file sharing; base-tag re-point |
| 4. Workflows, profile, docs, sweep (impl) | Actions off, run gates on `ci-local`, runbook § 11; `Image` shellcheck pinned to `v0.11.0` | stale "Actions on every PR" claims |

**Prerequisites:** Docker Desktop running; sandbox disabled for Vitest, git writes, Docker and the script.
**Estimated effort:** 4 phase sessions plus plan-review, impl-review and ship.

## Open Risks & Assumptions

- Docker Desktop shares `/var/folders` (inferred; fallback `/private/tmp`, proven in research).
- `buildx --platform` does not re-point an arm64 base tag (checked by the tag invariant on every real run).
- Bootstrap: the PR head and the merge sha get `ci-local` only from the ship step's runs.

## Success Criteria (Summary)

- A green `ci-local` status on the PR head and the merge sha, produced by the script, with no Actions run.
- Real `--no-status` runs leave no `ad-ci-*` object and no changed shared tag; CoiledSpring's objects untouched.
- Profile, `AGENTS.md` and runbook agree; `validate-rule-files.sh` passes.
