---
date: 2026-11-12T20:36:18+0100
researcher: Claude (autonomous run 2026-11-12-f01-f02, research step)
git_commit: 981231d6a3dec9f6955032a918730600d19aed0d
branch: feat/portal-walking-skeleton
repository: ai-digest
topic: "F-01 portal-walking-skeleton: public ingress, run model, deploy restart and verify, gate fixes, local verification"
tags: [research, portal, nextjs, deploy, ingress, caddy, systemd, ci-local, health-check]
status: complete
last_updated: 2026-11-12
last_updated_by: Claude (autonomous run 2026-11-12-f01-f02)
---

# Research: F-01 `portal-walking-skeleton`

**Date**: 2026-11-12T20:36:18+0100
**Researcher**: Claude (autonomous run, research step; four read-only workers + spot checks by the main agent)
**Git Commit**: `981231d` (branch head; `main` at `89a02d1`)
**Branch**: `feat/portal-walking-skeleton`
**Repository**: ai-digest

## Research Question

From `change.md` (claim table, open unknowns, triggered follow-ups) and the step prompt:
(a) public HTTPS ingress for a custom subdomain (DNS at the registrar's panel) on a shared server whose firewall
denies all incoming and whose other project (CoiledSpring) is tailnet-only; (b) how the portal runs (image, unit,
limits, bind, uid, no DB); (c) how `Deploy` restarts it and how `prod-verify` proves the portal runs the deployed
sha without any new smoke against production; (d) placement of health-check fixes 2–6 and the triggered
follow-ups; (e) how phase gates verify the portal locally without a profile port; plus a coarse phase shape.

## Summary

- **Ingress — recommend Caddy on the host (apt), bound to the public IPv4 only, UFW `allow 80,443/tcp`,
  reverse-proxying the subdomain to `127.0.0.1:3100`.** Cloudflare Tunnel needs the zone on Cloudflare (DNS stays at
  the registrar → not available without a nameserver move), Tailscale Funnel cannot serve a custom domain and shares
  the node name with CoiledSpring's private UI, Caddy-in-Docker bypasses UFW, nginx+certbot is the same exposure
  with more moving parts. Every server piece (Caddy install, site file, domain value, UFW rules, DNS record, unit
  enable) is a maintainer runbook step; the repo carries a domain-free site template.
- **Run model — one image, a second entrypoint.** A builder stage runs `next build` with `output: "standalone"`;
  the runtime stage (still the LAST, default target) gains `/app/portal` (standalone server + `.next/static` +
  `public`). The engine entrypoint, `deploy.yml`'s build, and the server `smoke()` in `ad-deploy-root` stay valid.
  A new long-running `ai-digest-portal.service` (Type=simple, `Restart=on-failure`) runs a root wrapper that reads
  `APP_TAG` like `ai-digest-run.sh` `read_tag` and starts `docker run --rm --name ai-digest-portal
  --entrypoint node -w /app/portal -p 127.0.0.1:3100:3000 -e HOSTNAME=0.0.0.0 -e PORT=3000` with the engine's
  hardening plus `--memory 512m --cpus 1 --pids-limit 256`, image uid 1000, **no volume and no DB**.
- **Deploy and verify — no HTTP from the run.** `ad-deploy-root` `cmd_deploy` ends with `systemctl try-restart
  ai-digest-portal.service` (a no-op until the maintainer enables it) and a bounded wait for the container's Docker
  health status. `ad-ops-root` `cmd_status` gains `portal=<is-enabled/is-active>`, `portal_tag=<sha from the running
  container's image>` and `portal_health=<docker health>`; `scripts/prod-verify.sh` additionally requires
  `portal_tag=<sha>` and `portal_health=healthy` **when** `portal=` says enabled, and accepts a not-yet-enabled portal
  with a notice. Exit codes 0/1/2/4 unchanged. The health probe runs inside the container (`node -e fetch`), so the
  host needs no curl and the run never contacts the public address.
- **Gate fixes 2–6** go into `scripts/ci-local/gate.sh` and `.github/workflows/ci.yml` job `gate` together: Prettier
  `--check` scoped to the portal (`src/app`, new `src/**` portal code) with a `.prettierignore`; `pnpm audit --prod
  --audit-level high` with a wrapper that separates a registry error from a finding; version bumps (fix 4),
  `@types/node@22` (fix 5), `.editorconfig` (fix 6), and the nine `minimumReleaseAgeExclude` entries removed
  (follow-up `2026-11-12-source-health-and-blog-fixes` #1).
- **Local verification** — propose port **3100** for the gate smoke (`node .next/standalone/server.js` with
  `PORT=3100 HOSTNAME=127.0.0.1`), the same number as the server's loopback publish; it is a profile change (§ 3
  gate/visual port) that the plan records and a `--setup` refresh confirms.
- **Phases** (6, coarse): gate hygiene · portal shell (UI + routes) · image · server unit · deploy restart + verify ·
  ingress runbook. UI/routes: phases 2 and 3 (and the health route used by 4–5).

## Detailed Findings

### (a) Public ingress on the shared host

**What the host runs today (CoiledSpring, read-only).**
- Hostinger VPS KVM 2, Ubuntu 24.04 — `CoiledSpring/deploy/README.md` (intro, "## 1. Zakup VPS"); `bootstrap.sh`
  refuses non-Ubuntu. RAM/CPU are not recorded in either repo (KVM 2 is commonly 2 vCPU / 8 GB — inference; the
  maintainer confirms with `free -h`).
- Firewall: `CoiledSpring/deploy/bootstrap.sh` section "Firewall": `ufw allow in on tailscale0`, `default deny
  incoming`, `default allow outgoing`; `allow 22/tcp` is deleted by `--lock-public-ssh`. No rule for 80/443.
- `tailscale serve --bg 4321` (`bootstrap.sh` section "Tailscale serve"; README "## 3" step 4) gives
  `https://<host>.<tailnet>.ts.net` on the tailnet only. No Funnel anywhere in the repo.
- `CoiledSpring/deploy/compose.yml` publishes only `127.0.0.1:4321:4321`; README "### Docker a UFW" warns that
  Docker bypasses UFW and forbids publishing without `127.0.0.1:`.
- No reverse proxy config (Caddy, nginx, traefik, cloudflared) exists in the CoiledSpring repo (searched `deploy/`
  and the repo for these names).
- Live: `ssh ad-ops status` (this step) printed `app_tag=89a02d1…`, `image_present=yes`, `proxy_file=set` — it has
  no listener information; what listens on 80/443 is not observable from the run (allowlist), only from the repos.
- CoiledSpring's own M-3 plans a public subdomain later (`CoiledSpring/context/foundation/prd-v2.md` FR-010,
  `roadmap.md` M-3 "Otwarcie dla obserwatorów", parked). A host-level proxy can later serve both — a reason to keep
  the proxy config neutral (its own site file), not inside one project's tree on the server.
