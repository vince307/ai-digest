# Portal walking skeleton (M-2 F-01) — Implementation Plan

## Overview

An empty portal (no data) runs on the shared server beside the engine, from the same image, deployed by the same
`ci-local` → `Deploy` → verify route, and becomes reachable at a public HTTPS address once the maintainer performs the
root steps (DNS record, Caddy, firewall, unit enable). The gate also checks formatting (Prettier, portal code) and
high/critical vulnerabilities of production dependencies, and the health-check fixes 2–6 land. The run ships code that
is **inert until the maintainer enables it**: production verify stays green while the portal is not installed.

## Current State Analysis

- `src/app/` is the untouched create-next-app template (`layout.tsx` with `next/font/google` Geist, Vercel `page.tsx`,
  template `globals.css`, `favicon.ico`, `public/{file,globe,next,vercel,window}.svg`). `next.config.ts` sets
  `cacheComponents`, `partialPrefetching` and the `@tailwindcss/turbopack` CSS loader; no `output`.
- `Dockerfile` is a one-shot CLI image: stages `deps` (prod install) and `runtime` (last, default target; `USER node`
  uid 1000; `ENTRYPOINT tsx src/core/cli.ts`). No `next build` output in it.
- The server runs the engine only as `docker run --rm` from `deploy/systemd/ai-digest-run.sh` (modes `daily`,
  `friday`, `check`, `alert`), with `read_tag`/`resolve_tag` reading `APP_TAG` from `/opt/ai-digest/deploy.env`
  without sourcing it, and the pinned `HARDEN` flag set. Units are installed (never enabled) by
  `deploy/ops/install-ops.sh` from its `UNITS` array.
- `deploy/ops/ad-deploy-root` `cmd_deploy` pulls, checks the label, runs `smoke`, `write_env`, `prune`; nothing is
  restarted (timers read `APP_TAG` per run). `deploy/ops/ad-ops-root` `cmd_status` prints exactly `app_tag`, `image`,
  `image_present`, `proxy_file` (pinned by `deploy/ops/ad-ops.test.ts`). `scripts/prod-verify.sh` checks `app_tag` and
  `image_present` only.
- The shared host has no public listener: CoiledSpring (read-only, `/Users/kamilp/Dev/CoiledSpring/deploy/`) runs UFW
  `default deny incoming` + `allow in on tailscale0`, publishes only `127.0.0.1:4321`, and serves its UI through
  `tailscale serve` on the tailnet. The owner's subdomain has no DNS record yet.
