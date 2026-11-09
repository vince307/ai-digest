---
change_id: gated-server-deploy
title: Gated server deploy
status: archived
created: 2026-11-09
updated: 2026-11-09
archived_at: 2026-11-09T21:09:39Z
---

## Notes

**Roadmap foundation F-02** (`### F-02` in `context/foundation/roadmap.md`): the server is prepared, and a change merged to `main` reaches it only after the automatic checks pass (PRD FR-012, NFR "Digest dociera do skrzynki w piątek do 9:00"; unlocks S-07). Run `2026-11-09-f02-f03`, change 1 (`context/runs/2026-11-09-f02-f03/agent-contract.md`, Run-specific notes § Change 1).

**The run cannot reach the outcome alone.** It builds the workflow, the server-side deploy entry point and the runbook, proven statically and locally; the deploy goes live only after the maintainer installs the server side, sets the secrets and the enabling variable, and does a first real deploy plus a rollback drill (`[human]` rows). Hence the contract's archive rule: at archive F-02 becomes `in-progress` (Backlog note says what is left), never `done`; S-07 stays `proposed`. The plan states this in an "Archive handling (roadmap)" section.

Checked on `feat/gated-server-deploy` at `8951b9a` (= `main`) on 2026-11-09.

### Maintainer's design (starting point — binding unless research proves it impossible)

From the contract, Change 1 (2026-11-09, chat). Not this step's decision; recorded so research and plan start from it.

