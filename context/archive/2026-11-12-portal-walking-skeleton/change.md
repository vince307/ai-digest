---
change_id: portal-walking-skeleton
title: Pusty portal na serwerze pod publicznym adresem z HTTPS, wdrażany bramką silnika
status: archived
created: 2026-11-12
updated: 2026-11-12
archived_at: 2026-11-12T20:58:24Z
---

## Notes

Roadmap M-2, foundation **F-01** (`context/foundation/roadmap.md` § Foundations › F-01). Outcome: an empty portal
(no data) runs on the shared server beside the engine, at a public HTTPS address, deployed by the same automatic
route and gate as the engine; the gate also checks formatting and production-dependency vulnerabilities.
PRD refs (`context/foundation/prd-v2.md`): Constraints & Compatibility › Istniejące integracje i środowisko (shared
server, same deploy route, no manual step per deploy), Wymagania jakościowe na granicy portalu, Access Control
Changes (everything behind login — S-01's job; F-01 serves no data, so nothing leaks before S-01).
Unlocks S-01 (the login link must point at a working address).

### Roadmap claim vs repo now (checked 2026-11-12 on `feat/portal-walking-skeleton` at `89a02d1`)

| Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|
| Baseline: `src/app/` is an unused template (layout, start page, styles) | True: `src/app/{layout.tsx,page.tsx,globals.css,favicon.ico}` unchanged since `de65fb8`; `next.config.ts` sets `cacheComponents`, `partialPrefetching`, Turbopack `@tailwindcss/turbopack` loader | None. The design kit wires Tailwind through `@tailwindcss/postcss`; the repo uses the Turbopack loader — the plan picks one, it must not add both |
| Baseline: data = SQLite with migrations 0001–0008 | True: `src/core/db/migrations/0001_items.sql` … `0008_source_health.sql` | None |
| Outcome: portal "działa na serwerze obok silnika" | No web process exists. `Dockerfile` copies only `src/core`, prod `node_modules`, `ENTRYPOINT tsx src/core/cli.ts` — a one-shot CLI image (1.69 GB on the server); no `.next` build in it; the engine runs only as `docker run --rm` from `deploy/systemd/ai-digest-run.sh` | The portal needs an image that carries the `next build` output and a long-running unit beside the timers (new `deploy/systemd/` unit, installed never-enabled by `install-ops.sh`, enabled by the maintainer, runbook § 15 pattern). One image with two entrypoints vs a second image is a plan decision |
| Outcome: "pod publicznym adresem z HTTPS" | Shared host today has **no public 80/443 listener**: CoiledSpring (`/Users/kamilp/Dev/CoiledSpring/deploy/README.md`, `bootstrap.sh`, `compose.yml`, read-only) runs UFW `deny incoming` + `allow in on tailscale0`, publishes only on `127.0.0.1:4321`, and exposes its UI on the tailnet through `tailscale serve` on 443. The owner's subdomain DNS record does not exist yet | Public HTTPS means a new public ingress on the shared host (UFW 80/443 + a reverse proxy with ACME, or a tunnel); every piece is a root step = maintainer runbook step. Docker bypasses UFW, so the portal container publishes on `127.0.0.1` only (CoiledSpring's rule). The address is server config, never in code/tests/image. The live "HTTPS under the public address" proof cannot complete inside this run → a `[human]` Progress row |
| Outcome: "wdrażany tą samą automatyczną drogą" | `Deploy` → `ad-deploy-root` `cmd_deploy` pulls the sha and sets `APP_TAG` in `/opt/ai-digest/deploy.env`; nothing restarts, because the engine reads `APP_TAG` per timer run. `scripts/prod-verify.sh` checks only `app_tag=` and `image_present=` from `ssh ad-ops status` | A long-running portal must be restarted on the new tag by the same deploy (change in `deploy/ops/ad-deploy-root`, reaches the server only after a maintainer reinstall, runbook § 15 window Sat–Wed), and verify should prove the portal runs that sha (e.g. a health line in `ad-ops status`). Any `prod-verify.sh` change keeps exit codes 0/1/4 (profile § 5) |
| Outcome: "bramka sprawdza formatowanie" (health-check fix 2) | No Prettier: no `.prettierrc*`, not in `package.json`, no step in `scripts/ci-local/gate.sh` | In scope. `gate.sh` mirrors `.github/workflows/ci.yml` job `gate` step for step ("change both together"). Scope of `--check` (whole repo vs `src/app` + new files) is a plan decision: formatting the whole engine is a large, noisy diff |
| Outcome: "podatności zależności produkcyjnych" (fix 3) | No `pnpm audit` in `gate.sh`/`ci.yml`; health-check: 0 high/critical, 1 moderate (dev-only minimatch) | In scope: `pnpm audit --prod --audit-level high` in the gate. It needs registry network inside the CI container — a network failure must not read as "vulnerable" (plan) |
| Outcome: "ma pierwszy test przeglądarkowy" | No Playwright; E2E=`off` in this run (profile § 11); `/10x-e2e-setup` is interactive | **Out of this run.** Deferred to before S-01 (S-01 is the first slice with a real view and the access-control risk); the health-check's E2E recommendation (Category B) moves with it. F-01's check of the empty page is an HTTP smoke, not a browser test |
| Backlog Handoff: "w zakresie poprawki 2–5 z `health-check.md`" | Fix 1 done (AGENTS.md has „Phase 2 web app”, „Claude Agent SDK”, „Database access”). Fix 4: `next`/`eslint-config-next` 16.4.5, `react`/`react-dom` 19.3.0, `nodemailer` 10.3.1 (health-check names 16.4.6 / 19.3.1 / 10.5.0 as current). Fix 5: `@types/node` `^20` vs Node 22 in `Dockerfile`/`.nvmrc`. Fix 6: no `.editorconfig` | Scope = fixes **2–6** (fix 6 is quick and harmless). Fix 4 versions are the health-check's of 2026-11-12, re-checked at plan time; a bump must pass `minimumReleaseAge` in `pnpm-workspace.yaml` |
| Unknowns: address and exposure on the shared server — "decyzja w planie, z wywiadem" | Owner inputs given for this run (below); no interview possible | Plan decides from the owner inputs + CoiledSpring's read-only facts, with a reversal condition |
| Risk: portal takes resources from the other project — "limity od początku" | Engine containers already run hardened (`HARDEN` flags in `ai-digest-run.sh`, `--tmpfs … size=`); no memory/CPU limits for a long-running process exist | Plan sets explicit memory/CPU limits on the portal container/unit |

