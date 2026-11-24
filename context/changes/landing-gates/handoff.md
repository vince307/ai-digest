# Handoff — `landing-gates` (slice fix:landing-gates)

Written by `/10x-implement landing-gates phase 6` (run `2026-11-23-audit-fixes-2`). Phase 6, the last, is committed (`92fde8c`) after the local gate (E2E skipped: `Full e2e in phase gate: no`; the job itself ran the anon project) plus shellcheck. `change.md` is `implemented` with reviewer, visual and human rows open.
Must not be got wrong: Step 5b still owes the profile edits listed under „Profile change:” in `change.md` (`CI_JOBS` gains `e2e`); `deploy/` changed in P4 and P5, so the post-ship reinstall (runbook § 15) is still owed; nothing ran against production.

## 1. State

| | |
|---|---|
| Branch | `feat/landing-gates`, cut from `main` at `b78b981` |
| Commits | docs commits, `bdd1799` (p1), `3da16cb` (p2), `df3f12c` (p3), `9b46d89` (p4), `3b9545a` (p5), `92fde8c` (p6, `feat(landing-gates): zadanie ci-local e2e i przegląd szwów (p6)`), this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 12 (`grep -c '^- \[ \]' plan.md`), all reviewer, visual or human: 1.5 `[visual]`; 2.3, 2.6, 2.7, 3.5, 4.3 (break c, see F4), 4.6, 5.6, 6.8, 6.9 reviewer; 5.7, 5.8 `[human]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local/e2e.sh` | job body: corepack, `pnpm install --frozen-lockfile`, Playwright version, `playwright install --with-deps chromium`, `playwright test --project anon` |
| `scripts/ci-local.sh` | `ALL_JOBS=(gate ops-check image e2e)`, `job_e2e` (`node:<.nvmrc>-bookworm`, `run_in … e2e 900`), usage and header comments, `--log` job pattern `^[a-z0-9-]+$` |
| `scripts/ci-local.test.ts` | rows: usage lists four jobs, `--jobs e2e` needs `--no-status`, `--jobs e2e` argv/timeout/job copy/log, failing e2e, descriptions with `e2e`, shellcheck file list; gate rows use `--jobs gate` |
| `AGENTS.md`, `deploy/README.md` § 11 | job list, Playwright line (anon is job `e2e`), limits, descriptions, `PASS: a valid session skips the landing` |
| `context/changes/landing-gates/follow-ups/review-fixes.md` | F1-F7 with `Trigger:` lines (7), closed and fired archived follow-ups |
| `plan.md`, `change.md`, `handoff.md` | Progress, status, this file |

## 3. Verification

| Command | Result |
|---|---|
| RED: `ci-local.test.ts` on the three-job script | 16 failed / 81 passed (new rows, descriptions) |
| `scripts/ci-local.sh --no-status --jobs e2e c467571…` (stash commit, sandbox off) | exit 0, summary `e2e success 143`, wall 2:49 (incl. cache prune and runner start); log: `Version 1.65.0`, `36 passed (38.8s)` |
| Same with `portal-landing.anon.spec.ts` h1 broken (stash `821f843…`) | exit 1, `ad-ci: failed: e2e`, summary `e2e failure 132`, wall 2:19; `1 failed … portal-landing.anon.spec.ts:18`, `35 passed`; spec restored (`git diff tests/` empty). Meta-check: a red anon spec fails the job and the whole run, not only the job's own exit |
| `scripts/ci-local.sh --log <sha> e2e` | first refused (usage: the pattern rejected the digit), fixed, now prints the log |
| `docker ps -a --filter label=ad-ci-local`, `docker images 'ad-ci-app:*'` | both empty |
| Status path | `grep -rn CI_JOBS .claude/skills/10x-autonomous-run/scripts/` only the `profile.sh` default; `ci-status.sh` reads `CI_STATUS_CONTEXT` only (not re-greped in this session beyond the plan's record) |
| `validate-rule-files.sh` | PASS, 28 rule files, missing 0 |
| `pnpm lint`, `format:check`, `next typegen`, `tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox off) | 200 files / 3657 tests (P5 200 / 3653; +0 files, +4) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| shellcheck (Docker) `scripts/ci-local.sh`, `scripts/ci-local/*.sh` | clean |
| Seam sweep | `portal_landing=` in README/AGENTS and `ad-ops-root`/`prod-verify.sh`; `thumb=`/`kind=thumb` in AGENTS/README; needle pin lists portal-local.sh, image-smoke.sh, ad-ops-root; dead proxy header recorded as F3 |
| E2E host run | skipped (`Full e2e in phase gate: no`) |
| Ports 3100-3103 | free |

## 4. Next command

`/10x-impl-review landing-gates`

## 5. Open

- Reviewer rows listed in §1; impl-review builds the engine image and runs `scripts/image-smoke.sh` (P1-P4 changed portal code, P6 did not touch the image).
- Step 5b: profile § 5 `CI_JOBS` and its env twin, § 11, `test-stack.md` § E2E (see `change.md` „Profile change:”).
- `deploy/` reinstall after the deploy (runbook § 15), never Friday 05:00-09:15 Warsaw.
- F1-F7 in `follow-ups/review-fixes.md`; F4 is row 4.3 break (c).
- The first status-mode ci-local run now takes about 2.5 min longer (job `e2e`).
- No ARTIFACT GAP in this phase.

## 6. Autonomous decisions

- **Plan said `--log` works as is**: it did not for `e2e`; fixed the job-name pattern and added a test row (small, in scope of the job).
- **No `pnpm build` in `e2e.sh`**: as planned, Playwright's `webServer` builds; measured 143 s.
- **Gate tests pinned to `--jobs gate`** where they inspect the last job copy or pull count, since a full run now ends with `e2e`.
- **Break proof via stash commits** (`git stash create` after staging by path), restored by `git checkout` of the spec; never a status posted (`--no-status`).
- **Follow-ups**: dead proxy header (F3) and the manual-run helper premise (F4) recorded, not changed. Skill checkpoints (commit message, next phase) decided in place; epilogue is this commit.
