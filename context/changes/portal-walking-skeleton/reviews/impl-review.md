<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Portal walking skeleton (M-2 F-01)

- **Plan**: context/changes/portal-walking-skeleton/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-12
- **Verdict**: NEEDS ATTENTION before the fixes; after fix commit `d703fed` no open CRITICAL (see Triage)
- **Findings**: 2 critical, 5 warnings, 5 observations
- **Reviewer**: autonomous run 2026-11-12-f01-f02, impl-review step (no human in the loop; triage decided in place)

## Suites re-run in this step (observed, not inherited)

Baseline on main 89a02d1 (contract): 51 test files / 1167 tests.

| Command | Result |
|---|---|
| `pnpm lint` | exit 0 (before and after the fixes) |
| `pnpm format:check` | exit 0, "All matched files use Prettier code style!" |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `vitest run` at branch head `bdb53f1` | 54 files / 1220 tests passed = baseline 51 + 3 files (`scripts/audit-prod.test.ts`, `scripts/portal-local.test.ts`, `deploy/caddy/caddy.test.ts`); 1167 + 53 tests |
| `vitest run` after the fix commit `d703fed` | 54 files / 1222 tests passed = 1220 + 2 new review tests (portal alert, exact flag equality) |
| `pnpm build` | exit 0, `.next/standalone/server.js` present (built three times: plain, break, restore) |
| `scripts/portal-local.sh smoke 3100` | `PASS` ×3, `portal-local: ok`, exit 0; `lsof -ti :3100` empty afterwards |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | build exit 0; `PASS: portal /api/health ok`, `PASS: portal / renders AI Digest`, `PASS: portal static asset 200`, `PASS: portal healthy under the server flags`, `ALL PASSED`, exit 0 |
| `install-ops.test.sh` in `ubuntu:24.04` (before and after the unit fix) | `PASS: status works; sudo env_reset drops …`, `PASS: systemd units installed and verified`, `ALL PASSED`, exit 0 both times (the second run verifies `SuccessExitStatus=130 143` with `systemd-analyze verify`) |
| shellcheck v0.11.0 (AGENTS.md command, after the fixes) | exit 0 |
| actionlint 1.7.7 on the three workflows | exit 0 |
| `caddy validate` (`caddy:2.10.2`, placeholder domain) | `Valid configuration` |
| `validate-rule-files.sh` after the `AGENTS.md` edit | PASS (18 files, 169 paths, missing 0) |
| public subdomain from the run log, `git grep -i -F` | no hit (value not printed) |
| `scripts/prod-verify.sh 89a02d1538684d5ab9bd0625783bd953e1a890bf` (production, read-only, profile § 5) | `prod-verify: portal not enabled (portal=missing)` on stderr, `prod-verify: ok 89a02d1538684d5ab9bd0625783bd953e1a890bf`, exit 0 — the old-`ad-ops` server stays green with this branch's verify |
| Image size | `ai-digest:local` 1.07 GB vs `ai-digest:review-s09` (engine-only, a day earlier) 1.04 GB: about +30 MB for `/app/portal` |

Deliberate breaks re-executed here:

1. Wordmark changed in `src/app/page.tsx` (`>AI Dygest<`), rebuilt: smoke `FAIL: GET / does not render >AI Digest<`, exit 1; restored, rebuilt, `portal-local: ok`. Meta: the assertion matches the rendered node.
2. Phase 5 (tdd): `scripts/prod-verify.sh` treating a missing `portal=` line as enabled: 3 red (`old ad-ops without portal lines…`, `portal=other…`, `exits 0 when app_tag matches…`); restored, 23/23. Meta: this is the case production runs today (confirmed by the live verify above).
3. Phase 4 (tdd) gap: a flag appended to `PORTAL_FLAGS` (`--privileged`) and a changed `--health-retries` passed the old "contains" check; the new exact-equality test goes red on both; restored.
4. RED-first for the fixes: the portal alert test failed (`expected 2 to be +0`) before `mode_alert` accepted the unit; the unit test failed (`expected [] to deeply equal [ '130 143' ]`) before `SuccessExitStatus`.
5. Empirical: `docker run` of the portal killed with SIGTERM exits **143** (measured locally on `ai-digest:local`), which is the basis of F2.

TDD evidence (phases 4, 5): the p4 handoff (`78b8c1e`) names `AssertionError: expected 2 to be +0` (wrapper `portal` usage exit), the p5 handoff (`59d67b7`) `expected '' to contain 'prod-verify: portal not enabled …'` and `expected +0 to be 1`; break 2 above re-executes the p5 case.

Hook bypass: none found. No `.claude/` path in `git log main..HEAD`; `.claude/settings.json` and `.claude/hooks/*` mtimes predate the run; hooks fired on this step's edits (red related-tests output on the RED-first edits).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | FAIL before `d703fed` (F1, F2); PASS after |
| Architecture | PASS |
| Pattern Consistency | WARNING (F4, F6) |
| Success Criteria | PASS (automated all green; [reviewer] rows performed below) |

## Findings

