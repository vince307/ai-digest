<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Local CI on the Mac (`ci-local`)

- **Plan**: context/changes/ci-local/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-08
- **Verdict**: APPROVED (after fixes in `1abfdba`)
- **Findings**: 0 critical, 5 warnings (4 fixed, 1 to follow-ups), 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (after F1–F3 fixes) |
| Architecture | PASS |
| Pattern Consistency | PASS (after F5 fix) |
| Success Criteria | PASS |

## Evidence (observed in this review)

- Local gate in contract order, on `1abfdba`: `pnpm lint` exit 0; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` exit 0; Vitest 16 files / 276 tests = baseline 15/225 + 1 file / +51 tests (`scripts/ci-local.test.ts`: 49 from phases 1–3, +2 from this review); `pnpm build` exit 0.
- Real full run on the pre-review HEAD `7eb50c0`: `scripts/ci-local.sh --no-status 7eb50c0…` exit 0, gate 35 s, ops-check 30 s, image 11 s (cached build); `--log` summary three `success` lines; `ops-check.log` and `image.log` end with `ALL PASSED`; gate Vitest 16 files passed.
- Real full run on a scratch commit whose tree equals `1abfdba`'s (`71104ac`, tree `3fd48b6`): exit 0, gate 27 s, ops-check 25 s, image 8 s; gate Vitest 16 files / 276 tests in bash 5. A first scratch run (`3ad1fba`) went red in `gate` on `TS2769` in the review's own test edit (the `GIT_*`-stripped env) — the local CI caught it; fixed before the commit.
- After both runs: no container `label=ad-ci-local`, no `ad-ci-app` image, no lock, no `ad-ci.*` temp dir; ids of `ubuntu:24.04`, `node:22.22.3-bookworm`, `node:22.22.3-bookworm-slim`, `node:22-bookworm` identical before and after.
- Real GitHub reads (read-only, no status posted): `gh api repos/{owner}/{repo}/commits/27e9a4f…` `--jq .sha` → the sha (commit known); an unpushed sha → HTTP 422 with the error JSON on stdout, which is not equal to the sha → the script's `die … push it first` path (exit 2) holds. `…/commits/27e9a4f…/status` → `{"state":"pending","total_count":0,"statuses":[]}`; the script's reuse filter `[.statuses[] | select(.context == "ci-local")][0].state` prints an empty line → not `success` → no reuse.
- Deliberate break re-executed: the stale sweep's filter changed to `label=ci-local` → 3 tests red (`sweeps stale objects…`, `removes only the ids it listed`, `never touches a CoiledSpring name…`), restored, 49/49 green. Meta-check: the tests spawn the real script copy and assert over the docker argv, so they prove the filter itself. TDD for this review's fixes: 4 tests written first went red (`never wipes a non-lock directory…`, `sweeps stale objects…`, `removes only the ids it listed`, `exits 2 without calling gh when CI_LOCAL_CONTEXT…`), then green after the script change.
- Hook bypass: none found — `.claude/settings.json` mtime 2026-10-10 and hooks 2026-11-06/07 (before the branch), commits made without `--no-verify` in this step.
- Reviewer rows: 1.9, 2.5, 3.7, 4.10 performed and ticked; 4.11 (CI at ship) cannot be performed before the ship step posts the status — left open.

## Findings

### F1 — Lock takeover could wipe any directory, and release did not check ownership

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh (lock block, `cleanup`)
- **Detail**: a lock without a live pid was taken over with `rm -rf "$LOCK"`; `CI_LOCAL_LOCK` pointing at a real directory would delete it. `cleanup` removed `$LOCK` even if another run had taken it over.
- **Fix**: takeover = `rm -f "$LOCK/pid"` then `rmdir` (fails on any other content → exit 3); `cleanup` releases only when `pid` is `$$`. Test `never wipes a non-lock directory named as the lock`.
- **Decision**: FIXED (`1abfdba`)

### F2 — Stale sweep removed images by id

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh (stale sweep, `docker images … reference=ad-ci-app:*`)
- **Detail**: `docker images -q` + `rmi -f <id>` drops every tag of that id. A maintainer's `ai-digest:local` built from the same tree for `linux/amd64` can share the id of a leftover `ad-ci-app:<run>` and would lose its tag.
- **Fix**: list `--format '{{.Repository}}:{{.Tag}}'` and `rmi -f` by reference (untags only). Tests updated.
- **Decision**: FIXED (`1abfdba`)

### F3 — `CI_LOCAL_CONTEXT` pasted into a jq filter

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh (`reuse_from`)
- **Detail**: a `"` in the context changes the reuse filter (operator-controlled env, but the reuse decision is a merge gate).
- **Fix**: validate `CONTEXT` against `^[A-Za-z0-9._/-]+$` before argument parsing, exit 2. Test added.
- **Decision**: FIXED (`1abfdba`)

