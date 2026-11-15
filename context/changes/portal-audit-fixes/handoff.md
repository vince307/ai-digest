# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-research` step of run `2026-11-15-obsfix4-s04-s06-s05`. `research.md` resolves the four unknowns and proposes 6 coarse phases; no plan or code yet. The next agent must not take `change.md` P5 literally: a failing Deploy job makes `scripts/prod-deploy.sh` `wait` exit 1 without `prod-verify` (research § F). The engine and runs readiness words must stay informational, never flipping `ready=` (research § C).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | 2 on the branch after this step: `docs(portal-audit-fixes): change identity (autonomous run)`, `docs(portal-audit-fixes): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/portal-audit-fixes/research.md` | findings §§ A–F (anchored on file + symbol); the 6-phase table with driver and UI/route flags; 5 open questions, each with a recommendation |
| `context/changes/portal-audit-fixes/change.md` | frontmatter only: `status: new → preparing` |
| `context/changes/portal-audit-fixes/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/portal-audit-fixes` (observed) |
| Research method | Four read-only workers covered: the Friday check and the older-image mechanism; Next 16 error handling; engine reads and readiness; run record, `cmd_runs` and Deploy. I re-checked the decisive claims by hand: `scripts/prod-deploy.sh` `wait`/`deploy_job_ok` need run `conclusion == success`; `ai-digest-run.sh` `portal_line` accepts `unsupported`; `record_run` returns while `RUN_STARTED` is empty; `read-only.ts` `classifyDbError` produces `UNKNOWN`; `src/core/db/runs.ts` `latestByMode` orders by `started_at DESC`. |
| `metadata-guard.mjs inspect` / `mark-researched` | ok, `changed: true` |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed (the baseline in the agent contract stays the reference) |

## 4. Next command

`/10x-plan portal-audit-fixes`

## 5. Open

- **Corrections the plan must carry** (research § Summary):
  - P5: the Deploy job may fail on an unhealthy portal only together with `scripts/prod-deploy.sh` `wait` accepting a `failure` run whose `deploy` job is `success`, and then running `verify`.
  - P4: the `engine_db=`/`runs_db=` lines are informational in `checkReadiness`. They alarm on Friday only, through the wrapper `portal_ready`, and never reach `prod-verify`.
- **The older-image mechanism:** a deploy history file written by `deploy/ops/ad-deploy-root` `write_env`. It records the first-seen sha, and the high-water mark is compared in `mode_check`; a missing file means `unknown`, with no alarm. A commit-time image label was rejected, because rollback images lack it.
- **Open questions for the plan:** research § Open Questions 1–5:
  - the quiet path for a retired portal (`portal.env`);
  - lock-busy rows vs `latestByMode`;
  - the E2E trigger for the error page (none remains once OB-104 is fixed);
  - DESIGN-GAP copy;
  - whether `onRequestError` sees the `NEXT_` control-flow throws.
- **Expected `DESIGN-GAP`s (not yet added):** the copy for `src/app/error.tsx`/`global-error.tsx`, and the stale-run mark in `src/app/dashboard/run-summary.tsx` `RunLine`.
- **Conditional follow-ups:**
  - db-offsite-backup #4 (`ad-ops-root` `cmd_status` backup keys): only if the plan adds a `cmd_status` key.
  - readiness-classify "Old test word `db=version_mismatch`" in `scripts/prod-verify.test.ts` `it.each`: only if that list is edited.
  - OB-74: only if the wrapper `portal_ready` word set changes.
- **`[human]` rows ahead:** every phase touching `deploy/` needs the maintainer to re-run `install-ops.sh` after the verified deploy (runbook §§ 15–17).

## 6. Autonomous decisions

- **Older image detected by a server-side deploy history, not by a commit-time label or GitHub.**
  - Why: rollbacks reuse old images, which have no new label, and the server has no GitHub access.
  - Would change: a server GitHub read being allowed, or images carrying a commit-time label for long enough that every rollback target has it.
- **Readiness engine and runs lines are informational (P4 refined).**
  - Rejected: letting them flip `ready=no`. The server parsers and older `prod-verify` checkouts would then read `problems=unknown` and exit 1 (rollback), and `DB_TOO_OLD` is normal right after an engine migration deploy.
  - Would change: both parsers and every `prod-verify` checkout being known to understand the new words, plus an owner wish for deploy-time engine readiness.
- **P5 refined: a Deploy failure only together with a `prod-deploy.sh wait` change.**
  - Why: `wait` checks run `conclusion == success`, so a failing job hides a live deploy and skips exit-3 classification.
  - Would change: `wait` being rewritten to rely on `deploy_job_ok` alone.
- **6 phases (research table).**
  - Phase 1 (rethrow) precedes phase 2 (error boundary), and phase 3 (readiness lines) precedes phase 4 (Friday parse).
  - Phases with UI or routes: 2 (error UI), 3 (`/api/health/ready` body), 5 (run-line stale mark).
  - Would change: the plan merging 1 and 2 for safety, which is allowed.
- **No PRD rule on alarms.** `prd-v2.md` § Constraints lists alerts as a `# TODO`, and Open Question 1 is "Block: no", so the owner rows 2.12, 4.8 and 4.12 and test-plan risk #7 govern.
  - Would change: the owner answering Open Question 1.
- **No lessons file** (`context/foundation/lessons.md` absent); none applied.
