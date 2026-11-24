# Handoff — `landing-gates` (slice fix:landing-gates)

Written by `/10x-research` (run `2026-11-23-audit-fixes-2`, third change). Research is complete in `research.md`; no
product code changed. The next agent must not plan route (a) for OB-219 (the Playwright image ships Node 26 and no
corepack) and must not „fix” image-smoke's portal.db comment as false — it is true; the gap is `portal-local.sh` and the
signed-in branch. Cite every id as „(11-23n)”.

## 1. State

| | |
|---|---|
| Branch | `feat/landing-gates`, cut from `main` at `b78b981` |
| Commits | 2 (`docs(landing-gates): change identity (autonomous run)`, `docs(landing-gates): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/landing-gates/research.md` | findings per OB id (symbol anchors), two Docker measurements with times, OB-214 correction, OB-215 word set, OB-224/OB-226 test levels, proposed 6 phases with drivers and Full-e2e flags |
| `context/changes/landing-gates/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/landing-gates/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/landing-gates` |
| `docker pull mcr.microsoft.com/playwright:v1.65.0-noble` + `node --version` / `corepack enable` in it | 122 s pull, 2 541 621 169 B; `v26.13.1`; corepack and pnpm exit 127 → route (a) rejected |
| throwaway `node:22-bookworm` container (`v22.23.4`): `pnpm install --frozen-lockfile` / `playwright install --with-deps chromium` / `pnpm build` / `CI=1 playwright test --project anon` / full suite | 25 s / 46 s / 30 s / 30 s **36 passed** / 157 s **79 passed, 1 failed (`stream-reports.spec.ts` stream cut, 3 tries), 32 did not run**; whole job 289 s |
| cleanup | both containers removed, the Playwright image removed, no `ad-research*` container or image left (`docker ps -a`, `docker images`) |
| code reading (`src/proxy.ts` `proxy`, `config.ts` `readSessionConfig`, `login.ts` `hasSession`/`open`, `portal-auth.ts`, `image-smoke.sh` portal block, `portal-local.sh` smoke) | image smoke reaches `hasSession` (session config = `AI_DIGEST_ROOT` + `PORTAL_PUBLIC_URL`, both set there); portal-local smoke does not |
| lint / typecheck / unit / build / smoke / e2e (local gate) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan landing-gates`

## 5. Open

- OB-219 (11-23n): `tests/e2e/stream-reports.spec.ts` (test „a chat stream that ends without an end frame reports stream
  cut”) fails in the Linux container under `CI=1`, host baseline green; cause not investigated. The proposed job runs
  `--project anon` only; full suite = follow-up with `Trigger: stream-reports green in the ci-local e2e container`.
- Phase 6 (ci-local `e2e` job) changes the gate: profile § 5 `CI_JOBS` (+ `autonomous-run.env`) and § 11, and
  `context/foundation/test-stack.md` § E2E („not yet a ci-local job”), are skill-owned — the run/owning skill updates
  them, not a plan phase.
- OB-215 (11-23n): `deploy/` change (and OB-224's wrapper exclusion in `deploy/systemd/ai-digest-run.sh`) → Claude
  reinstalls `deploy/` after the verified deploy, never Friday 05:00–09:15 Warsaw; `scripts/prod-verify.sh` must treat a
  missing `portal_landing=` as a notice. The Caddy-side half of OB-215 stays uncovered (no host name in the repo).
- Conditional follow-up `2026-11-23-portal-error-alarms` F9 (`.dockerignore` `**/node_modules`): not fired — no
  Dockerfile edit is planned (`public/` is already copied).
- DESIGN-GAPs: none added (OB-224 without visible copy).

## 6. Autonomous decisions

- **OB-219 route (b) `node:<.nvmrc>-bookworm` + per-run `playwright install --with-deps chromium`, not the pinned
  Playwright image.** Why: measured Node 26 / no corepack there. Would change: a Playwright image with Node 22 and
  corepack for 1.65.0.
- **Job scope `--project anon`, not the full suite.** Why: anon green in 30 s; full suite red on one spec in the
  container. Would change: `stream-reports.spec.ts` green in the container → full suite (+~2 min).
- **OB-214 kept in scope with a narrower target** (portal-local smoke session branch + a valid-session request in both
  smokes; image-smoke comment corrected for precision, not as false). Would change: none — evidence is direct code.
- **OB-224: attribute + one counted `kind=thumb` report excluded from the owner alarm count.** Rejected: attribute only
  (mass failure stays invisible outside devtools). Would change: the owner preferring no new journal word.
- **OB-226: render tests of extracted props-only views; E2E rejected** (one shared engine root). Would change: an
  extraction that alters behaviour or markup.
- **Phase 6 (ci-local job) last.** Why: it changes the gate. Would change: none.
- Research workers not spawned (scope fit one agent with targeted reads plus measurements); clipboard step skipped
  (unattended).
