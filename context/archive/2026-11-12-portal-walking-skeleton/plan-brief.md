# Portal walking skeleton (M-2 F-01) — Plan Brief

> Full plan: `context/changes/portal-walking-skeleton/plan.md`
> Research: `context/changes/portal-walking-skeleton/research.md`

## What & Why

Phase 2 of AI Digest is a web portal on the same server, engine and database. F-01 puts an **empty** portal (no data)
on the shared server, deployed by the engine's existing `ci-local` → `Deploy` → verify route, ready to answer at a
public HTTPS address once the maintainer does the root steps. S-01 (login link) needs a working address; every later
slice needs the production verify path. The gate also gains a format check and a production-dependency audit.

## Starting Point

`src/app/` is the untouched Next.js template; the image is a one-shot CLI (`tsx src/core/cli.ts`) run by systemd timers
through `ai-digest-run.sh`; the deploy only pulls an image and writes `APP_TAG`; verify reads `app_tag`/`image_present`
from `ssh ad-ops status`. The shared host has no public listener (CoiledSpring is tailnet-only, UFW denies incoming).

## Desired End State

The image carries `/app/portal` (Next standalone); a never-auto-enabled `ai-digest-portal.service` runs it on
`127.0.0.1:3100`, hardened and capped (512 MB, 1 CPU); each deploy restarts an active portal and waits for health;
`ad-ops status` reports the portal's tag and health and `prod-verify.sh` requires them only when the portal is enabled.
The repo holds a domain-free Caddy config and a runbook § 16; after the maintainer's DNS/Caddy/UFW/enable steps the
kit-styled empty page answers over HTTPS. The gate runs Prettier (portal code) and `pnpm audit --prod` via a wrapper.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Ingress | Caddy on the host, bound to the public IPv4, UFW 80/443 | DNS stays at the registrar, Docker would bypass UFW, Funnel has no custom domain | Research / Plan D1 |
| Image | One image, second entrypoint `/app/portal` | One pull, label check, prune and tag path | Research / Plan D2 |
| Runner | `portal` mode of `ai-digest-run.sh` | `APP_TAG` parsing stays in one place | Plan D3 |
| Deploy | Restart + 60 s health wait before `prune`; unhealthy → deploy fails → rollback | The run's rollback path covers a broken portal | Plan D4 |
| Verify | Portal checked only when enabled; missing lines pass with a notice | Server keeps old scripts until the maintainer reinstalls | Research / Plan D5 |
| Browser test | Deferred to before S-01 | E2E=off, `/10x-e2e-setup` is interactive | change.md / Plan D6 |
| Login | Public empty page + `/api/health` until S-01 | Nothing to protect yet; owner confirms (`[human]`) | Plan D7 |
| Prettier | `src/app` only, width 120, `format:check` script | Avoids reformatting ~300 engine/doc files | Research / Plan D8 |
| Audit | Own wrapper, registry error = exit 3, CI-only | An outage must not pass, nor block local commits | Plan D9 |
| Ports | 3100 server/gate, 3101 visual; 3000, 4321 protected | Avoid Next default and CoiledSpring | Research / Plan D10 |

## Scope

**In scope:** health-check fixes 2–6 and follow-up #1 (release-age excludes); kit tokens/fonts/mark, empty root page,
`/api/health`, standalone output, local smoke script; image stage and smoke; portal unit + wrapper mode + installer;
deploy restart, status lines, verify rule; Caddy template, runbook § 16, AGENTS.md, profile §§ 2/3/6/9, follow-ups.

**Out of scope:** Playwright; login/session/data/DB/volume; any root action on the server; requests to the public
address; `deploy.yml` changes; Prettier on the engine; a second image; CoiledSpring files.

## Architecture / Approach

Browser → Caddy (host, public IPv4, ACME) → `127.0.0.1:3100` → container `ai-digest-portal` (image `APP_TAG`,
`node server.js` in `/app/portal`, read-only, no secrets) supervised by systemd. `Deploy` → `ad-deploy-root
cmd_deploy` writes `APP_TAG`, `try-restart`s the unit, waits for Docker health. The run proves production only through
`ssh ad-ops status` (`portal_tag`, `portal_health`) read by `prod-verify.sh`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Gate hygiene (impl) | Prettier + audit in the gate, bumps, `@types/node@22`, `.editorconfig` | pnpm release-age refusing a fresh version |
| 2. Portal shell (impl) | Kit layer, empty page, health route, standalone, `portal-local.sh` | Tailwind v4 kit CSS through the Turbopack loader |
| 3. Portal in the image (impl) | `portal-build` stage, `/app/portal`, image smoke under server flags | Standalone + pnpm layout under `--read-only` |
| 4. Server unit (tdd) | `ai-digest-portal.service`, `ai-digest-run portal`, installer | Long-running mode inside a oneshot-oriented wrapper |
| 5. Deploy + verify (tdd) | Restart + health wait, status lines, verify rule | Verify must stay green with old server scripts |
| 6. Ingress, docs, sweep (impl) | Caddy config, runbook § 16, AGENTS/profile, follow-ups, `[human]` rows | Domain must never enter the repo |

**Prerequisites:** branch `feat/portal-walking-skeleton`; Docker and `gh` on the Mac (sandbox disabled); `designs/`
present locally (copied files land in `src/`/`public/`).
**Estimated effort:** ~6 agent sessions; the live HTTPS proof is the maintainer's after the merge.

## Open Risks & Assumptions

- A never-enabled or disabled portal passes verify with a notice (accepted; follow-up for a Friday-check alarm).
- `tailscale serve` on the tailnet 443 vs Caddy: avoided by binding Caddy to the public IPv4; maintainer checks `ss`.
- Host RAM unknown (KVM 2 assumed ~8 GB); the maintainer confirms with `free -h`.
- Nine `[human]` rows (6.9–6.17): three literal-text deviations to confirm, then DNS, Caddy, UFW, reinstall, enable, proofs.

## Success Criteria (Summary)

- The run merges and deploys F-01 with `prod-verify.sh` exit 0 while the portal is not yet installed.
- After the maintainer's § 16 steps, `https://<domena portalu>/` shows the kit-styled empty page and the next deploy
  restarts the portal on the new sha (`portal_tag` in `ad-ops status`).
- The gate fails on unformatted portal code and on a high/critical production advisory.
