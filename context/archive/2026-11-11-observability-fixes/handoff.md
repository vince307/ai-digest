# Handoff — `observability-fixes` (slice none — non-roadmap fix slice)

Written by the `/10x-impl-review observability-fixes` step of run `2026-11-10-s03-s04`; §1 and §4 rewritten by the ship step before the push (final pre-merge state). The full plan (phases 1–6) is reviewed: three warnings fixed in `c3c44dd`, five observations recorded, `MERGE: CLEAR`. The next agent must not get wrong: `scripts/deploy-workflow.test.ts`, `scripts/ci-local.test.ts` and `deploy/ops/ad-deploy.test.ts` fail inside the Bash sandbox and pass with it disabled; only `[reviewer] (CI at ship)`, 6.10 and `[human]` rows remain open.

## 1. State

| | |
|---|---|
| Branch | `feat/observability-fixes`, cut from `main` at `8eea528449a981ed08d4e936dc34a380a557764b` |
| Commits | `5aea41a..` phase work up to `7a7a018`, review fix `c3c44dd`, plus this docs commit (`docs(observability-fixes): impl review`) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in `context/runs/2026-11-10-s03-s04/run-log.md` |
| `change.md` status | `archived` (`chore(archive): close observability-fixes`) |
| `## Progress` rows remaining | 10 (`grep -c '^- \[ \]' plan.md`): 2.6, 4.6, 5.7, 6.9 (CI at ship), 6.10 (own ship), 5.8, 6.11, 6.12, 6.13, 6.14 (`[human]`) |
| Working tree | clean after the archive commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local.sh` | `newest_state` helper (also used by `reuse_from`); `die` posts the pre-pending `error:` only when the sha's newest `ci-local` is not `success`; header comment |
| `scripts/ci-local.test.ts` | case "never turns a green commit red: no error post when the sha's newest status is already success" |
| `src/core/fatal.ts` | `describeError` falls back to `level(err)` when `causeChain` is empty (`undefined`/`null`) |
| `src/core/fatal.test.ts` | case "describes a thrown undefined or null instead of throwing inside the caller's catch" |
| `scripts/prod-drift.sh` | `gh_get` runs gh from `repo_root` (cwd-independent `{owner}/{repo}`) |
| `deploy/README.md` | § 11: the pre-pending `error:` never overwrites a newest `success` |
| `AGENTS.md` | `deploy.yml` line: "(set since 2026-11-10 …)" moved back after `DEPLOY_ENABLED` |
| `context/changes/observability-fixes/reviews/impl-review.md` | the review report, ends `MERGE: CLEAR` |
| `context/changes/observability-fixes/follow-ups/review-fixes.md` | section "From the implementation review", items 24–27 (27 `Trigger:` lines total) |
| `context/changes/observability-fixes/plan.md` | rows 1.5, 2.7, 3.5 ticked; row 1.3 annotated (break (b) stayed green; title kept) |
| `context/changes/observability-fixes/change.md` | `status: impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/observability-fixes` |
| `pnpm lint` / typegen + `tsc --noEmit` / `pnpm build` | clean / clean / OK, at `7a7a018` and again at `c3c44dd` |
| `vitest run --passWithNoTests` (sandbox disabled) | `7a7a018`: 34 files / 650 tests (main baseline 33 / 577, +1 file `scripts/prod-drift.test.ts`, +73 tests; matches the phases' report). `c3c44dd`: 34 / 652 (+2 review tests) |
| shellcheck v0.11.0 (AGENTS.md command) | exit 0 at both shas |
| actionlint 1.7.7 ci/deploy/image | exit 0 |
| `install-ops.test.sh` in `ubuntu:24.04` | `ALL PASSED` |
| Break: `client.ts` `get` → `describeError(err)` without `redact` | stayed green (34/34); meta-check: `fail()` redacts again; restored |
| Break: `fatal.ts` `describeError` skips `redact` | red: `fatal.test.ts` "applies redact to every part and scrubs userinfo"; restored |
| F1 test before fix | red: one `<sha>\|error\|ci-local\|error: local Docker does not answer…` post; green after |
| F2 test before fix | red: `TypeError: Cannot read properties of undefined (reading 'name')`; green after |
| `scripts/prod-drift.sh` live, once (read by hand first: `ssh ad-ops status` + two `gh api` GETs, no writes) | `prod-drift: in sync 8eea528449a981ed08d4e936dc34a380a557764b`, exit 0 |
| `scripts/ci-local.sh --log 9be6146… image|gate|ops-check` | the lines named by rows 2.6, 4.6 (old joined header), 5.7, 6.9 are present |
| E2E | off in this run (no suite) |

## 4. Next command

`none — shipped`

## 5. Open

- **CI at ship** (`[reviewer]`): 2.6 `image` log `PASS: probe-transcripts through a fake proxy…` + `ALL PASSED`; 4.6 `gate` log `^::: typegen$` and `^::: tsc$`, no `::: typegen + tsc`; 5.7 `ops-check` log token PASS line + `ALL PASSED`; 6.9 `gate` log `Test Files … passed`, none failed. 6.10: the merge's `Deploy` run shows the `decide` notice and `scripts/prod-deploy.sh wait` exits 0.
- **`[human]`**: 5.8 reinstall `deploy/ops/` as root after the merge and read `reason=` in `journalctl -t ad-deploy`; 6.11 the live drift run passed (in sync), the maintainer still decides whether `prod-drift.sh` joins profile § 5; 6.12 C3 threshold in the skill's `ci-status.sh`; 6.13 T-3 egress proof at S-07; 6.14 confirm the summarise usage/rate-limit stop (`agent.ts` `limit`, `run-summarise.ts`).
- **Follow-ups**: `follow-ups/review-fixes.md` items 1–27; new 24 (`agent.ts` `oneLine`/`tailSuffix` reason hygiene), 25 (`image-smoke.sh` `403` grep), 26 (`describeError` not used in `fallback.ts` catches, `openDatabase` catches, `run-add-source.ts`, `collect.ts`), 27 (`ci-local.sh` root-commit parent list in `reuse_from`, loose `*ci-local.sh*` holder match).
- `decide` unproven live until the ship (Known risks). Local image tag `ai-digest:of-p2` can be removed.

## 6. Autonomous decisions

- **F1 fixed rather than deferred**: a green commit overwritten by `error` blocks the rollback dispatch (`deploy.yml` reads the newest `ci-local`); the fix is one helper call in `die`. Rejected: posting only for "commit-related" reasons (needs a reason taxonomy). Would change: wanting a refused re-run on a green sha to be visible on GitHub (then post a distinct non-error state).
- **F2, F3 fixed** (cheap, test-first for F2; F3 has no new test: the cwd change is invisible to the stubbed harness, shellcheck and the existing 7 cases cover the script). Would change: a test harness that runs from another cwd.
- **Row 1.3 annotated, not renamed** (Progress convention forbids renaming titles); no new client-level test, since `fatal.test.ts` pins the `redact` layer and `client.test.ts` the end result. Would change: removing `redact` from `fail()`.
- **P-5 zero channels kept out of scope**: unreachable by schema (`sources.ts` `youtube … .min(1)`). Would change: a schema allowing an empty `youtube` list.
- **`prod-drift.sh` run once live** under the step prompt's explicit permission after confirming it is read-only by construction; the plan's "never run by an agent" note predates that permission. Would change: the script gaining any write call.
- **Observations F4–F8 deferred/accepted**, no lesson recorded (none recurring yet). Triage done in place (no AskUserQuestion), per contract rule 1.