- **Workflow `Deploy`**, modelled on CoiledSpring's `.github/workflows/deploy.yml`. Triggers: `on: status`, filtered to context `ci-local`, state `success`, sha = `main`'s head; plus `workflow_dispatch` with a full 40-hex `sha` input (deploy or roll back). CI stays local (`scripts/ci-local.sh`); Actions minutes are spent only on deploy.
- **One job:** build + push `ghcr.io/vince307/ai-digest:<sha>` with the job's own `GITHUB_TOKEN`; join the tailnet (`tailscale/github-action`, pinned by commit sha like CoiledSpring); ssh to the server; hand the SAME short-lived `GITHUB_TOKEN` to the server's pull through stdin (never argv, never stored); pull exactly that sha; set `APP_TAG` in `/opt/ai-digest/deploy.env`; verify; log the server out. No PAT anywhere, no permanent registry credential on the server.
- **Open decision for research + plan:** a broad `deploy` account with Docker access (CoiledSpring's shape; Docker group ≈ root) vs a NARROW forced command for the deploy job, modelled on `ad-ops` / `ad-ops-root` (fixed image name, 40-hex sha only, token from stdin). To be recorded chosen / rejected / why under `## Autonomous decisions` by the step that decides it.
- **Safety gate:** the workflow is live on `main` the moment it merges, and the ship step posts a green `ci-local` on the merge sha, which fires `on: status`. Until the maintainer has installed the server side and set the secrets, a run must do nothing harmful: the job is gated (e.g. repo variable `DEPLOY_ENABLED == 'true'`, unset by default) so it is **skipped, not failed half-way**. Proven without dispatching: static checks (actionlint in Docker if available, a test that parses the YAML and asserts the condition); never `gh workflow run`.
- **`[human]` rows** (maintainer, after merge): Tailscale auth key / OAuth client for Actions, the deploy ssh key, repo secrets + the enabling variable, re-installing ops / the deploy account on the server as root, the first real deploy and a rollback drill. `deploy/README.md` gets the section a human follows.
- **Profile:** `DEPLOY_CMD` / `DEPLOY_WATCH_CMD` / `PROD_VERIFY_CMD` stay unchanged in this run; the plan proposes their values as a "Profile change:" note in the handoff, not an edit of `autonomous-run.md`.

### Roadmap claims against the repo

The `### F-02` block was written 2026-11-06 and touched 2026-11-09 (risk line, F-03 split). Since then: S-01, S-02, `vps-agent-ops`, `ci-local` (+ reuse-allowlist, pending-recovery), `server-transcript-probe` (F-01) shipped.

| Roadmap claim (plan time) | Repo now | Correction |
|---|---|---|
| Outcome: "serwer jest przygotowany" | Server partly prepared by `vps-agent-ops`: `ad-ops` forced-command account (`deploy/ops/ad-ops`, `ad-ops-root`: `help`, `status`, `probe-transcripts`), `/opt/ai-digest/deploy.env` with `APP_TAG` (`2853e38…`, runbook § 12 result table), image pulled by hand (§ 6). Runbook § 7 (`secrets.env`, `/opt/ai-digest/root`, `sources.yaml`) is still open on the server | **1.** "Prepared" here means: a deploy identity on the server (account or narrow forced command, open decision) + a deploy entry point that owns `deploy.env`. § 7 secrets are not needed to deploy an image (no engine run); they stay S-07's / the maintainer's. The plan must not count § 7 as part of F-02's outcome unless the verify step runs the engine |
| Outcome: "tylko po przejściu automatycznych sprawdzeń" | The checks are the local `ci-local` commit status (`scripts/ci-local.sh`, jobs `gate`, `ops-check`, `image`), posted with the maintainer's `gh` token; workflows `CI` and `Image` are `workflow_dispatch`-only. No branch protection (private repo, free plan) | **2.** "Checks passed" = a `ci-local` `success` status on `main`'s head sha, not an Actions `workflow_run` (CoiledSpring's trigger). Research must confirm that a status posted by a user token fires `on: status` (events made with `GITHUB_TOKEN` do not), and that `on: status` fires for every status on every commit, so the filter (context, state, sha = main tip) is mandatory |
| Prerequisites: F-01 | F-01 `done` (roadmap At a glance; result § 12: both mechanisms `blocked` on the server; workaround is F-03) | **3.** Prerequisite met. F-02 does not depend on F-03; F-03's re-probe needs a new image on the server, which F-02 (once live) or a manual § 6 pull provides |
| Parallel with: F-03, S-01, S-02, S-03…S-08 | S-01, S-02 `done`; S-03 needs F-03; this run does F-02 then F-03 serially | **4.** In practice nothing runs in parallel in this run (contract: one slice at a time) |
| Blockers: — | Real deploy needs maintainer-only inputs: Tailscale OAuth client / auth key for Actions, a deploy ssh key, repo secrets, the enabling variable, root install on the server. The run may not create keys, secrets or variables (contract) | **5.** No blocker for building it; a hard blocker for the outcome. Becomes `[human]` rows; F-02 ends `in-progress` at archive |
| Unknowns: — | Open by the contract: broad `deploy` account vs narrow forced command. Also unknown: what "verify" means for an engine that has no long-running service (no HTTP health, unlike CoiledSpring's `/api/ready`) | **6.** Two unknowns for research: the account shape, and the verify step (candidates: image present + `docker image inspect` digest, a `--version`/smoke run of the image, `ssh ad-ops status` reading the new `APP_TAG`) |
| Risk: "Bramka powstaje przed automatycznym wdrożeniem, żeby zła zmiana nie zepsuła piątkowego runu" | No Friday run exists yet (S-07); nothing on the server runs the engine on a schedule | **7.** Today a bad deploy breaks nothing scheduled; the new risk is the reverse one: the workflow firing before the server side exists. Hence the `DEPLOY_ENABLED` gate (skip, not fail). Rollback = `workflow_dispatch` with the previous sha; whether `deploy.env` keeps `LAST_GOOD_TAG` (CoiledSpring) is a plan decision |
| Baseline "Deploy / infra: absent — nie ma `.github/` ani konfiguracji serwera" | `.github/workflows/ci.yml` (`CI`, dispatch-only), `image.yml` (`Image`, dispatch-only; `publish` pushes `ghcr.io/vince307/ai-digest:<sha>`; job `image` unreachable, "kept until F-02 reworks the delivery"), `Dockerfile` (`USER node`, entrypoint `tsx src/core/cli.ts`), `scripts/image-smoke.sh`, `scripts/prod-current-sha.sh` + `prod-common.sh`, `deploy/README.md` § 1–12, `deploy/ops/*` with `install-ops.sh` and its container test | **8.** F-02 builds on these: the Deploy job reuses `Image`'s pinned build actions and smoke; `ad-ops-root`'s `read_tag` / `deploy.env` conventions; `install-ops.sh` (if the narrow forced command is chosen it extends this installer). `Image` gets retired or reworked (follow-up below) |
| `tech-stack.md`: `ci_default_flow: auto-deploy-on-merge` "przez GitHub Actions" | CI moved to the Mac (`ci-local`); only deploy uses Actions | **9.** Consistent with the maintainer's design (deploy in Actions, CI local). `tech-stack.md` is skill-owned; not edited here |
| At a glance F-02 status `ready` | — | **10.** Not changed by this step (`/10x-new` does not edit the roadmap; precedent: `/10x-plan` sets `planning`, the archive step sets `in-progress` per contract) |

### Migration (profile § 4)

**None expected.** The deploy touches the image registry, the server's `/opt/ai-digest/deploy.env` and ops scripts; it does not change `src/core/db/migrations`. Migrations still apply when the CLI opens the database (profile § 2), i.e. on the first engine run after a deploy (S-07), and must stay forward-only (a rollback restores the image, not the schema — same rule as CoiledSpring's `deploy.sh`). Would change: the plan deciding the verify step opens the real database on the server.

### Design binding (profile § 6)

None: no UI (phase 1 CLI). Runbook additions in Polish; workflow/scripts/comments in English.

### Follow-ups triggered by this slice

Grep of `context/archive/*/follow-ups/review-fixes.md` for `Trigger:` naming F-02 / gated-server-deploy / deploy:

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-08-vps-agent-ops` #3 "`deploy.sh`, `deploy.env`, retention and registry pull" | F-02 | **In scope, core.** The deploy entry point owns `deploy.env` (`APP_TAG`, plan decides `LAST_GOOD_TAG`); the pull uses the job's `GITHUB_TOKEN` via stdin into a throwaway `DOCKER_CONFIG` (runbook § 6 pattern, the maintainer's design), never root's default config. Retention (CoiledSpring `KEEP_IMAGES`) on disk: in scope (1.15–1.7 GB per image). GHCR-side retention: plan decides; probably a runbook note, since the run may not touch GHCR |
| `2026-11-08-vps-agent-ops` #4 "Close the `better-sqlite3` prebuild follow-up" | F-02 | **In scope, trivial.** The engine runs only in the image; `scripts/image-smoke.sh` ("better-sqlite3 loads") is the evidence. Close both it and `2026-11-07-first-video-fetch` "Confirm the server's `better-sqlite3` prebuild" (Trigger F-02) at archive |
| `2026-11-07-first-video-fetch` "Confirm the server's `better-sqlite3` prebuild" | F-02 | Same as above: closed by the image smoke, with a pointer |
| `2026-11-08-vps-agent-ops` #6 "Engine uid on the shared VPS" (uid 1000 = CoiledSpring's `deploy`) | F-02 | **Out of scope, re-trigger S-07.** The follow-up says "when F-02 schedules the engine"; in the current roadmap scheduling is S-07, and F-02 only delivers the image (no data mount). The plan must still not make it worse: if a `deploy`-style account is created, it must not reuse uid 1000 or chown `/opt/ai-digest/root` |
| `2026-11-07-first-video-fetch-review` #3 "Cron line needs no `cd`" | F-02 | **Out of scope, re-trigger S-07.** No cron/timer in F-02; the runtime is a systemd timer + `docker run` (S-07) |
| `2026-11-08-ci-local` "Retire or rework the Image workflow when F-02 delivers images" | F-02 | **In scope.** Its premise ("deliver images from the Mac, CoiledSpring's deploy-local pattern") is superseded by the maintainer's design (build + push in the Actions Deploy job). `Image` then duplicates `Deploy`'s build: plan decides retire vs keep as dispatch-only fallback (and updates profile § 5's "Image workflow" row via a "Profile change:" note, runbook § 6, `AGENTS.md`) |
| `2026-11-08-ci-local` "Run the image smoke with a reduced environment (impl-review F4)" | F-02 (reworks image delivery and the smoke), or a non-trusted commit | **Adjacent, plan decides; lean out.** F-02 does not change `scripts/ci-local.sh` `job_image`; the Deploy job runs `image-smoke.sh` on a GitHub runner, where the maintainer's environment is absent. Carry it forward unless the plan touches `job_image` |

Adjacent, not matched by trigger:
- `2026-11-08-ci-local-pending-recovery` "Remaining parts of 'Harden the signal and lock windows'" (Trigger: a success overwritten by `error`) — relevant because the Deploy trigger reads the `ci-local` state: a success later overwritten by `error` would already have fired a deploy. Note for research; not in scope.
- Memory/runbook note: a GHCR PAT `ai_digest_pull` was once used for the manual pull; the maintainer's design ends PAT use. Revoking it is the maintainer's.

## Autonomous decisions

- **Next step.** Chosen: `/10x-research gated-server-deploy`. Rejected: `/10x-plan` (skill default), `/10x-frame`. Why: the step prompt fixes it, and the design has open technical questions that need evidence first (does a user-token status fire `on: status`; event payload fields for the main-tip filter; account shape; what "verify" means without a service; Tailscale action pin; actionlint in Docker). Would change: nothing within this run.
- **Title.** Chosen: `Gated server deploy` (from the change-id; no intent argument passed). Would change: an intent string in the invocation.
- **Roadmap status.** Chosen: no roadmap edit in this step. Rejected: `planning` now. Why: `/10x-new` does not edit the roadmap; the repo's precedent has `/10x-plan` set `planning`; the contract fixes `in-progress` at archive. Would change: the orchestrator instructing a status edit at identity time.
- **Design recorded, not reopened.** Chosen: the contract's Change 1 design verbatim as the starting point; the only open choice (broad account vs narrow forced command) is left to research + plan as the contract says. Rejected: deciding it here. Why: identity step; it needs evidence (CoiledSpring's `deploy` user shape, what `install-ops.sh` can extend). Would change: research proving `on: status` cannot be triggered by `ci-local` (then a recorded decision on an alternative trigger).
- **Follow-up scope.** Chosen: in — vps-agent-ops #3, #4 (+ the better-sqlite3 one), ci-local "Retire or rework Image"; out (re-triggered to S-07) — uid, cron `cd`; adjacent/lean out — reduced-env smoke. Why: F-02 delivers an image to the server and owns `deploy.env`; it does not schedule or run the engine. Would change: the plan choosing an engine run as the verify step (then uid #6 comes in).
- **Language.** English change artifacts (worked examples are English); runbook additions in Polish. Would change: a rule asking for Polish change artifacts.
