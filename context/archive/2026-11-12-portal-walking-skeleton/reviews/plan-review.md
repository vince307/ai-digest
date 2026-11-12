<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Portal walking skeleton (M-2 F-01)

- **Plan**: context/changes/portal-walking-skeleton/plan.md
- **Mode**: Deep (claims checked inline against the code, no sub-agent: the risky claims sat in six shell scripts and one skill reference, each read directly)
- **Date**: 2026-11-12
- **Verdict**: REVISE → SOUND after triage (all CRITICAL/WARNING fixed in plan.md)
- **Findings**: 1 critical, 3 warnings, 4 observations

## Verdicts

| Dimension | Verdict (before triage) |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL (F1, F2, F3) |
| Plan Completeness | WARNING (F4) |

## Grounding

Grounding: 16/16 paths ✓ (`Dockerfile`, `next.config.ts`, `pnpm-workspace.yaml`, `scripts/ci-local/gate.sh`, `scripts/image-smoke.sh`, `scripts/prod-verify.sh` + test, `deploy/systemd/ai-digest-run.sh` + tests, `deploy/ops/{ad-deploy-root,ad-ops-root,install-ops.sh,install-ops.test.sh}` + tests); symbols ✓ (`cmd_deploy` order `smoke → write_env → prune`, `cmd_status` four lines, `read_tag`/`resolve_tag`/`HARDEN`/`lock`, `UNITS` seven entries, nine `minimumReleaseAgeExclude`, `app_tag_of`, image-smoke `--internal` network + `trap`); brief↔plan ✓.
Progress↔Phase ✓ (6 bodies / 6 blocks; rows 9/7/7/8/7/17 = success bullets; no checkboxes in bodies). Every phase has `Driver:` and `Full e2e in phase gate: no` — correct with E2E=off; drivers right (Phases 4, 5 `tdd`: no portal mode / portal branch exists in `ai-digest-run.sh`, `ad-deploy-root`, `ad-ops-root`, `prod-verify.sh`; others `impl`: config, scaffolding, Dockerfile, docs). Six coarse phases, each independently green; Phase 6 is large but docs-only — no merge or split.

