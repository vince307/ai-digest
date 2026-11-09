# Gated server deploy (F-02) — Plan Brief

> Full plan: `context/changes/gated-server-deploy/plan.md`
> Research: `context/changes/gated-server-deploy/research.md`

## What & Why

A merged change must reach the server only after the automatic checks pass (roadmap F-02, PRD FR-012; unlocks the
Friday run S-07). The checks are the local `ci-local` commit status, so a GitHub workflow `Deploy` listens for a
green `ci-local` on `main`'s tip and delivers exactly that image to the server — but stays inert until the maintainer
enables it.

## Starting Point

Images reach GHCR only through the dispatch-only `Image` workflow; the server's `deploy.env` (`APP_TAG`) is written by
hand with a PAT (runbook § 6). The server has one narrow account, `ad-ops` (forced command → one sudo rule →
`ad-ops-root`, read-only). No actionlint in the gate.

## Desired End State

`deploy.yml` builds, smokes and pushes `ghcr.io/vince307/ai-digest:<sha>`, joins the tailnet and calls a new narrow
account `ad-deploy` that pulls with the job's read-only token from stdin, verifies the image on the server and only
then writes `APP_TAG`. Every job is skipped while `DEPLOY_ENABLED` is unset. The maintainer has a runbook § 13 and a
`prod-verify.sh` to finish the setup.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Trigger | `on: status` (ci-local, success, sha == main tip, re-checked) + dispatch of a main commit | CI is local; status events from the maintainer's token fire workflows | Contract / Research |
| Safety gate | `vars.DEPLOY_ENABLED == 'true'` first in every job `if` | Skipped, not failed, until enabled; proven by a YAML test, not a dispatch | Contract / Research |
| Jobs | `build` (`packages: write`) → `deploy` (`packages: read`) | Only a read token reaches the server; deviation from "one job" → `[human]` confirm | Research / Plan |
| Server identity | New `ad-deploy` forced command + `ad-deploy-root` | Docker group ≈ root on a VPS shared with CoiledSpring; agent key must not deploy | Research / Plan |
| Verify | inspect + revision label + offline smoke before writing `APP_TAG` | No service to health-check; a bad image never becomes `APP_TAG` | Plan |
| `deploy.env` | `APP_TAG` + `PREV_TAG`, atomic, parsed not sourced; `KEEP_IMAGES=3` | Rollback target recorded; disk bounded | Plan |
| `Image` workflow | Kept as fallback, dead job removed; retire after first real Deploy | F-03 may need an image before Deploy is enabled | Plan |
| actionlint | `rhysd/actionlint:1.7.7` in `ci-local` `ops-check` | Workflow proof becomes part of the gate | Research / Plan |

## Scope

**In scope:** `deploy/ops/ad-deploy*`, installer + container test, `.github/workflows/deploy.yml`, `image.yml` trim,
actionlint in `ci-local`, `scripts/prod-verify.sh`, runbook § 13, `AGENTS.md`, follow-ups.

**Out of scope:** any server, secret, variable or GHCR action by the run; engine runs/timer (S-07); `job_image`;
GHCR retention; editing the profile (a "Profile change:" note instead).

## Architecture / Approach

`ci-local success` → `Deploy.build` (tip check, build, smoke, push) → `Deploy.deploy` (tailscale `tag:ci`, ssh
`ad-deploy@server deploy <sha>` with token on stdin → sudo → `ad-deploy-root`: lock, throwaway `DOCKER_CONFIG`
login/pull/logout, verify, write `deploy.env`, prune) → `ssh … status` must show the sha.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. ad-deploy scripts (tdd) | Server entry point, dry-run tested | Token leaking into argv/logs |
| 2. Installer (impl) | Account, sudo, sshd, guard; stdin-through-sudo proof | `use_pty` swallowing stdin |
| 3. Workflow (tdd) | `deploy.yml` + YAML test + actionlint in gate; `Image` trimmed | Gate missing on a job |
| 4. Verify + runbook (tdd) | `prod-verify.sh`, § 13, docs, seam sweep, `[human]` rows | Runbook order wrong for the maintainer |

**Prerequisites:** F-01 done; Docker locally (container test, shellcheck, actionlint).
**Estimated effort:** ~4 implement sessions; the real deploy waits for 9 `[human]` rows.

## Open Risks & Assumptions

- `GITHUB_TOKEN` accepted by GHCR from the server (undocumented; CoiledSpring relies on it) — first real deploy proves it.
- GHCR login as the constant user `vince307` with the job token.
- Every status creates a (skipped) Deploy run — Actions list noise.

## Success Criteria (Summary)

- With `DEPLOY_ENABLED` unset, nothing runs on any event (YAML test + actionlint in the gate).
- After the maintainer's § 13, a merge with green `ci-local` puts that sha in `APP_TAG`, and `prod-verify.sh <sha>` exits 0.
- At archive F-02 is `in-progress`, not `done`, until the first deploy and rollback drill.
