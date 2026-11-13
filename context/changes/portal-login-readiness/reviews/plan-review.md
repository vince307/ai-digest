<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Portal login readiness visible to the check and ad-ops, cause of a failure in the log and the mail

- **Plan**: context/changes/portal-login-readiness/plan.md
- **Mode**: Deep (code checked inline; no sub-agent: every risky claim was a handful of reads)
- **Date**: 2026-11-13
- **Verdict**: REVISE → SOUND after the in-place fixes below
- **Findings**: 1 critical, 4 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1, F2, F4 |
| Plan Completeness | WARNING → PASS after F3, F5 |

## Grounding

Grounding: 10/11 paths ✓ (`node_modules/next/dist/docs/01-app/04-functions/connection.md` ✗ → real path
`01-app/03-api-reference/04-functions/connection.md`, F3), symbols ✓ (`OPEN_PATHS`, `config.matcher` in `src/proxy.ts`;
`migrate`, `migrationCount` in `src/core/db/open.ts`; `openPortalDb`/`NEXT_PHASE` in `src/core/db/portal-auth.ts`;
`readPortalConfig`/`readSessionConfig`/`readTransportConfig`; `mode_portal`, `health_js`, `portal_line`, `mode_check`
budget comment, `mode_alert`, `alert_container`, `PORTAL_FLAGS` in `deploy/systemd/ai-digest-run.sh`; `portal_state`,
`cmd_runs` in `deploy/ops/ad-ops-root`; `HEAD_LINES` in `src/core/run-notify-failure.ts`; `describeError` code tags in
`src/core/fatal.ts`; `verify()` pass-through in `scripts/prod-deploy.sh`), brief↔plan ✓ (brief updated for F1).
Progress↔Phase: 4 phases, `## Phase N` ↔ `### Phase N`, 37 rows, every success criterion has its row ✓.
Driver / Full-e2e lines present on all four phases ✓ (P1 no, P2 yes, P3 no, P4 no).

Follow-ups whose trigger fires on files this plan edits (searched every `context/archive/*/follow-ups/review-fixes.md`):
owner-login-link #7 (`src/proxy.ts`) in P2; portal-proc-lookup #1 (`ai-digest-run.test.ts`) in P3; portal-backup-watch #4
(`cmd_runs`) in P4; db-offsite-backup #4 (`cmd_status`) deferred with D9 (only `portal_state` is edited; acceptable).
The `image-smoke.sh` / `ai-digest-run.sh` / `ad-ops-root` triggers of observability-fixes #14/#25, markdown-weekly-digest #7,
automatic-friday-run #13 and portal-walking-skeleton (`portal-local.sh`) are already closed. audit-fixes-batch (`step`,
`HARDEN`) and portal-backup-watch #1 (`notify-failure`) do not fire: neither is edited.

## Findings

### F1 — `prod-verify` exit 1 for every not-ready portal rolls back releases a rollback cannot fix

- **Severity**: ❌ CRITICAL
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Blind Spots
- **Location**: Phase 4 §2 `prod-verify`; Autonomous decisions D5
- **Detail**: The skill's ship step rolls back only after verify exit 1, treats exit 3 as "external problem → SHIPPED
  with a NOTE, no rollback" (`references/step-prompts.md` sub-step 6b, `process.md`). The plan made `portal_ready=no`
  exit 1 for every cause. A bad `portal.env`, an unwritable state dir or a full disk would roll back a good engine and
  portal image (runbook § 16: a portal verify failure rolls back the engine too), and the old image reads the same
  `portal.env`, so the fault stays and the second verify of `prev_sha` fails as well ("rollback FAILED"). Only
  migration faults, `DB_TOO_NEW` (which a rollback causes, audit OB-44) and a readiness route that does not answer are
  image-attributable.
- **Fix A ⭐ Recommended**: classify the problems: image-attributable tokens or `unknown` → 1; only config names /
  `db=not_configured|busy|SQLITE_*` → 3 with an `EXTERNAL:` line; `prod-deploy.sh` documents and tests the pass-through of 3.
  - Strength: uses the skill's existing exit-3 contract; no rollback of a good release; DB_TOO_NEW stays loud.
  - Tradeoff: `DEPLOY_CMD` embeds verify, so a 3 surfaces as DEPLOY "BLOCKED, no rollback" rather than SHIPPED-with-NOTE.
  - Confidence: HIGH — `prod-deploy.sh` `verify()` already does `exit "$rc"`; exit 3 is free in `prod-common.sh`.
  - Blind spot: profile § 5 `PROD_VERIFY_CMD` text lists 0/1/4 only; refreshed by `--setup`, not by this run.
- **Fix B**: config/state faults → notice with exit 0.
  - Strength: no ship-step change at all.
  - Tradeoff: a release with a dead login reports `SHIPPED` with no NOTE.
  - Confidence: MED.
  - Blind spot: none significant.
- **Decision**: FIXED via Fix A (plan Phase 4 §2 intent/contract/criteria, D5 rewritten, row 4.1/4.2/4.12 titles,
  Desired End State, Migration Notes, runbook text; brief updated). `[human]` row 4.12 names the split.