Focus checks from the step prompt:
- (a) Public leak: the empty page carries only mark, wordmark and title (no sha; Next's default build id is random, `poweredByHeader: false`). `/api/health` would stay unauthenticated after S-01 too (container health check needs it) → F2, closed at Caddy.
- (b) Engine/portal deploy coupling → F1 (the plan's rollback mechanism did not exist) — revised; residual coupling named in `[human]` 6.9 (d). Guardrail holds: `write_env` runs before any portal step and only a smoke-passed image becomes `APP_TAG`; timers never depend on the portal.
- (c) Verify before the reinstall: `prod-verify.sh` parses `app_tag=`/`image_present=` with `sed -n … | tail -n 1`; the old `ad-ops-root` `cmd_status` prints no `portal=` line, and the plan's rule maps a missing line to "not enabled" → exit 0 with a notice. Confirmed sound; Phase 5 pins it with a deliberate break.
- (d) Isolation: loopback publish `127.0.0.1:3100`; CoiledSpring (read-only grep of `deploy/`, `compose.yml`) uses neither 3100 nor 2019; `--memory 512m --cpus 1 --pids-limit 256`; no CoiledSpring file edited; UFW change is a maintainer step → F5 observation.

Follow-ups whose Trigger this slice meets: all in `change.md` are handled (source-health #1 in Phase 1; observability #11 partly in Phase 1; observability #14 / markdown-weekly #7 already closed, pattern kept; vps-agent-ops #6 re-deferred with a reason). **Missed:** audit-fixes-batch #4 PL-3 (`Trigger: the next edit of the Dockerfile`), fired by Phase 3 → F4. audit-fixes-batch #10 (HARDEN copy in the smoke) not triggered: `HARDEN` unchanged.

## Findings

### F1 — Unhealthy portal `die`s the deploy, but the run never rolls back a failed deploy

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details (ordering), Phase 5, D4
- **Detail**: The plan says a portal not `healthy` in 60 s ends `cmd_deploy` with `die … portal`, so `prod-deploy.sh wait` exits 1 "and the run's rollback redeploys prev_sha". The ship step (`.claude/skills/10x-autonomous-run/references/step-prompts.md` sub-steps 6/6b) treats any non-zero `DEPLOY_CMD` as BLOCKED with no rollback; rollback runs only after a `PROD_VERIFY_CMD` exit 1, and `prod-deploy.sh wait` returns before verify when the deploy job failed. Production would be left with the portal down and no automatic recovery.
- **Fix ⭐ applied**: `cmd_deploy` restarts and waits but only reports (`portal=restarted health=<v>`, `warning:`, audit, exit 0); `prod-verify.sh` (portal enabled → wants `portal_health=healthy` and the sha) is the single failing point → verify exit 1 → rollback to prev_sha. Phase 5 tests and deliberate breaks updated; D4 rewritten.
  - Strength: matches the run's real rollback contract; the engine stays runnable at every step (`APP_TAG` only ever a smoke-passed image).
  - Tradeoff: a sha that breaks only the portal rolls the engine back too (one image) — named as `[human]` 6.9 (d), with `systemctl disable` as the decoupling switch.
  - Confidence: HIGH — read from the step prompt and `prod-deploy.sh`.
  - Blind spot: `deploy.yml`'s own Verify step stays portal-blind (existing follow-up).
- **Decision**: FIXED

### F2 — `/api/health` stays public after S-01

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 § 2, Phase 6 § 1, D7, row 6.14
- **Detail**: D7 frames the public page and health route as "until S-01", but the Docker health check and the deploy wait need `/api/health` unauthenticated, so it would remain a public liveness probe after login exists — against PRD „Bez zalogowania portal nie ujawnia żadnej treści ani stanu” / „bez stron publicznych”. No external consumer needs it: health is read on loopback inside the container.
- **Fix**: Caddy site answers 404 on `/api/health*` before the proxy, plus `X-Robots-Tag "noindex, nofollow"`; caddy.test.ts asserts it (with a deliberate break); proof row 6.14 expects 404 publicly. The empty root page stays the `[human]` 6.9 (b) deviation.
- **Decision**: FIXED

### F3 — 30 s health interval races the 60 s deploy wait

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 2 (flag set), Phase 5 wait, runbook § 16 step 1
- **Detail**: With `--health-interval 30s` Docker runs the first probe ~30 s after start, leaving about one retry inside the 60 s wait — the "flaky health check causing false rollbacks" D4 itself names as its reversal condition.
- **Fix**: add `--health-start-interval 2s` to the pinned portal flag set (smoke and wrapper share it); runbook pre-check `docker version` ≥ 25 (server has docker-ce from Docker's repo per CoiledSpring `bootstrap.sh`). Residual risk recorded in Open Risks.
- **Decision**: FIXED

### F4 — Dockerfile-triggered follow-up PL-3 (`APP_SHA`) not addressed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 6 § 4 (follow-ups bookkeeping)
- **Detail**: `context/archive/2026-11-11-audit-fixes-batch/follow-ups/review-fixes.md` #4 has `Trigger: the next edit of the Dockerfile`; Phase 3 edits it; neither `change.md` nor the plan mentions it.
- **Fix**: re-defer explicitly in Phase 6 bookkeeping with the reason (portal stage leaves engine identity unchanged; scheduled path prints `app_tag`) and a new trigger (S-02 or a digest incident). Including it would widen F-01 into CLI headers and the build workflows.
- **Decision**: FIXED

### F5 — UFW rules open 80/443 on every interface

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 § 2 step 4
- **Detail**: Only Caddy (bound to the public IPv4) listens there and Docker publishes on loopback, so nothing else becomes reachable; narrowing to the public interface is optional.
- **Fix**: recorded in Open Risks.
- **Decision**: ACCEPTED

### F6 — `exec` vs the wrapper's dry-run `run` function

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 § 2
- **Detail**: `exec` cannot take a shell function and the `EXIT` trap does not fire after it; the dry-run argv test must still see the command.
- **Fix**: recorded in Open Risks for the Phase 4 implementer.
- **Decision**: ACCEPTED

### F7 — `systemctl is-enabled` output for a missing unit varies

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 `cmd_status`
- **Detail**: Depending on systemd, a missing unit prints `not-found` or only stderr with a non-zero exit.
- **Fix**: map both to `portal=not-found`; recorded in Open Risks.
- **Decision**: ACCEPTED

### F8 — Profile §§ 2/3/6/9 stay "none" until Phase 6

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phases 2–5 vs Phase 6 § 3
- **Detail**: Phase agents before Phase 6 use the commands the plan names (port 3100/3101, `portal-local.sh`) while the profile still says "none"; the handoff already carries this as an ARTIFACT GAP. Acceptable: each phase names its own commands.
- **Decision**: ACCEPTED

## Triage summary

Fixed: F1, F2, F3, F4 · Accepted (recorded in plan Open Risks or handoff): F5, F6, F7, F8. Verdict after fixes: SOUND.

VERDICT: PROCEED — approach sound; the one critical (deploy die without a reachable rollback) and three warnings are fixed in plan.md, residual coupling named in [human] row 6.9 (d).
