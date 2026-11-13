<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Portal login readiness visible to the check and ad-ops, cause of a failure in the log and the mail

- **Plan**: context/changes/portal-login-readiness/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-13
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning (fixed), 6 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (after F1 fix) |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (observed in this step, branch `feat/portal-login-readiness`)

Baseline on main at 72a0e4b: lint OK; typecheck OK; unit 62 files / 1442 tests; build OK; smoke OK; e2e 5 passed.

| Gate | Result | vs baseline |
|---|---|---|
| `pnpm lint && pnpm format:check` | OK | = |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK | = |
| `vitest run --passWithNoTests` (sandbox off) | 65 files / 1511 tests passed (before and after the F1 fix) | 62 + 3 files (`log`, `readiness`, `startup`), 1442 + 69 tests |
| `pnpm build` | OK; route table `ƒ /api/health/ready`; no `.next/server/app/api/health/ready.body`; `prerender-manifest.json` 0 hits | |
| `scripts/portal-local.sh smoke 3100` | OK incl. `PASS: /api/health/ready answers`; 3100 free after | |
| `pnpm exec playwright test` (full, cold, 3102/3103 free before and after) | 7 passed | 5 + 2 (`portal-readiness.anon.spec.ts`) |
| `docker run … ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | `ALL PASSED` | |
| shellcheck v0.11.0 (AGENTS.md set) | exit 0 | |
| actionlint 1.7.7 (three workflows) | exit 0 | |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | build OK; smoke `ALL PASSED` incl. `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` and `PASS: portal health kill leaves a health-kill line in the container log` | |

Probe on 3100 (standalone build, `AI_DIGEST_ROOT` = scratchpad root, no portal/mail variables): `/icon.svg` 200, `/reading-desk-mark.svg` 200 (anchored matcher still serves the kit's static files); `/api/health/ready` 503 `no-store`, body `ready=no` / `config=invalid problems=<NAMES only>`; `/api/health/readyx` 401 and `/icon.svgx` 307 (exact `OPEN_PATHS`, anchored exclusions); `?smtp=1` with invalid config does not attempt SMTP. Server killed, 3100 free.

Deliberate breaks re-executed (one at a time):
1. `src/proxy.ts` `OPEN_PATHS` without `/api/health/ready` → `portal-readiness.anon.spec.ts` 2 failed (`Expected: 200, Received: 401`); restored (`git diff` empty), re-run 3 passed (setup + 2).
2. F1 fix: `mode_portal_stopped` inspect without `timeout 5` → "prints the fixed line from ONE inspect" red (`expected 'DOCKER inspect …' to contain 'TIMEOUT 5 docker inspect -f'`); restored, green.

Native arm64 proof (docker server `arm64 linux`, `uname -m` in container `aarch64`; throw-away `node:22-bookworm`, `--init --user 1000:1000 --read-only --cap-drop ALL`, the wrapper's own `health_js` extracted from `mode_portal`, health interval shortened to 2 s; stand-in server SIGSTOPs itself): exit 137, `FailingStreak` 3, `docker logs` = `portal: health-kill pid=7 failures=3`. A second `docker run --name ai-digest-portal` while the stopped container exists → `Conflict` (why the pre-run `docker rm -f` in `mode_portal` and the rm in `portal-stopped` both matter). The real wrapper `ai-digest-run portal-stopped` (dry-run mode, real docker) then printed `portal: stopped exit=137 oom=false health_streak=3 result=exit-code` and removed the container; after `docker stop` → `portal: stopped exit=143 oom=false health_streak=0 result=success`, removed. Break: `health_js` without the `/proc/1/fd/2` write → still exit 137, 0 `health-kill` lines. No container left.

Rollback safety: no file under `src/core/db/migrations/` or `src/core/db/portal-migrations/` in the diff (engine stays at `user_version` 8, portal track unchanged); the only db change is `code` on thrown errors in `src/core/db/open.ts`. The previous image (72a0e4b) never sees anything new written: readiness only reads (plus the documented `BEGIN IMMEDIATE; ROLLBACK`, plan F7). Dropping `--rm`: `mode_portal` keeps `docker rm -f ai-digest-portal` before `docker run --name`, and `mode_portal_stopped` removes it after the stop (proven above).

## Findings

### F1 — `portal-stopped` docker calls were unbounded

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/systemd/ai-digest-run.sh `mode_portal_stopped`
- **Detail**: Plan "Critical Implementation Details / Bounded time" and plan-review F2 require one `docker inspect` under `timeout 5` and `docker rm -f` under `timeout 10` (≤ 15 s inside `TimeoutStopSec=20`). The implementation called both bare; a hung dockerd would let systemd SIGKILL the post command at 20 s with no `portal: stopped` line.
- **Fix**: wrap both calls in `timeout 5` / `timeout 10`; assert `TIMEOUT 5 docker inspect -f` and `TIMEOUT 10 docker rm -f ai-digest-portal` in `ai-digest-run.test.ts` "prints the fixed line from ONE inspect".
- **Decision**: FIXED — 5859c43

### F2 — A readiness-unaware image reads as `portal_ready=unknown`

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/ad-ops-root `portal_ready`; scripts/prod-verify.sh readiness rule
- **Detail**: 72a0e4b and older answer `/api/health/ready` with 401 (proxy), so after the maintainer's reinstall a rollback below this merge with an enabled portal would verify as exit 1 and the Friday check would alarm. Not reachable for this merge (portal not enabled; `ad-ops-root` reinstalled only after the verified deploy, row 4.9).
- **Fix**: none now; follow-up with a trigger.
- **Decision**: DEFERRED → follow-ups/review-fixes.md "impl-review F2"

### F3 — `portalLog` dedup map never evicts

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/portal/log.ts `seen` / `portalLog`
- **Detail**: keys live for the process lifetime; `login_link send failed` keys carry the redacted message tail. Bounded in practice by the global link throttle.
- **Fix**: drop entries older than the window on insert (S-02).
- **Decision**: DEFERRED → follow-ups/review-fixes.md "impl-review F3"

### F4 — Two readiness parsers

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: deploy/systemd/ai-digest-run.sh `portal_ready`; deploy/ops/ad-ops-root `portal_ready`
- **Detail**: Same body parsed twice (installed separately, no shared library); the vocabulary matches today (`ready=`, `config=invalid problems=`, `db=`; the wrapper adds `smtp=`), each covered by its own tests. Already a follow-up from Phase 4.
- **Decision**: ACCEPTED (existing follow-up "Two readiness parsers")

### F5 — Profile § 5 `PROD_VERIFY_CMD` still lists exits 0/1/4

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: context/foundation/autonomous-run.md § 5 (`PROD_VERIFY_CMD`, `DEPLOY_CMD`)
- **Detail**: verify can now exit 3 (external fault) and `prod-deploy.sh` passes it through. Not edited by the run (foundation doc owned by `--setup`).
- **Decision**: [human] — maintainer `/10x-autonomous-run --setup` refresh (part of row 4.12)

### F6 — `portal-stopped` also prints the wrapper's `run: mode=portal-stopped exit=0` line

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/systemd/ai-digest-run.sh `finish` (EXIT trap) under `SyslogIdentifier=ai-digest-portal`
- **Detail**: the generic finish line lands in the portal journal tag; `cmd_runs` reads only `portal:` lines there and only `run: mode=(daily|friday|check|backup|alert)` under `ai-digest-run`, so it is never shown and never leaks anything. Harmless.
- **Decision**: ACCEPTED

### F7 — Real-source runs are the maintainer's

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: deploy/README.md § 16 "Gotowość logowania"
- **Detail**: SMTP `verify()` is proven only against the local `smtp-server` sink (E2E `?smtp=1` → `smtp=ok`); the server read through `ssh ad-ops status`, the Friday line, the drills and the native amd64 health-kill PASS line in the Deploy build are rows 3.11, 4.9–4.11 after the deploy. No real SMTP host and no production command was contacted in this step.
- **Decision**: ACCEPTED ([human] rows)

## Manual rows

- 1.5 PASS: `LinkResult`/`ConfirmResult` untouched; `login.test.ts` loses only one import line, no expectation; no `src/app` UI file in the diff (only `src/app/api/health/ready/route.ts`).
- 1.6 PASS: no `src/core/run-*.ts` or `src/core/fatal.ts` in the diff; `open.ts` messages unchanged, only `code` added.
- 2.7 PASS: `src/app/api/health/route.ts` and `deploy/caddy/` not in the diff; `health_js` still fetches `/api/health` (only the health-kill write added in P3); `@health path /api/health*` covers `/api/health/ready`.
- 2.8 PASS: `OPEN_PATHS` exact `Set` (`/api/health/readyx` 401); static files 200; E2E seed green.
- 3.8 PASS: `mode_check` comment sums 560 s < `TimeoutStartSec=10min`; `portal_line` returns before any docker call for not-enabled (test "not enabled or not found" asserts no `DOCKER inspect`/`DOCKER exec`, line `run: mode=check portal=not-enabled` unchanged).
- 3.9, 3.10, 4.7, 4.8 `(CI at ship)`: left open; each names the `scripts/ci-local.sh --log <40-hex PR head sha> image|ops-check|gate` job and the exact `PASS:`/`ALL PASSED`/`Test Files` lines (gate: 65 files expected).

MERGE: CLEAR — no open CRITICAL, F1 fixed and green, every suite green (unit 62+3 files, E2E 5+2), criteria met; [human] and CI-at-ship rows stay for their owners.