- ai-digest side: `ad-ops` and `ad-deploy` are reached over the tailnet only (`deploy/README.md` § 4 `from=` on
  the 100.64.0.0/10 range, § 5 `HostName …ts.net`, § 13 `tailscale/github-action`). Nothing public.

**PRD.** `context/foundation/prd-v2.md` § Access Control Changes: "portal pod publicznym adresem, wszystko za
logowaniem"; § Constraints & Compatibility › Istniejące integracje i środowisko: the portal must not take memory,
CPU, **ports** from the other project nor touch its configuration; deploy by the same automatic route. The PRD is
silent on the TLS mechanism. "Nie zabiera portów" is read as: do not take CoiledSpring's ports (4321, its tailnet
443); opening the host's public 80/443 for a neutral proxy is a new shared resource — recorded as an interpretation.
`context/foundation/shape-notes.md` notes plan § 8.1 assumed pm2 + Nginx + certbot and left the runtime open; no
ingress decision exists in `context/archive/**` (grep for ingress/caddy/funnel/80/443 in the deploy archives: none).

**Options.**

| Option | Exposure / security cost | Isolation from CoiledSpring | Domain at registrar | Root steps | Verdict |
|---|---|---|---|---|---|
| A. Caddy on host (apt repo), ACME HTTP-01/TLS-ALPN, `default_bind <public IPv4>` | First public listeners on the host: 80/443 → Caddy only; upstream stays on `127.0.0.1:3100` | Own site file; does not touch `tailscale serve` (bound to the public IP, not `0.0.0.0`); CoiledSpring keeps its UFW rules (re-running its `bootstrap.sh` only adds its own rules — inference) | A/AAAA record → server IP | apt repo + key, install, site file + domain value, systemd env drop-in, UFW 2 rules, DNS record | **Recommended** |
| B. Caddy in a container | `-p 80:80 -p 443:443` bypasses UFW (Docker iptables); `--network host` defeats the container | Breaks both repos' "never publish without `127.0.0.1:`" rule | same | same + a compose/unit | Rejected |
| C. Cloudflare Tunnel | No inbound port at all (best surface) | Full | Named-tunnel hostname needs the zone on Cloudflare: a nameserver move (Free plan) or a partial/CNAME setup (Business plan and up) — inference from Cloudflare's model, not verified on-line | cloudflared unit + token | Rejected under the owner input "DNS at the registrar's panel"; becomes first choice if the owner moves the zone to Cloudflare. Cost: TLS terminates at Cloudflare (sees login links, later chat) |
| D. Tailscale Funnel | Public via Tailscale relays | Shares the node name with CoiledSpring; Funnel on 443 would publish CoiledSpring's private UI; only ports 443/8443/10000 | `*.ts.net` only — custom domain not supported (inference, current Tailscale docs not checked) | tailnet policy grant | Rejected |
| E. nginx + certbot | Same as A | Same as A | A/AAAA | nginx, certbot, renewal hook, hand-written TLS | Rejected: same exposure, more moving parts |