### Design kit binding (profile § 6)

Profile § 6 says "none: phase 1 has no UI" — stale for phase 2; the kit exists locally in `designs/` (read-only,
local-only via `.git/info/exclude`, so `scripts/ci-local.sh` and the image never see it: anything used must be
copied into `src/`/`public/`). F-01 binds only the global layer, per `designs/DESIGN.md` § Integration contract:
- tokens: `designs/src/app/globals.css` (the single palette; replaces the template's `src/app/globals.css`);
- fonts: `designs/src/app/fonts.css` + `designs/public/fonts/` (`designs/docs/BRAND-AND-FONTS.md` § Self-hosted font files);
- root layout: `<html lang="pl" className="dark">` (dark first-visit default), metadata title `AI Digest · Reading Desk` (`designs/src/app/layout.tsx`);
- mark/favicon: `designs/docs/BRAND-AND-FONTS.md` § Mark and favicon (`designs/public/reading-desk-mark.svg`, `designs/src/app/icon.svg`).
Copy keys bound: none beyond the title. **DESIGN-GAP:** the kit has no view for an empty / "portal coming soon"
page (`designs/docs/SCREENS.md` lists Dashboard `/`, Digests, Shares, Login, items, threads — all with data or
auth). F-01's root page shows no invented copy beyond the mark and the product name; the gap is recorded here
(profile § 6 names no gap file). The `/styleguide` dev routes are not copied (they `notFound()` outside development).
Note for S-01: the kit's Login `/login` is a password form; PRD Access Control says a one-time-code link — a
conflict S-01 must resolve, not F-01.

### Migration expected?

No. F-01 serves no data and adds no table (profile § 4). The portal does not open `data/ai-digest.db` in this
slice; if a health route ever touches the DB it is read-only through `src/core/db/` and still needs no migration.

### Follow-ups whose `Trigger:` this slice meets

None names M-2's F-01 or `portal-walking-skeleton`. M-1 used the same IDs F-01/F-02/S-0x (different slices), so
`Trigger: F-01`/`F-02` lines in older archives are **M-1 IDs**, not this slice. Condition-triggered ones this slice
will (or may) hit:

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-12-source-health-and-blog-fixes` #1: drop the nine `minimumReleaseAgeExclude` SDK entries from `pnpm-workspace.yaml` | next dependency change, or 2026-11-13 | **In scope** (fixes 2–5 change dependencies): remove, prove `pnpm install --frozen-lockfile` |
| `2026-11-11-observability-fixes` #11 (job bodies from the working checkout, log dir overwrite, ci-local test gaps) | next change to `scripts/ci-local/*.sh` | Triggered by the `gate.sh` edit. Take: in scope only the part the new steps touch (tests for the new gate steps); the rest stays open with a note — not this slice's goal |
| `2026-11-11-observability-fixes` #12 (`set -e` off inside `job_*`, 125/137 classed as failure) | a new line in a `job_*` body | Only if the plan adds a line to `scripts/ci-local.sh` `job_*` (not to `gate.sh`); otherwise not triggered |
| `2026-11-11-observability-fixes` #14 + `2026-11-11-markdown-weekly-digest` #7 (missing binary in the image smoke exits without `FAIL:`) | next edit of `scripts/image-smoke.sh` | **In scope if** the plan extends the smoke for the portal (likely): fix #14 in the same edit |
| `2026-11-11-automatic-friday-run` #13 (hardened flag set written three times; `cmd_runs` reads the whole journal) | next change to `ai-digest-run.sh` or `ad-ops-root` | Triggered if `ad-ops status` gains a portal line. Take: fix (b) only if `cmd_runs` is touched; (a) applies if the portal unit reuses the hardened flags — then pin them in one place |
| `2026-11-08-vps-agent-ops` #6 (engine runs as uid 1000 = CoiledSpring's `deploy` user) | M-1 F-02 (stale ID) | Relevant: a long-running portal container on the shared host widens it. Take: the plan decides the portal's uid together with DB file access (the portal later reads/writes the same SQLite file and WAL, so it must match the engine's owner); record, not necessarily fix |
| `2026-11-08-ci-local` "image smoke with a reduced environment" | M-1 F-02 (stale ID) / non-maintainer commit | Not triggered; note only |
| `2026-11-08-vps-agent-ops` #2 (real `probe-transcripts` body) | M-1 F-01 (stale ID) | Not this slice; effectively answered (`ad-ops probe-transcripts` exists, runbook § 14) — leave |
| `2026-11-09-transcript-home-proxy` #2 (re-run proxy test + smoke on a Node change) | Node version change in `Dockerfile`/`.nvmrc` | Not triggered unless the plan changes Node (it should not: `@types/node@22` matches Node 22) |

### Owner inputs for this run (from `context/runs/2026-11-12-f01-f02/agent-contract.md`)

- Public address: a subdomain of the maintainer's own domain, named in the run log (not here). The DNS record does
  **not** exist yet; the maintainer creates it at the registrar/hosting panel. The address is server-side
  configuration: never in code, tests or the image; the runbook says „domena portalu” and the owner sets it on the server.
- The server is shared with CoiledSpring. What uses 80/443 there is learned read-only from
  `/Users/kamilp/Dev/CoiledSpring` (never edited) and `ssh ad-ops status` — nothing else on the server.
  Findings so far: see the claim table (no public 80/443; `tailscale serve` on the tailnet 443; UFW deny incoming).
- Every root step on the server (unit install, proxy config, certificate, firewall rule) is a maintainer runbook
  step, installed like the systemd units (`deploy/README.md` § 15); the run never performs it.
- `/10x-e2e-setup` is interactive and **not** part of this run (E2E=off). The health-check's E2E recommendation
  (Category B) is deferred to before S-01. The roadmap's "pierwszy test przeglądarkowy" is therefore not delivered
  by this slice; `/10x-roadmap` should reflect it when F-01 is closed.

## Autonomous decisions

1. **Next step `/10x-research`, not the skill's default `/10x-plan`.** Chosen because the step prompt fixes it and
   the slice needs grounding: ingress on a shared host, image shape, deploy restart and verify paths cross
   `Dockerfile`, `deploy/ops/*`, `deploy/systemd/*`, `scripts/prod-*.sh`, `scripts/ci-local/*` and CoiledSpring's
   setup. Rejected: `/10x-plan` (would plan without the code map), `/10x-frame` (scope is clear). Would change: none
   within this run — the orchestrator fixes the sequence.
2. **Title written from the roadmap outcome**, no intent string was passed. Rejected: the mechanical "Portal walking
   skeleton". Would change: an owner-supplied intent.
3. **Health-check scope = fixes 2–6**, not the roadmap's 2–5. Chosen: the step prompt names 2–6 and fix 6
   (`.editorconfig`) is a one-file, zero-risk change. Rejected: leaving 6 for later. Would change: the plan finding
   `.editorconfig` conflicts with an existing editor setup (none found).
4. **Browser test deferred to before S-01**, contrary to the roadmap outcome. Chosen: E2E=off for this run, and
   `/10x-e2e-setup` is interactive (contract, owner inputs). Rejected: hand-writing a Playwright setup (would bypass
   the skill that owns `test-stack.md`). Would change: the maintainer running `/10x-e2e-setup` before F-01 ships.
5. **Design binding limited to global tokens/fonts/layout/mark, empty page = DESIGN-GAP.** Chosen: profile § 6 is
   stale ("none"), but the kit exists and its integration contract says the tokens are the single palette; binding
   them now avoids a second palette later. Rejected: (a) keep the Next.js template page (shows Vercel copy, not
   "empty portal"); (b) build the Dashboard `/` (needs data and auth — S-02/S-01). Would change: a maintainer
   decision that F-01 must not touch the look (then the template is replaced with a bare page and tokens wait for S-01).
6. **Old `Trigger: F-01/F-02` lines treated as M-1 IDs.** Chosen: those archives predate M-2 (2026-11-07…09) and
   describe M-1's server probe and deploy slices. Rejected: treating them as triggered by this slice. Would change:
   a follow-up whose text names the portal.
7. **Archived with 14 open Progress rows (ship step, 2026-11-12).** Chosen: `Continue archiving`, as the step prompt
   fixes. The four `[reviewer] (CI at ship)` rows (1.8, 3.6, 4.7, 5.6) are ticked after archiving from the PR head's
   `ci-local` logs; `[visual]` 2.6 is covered by `[human]` 6.14; `[human]` 6.9-6.17 are the maintainer's post-run
   checklist (runbook `deploy/README.md` § 16), not a blocker: they need root on the server and a DNS record the run
   cannot create. Rejected: `Resume implementation` (nothing left an agent can do). Would change: a `ci-local` log
   disproving a reviewer row (then BLOCKED, not archived-as-done).
