# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-research` step: `research.md` answers the five slice questions (ingress, run model, deploy
restart + verify, gate fixes, local verification) and proposes six coarse phases; `change.md` is `preparing`. The one
thing the next agent must not get wrong: `prod-verify.sh` must treat a missing or disabled portal as "not enabled →
pass", because the server keeps the old `ad-ops-root` until the maintainer reinstalls `deploy/` — a hard portal
requirement would fail the run's own deploy verify before that.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | 2 on the branch after this step (`docs(portal-walking-skeleton): change identity (autonomous run)`, `docs(portal-walking-skeleton): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit (three files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-walking-skeleton/research.md` | Research: ingress options + recommendation (Caddy on host), one-image run model, unit, limits, deploy restart, `ad-ops status` portal lines, verify rule, gate fixes 2–6 + follow-ups, port 3100, design binding, proposed phases, open questions |
| `context/changes/portal-walking-skeleton/change.md` | Frontmatter only: `status: new → preparing`, `updated` (metadata guard) |
| `context/changes/portal-walking-skeleton/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-walking-skeleton` |
| `ssh ad-ops status` (allowlisted, read-only) | `app_tag=89a02d1…`, `image=ghcr.io/vince307/ai-digest`, `image_present=yes`, `proxy_file=set` — no listener info available through the allowlist |
| CoiledSpring read-only (`deploy/README.md`, `bootstrap.sh`, `compose.yml`) | UFW deny incoming + `allow in on tailscale0`; `tailscale serve --bg 4321`; publish `127.0.0.1:4321` only; no reverse proxy; M-3 plans a public subdomain later |
| Next.js docs spot check (`01-getting-started/15-route-handlers.md` § With Cache Components; `02-route-segment-config/index.md` v16.0.0 row; `02-guides/self-hosting.md` § Environment Variables) | confirmed as cited in `research.md` |
| `deploy/ops/ad-ops-root` `cmd_status`, `scripts/prod-verify.sh`, `ad-deploy-root` `smoke`, `deploy.yml` build | read; as cited |
| Lint / typecheck / Vitest / build | not run: research-only step, no code changed (baseline on main `89a02d1` inherited from the contract, unverified here) |
| Background processes | none started (four read-only subagents, all finished) |

## 4. Next command

`/10x-plan portal-walking-skeleton`

## 5. Open

- **ARTIFACT GAP (carried):** profile `context/foundation/autonomous-run.md` §§ 3, 6, 9 say "none" (no ports, no
  design source). Research proposes gate/visual port **3100** and `designs/` as § 6 source; the plan records it as a
  profile change and a `--setup` refresh before S-01 confirms it (owner/interactive, not this run).
- **DESIGN-GAP:** no kit view for an empty root page (`designs/docs/SCREENS.md`); recorded in `change.md`.
- Human checklist (future `[human]` Progress rows; maintainer, runbook new §): check hPanel firewall and `ss -tlnp`
  for :80/:443; create the DNS record for „domena portalu”; install Caddy (apt), copy the site file, set the domain
  in a root-owned drop-in, `default_bind` the public IP; `ufw allow 80/tcp` + `443/tcp`; reinstall `deploy/` in the
  § 15 window; enable + start `ai-digest-portal.service`; prove HTTPS + CoiledSpring `.ts.net` still answers +
  `prod-verify.sh <sha>` exit 0.
- Open questions (research § Open Questions): `pnpm audit` exit/JSON for registry error vs finding; standalone +
  pnpm layout under `--read-only` (`.next/cache` tmpfs?); host RAM / `tailscale serve` 443 bind; pnpm 12
  `minimumReleaseAge` default.
- Follow-ups: `2026-11-12-source-health-and-blog-fixes` #1 in scope; `2026-11-11-observability-fixes` #11 triggered
  by the `scripts/ci-local/gate.sh` edit (take the new-step tests only); #14 / `markdown-weekly-digest` #7 already
  closed; `2026-11-08-vps-agent-ops` #6 (uid 1000) stays open — F-01 mounts no volume; decide with the first DB use.
- Accepted risk to record in the plan: a portal the maintainer never enables (or disables) passes `prod-verify.sh`
  with a notice (`scripts/prod-verify.sh`, new portal rule).

## 6. Autonomous decisions

1. **Ingress = Caddy on the host, bound to the public IPv4, UFW 80/443.** Rejected: Cloudflare Tunnel (zone must
   sit on Cloudflare; owner input says DNS is at the registrar), Tailscale Funnel (no custom domain; shared node name
   with CoiledSpring's private UI), Caddy in Docker (bypasses UFW, breaks the `127.0.0.1:` rule), nginx+certbot (same
   exposure, more parts). Would change: owner moves the zone to Cloudflare (→ tunnel, no open ports), or CoiledSpring
   installs a proxy first (→ add a site block there).
2. **One image, second entrypoint** (`/app/portal` in the existing last stage). Rejected: second image/target (doubles
   pull, label check, smoke, prune, `deploy.env`). Would change: image size or build time becoming a problem in phase 3.
3. **Verify via `docker inspect` (image tag + Docker health) through `ad-ops status`, no sha in any HTTP response.**
   Rejected: a public `/api/version` read by host curl (leaks state without login, curl presence on host unverified).
   Would change: a need for request-level proof (then a loopback-only route read by `ad-ops-root`).
4. **Prettier scope = portal code only** (`.prettierignore` for engine, ops, docs). Rejected: `--check .` (~300 files
   reformatted). Would change: a maintainer decision to format the whole repo in one slice.
5. **Port 3100** for the server loopback publish and the local gate smoke. Rejected: 3000 (Next default, likely the
   maintainer's dev port), 4321 (CoiledSpring). Would change: the `--setup` refresh naming a protected port 3100.
6. **Portal uid = image uid 1000, no volume in F-01**; follow-up #6 left open. Would change: F-01 needing the DB.