**Conflict with `tailscale serve`.** In the default kernel-TUN mode tailscaled listens on the node's tailnet IP for
the serve port (inference). A proxy bound to `0.0.0.0:443` could then fail with EADDRINUSE or shadow it; binding
Caddy to the public IPv4 avoids the question. The runbook asks the maintainer to check `ss -tlnp` before and
after, and that the `.ts.net` URL still answers.

**Recommendation (a).** Option A. Repo carries `deploy/caddy/ai-digest-portal.caddy` (name is a plan choice) with
the site address as an env placeholder (`{$AI_DIGEST_PORTAL_DOMAIN}`), `reverse_proxy 127.0.0.1:3100`, security
headers (HSTS) and no domain value; the value lives in a root-owned systemd drop-in for Caddy on the server
(owner input: the address is server configuration, never in code/tests/image). Maintainer steps (runbook, new §):
1. Check hPanel's VPS firewall (optional Hostinger feature; state unknown) and `ss -tlnp` for :80/:443.
2. Create the DNS A (and AAAA if used) record for "domena portalu" at the registrar panel.
3. Install Caddy from its apt repo; copy the site file; set the domain in the drop-in; `default_bind` the public IP.
4. `ufw allow 80/tcp`, `ufw allow 443/tcp` (no other rule).
5. Reinstall `deploy/` (§ 15 window), enable + start `ai-digest-portal.service`; `systemctl reload caddy`.
6. Prove: `https://<domena portalu>` answers with a valid certificate; the CoiledSpring `.ts.net` URL still works;
   `scripts/prod-verify.sh <sha>` exit 0 with the portal lines.
These are `[human]` Progress rows; the live HTTPS proof cannot complete inside this run (DNS record absent).
Reversal: the owner moving the zone to Cloudflare (→ C, no open ports), or CoiledSpring installing its own
proxy first (→ add a site block to it instead).

### (b) How the portal runs