### F1 — Portal failures never mail: `mode_alert` refuses the portal unit

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `mode_alert` (and `usage`)
- **Detail**: `ai-digest-portal.service` has `OnFailure=ai-digest-alert@%n.service`, which runs `ai-digest-run alert ai-digest-portal.service`; the `case "$unit"` allow-list only held daily/friday/check, so it exited 2 "unknown unit" and no mail went out. The plan (Phase 4 § 2 Contract) checked only `notify-failure`'s regex. No test covered it.
- **Fix**: add the unit to the allow-list and `usage`; test `mails a failure of the portal unit` in `deploy/systemd/ai-digest-run.test.ts`.
- **Decision**: FIXED in `d703fed` (RED first, then green).

### F2 — Every stop / deploy restart would mark the portal failed (exit 143)

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-portal.service
- **Detail**: Next's `start-server` calls `process.exit(143)` on SIGTERM; `docker run` (exec'd by the wrapper) passes the code on (measured: 143). systemd counts only the SIGTERM *signal* as clean, not exit code 143, so `systemctl stop`, `disable --now` and the deploy's `try-restart` would leave the unit `failed` and fire `OnFailure=` — with F1 fixed, a failure mail on every deploy; repeated, it eats `StartLimitBurst`.
- **Fix**: `SuccessExitStatus=130 143` with a comment; pinned in `deploy/systemd/units.test.ts`; `systemd-analyze verify` passes in `install-ops.test.sh`.
- **Decision**: FIXED in `d703fed`.

### F3 — Runbook § 16 opened the firewall after starting Caddy

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/README.md § 16 steps 3–4
- **Detail**: Caddy was restarted with the real domain (step 3) before `ufw allow 80/443` (step 4): ACME validation fails and Let's Encrypt allows 5 failed validations per hour. Also: `apt install caddy` starts the stock `:80` config; `rsync --delete deploy/caddy/` copied `caddy.test.ts` into `/etc/caddy`; no line said Docker bypasses UFW.
- **Fix**: steps swapped (3 Zapora, 4 Caddy) with the reason, `systemctl stop caddy` after install, `--exclude '*.test.ts'`, the Docker/UFW line.
- **Decision**: FIXED in `d703fed`.

### F4 — The PORTAL_FLAGS equality test only checked "contains"

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/systemd/ai-digest-run.test.ts `describe("ai-digest-run portal")`
- **Detail**: Plan Phase 4 asks for a test that `PORTAL_FLAGS` *equals* the image smoke's set. The test parsed only `image-smoke.sh` and asserted the wrapper's line contains it; a flag added at either end (break 3) and the duplicated health command/flags were unchecked.
- **Fix**: new test parsing both `PORTAL_FLAGS` and `portal_flags` (`toEqual`), both `health_js`, both health flag sequences.
- **Decision**: FIXED in `d703fed`.

### F5 — An enabled but `failed` portal is skipped by the deploy and fails verify

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/ad-deploy-root `portal_restart`
- **Detail**: `portal_restart` acts only on `is-active == active`. A portal in `failed` (start limit) stays failed through a deploy, `prod-verify.sh` exits 1 and the rollback verifies the same way: stuck, maintainer step. Not reachable until the maintainer enables the unit (row 6.13); F2 removes the commonest path into `failed`.
- **Fix**: when `is-enabled` is `enabled`, `reset-failed` + `restart` · Strength: a deploy heals the portal · Tradeoff: changes the Phase 5 contract and its tests; a deploy then starts a portal the maintainer may have left failed on purpose · Confidence: MED · Blind spot: behaviour on the real server's systemd.
- **Decision**: DEFERRED — runbook § 16 „Uwagi” now gives the manual step; follow-up #6 (`Trigger:` row 6.13 / a verify failing on `portal_active=failed`).

### F6 — `portal-local.sh smoke` reuse can pass on a stale build; Phase 2 contract changed in Phase 6

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Pattern Consistency
- **Location**: scripts/portal-local.sh (smoke reuse branch, `lsof -ti`)
- **Detail**: Phase 6 decision 18 made the smoke reuse any listener answering `ok` (so `baseline.sh`, which starts `serve` first, passes). All three checks still run and nothing it did not start is killed, but a server left from an older build passes on old code; `portal-local.test.ts` has no reuse case; the plan's Phase 2 contract was not amended (decision lives in the handoff only). `AGENTS.md` described only start/stop.
- **Fix**: `AGENTS.md` wording corrected in `d703fed`; build-id check or a separate port → follow-up #7.
- **Decision**: PARTLY FIXED (docs) + follow-up #7.

### F7 — `ad-ops help` listed only the old status lines

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/ops/ad-ops-root `usage`
- **Detail**: help text for `status` omitted `portal`, `portal_active`, `portal_tag`, `portal_health`.
- **Fix**: help line extended.
- **Decision**: FIXED in `d703fed`.

### F8 — Image optimiser on by default

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: next.config.ts
- **Detail**: `/_next/image` (sharp) is reachable publicly; no remote patterns, SVG refused, private IPs refused, no raster image in `public/` — no SSRF, only surface.
- **Fix**: `images: { unoptimized: true }` until needed.
- **Decision**: follow-up #8 (Trigger: S-01).

