# Handoff — `observability-fixes` (slice none — non-roadmap fix slice)

Written by the `/10x-tdd observability-fixes phase 6` step of run `2026-11-10-s03-s04`. Phase 6, the last phase, is committed (`44cf683`, driver `tdd`, no redirect); all six phases are done and only `[reviewer]`/`[human]` rows remain. The next agent must not get wrong: `scripts/deploy-workflow.test.ts` (extract-and-run of the step bodies, which call `mktemp`) and `deploy/ops/ad-deploy.test.ts` fail inside the Bash sandbox and pass with it disabled; `scripts/prod-drift.sh` must never be run against the real server or GitHub by an agent.

## 1. State

| | |
|---|---|
| Branch | `feat/observability-fixes`, cut from `main` at `8eea528449a981ed08d4e936dc34a380a557764b` |
| Commits | Phase 6 `44cf683` on top of the Phase 5 handoff, plus this docs commit (Progress shas + handoff) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | not touched by this step (`plan_reviewed`) |
| `## Progress` rows remaining | 13 (`grep -c '^- \[ \]' plan.md`), all `[reviewer]`/`[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `.github/workflows/deploy.yml` | additive job `decide` (`needs: [build, deploy]`, pinned `always()` if, minimal permissions, env-only values, always exit 0; warning for disabled / failed, notice for not-the-head, tip moved, deployed); `Resolve commit SHA` gets a `gh_get` helper (`::error::GitHub API <call> failed: <gh first line>`, exit 1); `Deploy` step reports `::error::ad-deploy deploy exited <rc>`. Name, `sha` input, triggers, job ids, both old `if:`, concurrency group, `Verify` unchanged |
| `scripts/prod-drift.sh` (new, executable) | on `prod-common.sh`; `ops_or_exit status` vs `gh api …/commits/main` (`PROD_DRIFT_GH` replaces gh in tests) and the head's `ci-local` state; exit 0 in sync, 1 drift, 2 argument, 4 unreachable (ssh 255, ad-ops status failure, gh failure, no usable shas) |
| `scripts/prod-drift.test.ts` (new) | 7 cases with ssh and gh stubs |
| `scripts/deploy-workflow.test.ts` | job set now `build, decide, deploy`; `decide` shape; extract-and-run harness (`runStep`) for `decide` (5), `Resolve commit SHA` (5), `Deploy` (2) |
| `AGENTS.md` | `deploy.yml` line names `decide`; `scripts/` lists `prod-drift.sh`; `fetch` `truncated=`; `transcripts` `degraded=` and block keeps a video waiting; `summarise` `no_transcript=`, `not_tried=`, usage/rate-limit stop; `ci-local.sh` exit 3 |
| `deploy/README.md` | § 10 `decide` cost note; § 11 gate steps, `.orphan` record, `error:` before pending, exit 3; § 12 proxy detail; § 13 `decide`, `prod-drift.sh`, `reason=` in `journalctl -t ad-deploy` |
| `scripts/ci-local.sh` | header comment only (typegen/tsc steps, `$LOCK.orphan`, `error:` before pending, exit 3) |
| `src/core/summarise/agent.ts` | one doc comment on `SummariseOutcome` (`auth`, `limit`) |
| `context/changes/observability-fixes/follow-ups/review-fixes.md` (new) | 23 `Trigger:` lines + `## Closed or carried from earlier slices` |
| `context/archive/{2026-11-09-transcript-home-proxy,2026-11-10-video-transcripts,2026-11-10-video-verdict-summary}/follow-ups/review-fixes.md` | one `Closed`/`Carried` line each |
| `context/changes/observability-fixes/plan.md` | rows 6.1-6.8 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/observability-fixes` |
| RED (tests only) `vitest run scripts/prod-drift.test.ts scripts/deploy-workflow.test.ts` | 18 failed. First: `AssertionError: expected [ 'build', 'deploy' ] to deeply equal [ 'build', 'decide', 'deploy' ]`; prod-drift cases: `expected 127 to be +0` (script missing); resolve cases: `expected '::error::0123…' to contain '::error::GitHub API compare failed: g…'`; Deploy: `expected '' to contain '::error::ad-deploy deploy exited 3'` |
| GREEN same command (sandbox disabled) | 36 passed |
| Break (a) `decide` ends `exit 1` on DEPLOY_ENABLED empty | red: the "warns and says disabled … exit 0" case; restored. Meta-check: the test runs the extracted step body under `bash -e`, so it proves the step's own exit status, not the run conclusion (which GitHub derives from the job result; the step never exits non-zero) |
| Break (b) `BUILD_IF` last clause `==` to `!=` | red: "both job ifs … equal the pinned strings"; restored. Meta-check: it pins the whole string, so any one-character change is caught |
| Break (c) `prod-drift.sh` exits 1 when ssh status failed with 4 | red: "exits 4 when ssh itself fails (255)"; restored. Meta-check: ssh stub exits 255, `ops_or_exit` turns it into 4 inside the `$(…)`, so the break targets the exit-code mapping |
| actionlint 1.7.7 on ci/deploy/image (AGENTS.md command) | exit 0, no output (a first run flagged SC2029 because the `shellcheck disable` comment sat above `rc=0` instead of the `ssh` line; fixed) |
| shellcheck v0.11.0 (AGENTS.md command + `scripts/prod-drift.sh`, which is not yet git-tracked at the time of the run) | exit 0, no output |
| Seam sweep | `function describeError` one hit (`src/core/fatal.ts`); `Trigger:` count 23; `prod-drift.sh` in AGENTS.md and deploy/README.md; `typegen && ` nothing in `scripts` `.github`; only one cause walker (`causeChain`, used by `primary.ts` and `feed-check.ts`); one `post_final_to` path in `recover_dead` |
| `validate-rule-files.sh` | PASS (12 files, 103 paths, 0 missing) |
| Scope `git diff main --stat` | only `src/core/**`, `scripts/**`, `deploy/**`, `ci.yml`/`deploy.yml`, `AGENTS.md`, the change dir, the three archived follow-up files |
| `pnpm lint` / `next typegen && tsc --noEmit` / `pnpm build` | clean / clean (after typing fix in the test) / OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 34 files (Phase 5 handoff 33, +1 `scripts/prod-drift.test.ts`); 650 tests (Phase 5 629, +21; main 577) |
| E2E | skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-impl-review observability-fixes`

## 5. Open

- **`[reviewer]` rows** 1.5, 2.6, 2.7, 3.5, 4.6, 5.7, 6.9, 6.10 unticked (6.9: the ci-local `gate` log shows `Test Files … passed` and no `failed`; 6.10: this slice's own `Deploy` run shows the `decide` notice and still deploys, `scripts/prod-deploy.sh wait` exit 0).
- **`[human]` rows**: 5.8 reinstall `deploy/ops/` as root after the merge, read one `journalctl -t ad-deploy` line for `reason=`; 6.11 first live `scripts/prod-drift.sh` on the Mac and whether it joins profile § 5; 6.12 C3 threshold in the skill's `ci-status.sh`; 6.13 T-3 egress proof at S-07; 6.14 confirm the summarise rate-limit stop.
- **Follow-ups**: `follow-ups/review-fixes.md` (23 deferrals with triggers, plus closed/carried lines also written into the three archived follow-up files). Item 6 (P-5 zero-channel half): `fetch` still exits 0 on `0/0 channels ok`; Phase 1 only added `truncated=`. The plan text implied more; check whether impl-review wants it in scope.
- Local image tag `ai-digest:of-p2` can be removed.
- `decide` stays unproven live until the ship: the conclusion of an all-skipped `Deploy` run now has one non-skipped job (Known risks).

## 6. Autonomous decisions

- **Mixed phase**: TDD the testable part (`prod-drift.sh`, `decide` and the two steps via extract-and-run, all proven red first); docs, follow-ups, seam sweep done inline after green. The phase keeps `Driver: tdd`. Extract-and-run worked for every workflow step, so the per-step impl fallback was used for none.
- **`decide` messages** (the plan fixes levels, not wording): warning for `DEPLOY_ENABLED` not true and failed/cancelled build or deploy; notice for a status on a non-head sha (status events only; a dispatch's `inputs.sha` may be older on purpose), a moved tip (`skip=true`), a success and a no-deploy fallthrough. Would change: wanting a warning for a moved tip.
- **`prod-drift.sh` exit for a failing `ad-ops status` (not 255)** is 4 ("could not read production"), unlike `prod-verify.sh` where it is 1, because the plan's drift contract has no "remote failure" exit. Would change: wanting it to mirror verify.
- **`mktemp` in `Resolve commit SHA`** to capture gh's stderr (first line only goes to the annotation); it needs a writable tmp, which Actions runners have. Would change: capturing `2>&1` and accepting stderr noise in the answer.
- **Headers and docs**: `ci-local.sh` changed only in comments (no behaviour, no new test). README stays Polish, AGENTS.md English. `agent.ts` got one doc line, no code.
- **Follow-up 6 wording corrected** to what the code does (zero-channel exit not changed), rather than claiming a Phase 1 fix that does not exist.
- **Manual gate, commit message, unrelated dirty paths, how-to-proceed**: decided in place (planned set only, `feat(...)` title, stop after the phase).