**Image today.** `Dockerfile`: stages `deps` (`pnpm install --prod --frozen-lockfile`) and `runtime`, both
`node:22.22.3-bookworm-slim`; copies prod `node_modules`, `package.json`, `tsconfig.json`, `src/core`; `USER node`
(uid 1000, asserted by `scripts/image-smoke.sh`); `ENTRYPOINT ["/app/node_modules/.bin/tsx","src/core/cli.ts"]`.
No `src/app`, `public`, `next.config.ts`, no `next build`. `next` is already a prod dependency, so its package is in
the engine image unused. `.dockerignore` excludes `.next`, `designs`, `context`, `deploy`, `scripts`, `data`, `.env*`
but not `src/app`/`public`.

**One image vs two.** `deploy.yml` job `build` builds the default (last) stage, tags
`ghcr.io/vince307/ai-digest:<sha>` and runs `scripts/image-smoke.sh`; `ad-deploy-root` `cmd_deploy` pulls one tag,
checks the revision label and runs `smoke()`, which requires the bare image to exit 2 with `Usage:` (the CLI
entrypoint). A second image would double the pull/label/smoke/prune path, `deploy.env` keys and GHCR tags.
**Recommend one image**: add a `portal-build` stage (full deps, `next build`) and copy `.next/standalone`,
`.next/static`, `public` into `/app/portal` of the existing `runtime` stage, which stays last. The engine path is
unchanged; the portal runs with `--entrypoint node -w /app/portal … server.js`.
Next.js facts (`node_modules/next/dist/docs/01-app/`):
- `03-api-reference/05-config/01-next-config-js/output.md` § Automatically Copying Traced Files: `output:
  "standalone"` writes `.next/standalone/server.js`; `public/` and `.next/static` must be copied by hand; run with
  `PORT`/`HOSTNAME`. Docker sets `HOSTNAME` to the container id, so the wrapper must pass `-e HOSTNAME=0.0.0.0`
  (inside the container; the host publish stays `127.0.0.1`).
- `serverExternalPackages.md`: `better-sqlite3` is on the default external list — relevant from S-01 on, not F-01.
- `02-guides/self-hosting.md` § Streaming and Suspense: proxies must not buffer streaming (Caddy streams; check for
  the chat slice); § `after`: SIGTERM drains in-flight work — `docker stop` default 10 s is enough for an empty page.
- The pnpm symlink layout under `.next/standalone/node_modules` is not documented; the plan proves it by building
  the image (open item, not a blocker).
- `layout.tsx` today uses `next/font/google` (network at build); the kit's self-hosted fonts remove that.

**Unit.** Existing units are `Type=oneshot` with `ExecStart=/usr/local/sbin/ai-digest-run <mode>`, no `User=`
(root runs the wrapper, which runs `docker run`), installed by `deploy/ops/install-ops.sh` from the hard-coded
`UNITS=(…)` list, never enabled (`deploy/systemd/ai-digest-daily.service`; `install-ops.sh` `UNITS`). The portal
needs `deploy/systemd/ai-digest-portal.service`: `Type=simple`, `Restart=on-failure`, `RestartSec=5`,
`After/Wants=docker.service network-online.target`, `ExecStart` a wrapper (e.g. `/usr/local/sbin/ai-digest-portal`)
that reads `APP_TAG` the same way as `ai-digest-run.sh` `read_tag`/`resolve_tag` (never sources `deploy.env`;
40-hex check), `docker rm -f` a stale container, then `exec docker run --rm --name ai-digest-portal …` in the
foreground; `ExecStop` `docker stop ai-digest-portal`. `install-ops.sh` `UNITS`, `install-ops.test.sh` (`UNITS=`
string and `systemd-analyze verify` list) and `deploy/systemd/units.test.ts` take the new unit; enabling stays the
maintainer's step (runbook § 15 pattern).

**Hardening and limits.** `ai-digest-run.sh` `HARDEN` = `--pull never --read-only --tmpfs /tmp… size=256m --tmpfs
/home/node… --cap-drop ALL --security-opt no-new-privileges --memory 2g --pids-limit 512` + Claude env;
`deploy/systemd/ai-digest-run.test.ts` pins the set (follow-up `automatic-friday-run` #13 (a) closed by
`audit-fixes-batch` p4). The portal reuses the non-Claude part, with its own limits: `--memory 512m --cpus 1
--pids-limit 256`, `--tmpfs /tmp` small, `/app/portal/.next/cache` needs a writable tmpfs if Next writes to it
(the plan checks under `--read-only`). Inference: idle standalone Next uses ~100–150 MB; the engine's 2 GB runs are
short, so 512 MB + 1 CPU leaves the host's headroom for CoiledSpring (PRD "nie zabiera pamięci, CPU").

