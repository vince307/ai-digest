# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-plan-review` step: the plan is reviewed (PROCEED), four findings fixed in `plan.md`, `change.md`
is `plan_reviewed`. The one thing the next agent must not get wrong: `cmd_deploy` must never fail the deploy on the
portal (it reports); an unhealthy enabled portal fails `prod-verify.sh`, which is the only path to the run's rollback —
and verify must still pass with a notice when the portal lines are missing (old server scripts).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | 4 on the branch after this step (identity, research, plan, `docs(portal-walking-skeleton): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 55 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (four files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-walking-skeleton/reviews/plan-review.md` | Review report: 1 critical, 3 warnings, 4 observations; `VERDICT: PROCEED` |
| `context/changes/portal-walking-skeleton/plan.md` | Fixed in place: Critical Implementation Details (deploy reports, verify fails), Desired End State, Phase 3 health flags (`--health-start-interval 2s`), Phase 5 tests/breaks, Phase 6 Caddy `/api/health*` 404 + `X-Robots-Tag`, runbook pre-checks (`:2019`, Docker ≥ 25), PL-3 re-deferral, `[human]` 6.9 (d) and 6.14, D4/D7, Open Risks; row titles 5.3, 6.9, 6.14 reworded (row count unchanged) |
| `context/changes/portal-walking-skeleton/change.md` | `status: plan_reviewed` |
| `context/changes/portal-walking-skeleton/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-walking-skeleton` |
| Grounding (`ls -l`, grep of `cmd_deploy`, `cmd_status`, `read_tag`, `lock`, `UNITS`, `app_tag_of`, image-smoke `--internal`/`trap`) | 16/16 paths, all symbols as the plan states |
| Progress↔Phase | 6 bodies / 6 blocks, rows 9/7/7/8/7/17, `Driver:` + `Full e2e in phase gate: no` on every phase (correct: E2E=off) |
| `.claude/skills/10x-autonomous-run/references/step-prompts.md` ship 6/6b | non-zero `DEPLOY_CMD` → BLOCKED without rollback; rollback only after verify exit 1 (basis of F1) |
| Follow-up trigger grep over `context/archive/*/follow-ups/` | missed: audit-fixes-batch #4 PL-3 (Dockerfile edit) → F4 |
| CoiledSpring read-only grep (`deploy/`, `compose.yml`) | no use of 3100 or 2019; docker-ce from Docker's repo |
| Lint / typecheck / Vitest / build | not run: review step, no code changed |
| Background processes | none started |

## 4. Next command

`/10x-implement portal-walking-skeleton phase 1`

## 5. Open

- **ARTIFACT GAP (carried):** profile §§ 2, 3, 6, 9 say "none" until Phase 6 edits them; phase agents use the commands
  the plan names (`scripts/portal-local.sh smoke 3100`, visual 3101, protected 3000/4321).
- **DESIGN-GAP:** no kit view for an empty root page (`designs/docs/SCREENS.md`), recorded in `change.md`.
- Implementer notes (plan § Open Risks): Phase 4 `exec` vs the wrapper's `run` function and `EXIT` trap; Phase 5
  `systemctl is-enabled` on a missing unit → `portal=not-found`; `--health-start-interval` needs Docker ≥ 25 on the server.
- Human checklist (Progress rows 6.9–6.17, maintainer): confirm four deviations (no browser test; public empty page
  until S-01; public 80/443 for Caddy; engine rollback on an unhealthy portal); server pre-checks incl. Docker ≥ 25;
  DNS A record; Caddy + drop-in + UFW; reinstall `deploy/` in the § 15 window and enable the unit; HTTPS proof with
  `/api/health` 404 publicly; next deploy restarts the portal; `--setup` refresh; roadmap close-out.
- Follow-ups booked in Phase 6 (`follow-ups/review-fixes.md`) plus the PL-3 re-deferral in
  `context/archive/2026-11-11-audit-fixes-batch/follow-ups/review-fixes.md`.

## 6. Autonomous decisions

1. **F1: deploy reports, verify fails (rejected: keep `die` in `cmd_deploy`).** Why: the run rolls back only after a
   verify exit 1; a dying deploy is BLOCKED with the portal down and no recovery. Would change: the ship step gaining a
   rollback on `DEPLOY_CMD` exit 1, or the owner rejecting `[human]` 6.9 (d) (engine rolled back with the portal).
2. **F2: close `/api/health*` at Caddy (404) instead of leaving it public "until S-01".** Why: the route must stay
   unauthenticated for the container health check, so it would never get behind login; nothing outside loopback needs
   it. Would change: an external uptime monitor the owner wants (then a secret path or tailnet-only access).
3. **F3: `--health-start-interval 2s` instead of a longer deploy wait.** Why: keeps the 60 s bound meaningful with
   one flag. Would change: the server's Docker < 25 (then a 90 s bound and a 10 s interval).
4. **F4: PL-3 re-deferred, not implemented.** Why: `APP_SHA` touches CLI headers and both build workflows — beyond
   F-01; the scheduled path already prints `app_tag`. Would change: a digest incident needing the engine build.
5. **Coupling (b) accepted, not overturned.** One image means one sha; the engine keeps running from the schedule at
   every step, which is what the PRD guardrail demands. Named for the owner in 6.9 (d).
6. **No sub-agent for Step 3** (skill default is one): the risky claims sat in a handful of scripts I read directly;
   cheaper and verified first-hand. Would change: a plan spanning more modules.
7. **Phases kept at six** (4 and 5 not merged): each touches a different trio of scripts with tdd red-first; merged
   they exceed one agent's scope. Would change: Phase 4 landing much smaller than planned.