- Gate (`scripts/ci-local/gate.sh`, mirrored by `.github/workflows/ci.yml` job `gate`): install, lint, typegen, tsc,
  Vitest, build. No formatter, no audit. `@types/node` is `^20` against Node 22; no `.editorconfig`;
  `pnpm-workspace.yaml` carries nine `minimumReleaseAgeExclude` SDK entries (follow-up
  `2026-11-12-source-health-and-blog-fixes` #1).
- The design kit lives locally in `designs/` (read-only, not in git, not in CI or the image): tokens
  `designs/src/app/globals.css`, `designs/src/app/fonts.css` + `designs/public/fonts/`, `designs/src/app/layout.tsx`,
  `designs/src/app/icon.svg`, `designs/public/reading-desk-mark.svg`. No kit view for an empty page (DESIGN-GAP,
  `change.md`).
- `context/foundation/lessons.md` does not exist; no lesson applies.

## Desired End State

- `pnpm build` produces `.next/standalone`; `scripts/portal-local.sh smoke 3100` serves it on `127.0.0.1:3100`,
  `GET /api/health` → `200 ok`, `GET /` → 200 with the rendered wordmark (`>AI Digest<`), a referenced
  `/_next/static/` asset → 200, then stops the server.
- The engine image carries `/app/portal` (standalone server, static assets, `public/`); the engine entrypoint and every
  existing smoke are unchanged; `scripts/image-smoke.sh` also proves the portal under the server's container flags.
- `ai-digest-portal.service` (long-running, `ExecStart=/usr/local/sbin/ai-digest-run portal`) is installed by
  `install-ops.sh`, never enabled by it; the wrapper runs the `APP_TAG` image with `/app/portal` on
  `127.0.0.1:3100` only, hardened, `--memory 512m --cpus 1 --pids-limit 256`, a Docker health check, no volume, no
  secrets.
- `cmd_deploy` restarts an active portal on the new tag and waits for `healthy` (reporting, never failing the deploy on
  the portal); `ad-ops status` prints `portal=`,
  `portal_active=`, `portal_tag=`, `portal_health=`; `prod-verify.sh` requires the portal to run the sha **only when it
  is enabled**, and passes with a notice when the lines are missing or the unit is not enabled (old server scripts).
- `deploy/caddy/` holds a domain-free Caddy config (domain and bind address from server-side environment; `/api/health`
  is not reachable through it, answering 404 publicly); runbook
  `deploy/README.md` § 16 lists the maintainer's root steps; the public subdomain appears in no tracked file.
- The gate runs `pnpm format:check` and `scripts/audit-prod.sh`; fixes 2–6 are in; profile §§ 2, 3, 6, 9 describe the
  portal port, smoke and design source.

### Key Discoveries:

- `ad-deploy-root` `prune` keeps `APP_TAG`/`PREV_TAG`; Docker refuses to remove an image a running container uses, so
  the restart must come before `prune` (`deploy/ops/ad-deploy-root` `cmd_deploy`).
- `ad-deploy-root` `smoke` requires the bare image to exit 2 with `Usage:` — the engine entrypoint must stay the image
  default; the portal runs with `--entrypoint node -w /app/portal`.
- Docker sets `HOSTNAME` to the container id; the standalone server needs `-e HOSTNAME=0.0.0.0` inside the container
  (`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md`). Docker bypasses UFW,
  so the publish is `127.0.0.1:3100:3000`, never a bare port (CoiledSpring README "Docker a UFW").
- With `cacheComponents: true` a GET route handler without request data is prerendered at build
  (`01-app/01-getting-started/15-route-handlers.md` § With Cache Components); `export const dynamic` is gone in v16
  (`02-route-segment-config/index.md` v16.0.0).
- `.dockerignore` already excludes `.env*`, `.next`, `designs`, `context`; `image-smoke.sh` already fails when `.env*`
  appears under `/app` (`PASS: no .env*/data/context/.git under /app, uid 1000`) — this also guards `/app/portal`.
- `scripts/ci-local.test.ts` `describe("job gate")` ties the job body to `gate.sh`, and `describe("job gate body")` runs
  it with a fake `pnpm`; no test pins the step list, so the new steps need their own fake-pnpm cases.
- Registry today (checked 2026-11-12): next/eslint-config-next 16.4.6 (2026-11-09), react/react-dom 19.3.1,
  nodemailer 10.5.0 (2026-11-10), smtp-server 3.21.4 (2026-11-10), tailwindcss 4.3.5, @types/node 22.20.5,
  prettier 3.10.1 (published today) / 3.9.10 (2026-10-10), prettier-plugin-tailwindcss 0.8.1; the SDK 0.3.322 the
  excludes cover was published 2026-11-10.

## What We're NOT Doing

- No Playwright / browser test and no `/10x-e2e-setup` (E2E=off in this run; the setup is interactive) — deferred to
  before S-01 (decision D6, `[human]` row 6.9). The roadmap outcome's "pierwszy test przeglądarkowy" is not delivered.
- No login, session, data, database access or volume in the portal (S-01/S-02). No migration.
- No change to CoiledSpring's files or ports; no reverse proxy inside Docker; no Cloudflare/Tailscale Funnel.
- No root action on the server by the run: Caddy install, DNS, UFW, unit install/enable and the `deploy/` reinstall
  are `[human]` rows.
- No HTTP request from the run to the public address or the server's portal; production proof stays on `ad-ops status`.
- No change to `.github/workflows/deploy.yml` (its Verify keeps checking `app_tag`/`image_present`; the portal
  check lives in `cmd_deploy` and `prod-verify.sh`), and no portal check in `ad-deploy-root` `smoke`.
- No Prettier over the engine, ops scripts or docs (scope `src/app`); no `linkedom` bump (exact pin kept).
- No second image or build target; no Node version change (follow-up `transcript-home-proxy` #2 stays untriggered).
- The kit's components (`designs/src/components/`), `/styleguide` dev routes and screen views are not copied.

## Implementation Approach

Six coarse phases, each green on its own: gate hygiene first (so every later phase runs under the new checks), then
the portal as a local artifact, then in the image, then on the server as an inert unit, then wired into deploy and
verify, then the ingress template, runbook and bookkeeping. Server behaviour tolerates both install orders: new repo
scripts against old server scripts (verify reads missing portal lines as "not enabled"), and new server scripts with
the unit not yet enabled (`try-restart` is a no-op).

## Critical Implementation Details

- **Ordering in `cmd_deploy`:** `smoke` → `write_env` → portal restart + health wait → `prune`. A portal that does not
  reach `healthy` within 60 s does **not** fail the deploy: `cmd_deploy` prints `portal=restarted health=<v>` plus
  `warning: portal not healthy after 60 s`, writes an audit line and still ends `result=deployed` (exit 0). The failure
  surfaces in `prod-verify.sh` (portal enabled → requires `portal_health=healthy`) → verify exit 1 → the run's
  rollback (`PROD_ROLLBACK_CMD`) redeploys `prev_sha`, which restarts the portal on it. Why not `die`: the ship step
  treats any non-zero `DEPLOY_CMD` as BLOCKED **without** rollback (rollback only after a verify exit 1,
  `references/step-prompts.md` ship 6/6b), so a dying deploy would leave the portal down and never roll back
  (plan-review F1). The engine is never at risk either way: `APP_TAG` is only ever a smoke-passed image, and the
  timers run from it whether or not the portal is healthy (PRD guardrail „silnik biega z harmonogramu bez portalu”).
- **Verify must stay green before the reinstall:** `prod-verify.sh` treats a missing `portal=` line (old
  `ad-ops-root`) or any value other than `enabled` as "not enabled" → existing checks only, plus
  `prod-verify: portal not enabled (portal=<value|missing>)` on stderr, exit 0. Exit codes 0/1/2/4 unchanged.
- **One flag set for the portal container:** the `PORTAL_FLAGS` array in `ai-digest-run.sh` and the portal block of
  `scripts/image-smoke.sh` must be the same flags (Phase 4 adds a test comparing them), so the image smoke proves what
  production runs.

## Phase 1: Gate hygiene — Prettier, production audit, dependency fixes (health-check 2–6)

Driver: impl
Driver why: dependency bumps, config files and gate wiring dominate; the one script with logic (audit wrapper) gets its fake-pnpm tests in the same phase.
Full e2e in phase gate: no

### Overview

Health-check fixes 2–6 and follow-up `source-health-and-blog-fixes` #1, with the CI gate (`gate.sh` and `ci.yml` job
`gate`, together) gaining a format check and a production audit.

### Changes Required:

#### 1. Dependencies (fixes 4, 5, follow-up #1)

**File**: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`

**Intent**: Bump within major: `next` and `eslint-config-next` 16.4.6, `react`/`react-dom` 19.3.1, `nodemailer`
10.5.0, `smtp-server` 3.21.4 (exact pins kept exact), `tailwindcss`/`@tailwindcss/turbopack` to the newest `^4`;
`@types/node` `^22` (22.20.5); add `prettier` 3.9.10 and `prettier-plugin-tailwindcss` 0.8.1 exact (devDependencies).
Remove the nine `minimumReleaseAgeExclude` entries.

**Contract**: `pnpm install --frozen-lockfile` exits 0 after the change. If pnpm's release-age check refuses a version,
take the newest version it accepts and record it in handoff §6; if it refuses the SDK without the excludes, keep the
excludes and record that follow-up #1 stays open (re-triggered on the next dependency change). `linkedom` stays
0.18.14.

#### 2. Formatter (fix 2) and editor config (fix 6)

**File**: `.prettierrc.json` (new), `.prettierignore` (new), `.editorconfig` (new), `package.json` scripts, `src/app/**`

**Intent**: Prettier for portal code only: plugin `prettier-plugin-tailwindcss` with `tailwindStylesheet`
`./src/app/globals.css`, `printWidth` 120 (the repo's line width). Script `format:check` = `prettier --check src/app`
is the single place a later slice widens the scope. `.prettierignore` lists generated paths (`.next`, `public/fonts`).
Run `prettier --write src/app` once so the template passes. `.editorconfig` with the health-check's six lines.

**Contract**: `pnpm format:check` exits 0; on an unformatted file it exits non-zero naming the file.

#### 3. Production audit wrapper (fix 3)

**File**: `scripts/audit-prod.sh` (new), `scripts/audit-prod.test.ts` (new)

**Intent**: Run `pnpm audit --prod --audit-level high --json` and tell a finding from a registry failure, fail-closed
both ways but legible. First verify by hand what pnpm 12.18.0 prints and exits for (a) no findings, (b) a high finding
(fake), (c) an unreachable registry (`--registry http://127.0.0.1:9`), and record the shapes in handoff §3; the wrapper
parses the JSON with `node`, never `--ignore-registry-errors`.

**Contract**: No argument (else `usage: audit-prod.sh`, exit 2). Exit 0 `audit: ok prod high=0 critical=0`; exit 1
one line per advisory ≥ high `audit: <severity> <package>@<version> <advisory id or url>` then
`audit: failed high=<n> critical=<n>`; exit 3 `audit: registry unavailable | <cause, one line, ≤ 200 chars>` for a
non-JSON output, a JSON error object or a pnpm crash. Tests run it with a fake `pnpm` on `PATH` (pattern of
`scripts/ci-local.test.ts` "job gate body") for the three outcomes, a moderate-only report (exit 0) and usage.

#### 4. Gate steps (both copies)

**File**: `scripts/ci-local/gate.sh`, `.github/workflows/ci.yml` (job `gate`), `scripts/ci-local.test.ts`

**Intent**: After `pnpm lint`: `step pnpm format:check` + `pnpm format:check`; then `step audit` +
`scripts/audit-prod.sh`; same order in `ci.yml` (`name: format` / `name: audit`). New fake-pnpm cases in
`describe("job gate body")`: the body runs both steps in that order, and a failing format check or audit fails the job
(the part of follow-up `observability-fixes` #11 this edit triggers; the rest of #11 stays open, noted in Phase 6).

**Contract**: Step markers `::: pnpm format:check` and `::: audit` appear in the gate log between `::: pnpm lint` and
`::: typegen`. The local gate (contract) gains no row in this phase; Phase 6 folds `pnpm format:check` into the
profile's lint row.

### Success Criteria:

#### Automated Verification:

- `pnpm install --frozen-lockfile` exits 0; `package.json` shows the bumped versions, `@types/node` `^22`, prettier and the plugin exact; `grep -c minimumReleaseAgeExclude pnpm-workspace.yaml` is 0 (or the recorded exception)
- `pnpm format:check` exits 0; `.editorconfig`, `.prettierrc.json`, `.prettierignore` exist
- `scripts/audit-prod.sh` on the real tree exits 0 with `audit: ok prod high=0 critical=0`; the pnpm 12.18.0 output shapes for ok / finding / registry error are recorded in handoff §3
- `scripts/audit-prod.test.ts` and the new `scripts/ci-local.test.ts` cases pass
- Deliberate breaks, each red then restored: an over-long line in `src/app/page.tsx` fails `pnpm format:check`; the fake pnpm reporting a high advisory makes the wrapper exit 1; a fake registry error exits 3 with `audit: registry unavailable` (meta-check: the registry case must not exit 0 or 1)
- `shellcheck` on `scripts/audit-prod.sh` and `scripts/ci-local/gate.sh` exits 0 (AGENTS.md shellcheck command, sandbox disabled); actionlint on `ci.yml` exits 0
- Local gate green (baseline 51 test files + 1 = 52, tests +delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has lines matching `^::: pnpm format:check$`, `^::: audit$` and `^audit: ok prod high=0 critical=0$`, and a line matching `Test Files .*passed` with none matching `Test Files .*failed` — format seen as `::: pnpm lint` and `Test Files  51 passed (51)` in `scripts/ci-local.sh --log c56af58b0b200058fc6791ad39d425499fada985 gate`
- [reviewer] Versions within major only; no `--ignore-registry-errors`; `gate.sh` and `ci.yml` job `gate` list the same steps in the same order

---

## Phase 2: Portal shell — kit tokens, empty root page, `/api/health`, standalone output, local smoke

Driver: impl
Driver why: scaffolding from the design kit and framework config; the proof is a build plus an HTTP smoke, not a unit test.
Full e2e in phase gate: no

### Overview

Replace the template with the kit's global layer, an empty root page (mark + product name only, DESIGN-GAP) and a
liveness route; build standalone output; add a local serve/smoke script on port 3100. Read before coding:
`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md`,
`01-app/01-getting-started/15-route-handlers.md`, the metadata `icon` file convention page under
`01-app/03-api-reference/03-file-conventions/`, `01-app/02-guides/self-hosting.md`.

### Changes Required:

#### 1. Global design layer (copied from `designs/`, read-only source)

**File**: `src/app/globals.css`, `src/app/fonts.css` (new), `public/fonts/**` (new: the woff2 files, licences,
`manifest.json`), `src/app/icon.svg` (new), `public/reading-desk-mark.svg` (new), `src/app/layout.tsx`; delete
`src/app/favicon.ico`, `public/{file,globe,next,vercel,window}.svg`

**Intent**: Bind the kit's single palette, self-hosted fonts and mark (`designs/DESIGN.md` § Integration contract,
`designs/docs/BRAND-AND-FONTS.md` § Mark and favicon). Merge the kit's root layout, do not overwrite blindly: no
`next/font`, `<html lang="pl" className="dark">`, metadata title `AI Digest · Reading Desk`, no description copy
invented. Keep the repo's `@tailwindcss/turbopack` loader; do not add `@tailwindcss/postcss`.

**Contract**: `layout.tsx` imports `./globals.css` once; `globals.css` starts with `@import "./fonts.css";` and
`@import "tailwindcss";` as in the kit; font URLs resolve under `/fonts/`. Every copied file is byte-identical to its
`designs/` source except `layout.tsx` (merged) and Prettier formatting of `src/app` files.

#### 2. Root page and liveness route

**File**: `src/app/page.tsx`, `src/app/api/health/route.ts` (new)

**Intent**: The root page renders the mark (`/reading-desk-mark.svg`) and the wordmark „AI Digest” in the serif font,
centred, using only kit tokens — nothing else (DESIGN-GAP comment in the file naming `designs/docs/SCREENS.md`, no
empty-page view). `/api/health` is a static GET handler answering `ok` (`text/plain`), no sha, no state.

**Contract**: `GET /` → 200, HTML contains `>AI Digest<`; `GET /api/health` → 200 body `ok`. No server component
imports `src/core/**`. No client component.

#### 3. Standalone output

**File**: `next.config.ts`

**Intent**: `output: "standalone"` and `poweredByHeader: false`; existing options unchanged.

**Contract**: `pnpm build` writes `.next/standalone/server.js`.

#### 4. Local serve and smoke

**File**: `scripts/portal-local.sh` (new), `scripts/portal-local.test.ts` (new, usage only)

**Intent**: One script for agents and the profile. `serve <port>`: after `pnpm build`, copy `.next/static` and `public`
into `.next/standalone` (as the image does) and run `node .next/standalone/server.js` in the foreground with
`PORT=<port> HOSTNAME=127.0.0.1`. `smoke <port>`: start `serve` in the background, poll `/api/health` (≤ 30 s), assert
`ok`; `GET /` 200 with `>AI Digest<` (rendered node, contract smoke rule); the first `/_next/static/…css` link in the
page → 200; always kill the server it started (trap), never a process it did not start.

**Contract**: Exit 0 all checks `PASS: …` and `portal-local: ok`; 1 a check failed (`FAIL: <check>`); 2 usage (port not
1024–65535, unknown mode, no build output). Refuses ports 3000 and 4321 (protected, profile § 3 after Phase 6).

### Success Criteria:

#### Automated Verification:

- `pnpm build` writes `.next/standalone/server.js`; `scripts/portal-local.sh smoke 3100` exits 0 with `portal-local: ok`; afterwards `lsof -ti :3100` prints nothing
- `grep -rn "next/font\|Geist\|vercel" src/app` finds nothing; `src/app/favicon.ico` and the five template SVGs are gone; copied files compare equal to their `designs/` sources (`cmp`)
- `scripts/portal-local.test.ts` passes (usage, protected ports)
- Deliberate breaks, each red then restored: the health route answering 500 fails the smoke; the wordmark removed from the page fails the `>AI Digest<` check (meta-check: the assertion matches the rendered node, not a serialized prop); skipping the `.next/static` copy fails the asset check
- `pnpm format:check` exits 0; local gate green (baseline 52 files + 1 = 53)

#### Manual Verification:

- [visual] Screenshots at desktop 1280 px and ~400 px (Claude-in-Chrome, Playwright fallback; server `scripts/portal-local.sh serve 3101`): state 1 root page `/` (dark default: mark + „AI Digest”, kit fonts loaded, no horizontal scroll); state 2 unknown route `/nie-ma` (Next's default 404 inside the root layout); state 3 the tab icon is the ruled-page mark. Compared against `designs/docs/BRAND-AND-FONTS.md` § Mark and favicon and the kit tokens
- [reviewer] No copy beyond the mark, the wordmark and the title; DESIGN-GAP comment present; only kit tokens used (no raw hex in `src/app/page.tsx`)

---

## Phase 3: Portal in the engine image (second entrypoint) and its image smoke

Driver: impl
Driver why: Dockerfile and smoke-script work proven by building and running the image; no unit-testable logic.
Full e2e in phase gate: no

### Overview

One image, two entrypoints: a `portal-build` stage runs `next build`; the last stage (`runtime`, still the default
target) gains `/app/portal`. The image smoke proves the portal under the exact flags the server will use.

### Changes Required:

#### 1. Dockerfile

**File**: `Dockerfile`, `.dockerignore` (check only)

**Intent**: New stage `portal-build` (same `node:22.22.3-bookworm-slim` base, same pnpm version) with a full
`pnpm install --frozen-lockfile`, the sources `next build` needs (`src/app`, `public`, `next.config.ts`,
`tsconfig.json`, `package.json`), `NEXT_TELEMETRY_DISABLED=1`, `pnpm exec next build`. In `runtime`: copy
`.next/standalone` → `/app/portal`, `.next/static` → `/app/portal/.next/static`, `public` → `/app/portal/public`
(owned by root, readable by `node`). `ENTRYPOINT`, `USER node`, `deps` stage and labels unchanged; `runtime` stays last.

**Contract**: `docker run <image>` with no argument still exits 2 with `Usage:`; `docker run --entrypoint node -w
/app/portal <image> server.js` serves the portal on `$PORT`.

#### 2. Image smoke portal block

**File**: `scripts/image-smoke.sh`

**Intent**: Start the portal detached on an `--internal` Docker network with the portal container flags (the set
Phase 4 copies into the wrapper): `--pull never --read-only --tmpfs /tmp:rw,nosuid,nodev,size=64m --tmpfs
/app/portal/.next/cache:rw,nosuid,nodev,size=64m,uid=1000,gid=1000 --cap-drop ALL --security-opt no-new-privileges
--memory 512m --cpus 1 --pids-limit 256 --entrypoint node -w /app/portal -e HOSTNAME=0.0.0.0 -e PORT=3000 -e
NEXT_TELEMETRY_DISABLED=1` plus the health check (`node -e` fetch of `http://127.0.0.1:3000/api/health`,
`--health-interval 30s --health-start-period 20s --health-start-interval 2s --health-timeout 5s --health-retries 3`;
`--health-start-interval` (Docker Engine ≥ 25) makes the first probe run within ~2 s instead of after 30 s, so the
deploy's 60 s wait is not a race (plan-review F3); a shorter interval is allowed in the smoke only). A second container of the same image on that network fetches `/api/health`, `/` and a
static asset; then `docker inspect` health becomes `healthy`. `trap` cleanup removes both containers and the network
(the fake-proxy block is the pattern); every check ends `|| fail` so a missing binary prints `FAIL:` (closed
follow-up `observability-fixes` #14 pattern kept). Header comment names the F-01 checks.

**Contract**: New lines `PASS: portal /api/health ok`, `PASS: portal / renders AI Digest`, `PASS: portal static asset
200`, `PASS: portal healthy under the server flags`; `ALL PASSED` stays the last line; all existing checks unchanged.
If Next writes outside `/tmp` and `.next/cache` under `--read-only`, the fix is another tmpfs, recorded in handoff §6.

### Success Criteria:

#### Automated Verification:

- `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` prints the four portal `PASS:` lines and `ALL PASSED` (sandbox disabled)
- The existing lines still pass, incl. `PASS: no .env*/data/context/.git under /app, uid 1000` and the bare-image `Usage:` exit 2
- Deliberate break: omit the `.next/static` copy in `runtime` → `FAIL:` on the static-asset check; restored (meta-check: the asset URL comes from the served page, not a hard-coded path)
- `shellcheck` on `scripts/image-smoke.sh` exits 0; hadolint not required
- Local gate green (baseline 53 files, +0)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has lines matching `^PASS: portal ` (four) and the line `ALL PASSED` — `ALL PASSED` seen in `scripts/ci-local.sh --log c56af58b0b200058fc6791ad39d425499fada985 image`
- [reviewer] `runtime` is the last stage, engine `ENTRYPOINT` and `USER node` unchanged; image size growth noted in handoff §3

---

## Phase 4: Portal service on the server — `ai-digest-run portal`, unit, installer (inert until enabled)

Driver: tdd
Driver why: no portal mode, unit or installer entry exists; `ai-digest-run.test.ts`, `units.test.ts` and `install-ops.test.sh` with fake docker can fail first.
Full e2e in phase gate: no

### Overview

A long-running unit runs the portal from the `APP_TAG` image. The wrapper gains a `portal` mode so `APP_TAG` is read by
the same `read_tag`/`resolve_tag` the engine uses (one place), with its own pinned flag set.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/systemd/ai-digest-run.test.ts`, `deploy/systemd/units.test.ts`, `deploy/ops/install-ops.test.sh`

**Intent**: Dry-run cases for `portal`: with a valid `APP_TAG` it removes a stale `ai-digest-portal` container
(`docker rm -f`, failure ignored) and `exec`s `docker run --rm --name ai-digest-portal` with exactly `PORTAL_FLAGS`,
`-p 127.0.0.1:3100:3000`, the health flags and `$IMAGE:<APP_TAG>` + `server.js`; no `--env-file`, no `-v`, no
`--network host`, no Claude env; no lock taken; invalid/missing `APP_TAG` or absent image → exit 3 like other modes.
A test asserts `PORTAL_FLAGS` equals the flags of the portal block in `scripts/image-smoke.sh`. Units: eight units;
`ai-digest-portal.service` has `Type=simple`, `ExecStart=/usr/local/sbin/ai-digest-run portal`, `Restart=on-failure`,
`RestartSec=5`, `StartLimitIntervalSec`/`StartLimitBurst` set, `OnFailure=ai-digest-alert@%n.service`,
`After`/`Wants` `docker.service network-online.target`, `SyslogIdentifier=ai-digest-portal`, `WantedBy=multi-user.target`,
and no timer. Installer test: `UNITS` and the `systemd-analyze verify` list include it; it is installed and **not**
enabled.

#### 2. Wrapper mode, unit, installer

**File**: `deploy/systemd/ai-digest-run.sh`, `deploy/systemd/ai-digest-portal.service` (new), `deploy/ops/install-ops.sh`

**Intent**: `portal` mode: `resolve_tag`, then `exec docker run …` in the foreground (systemd supervises it; `docker
run` proxies SIGTERM). Header comment documents the mode. Unit stops cleanly: `TimeoutStopSec=20`,
`ExecStopPost=-/usr/bin/docker rm -f ai-digest-portal`. `install-ops.sh` adds the unit to `UNITS`; its header names it;
it still never enables or starts units.

**Contract**: `PORTAL_FLAGS` sits beside `HARDEN` with a comment that the image smoke uses the same set; `HARDEN` is
unchanged. `alert` for `ai-digest-portal.service` already matches `notify-failure`'s `^ai-digest-[a-z]+\.service$`.

### Success Criteria:

#### Automated Verification:

- Red first: the new `ai-digest-run.test.ts` and `units.test.ts` cases fail before the implementation, other files pass
- Green: `deploy/systemd` and `deploy/ops` tests pass
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` incl. `PASS: systemd units installed and verified` (sandbox disabled)
- shellcheck command from AGENTS.md exits 0
- Deliberate breaks, each red then restored: publish `-p 3100:3000` (no `127.0.0.1:`); a `-v` mount added; the unit `Type=oneshot`; installer enabling the unit (meta-check: the flag-equality test fails when only the image smoke changes)
- Local gate green (baseline 53 files, +0; tests +delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: systemd units installed and verified` and `ALL PASSED` — both seen in `scripts/ci-local.sh --log c56af58b0b200058fc6791ad39d425499fada985 ops-check`
- [reviewer] Portal container: no secrets, no volume, no DB, loopback publish only, memory/CPU/pids limits set; `HARDEN` and the engine modes untouched

---

## Phase 5: Deploy restarts the portal; `ad-ops status` and `prod-verify` prove its sha

Driver: tdd
Driver why: `cmd_deploy`, `cmd_status` and `prod-verify.sh` have no portal branch; `ad-deploy.test.ts`, `ad-ops.test.ts` and `prod-verify.test.ts` with fake docker/systemctl can fail first.
Full e2e in phase gate: no

### Overview

The deploy restarts an active portal on the new tag and waits for health; status reports the portal; verify requires
it only when it is enabled, so production verify stays green until the maintainer installs and enables it.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/ops/ad-deploy.test.ts`, `deploy/ops/ad-ops.test.ts`, `scripts/prod-verify.test.ts`, `deploy/ops/install-ops.test.sh` (status assertions only)

**Intent**: Deploy: portal active → `systemctl try-restart ai-digest-portal.service` after `write_env` and before
`prune`, then health polled until `healthy` (prints `portal=restarted health=healthy`); inactive/not-found → no wait,
`portal=not-active`; never healthy within the bound → `portal=restarted health=<v>`, a `warning:` line and an audit
line, exit 0 `result=deployed`, `APP_TAG` the new sha and `prune` still run (plan-review F1). Status: full output pinned with the four new lines for enabled+healthy, disabled, not-found, and a container on a
different tag. Verify: old status without portal lines → exit 0 with the notice; enabled + matching tag + healthy → 0;
enabled + other tag → 1; enabled + `unhealthy`/`starting`/`none` → 1; enabled + `portal_active` not `active` → 1;
`disabled` → 0 with notice.

#### 2. Implementation

**File**: `deploy/ops/ad-deploy-root`, `deploy/ops/ad-ops-root`, `scripts/prod-verify.sh`

**Intent**: `cmd_deploy` restart + bounded wait (60 s, poll 2 s) only when `systemctl is-active` says `active`; the
wait reports, it never `die`s (§ Critical Implementation Details).
`cmd_status` appends, after `proxy_file=`: `portal=<enabled|disabled|not-found|other>` (`systemctl is-enabled`),
`portal_active=<active|inactive|failed|activating|other>`, `portal_tag=<40-hex|none|invalid>` (from `docker inspect
-f '{{.Config.Image}}' ai-digest-portal`, tag part validated like `read_tag`), `portal_health=<healthy|starting|
unhealthy|none>`; every value validated against its set, never raw output. `prod-verify.sh` adds the rule from
§ Critical Implementation Details; its header documents it.

**Contract**: `prod-verify.sh` exit codes 0/1/2/4 unchanged; `ok` line unchanged (`prod-verify: ok <sha>`); a portal
failure prints `prod-verify: portal=<v> portal_active=<v> portal_tag=<v> portal_health=<v> (wanted <sha>, active,
healthy)` on stderr. `deploy.yml` untouched; `prod-deploy.sh` needs no change (it calls `prod-verify.sh`).

### Success Criteria:

#### Automated Verification:

- Red first: the new cases fail before the implementation, other files pass
- Green: `deploy/ops` and `scripts` tests pass; `install-ops.test.sh` in Docker ends `ALL PASSED`
- Deliberate breaks, each red then restored: verify ignoring `portal_tag`; verify ignoring `portal_health` (meta-check: verify is now the only place an unhealthy portal fails the release); verify failing on missing portal lines (meta-check: this is the case that keeps production verify green before the reinstall); restart placed after `prune`; `cmd_deploy` dying on an unhealthy portal; status printing raw `docker inspect` output
- shellcheck command from AGENTS.md exits 0
- Local gate green (baseline 53 files, +0; tests +delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: status works; sudo env_reset drops AD_OPS_APP_DIR, AD_OPS_DRY_RUN and AD_OPS_TEST_PATH` and `ALL PASSED` — both seen in `scripts/ci-local.sh --log c56af58b0b200058fc6791ad39d425499fada985 ops-check`
- [reviewer] Exit codes of `prod-verify.sh` and `prod-deploy.sh` unchanged; the not-enabled notice is the accepted risk "a disabled portal passes verify" (recorded in Open Risks)

---

## Phase 6: Ingress template, runbook, docs, profile, follow-ups, seam sweep and owner rows

Driver: impl
Driver why: config templates, documentation, profile and follow-up bookkeeping plus a diff review; the one static test is written with the template.
Full e2e in phase gate: no

### Overview

The repo carries a domain-free Caddy config and the maintainer's runbook; agent docs and the run profile describe the
portal; follow-ups are booked; the whole diff is swept; the owner's root steps are listed as `[human]` rows.

### Changes Required:

#### 1. Caddy config (domain-free)

**File**: `deploy/caddy/Caddyfile` (new), `deploy/caddy/sites/ai-digest-portal.caddy` (new), `deploy/caddy/caddy.test.ts` (new)

**Intent**: `Caddyfile`: global `default_bind {$AI_DIGEST_PORTAL_BIND}` (the public IPv4, so Caddy never touches
`tailscale serve` on the tailnet address) and `import sites/*.caddy`. Site file: `{$AI_DIGEST_PORTAL_DOMAIN}` →
`reverse_proxy 127.0.0.1:3100`, headers `Strict-Transport-Security`, `X-Content-Type-Options nosniff`,
`Referrer-Policy no-referrer`, `X-Frame-Options DENY`, `X-Robots-Tag "noindex, nofollow"`, `-Server`; a matcher on
`/api/health*` answers `404` before the proxy (the liveness route serves only the container's health check and the
deploy, both on loopback; PRD „Bez zalogowania portal nie ujawnia … stanu” holds after S-01 too — plan-review F2); no
domain or IP literal. Both values live in a
root-owned systemd drop-in for `caddy.service` on the server.

**Contract**: The test asserts the placeholders, the loopback upstream, the headers, the `/api/health*` 404, and that no hostname literal
(anything matching a dotted name other than `127.0.0.1`) appears. Validation:
`docker run --rm -e AI_DIGEST_PORTAL_DOMAIN=portal.example.test -e AI_DIGEST_PORTAL_BIND=127.0.0.1 -v "$PWD/deploy/caddy:/etc/caddy:ro" caddy:<pinned 2.x tag ≥ 2 weeks old> caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile`
exits 0 (tag recorded in the runbook).

#### 2. Runbook

**File**: `deploy/README.md` (§ 1 file list, new § 16 „Portal (M-2 F-01)”, § 15 install list)

**Intent**: § 16 in Polish, the address written as „domena portalu”: (1) checks: hPanel VPS firewall, `ss -tlnp` for
`:80`/`:443`/`:2019` (Caddy's admin port), `free -h`, `docker version --format '{{.Server.Version}}'` ≥ 25
(`--health-start-interval`); (2) DNS A record of the domena portalu → the server's public IPv4 at the registrar panel;
(3) Caddy from its official apt repo, copy `deploy/caddy/` to `/etc/caddy/`, drop-in
`/etc/systemd/system/caddy.service.d/ai-digest-portal.conf` (mode 600, root) with `Environment=AI_DIGEST_PORTAL_DOMAIN=…`
and `Environment=AI_DIGEST_PORTAL_BIND=…`, `systemctl daemon-reload`, `caddy validate`, `systemctl restart caddy`;
(4) `ufw allow 80/tcp`, `ufw allow 443/tcp` (no other rule); (5) reinstall `deploy/` in the § 15 window, then
`systemctl enable --now ai-digest-portal.service`; (6) proofs; rollback: `systemctl disable --now
ai-digest-portal.service`, `ufw delete allow 80/tcp` / `443/tcp`, stop Caddy. Notes: the portal publishes on
`127.0.0.1:3100` only; a disabled portal passes `prod-verify.sh` with a notice; the portal shows no data until S-01.

#### 3. Agent docs and profile

**File**: `AGENTS.md`, `context/foundation/autonomous-run.md` (§§ 2, 3, 6, 9, 12 note), `context/foundation/autonomous-run.env`

**Intent**: `AGENTS.md`: `src/app/` is the portal shell (no longer "untouched template"), Project Structure entries
(`deploy/caddy/`, `ai-digest-portal.service`, `ai-digest-run portal`, `scripts/audit-prod.sh`,
`scripts/portal-local.sh`), Commands (`pnpm format:check`, `scripts/audit-prod.sh`, `scripts/portal-local.sh
serve|smoke <port>`, `ad-ops status` portal lines, `prod-verify.sh` portal rule), gate description. Profile (the step
prompt assigns this edit to the plan; both files together): § 2 lint row `pnpm lint && pnpm format:check`, smoke row
`scripts/portal-local.sh smoke 3100` (after `pnpm build`; the audit stays CI-only); § 3 start `scripts/portal-local.sh
serve <port>` (after `pnpm build`), gate port 3100, visual port 3101, protected 3000 and 4321; § 6 kit `designs/`
(read-only, local-only), tokens `src/app/globals.css`, gaps recorded in the change's `change.md`; § 9 widths 1280 / 400,
no auth flow yet; § 12 a dated note that `--setup` has not re-proven these rows. Env keys `GATE_LINT`, `GATE_SMOKE`,
`DEV_CMD`, `GATE_PORT`, `VISUAL_PORT`, `PROTECTED_PORTS` match.

**Contract**: `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS.

#### 4. Follow-ups bookkeeping

**File**: `context/changes/portal-walking-skeleton/follow-ups/review-fixes.md` (new), `context/archive/2026-11-12-source-health-and-blog-fixes/follow-ups/review-fixes.md`, `context/archive/2026-11-11-observability-fixes/follow-ups/review-fixes.md`, `context/archive/2026-11-08-vps-agent-ops/follow-ups/review-fixes.md`, `context/archive/2026-11-11-audit-fixes-batch/follow-ups/review-fixes.md`

**Intent**: New items, each with `Trigger:`: Playwright via `/10x-e2e-setup` (Trigger: S-01 planning); Prettier scope
widening (Trigger: the first portal code outside `src/app`); `deploy.yml` Verify portal line (Trigger: a deploy whose
portal failure reached verify only); Friday check alarm on a disabled portal (Trigger: the portal enabled for 2 weeks);
kit `/login` password form vs PRD one-time link (Trigger: S-01). Archived: #1 `Closed by portal-walking-skeleton (p1)`
(or the recorded exception); observability #11 `Partly closed … (p1): tests for the format and audit steps`; vps-agent-ops
#6 `Re-deferred by portal-walking-skeleton: no volume in F-01; decide with the first DB use (S-01/S-02)`;
audit-fixes-batch #4 PL-3 (`APP_SHA`, Trigger: next `Dockerfile` edit — fired by Phase 3) `Re-deferred by
portal-walking-skeleton: the portal stage does not change engine identity and the scheduled path prints app_tag; new
Trigger: S-02 (the first portal view showing engine runs) or a digest incident needing the engine build` (plan-review F4).

#### 5. Seam sweep (all phases)

**Intent**: Read the diff of Phases 1–5 for duplicated helpers (two tag readers, a second health-poll loop, the portal
flag set written outside `PORTAL_FLAGS` and the smoke), stale comments (`Dockerfile` "One-shot CLI image", headers of
`ai-digest-run.sh`, `install-ops.sh` "seven units", `ad-ops-root`, `prod-verify.sh`, `image-smoke.sh`), stale docs
(`AGENTS.md` "untouched Next.js template", `deploy/README.md` § 1) and fix them in place; list findings in handoff §3.

### Success Criteria:

#### Automated Verification:

- `deploy/caddy/caddy.test.ts` passes; `caddy validate` in Docker exits 0 (sandbox disabled); deliberate breaks: a literal hostname in the site file, and the `/api/health*` 404 matcher removed, each turn the test red, restored
- The public subdomain named in `context/runs/2026-11-12-f01-f02/run-log.md` appears in no tracked file: `git grep -n -i -F -e <value>` exits 1 (value read at check time, never written into an artifact)
- `validate-rule-files.sh` PASS; deliberate break: a bogus path `deploy/caddy/nothing.caddy` in `AGENTS.md` makes it FAIL, restored
- Profile and env agree: `grep -n 'portal-local.sh smoke 3100' context/foundation/autonomous-run.md context/foundation/autonomous-run.env` matches in both; `grep -n 'untouched Next.js template' AGENTS.md` finds nothing
- Follow-ups: `grep -c '^ *Trigger:' context/changes/portal-walking-skeleton/follow-ups/review-fixes.md` ≥ 5; the four archived files carry the Closed / Partly closed / Re-deferred lines
- Seam sweep done: findings and fixes listed in handoff §3; `grep -n 'seven units\|One-shot CLI image' deploy/ops/install-ops.sh Dockerfile` finds nothing stale
- Scope: `git diff --name-only 89a02d1..HEAD` lists only files named in this plan (plus `context/changes/portal-walking-skeleton/`, `context/foundation/roadmap.md`, `public/fonts/**`)
- Local gate green with the new rows: `pnpm lint && pnpm format:check`, typecheck, Vitest (baseline 53 files + 1 = 54), `pnpm build`, `scripts/portal-local.sh smoke 3100`

#### Manual Verification:

- [human] Confirm deviations from the roadmap/PRD literal text: (a) no browser test in F-01 — Playwright via `/10x-e2e-setup` before S-01 (D6); (b) until S-01 the public address serves an empty page and `/api/health` without login (PRD Access Control „wszystko za logowaniem”; nothing to protect yet — if not accepted, add a Caddy `basic_auth` block before step 6.4) (D7); (c) opening the host's public 80/443 for a neutral Caddy is read as not taking CoiledSpring's ports (PRD Constraints „nie zabiera portów”) (D1); (d) one image, one sha: an enabled portal that is unhealthy after a deploy fails `prod-verify.sh` and the run rolls back the **engine** to `prev_sha` too (the engine keeps running from the schedule throughout; `systemctl disable --now ai-digest-portal.service` decouples it) (D4)
- [human] Pre-checks on the server (`deploy/README.md` § 16 step 1): hPanel VPS firewall state, `ss -tlnp | grep -E ':(80|443) '` empty or only tailscaled on the tailnet IP, `free -h` leaves ≥ 1 GB beside CoiledSpring for the portal's 512 MB limit
- [human] DNS: create the A record of the domena portalu → the server's public IPv4 at the registrar panel; `dig +short <domena portalu>` returns that IP
- [human] Caddy + firewall (§ 16 steps 3–4): Caddy installed from its apt repo, `/etc/caddy/` from `deploy/caddy/`, drop-in with the domain and bind address, `caddy validate` ok, `ufw allow 80/tcp` and `443/tcp`, `ufw status` shows no other new rule
- [human] After the deploy of the merge sha (`scripts/prod-verify.sh <merge sha>` exit 0 first), in the § 15 window (Saturday–Wednesday after 09:00, no unit active): on the Mac `git checkout main && git pull` and `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`; on the server as root `systemctl is-active ai-digest-daily.service ai-digest-friday.service ai-digest-check.service` (three `inactive`), `bash /root/ai-digest-deploy/ops/install-ops.sh` (`changed:` for `ai-digest-portal.service`, `ad-ops-root`, `ad-deploy-root`, `ai-digest-run`; `done`), `systemctl list-timers 'ai-digest-*'` (timers still enabled), then `systemctl enable --now ai-digest-portal.service`
- [human] Proof (§ 16 step 6): `https://<domena portalu>/` shows the mark and „AI Digest” with a valid certificate; `https://<domena portalu>/api/health` answers 404 (liveness not public); `http://` redirects to `https://`; the CoiledSpring `.ts.net` URL still answers on the tailnet; `ssh ad-ops status` shows `portal=enabled`, `portal_active=active`, `portal_tag=<merge sha>`, `portal_health=healthy`; `scripts/prod-verify.sh <merge sha>` exit 0 without the not-enabled notice
- [human] Next deploy after enabling: the following merge's `scripts/prod-deploy.sh wait <sha>` exits 0 and `ssh ad-ops status` shows `portal_tag=<that sha>` (the deploy restarted the portal)
- [human] `/10x-autonomous-run --setup` refresh before S-01 confirms profile §§ 2, 3, 6, 9 (port 3100/3101, protected 3000/4321, design source `designs/`)
- [human] Roadmap close-out: when F-01 is archived, `/10x-roadmap` records that the browser test moved to S-01's prerequisites (decision D6)

---

## Testing Strategy

### Unit Tests:

- `scripts/audit-prod.test.ts`: ok / high finding / moderate only / registry error / usage, fake `pnpm`.
- `scripts/ci-local.test.ts`: the gate body runs the format and audit steps in order; each failing fails the job.
- `scripts/portal-local.test.ts`: usage and protected ports (the live smoke is the gate row).
- `deploy/systemd/ai-digest-run.test.ts`: `portal` mode argv, tag errors, flag-set equality with the image smoke.
- `deploy/systemd/units.test.ts`: the eighth unit's keys; no timer.
- `deploy/ops/ad-deploy.test.ts`, `ad-ops.test.ts`, `scripts/prod-verify.test.ts`: restart ordering and wait,
  status lines, verify rule incl. the old-status case.
- `deploy/caddy/caddy.test.ts`: placeholders, upstream, headers, no hostname literal.

### Integration Tests:

- `scripts/portal-local.sh smoke 3100` on the standalone build (local gate from Phase 6).
- `scripts/image-smoke.sh` portal block on the built image (CI job `image`).
- `install-ops.test.sh` in Docker with `systemd-analyze verify` (CI job `ops-check`).
- `caddy validate` in Docker (Phase 6, by hand).

### Manual Testing Steps:

1. Phase 2 `[visual]` screenshots (root, 404, icon; 1280 and ~400 px).
2. The maintainer's § 16 steps and proofs (`[human]` rows 6.10–6.15).

## Performance Considerations

The portal container is capped at 512 MB, 1 CPU, 256 pids; an idle standalone Next server uses roughly 100–150 MB
(inference). The engine's 2 GB containers run briefly at 05:00 and Friday; the portal leaves the rest of the host to
CoiledSpring. The image grows by the standalone output (tens of MB); the `image` CI job gets a full install +
`next build` stage (a few minutes on a cold cache).

## Migration Notes

No database migration. Server rollout order is safe both ways: new repo scripts with old server scripts (verify passes
with a notice), new server scripts with the unit disabled (`try-restart` is a no-op). Rollback of the portal is
`systemctl disable --now ai-digest-portal.service` (+ UFW rule removal); an image rollback through
`PROD_ROLLBACK_CMD` restarts an enabled portal on `prev_sha`.

## References

- Research: `context/changes/portal-walking-skeleton/research.md`
- Identity and claim table: `context/changes/portal-walking-skeleton/change.md`
- Roadmap: `context/foundation/roadmap.md` § F-01; PRD: `context/foundation/prd-v2.md` (Access Control Changes, Constraints & Compatibility)
- Health-check fixes: `context/foundation/health-check.md` § Recommended Fixes
- Patterns: `deploy/systemd/ai-digest-run.sh` `read_tag`/`resolve_tag`/`HARDEN`; `scripts/image-smoke.sh` fake-proxy block; `deploy/ops/ad-deploy-root` `cmd_deploy`; `deploy/ops/ad-ops-root` `cmd_status`
- Format example: `context/archive/2026-11-12-blog-post-summaries/plan.md`
- Kit: `designs/DESIGN.md` § Integration contract, `designs/docs/BRAND-AND-FONTS.md`, `designs/docs/SCREENS.md`

## Open Risks & Assumptions

- A portal the maintainer never enables (or later disables) passes `prod-verify.sh` with a notice — accepted for
  F-01 (follow-up: Friday check alarm).
- Until the maintainer reinstalls `deploy/`, the deploy does not restart the portal; until then the portal is not
  enabled either, so nothing runs stale.
- pnpm 12's `minimumReleaseAge` default is unknown: a refused version is stepped down and recorded (Phase 1).
- `tailscale serve` may hold 443 on the tailnet IP; binding Caddy to the public IPv4 avoids the clash (runbook check).
- The standalone server under `--read-only` may need another tmpfs; Phase 3 proves it in the image smoke.
- `--health-start-interval` needs Docker Engine ≥ 25 on the server (runbook § 16 step 1 checks); the image smoke on the
  Mac's Docker proves the flag set, not the server's engine version (plan-review F3).
- Phase 4 `portal` mode: `exec` cannot take the wrapper's `run` shell function, and the `EXIT` trap does not fire after
  `exec`; the dry-run test must still see the argv (e.g. print it, then `exec docker …` only when not dry-run)
  (plan-review F6).
- `systemctl is-enabled` on a missing unit exits non-zero with `not-found` or only stderr depending on the systemd
  version; `cmd_status` maps both to `portal=not-found` (plan-review F7).
- `ufw allow 80/tcp`/`443/tcp` open the ports on every interface; only Caddy (bound to the public IPv4) listens there
  and Docker publishes on loopback only, so nothing else becomes reachable; narrowing to the public interface is a
  maintainer option in § 16 (plan-review F5).

## Autonomous decisions

- **D1 — Ingress: Caddy on the host (apt), `default_bind` the public IPv4, UFW 80/443, upstream `127.0.0.1:3100`.**
  Rejected: Cloudflare Tunnel (zone must move to Cloudflare; owner input: DNS at the registrar), Tailscale Funnel (no
  custom domain; would share CoiledSpring's node name), Caddy in Docker (bypasses UFW), nginx + certbot (same exposure,
  more parts). Reads PRD „nie zabiera portów” as "not CoiledSpring's ports" → `[human]` row 6.9 (c). Would change: the
  owner moving the zone to Cloudflare (→ tunnel), or CoiledSpring installing a proxy first (→ a site block there).
- **D2 — One image, second entrypoint (`/app/portal`).** Rejected: a second image/target (doubles pull, label check,
  smoke, prune, `deploy.env`). Would change: image size or build time becoming a problem.
- **D3 — Portal runs as a `portal` mode of `ai-digest-run.sh`, not a separate wrapper (research proposed one).** Why:
  `read_tag`/`resolve_tag`, `die`, the dry-run test harness and the installer path already exist there; tag parsing
  stays in one place. Rejected: a new `/usr/local/sbin/ai-digest-portal` (a third copy of `read_tag`). Would change:
  the wrapper's lock/exit semantics getting in the way of a long-running mode during implementation.
- **D4 — Deploy waits for health and reports; verify fails an unhealthy enabled portal** (revised by plan-review F1).
  Why: the run rolls back only after a verify exit 1; a non-zero `DEPLOY_CMD` is BLOCKED without rollback, so the
  original `die … portal` would have left the portal down. Rejected: `die` in `cmd_deploy` (no automatic recovery).
  Accepted coupling: the rollback also returns the engine to `prev_sha` (one image), `[human]` row 6.9 (d).
  `deploy.yml` Verify unchanged (follow-up). Would change: a flaky health check causing false rollbacks, or the owner
  rejecting 6.9 (d) (then verify reports the portal on a separate exit the run treats as a NOTE).
- **D5 — Verify: portal checked only when `portal=enabled`; missing lines pass with a notice.** Why: the server keeps
  the old `ad-ops-root` until the maintainer reinstalls. Would change: the reinstall done and the portal enabled for
  a while (then a follow-up can make a missing line a failure).
- **D6 — No browser test in F-01, deferred to before S-01**, against the roadmap outcome. Why: E2E=off and
  `/10x-e2e-setup` is interactive. `[human]` rows 6.9 (a), 6.17. Would change: the maintainer running the setup first.
- **D7 — Public empty page and `/api/health` without login until S-01**, against PRD Access Control's literal
  „wszystko za logowaniem”. Why: no data or state exists to protect; `/api/health` is closed at Caddy (404) so it never
  becomes a public state probe, also after S-01 (plan-review F2). Rejected: Caddy
  `basic_auth` now (a server secret to manage for an empty page). `[human]` row 6.9 (b). Would change: the owner
  wanting the address closed until S-01.
- **D8 — Prettier scope `src/app`, `printWidth` 120, through the `format:check` script.** Rejected: `--check .`
  (reformats ~300 engine/doc files). Would change: a decision to format the whole repo in one slice.
- **D9 — Audit: own wrapper parsing pnpm's JSON, exit 3 on a registry error; CI-only, not a local gate row.** Why:
  `--ignore-registry-errors` turns an outage into a pass; a local registry outage must not block phase commits.
  Would change: pnpm offering distinct exit codes (then the wrapper shrinks).
- **D10 — Ports: server publish and local gate 3100, visual 3101, protected 3000 and 4321.** Rejected: 3000 (Next
  default, likely the maintainer's dev port), 4321 (CoiledSpring). Would change: the `--setup` refresh naming other
  ports.
- **D11 — Versions: prettier 3.9.10 (3.10.x is under two days old), others the newest within major; `linkedom` kept
  at 0.18.14.** Would change: pnpm refusing a version (step down, recorded).
- **D12 — Portal uid = image uid 1000, no volume; follow-up `vps-agent-ops` #6 re-deferred to the first DB use.**
  Would change: F-01 needing the DB.
- **D13 — Six phases (impl ×4, tdd ×2), complexity HIGH, 0 questions asked** (autonomous run; research + owner inputs
  settle every product question; the rest decided here). Phases 4 and 5 kept apart: each touches a different trio of
  scripts and tests, and together they exceed one agent's comfortable scope. Would change: a plan review asking to
  merge them.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Gate hygiene — Prettier, production audit, dependency fixes (health-check 2–6)

#### Automated

- [x] 1.1 Frozen-lockfile install exits 0 with bumped versions, types/node ^22, prettier pinned, release-age excludes removed (or exception recorded) — a415358
- [x] 1.2 pnpm format:check exits 0; .editorconfig, .prettierrc.json, .prettierignore exist — a415358
- [x] 1.3 audit-prod.sh exits 0 on the real tree; pnpm audit output shapes recorded — a415358
- [x] 1.4 audit-prod and new ci-local gate-body tests pass — a415358
- [x] 1.5 Deliberate breaks (unformatted line, high advisory, registry error) go red and are restored — a415358
- [x] 1.6 shellcheck on audit-prod.sh and gate.sh, actionlint on ci.yml exit 0 — a415358
- [x] 1.7 Local gate green (baseline + 1 file + delta) — a415358

#### Manual

- [x] 1.8 [reviewer] (CI at ship) gate log has format, audit and audit ok lines and Test Files passed with none failed — CI ci-local@cf2af52
- [x] 1.9 [reviewer] Versions within major; no ignore-registry-errors; gate.sh and ci.yml list the same steps — impl-review

### Phase 2: Portal shell — kit tokens, empty root page, `/api/health`, standalone output, local smoke

#### Automated

- [x] 2.1 Build writes standalone server; portal-local smoke 3100 exits 0 and leaves no listener — 3fa189c
- [x] 2.2 Template font, Geist and Vercel files gone; copied kit files equal their sources — 3fa189c
- [x] 2.3 portal-local usage tests pass — 3fa189c
- [x] 2.4 Deliberate breaks (health 500, wordmark removed, static copy skipped) go red and are restored — 3fa189c
- [x] 2.5 format:check exits 0; local gate green (baseline + 1 file + delta) — 3fa189c

#### Manual

- [ ] 2.6 [visual] Root page, 404 and tab icon at 1280 px and ~400 px match the kit
- [x] 2.7 [reviewer] No copy beyond mark, wordmark and title; DESIGN-GAP comment; kit tokens only — impl-review

### Phase 3: Portal in the engine image (second entrypoint) and its image smoke

#### Automated

- [x] 3.1 Image build and image-smoke print the four portal PASS lines and ALL PASSED — 6cb49cf
- [x] 3.2 Existing image checks still pass incl. no .env under /app and bare-image Usage exit 2 — 6cb49cf
- [x] 3.3 Deliberate break (no static copy in runtime) fails the asset check and is restored — 6cb49cf
- [x] 3.4 shellcheck on image-smoke.sh exits 0 — 6cb49cf
- [x] 3.5 Local gate green (baseline, +0 files) — 6cb49cf

#### Manual

- [x] 3.6 [reviewer] (CI at ship) image log has four ^PASS: portal lines and ALL PASSED — CI ci-local@cf2af52
- [x] 3.7 [reviewer] runtime is the last stage; engine entrypoint and USER unchanged; size growth noted — impl-review

### Phase 4: Portal service on the server — `ai-digest-run portal`, unit, installer (inert until enabled)

#### Automated

- [x] 4.1 Red first: new wrapper and unit cases fail, other files pass — 2a50648
- [x] 4.2 Green: deploy/systemd and deploy/ops tests pass — 2a50648
- [x] 4.3 install-ops.test.sh in Docker ends ALL PASSED with systemd units verified — 2a50648
- [x] 4.4 shellcheck exits 0 — 2a50648
- [x] 4.5 Deliberate breaks (bare publish, volume, oneshot unit, installer enabling) go red and are restored — 2a50648
- [x] 4.6 Local gate green (baseline, +0 files, tests + delta) — 2a50648

#### Manual

- [x] 4.7 [reviewer] (CI at ship) ops-check log has systemd units verified and ALL PASSED — CI ci-local@cf2af52
- [x] 4.8 [reviewer] Portal container has no secrets, volume or DB, loopback publish, limits set; HARDEN untouched — impl-review

### Phase 5: Deploy restarts the portal; `ad-ops status` and `prod-verify` prove its sha

#### Automated

- [x] 5.1 Red first: new deploy, status and verify cases fail, other files pass — 7614712
- [x] 5.2 Green: deploy/ops and scripts tests pass; install-ops.test.sh ends ALL PASSED — 7614712
- [x] 5.3 Deliberate breaks (tag or health ignored, missing lines fail, restart after prune, deploy dying on the portal, raw inspect output) go red and are restored — 7614712
- [x] 5.4 shellcheck exits 0 — 7614712
- [x] 5.5 Local gate green (baseline, +0 files, tests + delta) — 7614712

#### Manual

- [x] 5.6 [reviewer] (CI at ship) ops-check log has the status-works line and ALL PASSED — CI ci-local@cf2af52
- [x] 5.7 [reviewer] prod-verify and prod-deploy exit codes unchanged; not-enabled notice is the recorded accepted risk — impl-review

### Phase 6: Ingress template, runbook, docs, profile, follow-ups, seam sweep and owner rows

#### Automated

- [x] 6.1 caddy.test.ts passes; caddy validate exits 0; literal hostname break goes red and is restored — 33f2a13
- [x] 6.2 The public subdomain appears in no tracked file — 33f2a13
- [x] 6.3 validate-rule-files PASS; bogus path break FAILs and is restored — 33f2a13
- [x] 6.4 Profile and env agree on the portal smoke; AGENTS.md no longer calls src/app an untouched template — 33f2a13
- [x] 6.5 Follow-ups file has at least 5 Trigger lines; archived files carry their lines — 33f2a13
- [x] 6.6 Seam sweep findings listed in handoff; no stale unit-count or one-shot-image comments — 33f2a13
- [x] 6.7 Scope: diff since 89a02d1 lists only planned files — 33f2a13
- [x] 6.8 Local gate green with the new lint and smoke rows (baseline + 1 file + delta) — 33f2a13

#### Manual

- [x] 6.9 [human] Confirm deviations: no browser test in F-01, public empty page without login until S-01, public 80/443 for a neutral Caddy, engine rollback on an unhealthy portal — decyzja właściciela 2026-11-13: publiczna pusta strona bez logowania do S-01 i porty 80/443 zaakceptowane, § 16 teraz; pozostałe odstępstwa (brak testu przeglądarkowego w F-01, rollback silnika przy chorym portalu) do potwierdzenia; decyzja właściciela 2026-11-13: rollback silnika przy chorym portalu zaakceptowany (jeden obraz, jeden sha); brak testu przeglądarkowego w F-01 nieaktualny — S-01 ma E2E
- [x] 6.10 [human] Server pre-checks: hPanel firewall, listeners on 80/443, free memory — zrobione 2026-11-14: na 80/443 słucha tylko istniejący Caddy (publiczny IPv4) i tailscaled (100.x), pamięć i Docker w normie, zapora już otwarta dla innych stron
- [x] 6.11 [human] DNS A record for the domena portalu points at the server — zrobione 2026-11-14: rekord A domeny wskazuje na publiczny adres Caddy (sprawdzone z Maca przed instalacją strony)
- [x] 6.12 [human] Caddy installed with the repo config and drop-in; UFW 80/443 added — zrobione 2026-11-14 inaczej niż w planie: Caddy jest współdzielony z innymi projektami, więc dołożony tylko plik strony z domeną i `bind` (runbook § 16 krok 4, wariant A), walidacja + `reload`, bez rsync --delete, drop-inu i restartu; UFW 80/443 było już otwarte
- [x] 6.13 [human] Reinstall deploy/ in the window after the deploy, then enable the portal unit — zrobione 2026-11-14: reinstalacja deploy/ (install-ops), potem `portal.env` i `systemctl enable --now ai-digest-portal.service`, healthy
- [x] 6.14 [human] Proof: HTTPS page, health not public, CoiledSpring still answers, ad-ops status portal lines, prod-verify exit 0 — zrobione 2026-11-14: HTTPS `/login` 200, certyfikat Let's Encrypt, `/api/health*` 404, CoiledSpring w tailnecie 200, `ssh ad-ops status` portal=enabled active healthy portal_ready=yes, prod-verify f78356f kod 0 (runbook § 16 krok 7)
- [x] 6.15 [human] Next deploy after enabling restarts the portal on the new sha — decyzja właściciela 2026-11-18: portal_tag równy app_tag 4eebd99 po wdrożeniu
- [x] 6.16 [human] --setup refresh confirms profile sections 2, 3, 6, 9 before S-01 — zamknięte 2026-11-13: profil odświeżony przez --setup w runie 2026-11-13-obsfix-s01, przed S-01
- [x] 6.17 [human] Roadmap close-out records the browser test moved to S-01 prerequisites — zamknięte 2026-11-13: test przeglądarkowy przeszedł do S-01 (Playwright, 7 testów E2E na main 673076f)