**Bind.** `-p 127.0.0.1:3100:3000` only (CoiledSpring's rule; Docker bypasses UFW). No `--network host`.

**uid.** The image runs as uid 1000, likely CoiledSpring's `deploy` user on this host (follow-up
`2026-11-08-vps-agent-ops` #6, still open; repeated by `automatic-friday-run` #6). In F-01 the portal mounts no
volume, so its uid owns nothing on the host. Recommend: keep the image uid for F-01, no volume, and decide the
shared engine/portal uid with #6 when the portal first opens the DB (S-01/S-02), since both processes must own the
same SQLite file and WAL. Record, not fix.

**DB.** None: no `-v`, no `AI_DIGEST_ROOT` mount, no secrets env-file (`change.md` § Migration expected: no).

### (c) Deploy restart and production verify

- `deploy/ops/ad-deploy-root` `cmd_deploy <sha>`: stdin token, `flock`, pull if absent, revision label check,
  `smoke()`, `write_env` (`APP_TAG`/`PREV_TAG`), `prune` (`KEEP_IMAGES=3`), prints `app_tag=`, `prev_tag=`,
  `result=deployed`. **Nothing is restarted today** — timers read `APP_TAG` per run.
- Proposed: after `write_env`, `systemctl try-restart ai-digest-portal.service` (restarts only an active unit, so a
  not-yet-enabled portal is a no-op) and a bounded wait (≤ 60 s) on `docker inspect -f '{{.State.Health.Status}}'
  ai-digest-portal` reaching `healthy`; a timeout prints `portal=unhealthy` but the image deploy already happened —
  verify then reports exit 1 and the run's rollback path (`PROD_ROLLBACK_CMD`) applies. `prune` must never remove
  the tag the running portal uses (it keeps `APP_TAG`/`PREV_TAG`; check in the plan).
- Health: `docker run --health-cmd 'node -e "fetch(\"http://127.0.0.1:3000/api/health\").then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"' --health-interval 30s --health-start-period 20s`. Runs inside the container; host curl not needed (its presence on the host is unverified).
- `/api/health` returns `ok` and no sha or state (PRD § Wymagania jakościowe: no content or state without login —
  a liveness word is not state; the sha is read on the host instead). With `cacheComponents: true` a GET route
  handler without runtime data is prerendered at build (`01-getting-started/15-route-handlers.md` § With Cache
  Components); `export const dynamic` is removed under Cache Components in v16
  (`03-file-conventions/02-route-segment-config/index.md` Version History v16.0.0). A static `ok` is fine for
  liveness of the server process; if the plan wants a request-time handler it calls `await connection()`
  (`02-guides/self-hosting.md` § Environment Variables; `04-functions/connection.md`).
- `deploy/ops/ad-ops-root` `cmd_status` prints exactly `app_tag`, `image`, `image_present`, `proxy_file`;
  `deploy/ops/ad-ops.test.ts` pins the full output with `toBe`. Proposed new lines: `portal=<enabled-active |
  enabled-inactive | disabled | not-found>` (from `systemctl is-enabled`/`is-active`), `portal_tag=<40-hex|none>`
  (from `docker inspect -f '{{.Config.Image}}' ai-digest-portal`, tag part validated like `read_tag`),
  `portal_health=<healthy|starting|unhealthy|none>`. Values validated/capped as in `cmd_runs`.
- `scripts/prod-verify.sh`: today `tag`/`present` via `sed -n 's/^…=//p' | tail -n 1`, condition
  `tag == want && present == yes`. Add: when `portal` starts with `enabled`, also require `portal_tag == want` and
  `portal_health == healthy`; when `disabled`/`not-found`, pass with a `prod-verify: portal not enabled` notice on
  stderr. Exit 0/1/2/4 kept (profile § 5). Tests: `scripts/prod-verify.test.ts` `status()` helper gains the lines
  plus cases (portal mismatch → 1, unhealthy → 1, not enabled → 0 with notice). `prod-current-sha.test.ts`,
  `prod-drift.test.ts` unaffected. Optional: `ad-deploy-root` `cmd_status` + `deploy.yml` Verify grep +
  `ad-deploy.test.ts` (the workflow verify is a second copy; plan decides).
- Ordering risk: a new `prod-verify.sh` (repo, Mac) reads `ad-ops status` from the **old** server `ad-ops-root`
  until the maintainer reinstalls `deploy/`; missing `portal=` must read as "not enabled" (pass), never as a failure,
  or the run's own verify fails before the reinstall. A silently disabled portal therefore passes verify — accepted
  for F-01 and recorded (the Friday check could later alarm on it).
- Trigger: `ad-ops-root` change → `automatic-friday-run` #13 is already closed (a, b, c by `audit-fixes-batch`;
  (d) carried); nothing more to fix there.