### F9 — Docker < 28 and loopback publishes

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/README.md § 16 step 1
- **Detail**: before Engine 28, L2 neighbours can reach `127.0.0.1`-published ports; § 16 checks ≥ 25 only.
- **Fix**: require ≥ 28 when the server is older.
- **Decision**: follow-up #9 (Trigger: row 6.10).

### F10 — `caddy validate` not in CI; no CSP; Caddy admin on localhost:2019

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/caddy/, scripts/ci-local/ (job `ops-check`)
- **Detail**: the config is validated by hand only; the header set has no CSP (empty page, acceptable); the admin API is local-only and every local account able to reach it is already docker/root-equivalent.
- **Fix**: validate in `ops-check` → follow-up #10; CSP with S-01's first real view.
- **Decision**: RECORDED.

### F11 — Duplicated 40-hex tag checks and health loops

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/ops/ad-ops-root `portal_state`; deploy/ops/ad-deploy-root `portal_restart`; scripts/image-smoke.sh
- **Detail**: `portal_state` validates the tag inline (third 40-hex check across separately installed root scripts, by the existing no-shared-lib design); the health poll exists in deploy and smoke for different hosts. Not a defect.
- **Decision**: RECORDED.

### F12 — Security checks that passed (for the record)

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `PORTAL_FLAGS`/`mode_portal`; deploy/caddy/sites/ai-digest-portal.caddy; Dockerfile
- **Detail**: publish `127.0.0.1:3100:3000` only; `--read-only`, `--cap-drop ALL`, `no-new-privileges`, 512m/1 CPU/256 pids; no `-v`, no `--env-file`, no host network, uid 1000; `/app/portal` has no `.env*`, data or `src/core`; Caddy has no domain/IP literal, `/api/health*` 404 before `reverse_proxy`, HSTS/nosniff/Referrer-Policy/X-Frame-Options/X-Robots-Tag/`-Server`, automatic http→https; `poweredByHeader: false`; no server actions, middleware or Pages routes, so the unauthenticated surface is the empty page, icon, `/_next/static/*` and 404s (PRD Access Control, deviation D7 → row 6.9). UFW step adds only 80/443; CoiledSpring's `allow in on tailscale0` untouched. `prod-verify.sh`/`prod-deploy.sh`: exit codes 0/1/2/4 unchanged, old `ad-ops` and a not-enabled portal → exit 0 (traced and proven live).
- **Decision**: RECORDED.

## Manual rows

- Ticked (performed here, passed): 1.9 (versions within major — next/eslint-config-next 16.4.6, react 19.3.1, nodemailer 10.5.0, smtp-server 3.21.4, tailwind ^4.3.5, @types/node ^22; no `--ignore-registry-errors` anywhere; `gate.sh` and `ci.yml` job `gate`: lint → format → audit → typegen → tsc → vitest → build), 2.7 (`page.tsx`: mark, wordmark, title only; DESIGN-GAP comment; no raw hex), 3.7 (`runtime` last stage; `USER node` and engine `ENTRYPOINT` byte-equal to 89a02d1; +~30 MB), 4.8 (F12), 5.7 (exit codes unchanged; accepted risk in Open Risks).
- Left for ship (`[reviewer] (CI at ship)`): 1.8, 3.6, 4.7, 5.6. Each names its CI job and a line actually printed: `scripts/ci-local.sh --log c56af58b0b200058fc6791ad39d425499fada985 gate` prints `::: pnpm lint` and `Test Files  51 passed (51)`; `… image` prints `ALL PASSED`; `… ops-check` prints `PASS: systemd units installed and verified`, `PASS: status works; sudo env_reset drops AD_OPS_APP_DIR, AD_OPS_DRY_RUN and AD_OPS_TEST_PATH` and `ALL PASSED`. The local equivalents above printed the new portal lines.
- 2.6 `[visual]`: no visual gate in this run (E2E=off, one empty view); it moves to the maintainer — covered by `[human]` row 6.14 (the public page shows the mark and „AI Digest”).
- 6.9–6.17 `[human]`: open.

## Triage

| Finding | Decision |
|---|---|
| F1, F2 (CRITICAL) | FIXED `d703fed` |
| F3, F4, F7 (WARNING) | FIXED `d703fed` |
| F5 (WARNING) | runbook note + follow-up #6 |
| F6 (WARNING) | docs fixed + follow-up #7 |
| F8, F9, F10 | follow-ups #8, #9, #10 |
| F11, F12 | recorded |

After `d703fed`: lint, format, typecheck, 54 files / 1222 tests (baseline 51 / 1167, +3 files, +55 tests), shellcheck, install-ops container test and caddy validate green; the image smoke ran on the branch head before the fix commit, which changes no file the image contains (`deploy/`, docs and tests only).

MERGE: CLEAR — both CRITICALs fixed and tested in d703fed, every suite re-run green, production verify stays exit 0 with old ad-ops; remaining warnings are follow-ups with Trigger lines.
