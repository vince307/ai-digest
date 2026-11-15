# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-plan-review` step of run `2026-11-15-obsfix4-s04-s06-s05`. Verdict PROCEED; plan.md was revised in place (1 critical and 4 warnings fixed), no code written yet. The next agent must not let `engine_db=`/`runs_db=` flip `ready=` or throw out of the readiness route, and Phase 3's installer seeds `deploy-history` with `PREV_TAG` then `APP_TAG` (never `APP_TAG` alone).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | 4 on the branch after this step: identity, research, plan, `docs(portal-audit-fixes): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 42 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/portal-audit-fixes/reviews/plan-review.md` | Review report: findings F1–F9 with decisions, deploy-compatibility check, CI citation check, `VERDICT: PROCEED` |
| `context/changes/portal-audit-fixes/plan.md` | Revised: Phase 3 history seed (F1) and proc-lookup follow-up (F3), Phase 4 daily stale threshold 30 h (F2), Phase 2 probe `try/catch` + `not_configured` (F4), Phase 5 `PIPESTATUS` (F5), OB-60 deferral (F6), new `## Known risks` (F1 residual, F7, F8) |
| `context/changes/portal-audit-fixes/change.md` | Status `planned` → `plan_reviewed` |
| `context/changes/portal-audit-fixes/handoff.md` | This file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/portal-audit-fixes` (observed) |
| `ls -l` on 27 plan paths; grep of named symbols | all present; no `src/app/**/error.tsx` yet (as planned) |
| `scripts/ci-local.sh --log 682c8ce32680b7497a77b9901e5f2c2fc5fcf231 image` / `ops-check` / summary (sandbox disabled) | `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)`, `ALL PASSED`; `PASS: systemd units installed and verified`, `PASS: second run: no changes`, `ALL PASSED`; `ops-check success 23` — rows 2.6, 3.8, 5.6 cite real lines |
| Parser compatibility (read in code) | `ad-ops-root` and wrapper `portal_ready` `case` on whole-line `ready=`, `config=invalid problems=*`, `db=*`, `smtp=*`; `engine_db=…` matches none |
| Progress ↔ phases | 6/6 headings, 42 rows, `Driver:` 6, `Full e2e in phase gate:` 6, all values checked correct |
| lint / typecheck / unit / build / smoke / e2e | Not run: docs-only step, no code changed; the contract baseline remains the reference |

## 4. Next command

`/10x-tdd portal-audit-fixes phase 1`

## 5. Open

**Manual rows**
- `[human]` (4): 3.9 confirm "newest sha deployed here" instead of the head of `main`; 3.10 reinstall after a verified forward deploy, `deploy-history` holds `PREV_TAG` then the prod sha, next check `deploy=current`; 4.7 `record=ok` lines and any lock-busy record; 5.8 first Deploy's `portal` job green and the new `ad-ops runs` lines.
- `[reviewer]`: 10 rows, 3 of them `(CI at ship)`: 2.6, 3.8, 5.6 (citations verified on main in this step).
- `[visual]` (2): 1.7 error page states from a temporary uncommitted throw; 4.6 a stale Piątkowy run line.

**Expected `DESIGN-GAP`s**: copy of `src/app/error.tsx`/`global-error.tsx` (Phase 1); the stale line in `src/app/dashboard/run-summary.tsx` `RunLine` (Phase 4); each with a `change.md` row.

**Follow-ups**: as in plan; added by this review: `portal-proc-lookup` #1 (Phase 3, `ai-digest-run.test.ts` `afterAll`); OB-60 deferred with Trigger re-armed as "the next edit of `mode_portal`" (to be written to `follow-ups/review-fixes.md` at impl-review/archive).

**Carried risks** (plan `## Open Risks & Assumptions`, `## Known risks`): `NEXT_` digest guard on `onRequestError`; image-smoke root may lack `runs.db`; coded SQL bugs (`SQLITE_ERROR`) still render „unavailable”; a migration deploy Friday 05:00–09:15 alarms `engine-db` once; history cannot order a rollback older than `PREV_TAG` or a reinstall done while rolled back.

## 6. Autonomous decisions

- **Every finding triaged without the AskUserQuestion loop** (contract rule 1): CRITICAL/WARNING with an obvious fix → fixed in plan.md; non-obvious → `## Known risks`; observations recorded. Would change: nothing; this is how the run works.
- **F1 fix = seed `PREV_TAG` then `APP_TAG`.** Rejected: seed `APP_TAG` only (first rollback becomes "newest"); marking rollbacks in the workflow (new input across `prod-deploy.sh` and `deploy.yml`, more surface). Why: the rollback target is `PREV_TAG` in practice, so listing it closes the owner's case with one installer line. Would change: rollbacks to shas older than `PREV_TAG` becoming common.
- **F2 daily threshold 30 h** (rejected 26 h from change.md P3, and 28 h with no slack). Why: `TimeoutStartSec=3h` + `lock 1800`. Would change: a shorter daily timeout or an owner threshold.
- **F9 dismissed**: no Friday alarm on a stale run record beyond the `record=failed` stamp; the existing 48 h `last-daily-ok` stamp already covers a stopped daily. Would change: a stopped record seen with a fresh daily stamp.
- **No sub-agent for Step 3**: the risky claims (write_env, parsers, prod-deploy loops, withReadPass, record_run, timers) were few and read directly. Would change: a plan spanning more modules than one reviewer can read.
- **PROCEED, not RETHINK**: the approach (facts in the image, policy in server scripts, informational readiness lines) is compatible with the installed parsers and older checkouts.