### F2 — `portal-stopped` can overrun `TimeoutStopSec=20` and misreport a running container

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details "Bounded time"; Phase 3 §1/§2
- **Detail**: "`timeout 10` per docker call" with several `docker inspect` reads plus `docker rm -f` can reach ≥ 20 s.
  When the docker client is SIGKILLed at the stop timeout, the container is still running at `ExecStopPost` time and
  `{{.State.ExitCode}}` reads `0`, a false clean exit. Name collision itself is safe: `mode_portal` keeps its pre-run
  `docker rm -f ai-digest-portal`, and `--rm` has no part in `health_js`'s PID-1 child lookup or the start limit.
- **Fix**: one `docker inspect` (Status, ExitCode, OOMKilled, Health.FailingStreak) under `timeout 5`, `docker rm -f`
  under `timeout 10`; a non-`exited` state prints `exit=running`; the pre-run rm noted as the collision guard.
- **Decision**: FIXED in plan.

### F3 — Next.js doc paths in the plan do not exist

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Key Discoveries; Phase 2 §1; References
- **Detail**: `node_modules/next/dist/docs/01-app/04-functions/connection.md` is absent; the file is under
  `01-app/03-api-reference/04-functions/`; instrumentation is `03-api-reference/03-file-conventions/instrumentation.md`.
  AGENTS.md requires reading them before writing the route.
- **Fix**: paths corrected.
- **Decision**: FIXED in plan.

### F4 — The local readiness smoke inherits `AI_DIGEST_ROOT`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 §4 `scripts/portal-local.sh smoke`
- **Detail**: `portal-local.sh` starts `node server.js` with the caller's environment. With `AI_DIGEST_ROOT` set,
  the new readiness request would open, create or migrate a real `portal.db` (profile § 4: no step writes to `data/`),
  and the "503 `ready=no`" assertion would hold only by accident. The reuse branch (a portal already answering) can
  legitimately be `ready=yes`.
- **Fix**: the started server runs with `AI_DIGEST_ROOT` and the portal/mail variables removed and asserts
  `db=not_configured`; the reuse branch checks only for a `ready=yes|no` first line.
- **Decision**: FIXED in plan.

### F5 — E2E count "+2" ambiguous with the dot-segment case

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 §4, row 2.5
- **Detail**: the follow-up #7 case "beside" the `//example.com` one could be a new `test(...)` (then +3).
- **Fix**: a second step inside the existing external-next test; the count stays +2.
- **Decision**: FIXED in plan.

### F6 — `portal_ready=unknown` → exit 1 can roll back on a slow `docker exec`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 4 §2 (after F1)
- **Detail**: a healthy, on-tag container whose readiness read times out (15 s / 10 s) is treated as an image defect.
  Kept at 1: a new image without a working route is the likelier cause, and `portal_health=healthy` is already required.
- **Decision**: ACCEPTED — plan Open Risks.

### F7 — Readiness through `ad-ops status` is not strictly read-only for `portal.db`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 1 §4 `checkReadiness`
- **Detail**: `openPortalDb` → `openDatabase` creates the file and applies pending portal migrations; `BEGIN IMMEDIATE`
  takes the write lock briefly (`busy_timeout` 5 s). The owner's first request does the same today.
- **Decision**: ACCEPTED — plan Open Risks.

### F8 — `?smtp=1` cost and the extra `node` per read

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 §4, Phase 3 §2, Phase 4 §1
- **Detail**: SMTP verify runs only with `?smtp=1` (Friday, weekly), bounded (10/10/20 s) and cached 10 min with a
  shared in-flight promise; Caddy's `@health path /api/health*` 404 keeps it off the public path; liveness
  (`/api/health`, `health_js`) never calls it. Each `docker exec node` adds one short-lived process to the 512 MB cgroup,
  as the 30 s health command already does. No change needed.
- **Decision**: ACCEPTED — plan Open Risks.

### F9 — Phase 1 runs no E2E although `login.ts` is on the proxy path

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 `Full e2e in phase gate: no`
- **Detail**: P1 changes only log lines in `hasSession`/`confirmLoginLink` (return values pinned by `login.test.ts`)
  and edits no route, `src/proxy.ts` or UI; P2 runs the full suite immediately after. `no` is right. The `tdd` drivers
  on P3/P4 are right too: `ai-digest-run.test.ts`, `units.test.ts`, `ad-ops.test.ts`, `prod-verify.test.ts` and
  `prod-deploy.test.ts` are dry-run harnesses where each new case fails first; the docs/runbook parts ride along.
- **Decision**: DISMISSED (no change).

VERDICT: PROCEED — the approach is sound (prerender-proof readiness route, liveness untouched, names-only output, `--rm` safely replaced by `portal-stopped` with the pre-run rm as collision guard); the one critical gap, D5's rollback on unfixable config faults, is fixed in the plan by a 1-vs-3 verify split.
