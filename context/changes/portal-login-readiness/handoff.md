# Handoff — `portal-login-readiness` (slice fix:portal-login-readiness)

Written by the `/10x-plan-review` step of run `2026-11-13-obsfix2`. The plan is reviewed (PROCEED) and fixed in place;
Phase 1 is next. The one thing the next agent must not get wrong: readiness is **reported, never wired to `health_js`**,
and `prod-verify` (Phase 4) exits **1 only for image-attributable faults** (`unknown`, migration codes, `DB_TOO_NEW`) and
**3 for config/state-dir faults** (plan review F1, D5 revised).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-login-readiness`, cut from `main` at `72a0e4b` |
| Commits | 4 on top of `72a0e4b`: change identity, research, plan, `docs(portal-login-readiness): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`): 23 automated, 14 manual; none added or removed by the review |
| Working tree | clean after the commit (files staged by path) |
| Roadmap | none: non-roadmap fix change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-login-readiness/reviews/plan-review.md` | Plan review: 1 critical, 4 warnings, 4 observations; VERDICT PROCEED |
| `context/changes/portal-login-readiness/plan.md` | Fixed in place: Phase 4 §2 `prod-verify` 1-vs-3 classification + `prod-deploy` pass-through test, D5 rewritten, rows 4.1/4.2/4.12 titles; `portal-stopped` one inspect + `exit=running` + timeouts; Next doc paths; local smoke without `AI_DIGEST_ROOT`; dot-segment step inside the existing test; Open Risks F6–F8 |
| `context/changes/portal-login-readiness/plan-brief.md` | `prod-verify` decision row, Phase 4 risk cell and success line updated for F1 |
| `context/changes/portal-login-readiness/change.md` | `status: plan_reviewed` |
| `context/changes/portal-login-readiness/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-login-readiness` |
| `ls` of 11 plan paths | 10 present; `node_modules/next/dist/docs/01-app/04-functions/connection.md` absent → corrected to `01-app/03-api-reference/04-functions/connection.md` |
| Code read: `scripts/prod-verify.sh`, `scripts/prod-deploy.sh` `verify()`, `scripts/prod-common.sh` | verify codes 0/1/2/4 today; `prod-deploy` passes the verify exit through (`exit "$rc"`); 3 unused |
| Skill `references/step-prompts.md` 6b, `process.md` § 10 | verify exit 3 = external → SHIPPED with NOTE, no rollback; rollback only after exit 1; DEPLOY non-0 → BLOCKED, no rollback |
| Code read: `ai-digest-run.sh` `mode_portal`, `portal_line`, `mode_check`, `mode_alert`; `ai-digest-portal.service`; `image-smoke.sh` portal block | pre-run `docker rm -f ai-digest-portal` exists; smoke portal container is detached without `--rm` (so `docker logs` after exit works); `PORTAL_FLAGS` `--memory 512m --init` |
| Code read: `src/proxy.ts`, `portal-local.sh`, `playwright.config.ts`, `open.ts`, `portal-auth.ts`, `run-notify-failure.ts`, `fatal.ts` | `OPEN_PATHS` exact; local smoke server inherits env (F4); E2E env sets all portal/mail vars; `HEAD_LINES` keeps `run: ` lines; `describeError` prints `code` |
| Follow-up trigger grep over `context/archive/*/follow-ups/review-fixes.md` | fired + in: owner-login-link #7, portal-proc-lookup #1, portal-backup-watch #4; db-offsite-backup #4 deferred (D9); image-smoke/wrapper/ad-ops-root triggers of older slices already closed |
| Gates (lint, typecheck, Vitest, build, smoke, e2e) | not run: docs-only step, no code changed. Baseline from the contract (62 files / 1442 tests, e2e 5), inherited, unverified |

No deliberate break: nothing testable was written.

## 4. Next command

`/10x-tdd portal-login-readiness phase 1`

## 5. Open

- Manual rows (human checklist): 3.11 Deploy build smoke (native amd64) shows the health-kill PASS line; 4.9 reinstall
  `deploy/` after the verified deploy; 4.10 after § 16 `portal_ready=yes` and a broken `portal.env` shows names;
  4.11 health-kill / `docker stop` drill; 4.12 confirm D2, D4 and the revised D5 (prod-verify 1 vs 3).
- `[reviewer]` rows 1.5, 1.6, 2.7, 2.8, 3.8; CI at ship 3.9, 3.10, 4.7, 4.8.
- Profile § 5 `PROD_VERIFY_CMD` row lists exits 0/1/4 only; after this slice verify can exit 3. The run does not edit
  the profile: the maintainer's next `/10x-autonomous-run --setup` refresh (named in row 4.12).
- While `DEPLOY_CMD` (`scripts/prod-deploy.sh wait`) embeds verify, a 3 makes the ship DEPLOY sub-step BLOCKED without a
  rollback (safe, but not SHIPPED-with-NOTE).
- Carried unproven: Turbopack prerender of `connection()` (rows 2.2/2.3); `OnFailure=` merge into a running alert
  instance; server Docker log driver relaying the health-kill line (row 4.11).
- Plan Open Risks (review F6–F8): `unknown` → exit 1 on a slow `docker exec`; readiness may create/migrate `portal.db`
  (`checkReadiness` via `openPortalDb`); one extra `node` per read in the 512 MB cgroup.
- Follow-ups: Phase 4 writes `follow-ups/review-fixes.md` (deferred audit points 4–7 with triggers, db-offsite-backup #4).

## 6. Autonomous decisions

- **D5 overturned in part (F1, Fix A).** Chosen: `prod-verify` exit 1 for image-attributable readiness faults, exit 3
  for config/state-dir-only faults. Rejected: exit 1 for every not-ready state (rolls back a good release for a fault the
  old image shares), and notice-only exit 0 (hides a dead login). Why: the skill already defines verify 3 as external/no
  rollback; `DB_TOO_NEW` stays 1 because a rollback causes it and the second verify then fails loudly. Would change: the
  maintainer (row 4.12) wanting every not-ready portal rolled back, or a live fault landing in the wrong bucket.
- **`portal_ready=unknown` kept at exit 1.** Why: on a healthy, on-tag container the likelier cause is a new image whose
  route does not answer. Would change: a timed-out read seen on a good release.
- **Drop of `--rm` kept (D7).** Why: pre-run `docker rm -f` prevents `--name` collisions, `health_js`'s PID-1 child
  lookup and the start limit are independent of `--rm`; the review only tightened `portal-stopped` timing (F2). Would
  change: a stopped container seen lingering after a restart.
- **Drivers and Full-e2e lines kept** (P1–P4 `tdd`; e2e only P2). Why: every phase has a dry-run or unit harness where
  the first new case fails; only P2 touches a route/`src/proxy.ts`. Would change: an implementer finding no failing test
  possible (then `tdd → impl` recorded in the plan).
- **Warnings fixed in place, not deferred** (F2–F5): each fix was one obvious edit. Observations recorded as Open Risks.
- **Review section name.** Risks were appended to the plan's existing `## Open Risks & Assumptions` rather than a new
  `## Known risks` heading, to keep one risk section. Would change: a gate grepping for `## Known risks` literally.
