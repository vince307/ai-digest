# Handoff — `ci-local` (slice fix:ci-local)

The `/10x-implement ci-local phase 4` step wrote this: Phase 4 (workflows dispatch-only, profile, docs, follow-ups) is committed (`02ced84`), rows 4.1-4.9 ticked, `change.md` status `implemented`. The next step is impl-review; reviewer/human rows 1.9, 2.5, 3.7, 4.10-4.13 stay open and are not the implementer's.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local` (cut from `main` at `53c7bb4`) |
| Commits | plan-stage, phases 1-3 (`b9f3c0c`, `a262de8`), `ci(ci-local): workflow dispatch-only, profil, runbook i follow-upy (p4)` `02ced84`, a closing `docs(ci-local)` commit (sha write-back, status, handoff) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 7 (1.9, 2.5, 3.7 `[reviewer]`; 4.10, 4.11 `[reviewer]`; 4.12, 4.13 `[human]`) |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `.github/workflows/ci.yml` | `on: workflow_dispatch` only; header comment on the local CI; jobs unchanged |
| `.github/workflows/image.yml` | `on: workflow_dispatch` only; header rewritten; `shellcheck` step now `git ls-files -z … \| xargs -0 docker run … koalaman/shellcheck:v0.11.0` |
| `context/foundation/autonomous-run.md` / `.env` | `CI_STATUS_CONTEXT=ci-local`, `CI_RUN_CMD`, `CI_LOG_CMD`, `CI_JOBS="gate ops-check image"`, `CI_WORKFLOW=CI` (inert); § 5 rows, § 8 trap, § 12 note |
| `AGENTS.md` | structure, commands (`scripts/ci-local.sh`, `--log`, new shellcheck line), CI paragraph |
| `deploy/README.md` | § 1, § 6, § 10 edits; new `## 11. Lokalne CI` |
| `.gitignore` | comment line only |
| `context/changes/ci-local/follow-ups/review-fixes.md` | 3 entries with `Trigger:` (F-02, `/10x-test-plan --refresh`, `/10x-archive ci-local`) |
| `context/changes/ci-local/plan.md`, `change.md`, `handoff.md` | Progress ticks with sha, status, this file |

## 3. Verification

| Command | Result |
|---|---|
| actionlint `rhysd/actionlint:1.7.7` (sandbox off) | no output, exit 0. Public-source check of the image tag/action versions: no new external identifier was introduced (the actionlint tag and `koalaman/shellcheck:v0.11.0` come from the plan and Phase 3, where the script already pulls v0.11.0); no network lookup made in this step |
| Pathspec agreement | `git ls-files 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root` = 9 files, equal to the file list of Phase 3's `ops-check.log` (handoff of p3) |
| Profile/env agreement | sourced env prints `ci-local`, `scripts/ci-local.sh {sha}`, `scripts/ci-local.sh --log {sha} {job}`, `gate ops-check image`, `CI`; a throwaway checker (in `$TMPDIR`, not committed) finds all five and the "newest `ci-local` status on the PR head is `success`" phrase in § 5 |
| `validate-rule-files.sh` | PASS (8 files, 63 paths) |
| Docs greps | `on every pull request`, `po zielonym`, `workflow_run`, `Actions nadal` in AGENTS/README/profile: none; `ci-local-app`/`label=ci-local`/old lock in script and jobs: none; one `ensure_image`, one `post_status`, no `ALL_JOBS=(gate)` |
| Break (a): `CI_RUN_CMD` changed in the md only | checker red (`MD MISSING: scripts/ci-local.sh {sha}`), restored, green again. Meta-check: env untouched and md changed, so the check compares the two files rather than one with itself |
| Break (b): AGENTS.md reference to `scripts/ci-local/missing.sh` | validator `missing: 1`, FAIL; restored, PASS |
| `git diff --stat main -- src deploy/ops Dockerfile scripts/image-smoke.sh .claude` | empty |
| Local gate | `pnpm lint` OK; typegen + `tsc` OK; Vitest 16 files / 274 tests (baseline 225/15; Phase 4 delta 0, total +49 tests, +1 file); `pnpm build` OK. E2E skipped: phase says `Full e2e in phase gate: no` |
| Real posting / push | none |

## 4. Next command

`/10x-impl-review ci-local`

## 5. Open

- Manual rows: 1.9, 2.5, 3.7, 4.10 `[reviewer]`; 4.11 `[reviewer]` (CI at ship: `ci-local` success on the PR head); 4.12 optional `[human]` (`scripts/ci-local.sh *` in `sandbox.excludedCommands`); 4.13 `[human]` (narrowed reuse rule).
- `image.yml` keeps `if`/`concurrency` expressions that mention `pull_request`/`workflow_run`; they are inert and left untouched on purpose ("nothing else changes").
- Archived plan `2026-11-08-vps-agent-ops` expects an `Image` run via `workflow_run`; name it in the PR body (new image now: `gh workflow run Image --ref main`).
- Follow-ups: `follow-ups/review-fixes.md`. `scripts/ci-local/gate.sh` builds with Google Fonts (follow-up stays in ci-gate's file).
- Bootstrap: `main` has no `ci-local` status; the ship step produces it on the PR head and the merge sha.

## 6. Autonomous decisions

- Exec mode: implemented in this context (no delegation); commit message approved as proposed, type `ci` because configuration and docs dominate.
- Stop after Phase 4 (last phase); epilogue folded into one `docs(ci-local)` commit (sha write-back + `implemented` + handoff) instead of a separate `chore` one, stragglers (reviewer/human rows) left open: "proceed". Would change: a maintainer rule that forbids open rows at `implemented`.
- No live-source lookup for external identifiers: nothing new was introduced. Would change: any new action version or image tag.
- Agreement check for break (a) was an ad hoc script outside the repo, since the plan names no committed checker.
