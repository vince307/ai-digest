# Handoff — `vps-agent-ops` (slice fix:vps-agent-ops)

The `/10x-plan-review` step wrote this. The plan is reviewed: VERDICT PROCEED, and every finding was fixed in `plan.md`. Nothing is implemented yet. Two things the next agent must not get wrong:
- The `fetch` image smoke must mount `sources.yaml`. `runFetch` reads it before it checks the key.
- Workflow `Image` now has three jobs: `ops-check`; `image`, which runs on PRs only and has no `packages: write`; and `publish`, which runs on non-PR events only, holds `packages: write`, and is the only job that logs in and pushes.

## 1. State

| | |
|---|---|
| Branch | `feat/vps-agent-ops`, cut from `main` at `d5532f8` |
| Commits | 4 on the branch: `3ae1e85` change identity, `69ec937` research, the plan commit, and this step's `docs(vps-agent-ops): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 38 (`grep -c '^- \[ \]' plan.md`), the same rows as before; 10 `[human]`, 3 `[reviewer]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/vps-agent-ops/reviews/plan-review.md` | Plan-review report: findings F1–F8, the security pass, and the verdict |
| `context/changes/vps-agent-ops/plan.md` | Fixes applied: Phase 1 root script `set -euf`; Phase 2 installer isolation self-check and the breaks to match; Phase 3 smokes, `.dockerignore`, the `image`/`publish` job split, per-sha concurrency; Phase 4 runbook § 6 GHCR throwaway login; Known risks; F-02 follow-up text; Progress rows 2.3, 3.5, 4.1, 4.13 reworded |
| `context/changes/vps-agent-ops/change.md` | `status: plan_reviewed` |
| `context/changes/vps-agent-ops/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/vps-agent-ops` |
| `ls deploy scripts Dockerfile .dockerignore` | all absent, as the plan says (Phase 1 `tdd` is valid) |
| Read `runFetch` (`src/core/run-fetch.ts`) and `loadSources` (`src/core/config/sources.ts`) | `loadSources` runs before the key check, so an empty root gives `ENOENT`. This is F1 |
| Dockerfile contract against `.dockerignore` | only named paths are copied, so the root-`.env` break could never go red. This is F2 |
| CoiledSpring `deploy/README.md` grep `ghcr` | "no persistent registry credentials on the server". This is F4 |
| Engine imports (`grep -rhoE 'from "…"' src/core`) | self-contained, plus `better-sqlite3`, `yaml` and `zod` |
| Archived `Trigger:` grep (F-01, F-02, deploy, server) | 2 entries, both handled (see review Grounding) |
| `grep -c '^- \[ \]' plan.md`; no checkbox outside `## Progress`; 4× `Full e2e in phase gate: no`; 4× `Driver:` | 38; none; ok; tdd/impl/impl/impl |
| Local gate | not run: docs-only step. The contract baseline on `main` (192 tests in 13 files) is inherited and unverified |

## 4. Next command

`/10x-tdd vps-agent-ops phase 1`

## 5. Open

- **Gate scope:**
  - Phase 1 widens Vitest `include` to `deploy/**` and `scripts/**`.
  - The new baseline is 192 + delta, in 15 files.
- **Docker denied in a phase agent (Phases 1–3):**
  - The agent returns `NEEDS_CONTINUATION — docker denied` without committing.
  - The orchestrator then runs the commands (plan, Critical Implementation Details).
- **Values copied at implementation time (Phase 3):**
  - the `yt-dlp_linux` 2026.10.26 sha256;
  - the commit shas of `actions/checkout@v7`, `docker/setup-buildx-action@v4`, `docker/login-action@v4` and `docker/build-push-action@v7`.
  - If any of them cannot be fetched, report `ARTIFACT GAP`.
- **UNVERIFIED until Phase 2:**
  - Whether the `Match User ad-ops` drop-in leaves `ops` and `root` unchanged.
  - The container test settles it, and `install-ops.sh` now also re-checks it on the real server (plan-review F5).
- **Ship-time row 3.8:** workflow `Image` on the PR head, with `ops-check` and `image` both `success`. `publish` is skipped on PRs.
- **Human checklist after the merge (rows 4.8–4.17):**
  - The runbook order is unchanged.
  - The GHCR pull now goes through a throwaway `DOCKER_CONFIG` with `--password-stdin` and a logout. No credential is stored on the server.
- **Follow-ups:**
  - Phase 4 writes 5 entries to `follow-ups/review-fixes.md`.
  - The F-02 `deploy.env` entry now also carries image retention and credential-less pulls.
- **Known risks added:**
  - `src/core/**` in `Image`'s PR `paths` costs minutes on most slices;
  - GHCR storage and retention against the PRD's "no recurring costs".

## 6. Autonomous decisions

- **Triage without asking.**
  - Chosen: every CRITICAL and WARNING fixed in plan.md, OBSERVATIONS recorded or fixed.
  - Rejected: the skill's interactive triage (the contract forbids asking).
  - Why: each fix was obvious or followed CoiledSpring's existing pattern.
  - Would change it: a maintainer correction.
- **F3 split into `image` + `publish`.**
  - Chosen: two jobs with duplicated build and smoke steps. On `main` this rebuilds from the gha cache.
  - Rejected: one job (it hands a write token to PR code) and moving the artifact between jobs (more moving parts).
  - Would change it: build minutes on `main` doubling in practice, or GitHub allowing conditional permissions.
- **F4 throwaway Docker config, not `docker login` as root.**
  - Why: it mirrors CoiledSpring's "no persistent registry credential", and the classic PAT can read CoiledSpring's packages.
  - Would change it: F-02 picking a credential model for automated pulls.
- **F5 isolation self-check in the installer.**
  - Why: the container fixture is not the VPS's `sshd_config`.
  - Would change it: the maintainer providing the real `sshd -T` output to fixture against.
- **F8 recorded, not changed.**
  - Chosen: `src/core/**` stays in the PR `paths`.
  - Why: it is the only Linux proof of the image on engine PRs.
  - Would change it: minutes running short.
- **Deep mode without a sub-agent.**
  - Why: the risky claims were few and verified inline with file evidence, which is cheaper and observed first-hand.
  - Would change it: a plan touching many modules.
- **PRD.**
  - Chosen: no decision overturned. The GHCR cost choice is named in `[human]` row 4.13.
  - Would change it: the maintainer reading the image registry as a recurring cost.
