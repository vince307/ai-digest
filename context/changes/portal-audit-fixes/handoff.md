# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-new` step of run `2026-11-15-obsfix4-s04-s06-s05`. The change folder exists with `change.md`
(identity, finding inventory, phase cut, product decisions); no research, plan or code yet. The next agent must not
re-open the owner's weekly-readiness decision (rows 4.8 / 4.12): OB-39 rest and OB-45 rest are deferred on purpose.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | 1 on the branch after this step: `docs(portal-audit-fixes): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were written) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/portal-audit-fixes/change.md` | identity; source line; finding inventory (still-open evidence by file + symbol, in/deferred); suggested 6-phase cut; product decisions P1–P5; migration and UI notes; open follow-ups table; `## Autonomous decisions` |
| `context/changes/portal-audit-fixes/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/portal-audit-fixes` (observed) |
| code checks behind the inventory | read in this step: `deploy/systemd/ai-digest-run.sh` (`portal_line`, `portal_ready`, `mode_check`, `record_run`, `die`, `cleanup`, `lock`, `health_js`), `deploy/ops/ad-ops-root` `cmd_runs`, `deploy/ops/ad-deploy-root` `cmd_status`/`portal_restart`, `.github/workflows/deploy.yml` step `Verify`, `src/core/db/read-only.ts` `withReadPass`/`classifyDbError`, `src/core/status/dashboard.ts`/`items.ts` `report`/`lastLogged`, `src/core/portal/readiness.ts`, `scripts/prod-verify.sh`; no `error.tsx`/`global-error.tsx`/`onRequestError`; `git diff --stat f78356f 682c8ce` (only PR #75 UI/status changes) |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed (baseline in the agent contract stays the reference) |

## 4. Next command

`/10x-research portal-audit-fixes`

## 5. Open

- Research questions (from `change.md` § Autonomous decisions): how the server detects "older than `main`" without
  GitHub access (high-water mark in `deploy/ops/ad-deploy-root` `cmd_deploy` vs the image's revision/created label);
  `onRequestError` and `error.tsx`/`global-error.tsx` under Next 16 Cache Components (`node_modules/next/dist/docs/01-app/`);
  narrowing `src/core/db/read-only.ts` `withReadPass` without breaking the stores' "never throws" contract; the readiness
  body change for `engine=`/`runs=` across both `portal_ready` parsers, `deploy/readiness-fixtures.ts`,
  `scripts/image-smoke.sh` and `scripts/prod-verify.sh`.
- `DESIGN-GAP`s expected (not yet added): error page copy (`error.tsx`/`global-error.tsx`) and the stale run mark in
  `src/app/dashboard/run-summary.tsx` — `designs/docs/SCREENS.md` has neither.
- Conditional follow-ups to re-check in the plan: db-offsite-backup #4 (`cmd_status` keys) if `cmd_status` is edited;
  readiness-classify "Old test word `db=version_mismatch`" if the `scripts/prod-verify.test.ts` `it.each` list is edited;
  OB-74 words if `portal_ready` is edited.
- Deferred findings and their reasons: `change.md` inventory table (OB-39 rest, OB-45 rest, OB-81, OB-67, OB-46 and the
  medium/low rest).

## 6. Autonomous decisions

- **Next step research** (step prompt fixes it; three technical unknowns above). Would change: an orchestrator prompt
  naming another step.
- **Scope: 17 inventory rows (19 finding ids) in 6 coarse phases; OB-39 rest / OB-45 rest deferred by owner decision;
  OB-81, OB-67, OB-46 deferred for missing evidence or cross-step state.** Would change: an owner reversal or an
  incident (details per item in `change.md` § Autonomous decisions).
- **"Head of `main`" = newest sha this server has run** (server has no GitHub access). Rejected: GitHub API from the
  Friday check. Would change: research finding a reliable offline order from the image label, or a server GitHub read
  being allowed.
- **Thresholds:** stale daily run > 26 h, friday/check > 8 d, `record=failed` in 7 d alarms; `engine=DB_TOO_OLD` is a
  notice in `prod-verify`, an alarm on Friday; Deploy job fails on an unhealthy portal restart (health only). Would
  change: owner thresholds or a false alarm after a normal deploy.
- **No migration expected; UI touched with DESIGN-GAPs (error page, stale run mark).** Would change: a plan storing
  check state in `runs.db`, or owner copy.
- **No lessons file** in the foundation folder (checked); none applied.
