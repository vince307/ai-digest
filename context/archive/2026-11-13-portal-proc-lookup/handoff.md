# Handoff — `portal-proc-lookup` (slice fix:portal-proc-lookup)

Ship step wrote this before the push: full-plan review (phases 1, 2) APPROVED, `MERGE: CLEAR`; the change is archived in this branch (`/10x-archive`, no roadmap row: non-roadmap fix). PR, CI, merge and deploy are recorded in `context/runs/2026-11-13-obsfix-s01/run-log.md`; the native amd64 proof is the `Deploy` `build` Smoke after the merge, quoted there.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-proc-lookup`, cut from `main` at `0daa4b2` |
| Commits | phase 1 `2d9aed0`, phase 2 `90ea1b1`, plus docs/handoff/review commits, this handoff and the archive commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-13-obsfix-s01/run-log.md |
| `change.md` status | `archived` (stamped by `/10x-archive`) |
| `## Progress` rows remaining | 3 (2.7-2.9 [reviewer] (CI at ship)), ticked by the ship step from the PR head's ci-local logs |
| Working tree | clean after the archive commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-proc-lookup/reviews/impl-review.md` | review report: suites, breaks, seams, F1-F3 (observations), `MERGE: CLEAR` |
| `context/changes/portal-proc-lookup/follow-ups/review-fixes.md` | F2 (test `afterAll` cleanup scope) and F3 (runbook drill copy step), each with `Trigger:` |
| `context/changes/portal-proc-lookup/plan.md` | row 1.6 [reviewer] ticked |
| `context/changes/portal-proc-lookup/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typegen + tsc | OK |
| Vitest full | 58 files / 1364 tests = baseline 58 / 1354 + 0 files / +10 tests |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK |
| `pnpm exec playwright test` (full, first on the slice) | 1 passed (baseline 1, +0) |
| install-ops container test | `PASS: systemd units installed and verified`, `ALL PASSED` |
| shellcheck, actionlint | exit 0, exit 0 |
| Native arm64 `ad-ir-arm64:local`, committed portal flags + `stop_js` | `aarch64`, server pid 6 ppid 1 cmdline `next-server (v\0`; `stopped pid=6`; exit 137 after 102 s |
| Native arm64, server SIGSTOPped by `kill -STOP` (no `stop_js`) | committed `health_js` alone: exit 137 after 102 s |
| Native break: `0daa4b2` `stop_js` on the same image | exit 1 (Deploy failure reproduced natively) |
| `buildx --platform linux/amd64` + `scripts/image-smoke.sh ad-ir-amd64:local` | `stopped pid=7`, `PASS: portal health kills a hung server (exit 137)`, `ALL PASSED`, exit 0 (a first run was invalidated by the reviewer editing the script mid-run; discarded) |
| RED re-executed: branch tests on `main`'s two scripts | 9 failed / 111 passed (health native, docker exec, hostile; all stop cases; grep pin); Rosetta health green as planned |
| Break: ppid after the first `)` in all three strings | 3 red (hostile cases + pin), restored; meta-check: only the hostile fixture holds `)` in the comm, so it is the discriminating case |
| `health_js` wrapper vs smoke | byte-identical; predicate identical in all three strings; `stat` only; no `'` |
| Scope / boundaries | no `src/`, migration or endpoint; no host/address/domain; `.claude/`, `.env`, `data/` untouched; hooks intact, no `--no-verify` |
| Cleanup | `ad-ir-*` images, containers and networks removed; ports 3100/3102 free |

## 4. Next command

`none — shipped`

## 5. Open

- Rows 2.7-2.9 [reviewer] (CI at ship): ticked by the ship step from `scripts/ci-local.sh --log <full PR head sha> <job>` (`image`, `ops-check`, `gate`).
- Native amd64 proof is the `Deploy` `build` Smoke after the merge (ship sub-step 6); quote `PASS: portal health kills a hung server (exit 137)` and `ALL PASSED`.
- Follow-ups F2, F3 in `follow-ups/review-fixes.md` (test `afterAll` in describe "the lookup run against fixture /proc trees"; `deploy/README.md` § 16 drill).
- Residual risk (F1): an orphan reparented to docker-init also has ppid 1; `stop_js` then fails loudly with `matched=`.

## 6. Autonomous decisions

- Drift and safety passes done inline, not by two subagents: the code diff is four files. Would change: a larger diff.
- Native `health_js` kill path proven separately by a `kill -STOP` of the server (pid found by its native cmdline in a scratch helper), so the kill does not depend on `stop_js`. Would change: nothing.
- F2 and F3 recorded as observations with follow-ups, not fixed: neither affects the deploy and editing the test file adds risk to a must-ship fix. Would change: a flaky fixture case observed.
- Skill prompts (triage now/later, continuation) decided in place: report saved, triage done in the report, stop after this step.
- Archive: 3 pending manual rows (2.7-2.9, CI at ship) and row 1.6 without a sha suffix (`— impl-review`) were soft warnings; archived anyway (`Continue archiving`, the skill's recommended option for manual-only pending rows): the rows are closed by the ship step on the PR head's CI logs. No SHA repoint: the PR merges with `--merge`, so 2d9aed0 and 90ea1b1 stay in `main` history. No roadmap row (non-roadmap fix). Would change: an automated row pending, or a squash merge.
- Trigger restated: F2 (next edit of `deploy/systemd/ai-digest-run.test.ts`) and F3 (the maintainer's hung-server drill, archived portal-backup-watch row 4.11) stay open in `follow-ups/review-fixes.md`.
