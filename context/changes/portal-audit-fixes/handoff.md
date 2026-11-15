# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-tdd portal-audit-fixes phase 5` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phases 1 (`b30d9a8`), 2 (`6b78f9d`), 3 (`e1953e2`), 4 (`60c5fee`) and 5 (`059986a`) are committed and green; only phase 6 (E2E, stale run mark) is untouched. Phase 5 is the `ad-ops runs` per-mode tails and safe tail, the Deploy `portal` job and the `prod-deploy.sh` failed-run-with-deploy-success rule, plus the seam sweep.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | earlier docs commits, `b30d9a8` (p1), `6b78f9d` (p2), `e1953e2` (p3), `60c5fee` (p4), `059986a` (p5 code, tests, docs), then the docs commit with this handoff and the Progress ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`) |
| `## Progress` rows remaining | 19 (`grep -c '^- \[ \]' plan.md`); phase 5 rows 5.1-5.5 ticked, 5.6 and 5.7 `[reviewer]`, 5.8 `[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `deploy/ops/ad-ops-root` `cmd_runs` | one journal read of tag `ai-digest-run`, a tail per mode (daily 20, check 14, friday 6, backup 8, alert 6) merged in journal order (`grep -n`, `sort -n`); portal tag through one `sed -nE` pass: heads `portal: start|stopped|health-kill|config|login_link|login_confirm|db=|engine_db=|runs_db=|sources=|request_error|session_check|logout` and `run: mode=portal `, ` \| <tail>` kept only as `Name[ CODE]`, `docker:` cut at the next colon, ` ⨯ <Name>`; final `LC_ALL=C tr -cd '[:print:]\342\250\257\n'` (printable plus the bytes of ⨯), 300 chars, tail 20 |
| `scripts/prod-deploy.sh` | `deployed_line`; `wait` and `rollback` accept conclusion `failure` when `deploy_job_ok` (prints `…; a later job failed`), then `verify` |
| `.github/workflows/deploy.yml` | `Deploy` step writes the ssh output to a file (keeps the ssh exit code), exports `portal=` line as job output; new job `portal` (`needs: deploy`, `if` success) red on `portal=restarted health=<x≠healthy>`, warning on a missing line; `decide` comment updated |
| `scripts/deploy-workflow.test.ts` | job list now includes `portal`; new `portal` job case |
| `AGENTS.md`, `deploy/README.md` (§ 13, § 16 portal lines, § 15 record-run line), `deploy/systemd/ai-digest-run.sh` comment | prose for the new words; the open doc item of phase 4 (`record=failed … cause=`, `last-record-failed`) folded in |

## 3. Verification

| command | result |
|---|---|
| RED | `ad-ops.test.ts`: `expected [ 2, 3, 8, 9, 8 ] to deeply equal [ 20, 14, 6, 8, 6 ]` (per-mode tails), `expected [ 'run: mode=daily n=12', …(29) ] to have a length of 20 but got 30`, portal lines `expected [ 'portal: db=error', …(2) ] to deeply equal [ …(9) ]`, `expected '…' to contain 'docker: Error response from daemon\n'`; `prod-deploy.test.ts`: `expected 1 to be +0` (failed run with deploy success, wait) and `expected 1 to be 3` (rollback); `deploy-workflow.test.ts` job list red after the workflow gained `portal` (existing assertion, updated) |
| GREEN | all three files pass |
| Deliberate break: `wait` verifies a `failure` run without `deploy_job_ok` | 2 red: `exits 1 when the run failed and nothing is pending` and `does not verify a failed run whose deploy job was skipped or cancelled` (both `expected +0 to be 1`); restored. Meta-check: red because a run whose deploy job failed or was skipped got verified (the verify stub exits 0), which is the property |
| actionlint, shellcheck (docker, sandbox off) | exit 0 / exit 0 |
| `install-ops.test.sh` container (GNU sed/grep/tr of Ubuntu run the new `cmd_runs`) | `ALL PASSED` |
| `pnpm lint && pnpm format:check`; `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 81 files / 1810 tests (after p4: 81 / 1803: +0 files, +7 tests) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; ok (port 3100 free after) |
| Full e2e | skipped: `Full e2e in phase gate: no` (CI and impl-review run it) |
| Seam sweep | `grep -rn "lastLogged\|version_mismatch" src scripts deploy` finds nothing; the `unsupported is no longer accepted` comment in `ai-digest-run.sh` is already correct; stale "output is never printed" comment of `record_run` fixed; no second safe-tail regex in the repo (the `cmd_runs` one is the only) |
| Hooks | no complaints |

## 4. Next command

`/10x-e2e portal-audit-fixes phase 6`

## 5. Open

**Manual rows**: `[reviewer]` 5.6 (CI at ship), 5.7 (no free text passes: every `cmd_runs` branch is a fixed head, a validated name/code or a cut head), earlier 4.5, 3.7, 3.8, 1.5, 1.6, 2.5, 2.6; `[visual]` 1.7, 4.6; `[human]` 3.9, 3.10, 4.7, 5.8 (first Deploy after merge: `portal` job green, `wait` verifies; after reinstall `ad-ops runs` shows the tails).

**Carried risks**: `Deploy` run is now red when the portal restarts unhealthy although the sha is deployed; `prod-deploy.sh wait` verifies it (verify decides rollback). A server not yet reinstalled keeps the old `ad-ops runs` until the maintainer re-runs the installer. A ` ⨯ ` line is shown only for a Next.js error whose name starts with a letter. A `docker:` line without a second colon is dropped.

## 6. Autonomous decisions

- **TDD gate**: nothing of phase 5 existed, `Driver: tdd` kept. Manual-gate, next-phase and commit-message prompts decided: planned set only, stop after this phase, proposed message.
- **Chronological merge of the per-mode tails** (`grep -n` + `sort -n`) instead of grouped output, so existing consumers and the existing interleaved-order test keep their order. Rejected: grouped blocks per mode.
- **` ⨯` bytes kept** by a final `tr` that allows printable ASCII plus E2 A8 AF only (the old `[:print:]` filter drops them in the C locale). Rejected: an ASCII rewrite of the marker.
- **`docker:` line without a second colon is dropped** (no fixed head can be told from free text).
- **Existing tests adjusted**: the failed-run cases of `prod-deploy.test.ts` now set the `deploy` job to failure (the stub default is success, which now verifies); the 30-line cap case became a 20-line daily cap; the deploy job-list case includes `portal`.
- **`portal` job reads the output of the `Deploy` step restricted by grep** to `portal=not-active` or `portal=restarted health=[a-z]{1,20}`, so no free text reaches the job output.