### (d) Health-check fixes 2–6 and triggered follow-ups

`context/foundation/health-check.md` § Recommended Fixes › Category A:
- **#2 Formatter**: `prettier` + `prettier-plugin-tailwindcss`, `.prettierrc.json`, `prettier --check src/app`, then a
  gate step. No formatter config exists today (no `.prettierrc*`, no `eslint-config-prettier`). Estimate (prettier
  not run): engine code uses ~120-column lines (60 of ~105 `.ts` files exceed 120), and 210 tracked `.md` files —
  `--check .` would flag most of the repo. Recommend scope `src/app` + new portal code under `src/` with a
  `.prettierignore` (engine `src/core`, `deploy`, `scripts`, `context`, `designs`, `*.md`, lockfile); widening is a
  later slice. Gate step after `pnpm lint`.
- **#3 Audit**: `pnpm audit --prod --audit-level high`. The CI container has default-bridge egress
  (`scripts/ci-local.sh` `start_runner`, no `--network`). pnpm 12.18.0 offers `--ignore-registry-errors` (turns an
  outage into a silent pass — rejected). Exit codes for "finding" vs "registry error" were not confirmed (both
  probably 1); recommend `--json` parsed by a small script that fails on findings ≥ high, and on a registry error
  fails with its own `audit: registry unavailable` line (fail-closed, but legible). Plan verifies the exit/JSON shape.
- **#4 Bumps**: next/eslint-config-next 16.4.5 → 16.4.6, react/react-dom 19.3.0 → 19.3.1, nodemailer 10.3.1 → 10.5.0,
  plus the tailwind/linkedom/smtp-server in the fix's `pnpm up` line; re-check versions at plan time.
  `pnpm-workspace.yaml` has no `minimumReleaseAge` key (pnpm 12's default applies — value unconfirmed) and nine
  `minimumReleaseAgeExclude` entries.
- **#5** `@types/node@22` (installed 20.19.43 vs Node 22 in `Dockerfile`/`.nvmrc`). No Node change → follow-up
  `2026-11-09-transcript-home-proxy` #2 not triggered.
- **#6** `.editorconfig` with the fix's 6 lines; none exists.
- Gate mirror: `scripts/ci-local/gate.sh` header "Change both together" with `.github/workflows/ci.yml` job `gate`.
  `scripts/ci-local.test.ts` `describe("job gate")` pins the body byte-equal to `gate.sh` and `describe("job gate
  body")` runs it with a fake `pnpm`; no test pins the full step list, so new steps need their own fake-pnpm cases.
- Follow-ups: `2026-11-12-source-health-and-blog-fixes` #1 (drop the nine excludes; trigger "next dependency
  change, or 2026-11-13") — **in scope**, proven by `pnpm install --frozen-lockfile`. `2026-11-11-observability-fixes`
  #11 (trigger "next change to `scripts/ci-local/*.sh`") — triggered by the `gate.sh` edit; take the tests for the
  new steps, leave the rest open with a note. #12 — only if a `job_*` body in `scripts/ci-local.sh` changes (not
  needed). #14 and `markdown-weekly-digest` #7 — **already closed** by `digest-email-delivery` phase 4 (every capture
  got `|| fail`); the portal smoke added to `scripts/image-smoke.sh` must keep that pattern. `2026-11-08-ci-local`
  "reduced environment" — not triggered.
