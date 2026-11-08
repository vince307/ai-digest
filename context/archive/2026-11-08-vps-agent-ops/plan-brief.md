# VPS Agent Ops and Engine Image — Plan Brief

> Full plan: `context/changes/vps-agent-ops/plan.md`
> Research: `context/changes/vps-agent-ops/research.md`

## What & Why

The autonomous run needs to reach the shared Hostinger VPS through a narrow access that the server itself enforces, and the engine needs an image the server can run. Roadmap F-01 (the transcript probe on the server) depends on both, and the roadmap does not show that dependency yet. This change mirrors CoiledSpring's VPS integration under its own names. It stops at an open PR, and the maintainer installs it as root after the merge.

## Starting Point

Nothing exists yet: no `deploy/`, `scripts/` or `Dockerfile`, and workflow `CI` has one job, `gate`. The engine is a `tsx src/core/cli.ts` CLI that can already run against a mounted root (`AI_DIGEST_ROOT`). CoiledSpring's `ops`/`cs-ops` account already lives on the same VPS and must stay untouched.

## Desired End State

- A forced-command account `ad-ops` with three commands: `help`; `status`, which prints `app_tag=<sha>`; and `probe-transcripts`, which refuses until F-01.
- An idempotent install script for that account, proven in an Ubuntu 24.04 container next to a fake CoiledSpring setup.
- `scripts/prod-current-sha.sh`, ready for the profile slot `PROD_CURRENT_SHA_CMD`.
- A `linux/amd64` engine image with Node 22, pnpm 12, yt-dlp and the Claude CLI. A new workflow `Image` checks it on PRs and pushes `ghcr.io/vince307/ai-digest:<sha>` after `CI` succeeds on `main`.
- A Polish runbook whose last step fills the profile slot.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Image build placement | Separate workflow `Image`, not a job in `CI` | Preflight reads only `CI`, so a registry failure must not turn main red | Research |
| `Image` on PRs | Paths-filtered `ops-check` (shellcheck + container test) and a build plus smokes without push | Gives this PR a real Linux proof without touching `CI` | Plan |
| Gate scope | Vitest `include` widened to `deploy/**` and `scripts/**` | Script tests join `gate` locally and in CI | Plan |
| Account names | User `ad-ops`, `ad-ops-root`, `ai-digest-ops` sudoers, `61-ai-digest-ops.conf`, tag `ad-ops` | Same VPS as CoiledSpring's `ops`: separate revocation and audit | change.md |
| Server layout | `/opt/ai-digest/{deploy.env, secrets.env, root/}` | One owner per file; the root script reads only non-secret state | Plan |
| `probe-transcripts` before F-01 | Exit 1 with an F-01 message; any argument exits 2 | A valid but unimplemented command, not bad usage | Research → Plan |
| `PROD_CURRENT_SHA_CMD` | Script shipped, env slot left empty, filled by the runbook's last step | Setting it now would FAIL every preflight until the install | Research |
| Image contents | `node:22.22.3-bookworm-slim`, `npm i -g pnpm@12.18.0`, `yt-dlp_linux` 2026.10.26 via `ADD --checksum`, `@anthropic-ai/claude-code@2.1.319`, `USER node`, tsx entrypoint | Pinned, no `curl \| bash`, no Python | Research |
| Action pinning in `image.yml` | Commit sha with a version comment | The job holds a `packages: write` token | Research → Plan |
| Rule-file roots | Add `deploy` to profile § 10 / `RULE_PATH_ROOTS` | Otherwise AGENTS.md's `deploy/…` references go unchecked | Plan |

## Scope

**In scope:**

- `deploy/ops/` (shim, root script, installer, container test) and `scripts/prod-common.sh` + `prod-current-sha.sh`, with Vitest tests;
- `Dockerfile`, `.dockerignore`, `docker/yt-dlp.conf` and `.github/workflows/image.yml`;
- `deploy/README.md`;
- profile § 5, § 8, § 10 and env; `AGENTS.md`; follow-ups.

**Out of scope:**

- `deploy.sh`, timer, deploy workflow, `DEPLOY_*`/`PROD_VERIFY`/`PROD_ROLLBACK` (F-02);
- the probe logic (F-01);
- any server or registry contact from the run;
- `CI` edits, the Agent SDK, roadmap edits, `.claude/` edits.

## Architecture / Approach

Mac (`scripts/prod-current-sha.sh`) → `ssh ad-ops status` over the tailnet → sshd `Match User ad-ops` `ForceCommand /usr/local/sbin/ad-ops` → the shim validates characters and word count → `sudo -n /usr/local/sbin/ad-ops-root` (the only sudo rule) → the allowlist reads `/opt/ai-digest/deploy.env` and runs `docker image inspect`. The image is a one-shot CLI: `docker run --env-file secrets.env -v /opt/ai-digest/root:/srv/ai-digest ghcr.io/vince307/ai-digest:<sha> fetch`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Ops scripts test-first (`tdd`) | Shim, allowlist, current-sha script, spawn tests in `gate` | Bash 3.2 vs CI Bash differences; spawn-test timeouts |
| 2. Install script + container test (`impl`) | Idempotent root installer, Ubuntu proof with CoiledSpring fixture | Drop-in `Match` leaking to other users (settled by `sshd -T`) |
| 3. Image + workflow `Image` (`impl`) | Dockerfile, smokes, PR-checked and main-pushed workflow | `ADD --checksum` with a variable URL; Docker denied to the phase agent |
| 4. Runbook, profile, rules, sweep (`impl`) | Polish runbook, profile § 5/§ 8/§ 10, AGENTS.md, 5 follow-ups | Runbook gaps that only the live install reveals |

**Prerequisites:** Docker locally (sandbox disabled); `gh` for action shas; the release `SHA2-256SUMS` of yt-dlp 2026.10.26.
**Estimated effort:** 4 phase sessions, plus maintainer time on the server after the merge.

## Open Risks & Assumptions

- The GHCR push, the classic PAT pull, real sshd and tailnet are provable only after the merge, by the maintainer (`[human]` rows 4.8–4.17).
- yt-dlp's `--js-runtimes node` path and whether ffmpeg is needed are F-01's to confirm.
- If a phase agent is denied Docker, the orchestrator runs the named commands with the sandbox disabled before the phase commits.

## Success Criteria (Summary)

- The local gate is green with the new spawn tests. The container test and the image smokes pass locally, and workflow `Image` is green on the PR head.
- After the merge, following the runbook gives `ssh ad-ops status` printing `app_tag=<merge sha>`, with every other command refused, and CoiledSpring's `cs-ops` still working.
- `PROD_CURRENT_SHA_CMD` is set only after that live proof, so no preflight fails in between.