### F4 — The commit's image smoke runs on the host with the full environment

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh (`job_image`)
- **Detail**: `bash scripts/image-smoke.sh` comes from the commit under test and inherits the maintainer's shell env; its output lands in `.ci-local/<sha>/image.log`. Today the smoke prints no env (grep of the real `image.log` for token/secret/api_key: only a test name). Only the maintainer's own commits are run.
- **Fix**: run it under a reduced env (`env -i PATH=… HOME=…` keeping what Docker Desktop needs: `HOME/.docker` context, `DOCKER_HOST`) and document "trusted commits only". Not cheap: the Docker context lookup needs `HOME`, so it needs its own proof run.
  - Strength: no secret can reach a log or a commit's script.
  - Tradeoff: Docker context resolution must be re-proven on the Mac.
  - Confidence: MED — the right env set is not measured.
  - Blind spot: Docker Desktop socket discovery without `HOME`.
- **Decision**: DEFERRED → `follow-ups/review-fixes.md` "Run the image smoke with a reduced environment"

### F5 — Stale header, runbook § 11 gaps, `ci.yml` comment, duplicated test helper

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/ci-local.sh (header, `run_job` comment), deploy/README.md § 11, .github/workflows/ci.yml (header), scripts/ci-local.test.ts (`commitFile`, `git`)
- **Detail**: header usage still `[--jobs "gate"]` (Phase 1), "(written together with the workflow switch)", no limits, no `reused` summary line; `run_job` comment claimed no subshells; § 11 lacked time limits, pending/failure texts, `rmi`/sweep filters, overrides, summary format; `ci.yml` said `CI_WORKFLOW`/`CI_JOBS` read `name: CI`/`gate`; `commitFile` defined twice, a dead write+rm in the red-parent test; fixture `git()` inherited `GIT_*`.
- **Fix**: all rewritten to match behaviour; inner `commitFile` removed; `git()` strips `GIT_*`.
- **Decision**: FIXED (`1abfdba`)

### F6 — Lock race window between `mkdir` and the pid write

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh (lock block)
- **Detail**: a second starter in the microsecond gap sees an empty pid and treats the lock as dead; after F1 its `rmdir` + `mkdir` can still win. One maintainer starting runs by hand/serially makes this theoretical.
- **Fix**: recorded in follow-ups ("Harden the signal and lock windows").
- **Decision**: RECORDED

### F7 — Signal windows around the status flags; TERM exits 130

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh (`trap 'exit 130' INT TERM`, pending POST, `finish`)
- **Detail**: a signal between the pending POST and `pending_posted=1` leaves `pending`; between `post_final` and `final_done=1` overwrites a success with `error`. Every other path (die, job failure, refused final status, INT/TERM in a job) ends in a final state — reviewer row 2.5 holds for the non-signal paths.
- **Fix**: recorded in follow-ups.
- **Decision**: RECORDED

### F8 — Root commit compares with itself in the reuse loop

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: scripts/ci-local.sh (`rev-list --parents -n 1 | cut -d' ' -f2-`)
- **Detail**: for a parentless commit `cut` returns the sha itself; it can only "reuse" its own existing green status, so no false green. Irrelevant for this repo's history.
- **Decision**: RECORDED

### F9 — `ops-check` file list uses `ls-tree` without `-z`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/ci-local.sh (`job_ops_check`)
- **Detail**: names with quotes/newlines/non-ASCII are C-quoted and silently skipped, unlike `image.yml`'s `ls-files -z`. No such file exists; real runs list the same 9 files as the workflow pathspecs.
- **Decision**: RECORDED

### F10 — Minor drifts from the plan text

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: scripts/ci-local.sh (order of pending vs `git archive`; `finish` failure description)
- **Detail**: pending is posted before `git archive`/`.nvmrc` (a failure there still posts `error`); `failed: X` without `(ok: …)` when no job passed (sensible); no host-side timeouts on `docker info`/`gh`/`pull` (plan: none). Extras `CI_LOCAL_RETRY_SLEEP`, `rm_ids`, the smoke's docker wrapper are harmless and documented.
- **Decision**: RECORDED

MERGE: CLEAR — no open CRITICAL, every automated criterion re-observed green (276/16 = 225/15 + 51/+1), full real run exit 0 on the fixed tree, and the only open rows are the at-ship 4.11 and the [human] 4.12–4.13.