- Category B (Playwright E2E) stays deferred to before S-01 (change.md decision 4).

### (e) Local verification without a profile port

Profile § 3 says "none" for gate and visual ports. Propose **3100** (CoiledSpring uses 4321; 3000 is Next's default
and likely the maintainer's dev port). Phase gates: after `pnpm build`, start `PORT=3100 HOSTNAME=127.0.0.1 node
.next/standalone/server.js` (with `public`/`.next/static` copied as the image does), `curl -fsS
http://127.0.0.1:3100/api/health` → `ok`, `curl` `/` → 200 with the product name in a rendered node
(`>AI Digest<`, contract smoke rule), then `lsof -ti :3100 | xargs kill`. The image smoke does the same inside
`scripts/image-smoke.sh` (detached container, poll, assert, `trap` cleanup — the fake-proxy block is the pattern).
This becomes a profile change (§ 3 gate/visual port 3100, § 6 design source `designs/`, § 9 widths) — plan records
it; `--setup` refresh before S-01 confirms (existing ARTIFACT GAP in handoff).

### Design binding (profile § 6 stale)

`designs/DESIGN.md` § Integration contract; F-01 copies the global layer only: `designs/src/app/globals.css`
(`@import "./fonts.css"; @import "tailwindcss";`, `@custom-variant dark`, `@theme inline` + `@theme`, plain v4 —
compiles through the repo's `@tailwindcss/turbopack` loader in `next.config.ts`; do not add `@tailwindcss/postcss`),
`fonts.css` + `public/fonts/` (12 woff2, ~420 KB, 3 licences, `manifest.json`), `layout.tsx` (`lang="pl"
className="dark"`, title `AI Digest · Reading Desk`, no `next/font`), `src/app/icon.svg` and
`public/reading-desk-mark.svg` (`docs/BRAND-AND-FONTS.md` § Mark and favicon). Remove the template's
`favicon.ico`, Geist, and `public/{file,globe,next,vercel,window}.svg`. `designs/docs/SCREENS.md` has no empty
view → DESIGN-GAP for the root page (already in `change.md`); the page shows only the mark and product name.
`designs/` is local-only: copied files must land in `src/`/`public/` to reach CI and the image.

## Proposed phase shape (for `/10x-plan`)

| # | Phase | Driver | UI/routes | Contents |
|---|---|---|---|---|
| 1 | Gate hygiene | impl (tdd for the gate-body tests) | no | fixes 2–6, `.prettierignore`, audit wrapper, `gate.sh` + `ci.yml` together, follow-up #1, `ci-local.test.ts` cases |
| 2 | Portal shell | impl | **yes** (`/`, `/api/health`) | kit tokens/fonts/layout/mark, empty page (DESIGN-GAP), `output: "standalone"`, health route, local smoke on 3100 |
| 3 | Portal in the image | impl | **yes** (smoke hits routes) | `portal-build` stage, `/app/portal`, `image-smoke.sh` portal block, `.dockerignore` check |
| 4 | Server unit | tdd | no | `ai-digest-portal.service` + wrapper (APP_TAG, hardening, limits, health-cmd, 127.0.0.1:3100), installer + tests, `systemd-analyze verify` |
| 5 | Deploy restart + verify | tdd | no | `cmd_deploy` try-restart + health wait, `cmd_status` portal lines, `prod-verify.sh` rule, tests |
| 6 | Ingress runbook | impl (docs) | no | Caddy site template (domain placeholder), `deploy/README.md` new § (maintainer steps above), `[human]` rows |

Phases 4 and 5 may merge if the plan prefers five phases. None needs a migration.

## Code References

- `Dockerfile` — stages `deps`, `runtime`; `ENTRYPOINT`; `USER node`
- `.dockerignore` — exclusions listed above
- `next.config.ts` — `cacheComponents`, `partialPrefetching`, `turbopack.rules['*.css']`; no `output`
- `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `public/*.svg` — template to replace
- `deploy/systemd/ai-digest-run.sh` — `HARDEN`, `read_tag`, `resolve_tag`, `step`, `alert_container`
- `deploy/systemd/ai-digest-daily.service` — unit pattern (`ExecStart=/usr/local/sbin/ai-digest-run daily`)
- `deploy/ops/install-ops.sh` — `UNITS`, `install_file`; `deploy/ops/install-ops.test.sh`; `deploy/systemd/units.test.ts`
- `deploy/ops/ad-deploy-root` — `cmd_deploy`, `smoke`, `write_env`, `prune`, `cmd_status`
- `deploy/ops/ad-ops-root` — `cmd_status`, `cmd_runs`, `image_check`, `read_proxy_file`; `deploy/ops/ad-ops.test.ts`
- `scripts/prod-verify.sh`, `scripts/prod-common.sh` (`ops_or_exit`, `app_tag_of`), `scripts/prod-verify.test.ts`
- `.github/workflows/deploy.yml` — job `build` (`docker/build-push-action`, `context: .`), job `deploy` (Verify grep)
- `scripts/image-smoke.sh` — fake-proxy block (detached container + poll + trap) as the server-smoke pattern
- `scripts/ci-local/gate.sh`, `.github/workflows/ci.yml` job `gate`, `scripts/ci-local.sh` `start_runner`, `run_job`; `scripts/ci-local.test.ts`
- `pnpm-workspace.yaml` — `allowBuilds`, `minimumReleaseAgeExclude`
- `context/foundation/health-check.md` § Recommended Fixes
- `/Users/kamilp/Dev/CoiledSpring/deploy/{README.md,bootstrap.sh,compose.yml}` (read-only)

## Architecture Insights

- Server changes reach production only through a maintainer reinstall of `deploy/` after the deploy (runbook § 15,
  window Saturday–Wednesday after 09:00, never Friday 05:00–09:15); so every new server behaviour must tolerate the
  old scripts on one side and a not-yet-enabled unit on the other (verify's "not enabled → pass").
- The engine's "image per sha, `APP_TAG` read at start" model extends to a long-running service by a restart at
  deploy time; the wrapper pattern (`read_tag` without sourcing, 40-hex check) is reused, not copied loosely.
- Production proof stays on the tailnet allowlist (`ad-ops status`) — the run never touches the public URL.

## Historical Context (from prior changes)

- `context/archive/2026-11-08-vps-agent-ops/` follow-ups #6 (uid 1000 shared with CoiledSpring's `deploy`) — open.
- `context/archive/2026-11-11-automatic-friday-run/` follow-up #13 — closed (a/b/c) by `2026-11-11-audit-fixes-batch`.
- `context/archive/2026-11-11-observability-fixes/` #11 open (triggered here), #14 closed by `digest-email-delivery`.
- `context/archive/2026-11-12-source-health-and-blog-fixes/` #1 open, triggered here.
- No prior ingress decision in `context/archive/**` (checked the deploy-related archives).

## Related Research

None for the portal; M-1 deploy research lives in `context/archive/2026-11-09-gated-server-deploy/`.

## Open Questions

1. `pnpm audit` exit codes / JSON shape for registry errors vs findings (pnpm 12.18.0) — verify in phase 1.
2. Standalone output with pnpm's `node_modules` layout and `--read-only` (does `.next/cache` need a tmpfs?) — prove
   in phase 3 by building.
3. Host RAM, hPanel firewall state, and whether `tailscale serve` binds the tailnet IP on 443 — maintainer checks in
   the runbook (not observable through `ad-ops`).
4. Cloudflare partial-zone and Tailscale Funnel custom-domain limits are stated from general knowledge, not
   re-checked on-line; they only matter if the owner's DNS constraint changes.
5. Exact `minimumReleaseAge` default of pnpm 12 (no key in `pnpm-workspace.yaml`) — affects fix 4 bump timing.
