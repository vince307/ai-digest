# Handoff — `landing-gates` (slice fix:landing-gates)

Written by `/10x-new` (run `2026-11-23-audit-fixes-2`, third change). The change identity exists: nine findings of the
night audit (11-23n) checked against `b78b981`, all in scope. The next agent must cite every id as „(11-23n)” — the
evening and 2026-11-18 reports reuse the same numbers for other findings.

## 1. State

| | |
|---|---|
| Branch | `feat/landing-gates`, cut from `main` at `b78b981` |
| Commits | 1 (`docs(landing-gates): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were written) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/landing-gates/change.md` | identity: verbatim source, finding table (repo now / scope), OB-219 feasibility, migration none, `deploy/` yes, image affected, UI views, no DESIGN-GAP, follow-up table, autonomous decisions |
| `context/changes/landing-gates/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/landing-gates` |
| repo checks per finding (grep by symbol: `portal-local.sh` `cache_control`/`>Zaloguj<`, `image-smoke.sh` `client_js` and portal env, `src/proxy.ts` `cfg.ok`, `ad-ops-root` `portal_state`, `newsletter.tsx`, `fonts.css` vs tests, `ci-local.sh` `ALL_JOBS`, `thumb-image.tsx`, degraded copy in tests) | all nine findings hold on `b78b981` |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research landing-gates`

## 5. Open

- OB-219 (11-23n): research must measure, in a ci-local-style container, `pnpm exec playwright test --project anon`
  (and the full suite) on the pinned `mcr.microsoft.com/playwright:v1.65.0-*` image: Node major vs `.nvmrc` 22,
  better-sqlite3 native build, run time; the plan states the added CI time and the job `timeout`
  (`scripts/ci-local.sh` `ALL_JOBS`, `run_in`).
- OB-214 (11-23n): research names what really opens `portal.db` in `scripts/image-smoke.sh` today (the proxy does not:
  `src/proxy.ts` `proxy` skips the cookie when `cfg.ok` is false) and the minimal valid portal config for the smoke.
- OB-215 (11-23n): `deploy/ops/ad-ops-root` `portal_state` change → Claude reinstalls `deploy/` after the deploy,
  never Friday 05:00–09:15 Warsaw; `scripts/prod-verify.sh` must tolerate the old `ad-ops-root` (missing key = notice).
- Conditional follow-up `2026-11-23-portal-error-alarms` F9 (`.dockerignore` `**/node_modules`): fires only if a phase
  edits the `Dockerfile`.
- DESIGN-GAPs: none added.

## 6. Autonomous decisions

See `change.md` `## Autonomous decisions` (all nine in scope; OB-219 separate `e2e` job on the Playwright image with at
least `anon`; OB-224 no visible copy; OB-226 render tests first; OB-215 missing key = notice). Additionally:
- **Next step `/10x-research`, not the skill's default `/10x-plan`** — the container route, run time and the real
  `portal.db` opener are unknowns. Would change: none of these being open.
- **Clipboard copy skipped** (unattended step). Would change: an interactive session.
