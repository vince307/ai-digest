# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-new` step: the change folder exists with `change.md` (status `new`), including the roadmap
claim-vs-repo table, design-kit binding, triggered follow-ups and owner inputs. The one thing the next agent must
not get wrong: the shared server has **no public 80/443 ingress today** (CoiledSpring is tailnet-only behind UFW),
and every server-side root step is a maintainer runbook step — the public address is server config, never in code.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | 1 on the branch (this step: `docs(portal-walking-skeleton): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit (only the two files below staged, by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-walking-skeleton/change.md` | Change identity: roadmap claim vs repo table, design-kit binding + DESIGN-GAP, migration (none), triggered follow-ups with scope take, owner inputs, autonomous decisions |
| `context/changes/portal-walking-skeleton/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-walking-skeleton` |
| uniqueness: `ls context/changes context/archive \| grep portal` | no collision |
| repo facts behind the claim table (`ls src/app`, `src/core/db/migrations`, `package.json` versions, `Dockerfile`, `scripts/ci-local/gate.sh`, `next.config.ts`, `pnpm-workspace.yaml`) | observed in this step, as written in `change.md` |
| CoiledSpring ingress (read-only grep of `/Users/kamilp/Dev/CoiledSpring/deploy/{README.md,bootstrap.sh,compose.yml}`) | UFW `deny incoming` + `allow in on tailscale0`; app on `127.0.0.1:4321`; `tailscale serve` 443 on the tailnet; no public 80/443 |
| `ssh ad-ops status` | not run: the docs step needs no live server fact beyond the repo; research may run it (allowlisted) |
| Lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main `89a02d1`: lint OK; typecheck OK; unit 51 files / 1167 tests; build OK — inherited from the contract, unverified here) |

## 4. Next command

`/10x-research portal-walking-skeleton`

## 5. Open

- **ARTIFACT GAP:** profile `context/foundation/autonomous-run.md` §§ 3, 6, 9 still say "none: phase 1 has no UI"
  (no dev/gate port, no protected ports, no design source). F-01 adds a web process; the plan must say how phase
  gates smoke the portal (e.g. `next start` on a chosen port) without a profile port, and a `--setup` refresh is
  needed before S-01 (owner/interactive, not this run).
- **DESIGN-GAP:** no kit view for an empty root page (`designs/docs/SCREENS.md`); recorded in `change.md` § Design kit binding.
- Open questions for research/plan (all in `change.md` claim table): ingress on the shared host (UFW 80/443 +
  reverse proxy with ACME vs tunnel; must not touch CoiledSpring's `tailscale serve`); one image with two
  entrypoints vs a second image; portal restart in `deploy/ops/ad-deploy-root` `cmd_deploy` and a portal health
  line in `ad-ops status` / `scripts/prod-verify.sh` (exit codes 0/1/4 kept); memory/CPU limits; portal uid vs
  the engine's uid 1000 (`2026-11-08-vps-agent-ops` follow-up #6); Prettier `--check` scope; `pnpm audit` network
  failure handling in `scripts/ci-local/gate.sh` and `.github/workflows/ci.yml` (mirrored).
- Follow-ups triggered (details in `change.md`): `2026-11-12-source-health-and-blog-fixes` #1 (in scope);
  `2026-11-11-observability-fixes` #11 (gate.sh edit), #14 (+ `markdown-weekly-digest` #7) if `scripts/image-smoke.sh`
  is edited; `2026-11-11-automatic-friday-run` #13 if `deploy/ops/ad-ops-root` changes.
- Live proof of "HTTPS under the public address" will be a `[human]` row: DNS record not created yet; root steps
  (proxy, certificate, firewall, unit enable, reinstall of `deploy/` in the Sat–Wed window) are the maintainer's.
- Browser test / `/10x-e2e-setup` deferred to before S-01 (E2E=off this run).

## 6. Autonomous decisions

See `change.md` § Autonomous decisions (1–6): next step `/10x-research` (prompt-fixed); title from the roadmap
outcome; health-check scope fixes 2–6; browser test deferred to before S-01; design binding = global
tokens/fonts/layout/mark with the empty page as DESIGN-GAP; old `Trigger: F-01/F-02` lines read as M-1 IDs. Each
lists the rejected options and what would change the answer.
