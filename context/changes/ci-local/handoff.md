# Handoff — `ci-local` (slice fix:ci-local)

The `/10x-impl-review ci-local` step wrote this: full-plan review (phases 1–4) is done, 4 warnings were fixed in `1abfdba`, and the verdict is `MERGE: CLEAR`. Do not post a `ci-local` status before the push: the ship step posts it on the PR head and the merge sha. Row 4.11 is checked only then.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local` (cut from `main` at `53c7bb4`; `origin/main` 27e9a4f merged in at `b02419a`) |
| Commits | plan-stage docs, phases 1–4 (`1b57c0a`, `b9f3c0c`, `a262de8`, `02ced84`), `fix(ci-local): poprawki z impl-review…` `1abfdba`, then `docs(ci-local): impl review` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 3: 4.11 `[reviewer]` (CI at ship), 4.12 and 4.13 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local.sh` | fixes: lock takeover only of a lock dir (`rm -f pid` + `rmdir`), release only when `pid` is `$$` (`cleanup`); stale sweep `rmi -f` by `Repository:Tag` reference; `CONTEXT` checked against `^[A-Za-z0-9._/-]+$` (exit 2); header (usage, limits, descriptions, `reused` summary line); `run_job` comment |
| `scripts/ci-local.test.ts` | +2 tests (`never wipes a non-lock directory…`, `exits 2 without calling gh when CI_LOCAL_CONTEXT…`), sweep tests now expect references; `git()` strips `GIT_*`; inner `commitFile` and a dead write removed |
| `.github/workflows/ci.yml` | header comment about `CI_WORKFLOW`/`CI_JOBS` corrected |
| `deploy/README.md` | § 11: limits, pending/failure texts, cleanup order and sweep filters, lock ownership and overrides, summary format, exit 2 reasons |
| `context/changes/ci-local/reviews/impl-review.md` | review report, F1–F10, ends `MERGE: CLEAR` |
| `context/changes/ci-local/follow-ups/review-fixes.md` | +2 entries with `Trigger:` (F4 reduced env for the smoke; F6/F7 signal and lock windows) |
| `context/changes/ci-local/plan.md`, `change.md`, `handoff.md` | rows 1.9, 2.5, 3.7, 4.10 ticked (`1abfdba`), status, this file |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 16 files / 276 tests = baseline 15/225 + 1 file / +51 (+49 phases 1–3, +2 this review) |
| `pnpm build` | exit 0 |
| shellcheck `v0.11.0` + `bash -n` on `ci-local.sh`, `gate.sh` | clean (one SC2015 introduced by the fix was rewritten as `if`) |
| `scripts/ci-local.sh --no-status 7eb50c0…` (whole call, sandbox off) | exit 0; gate 35 s, ops-check 30 s, image 11 s; installer and smoke `ALL PASSED` |
| same on scratch commit `71104ac` (tree = `1abfdba`'s tree `3fd48b6`) | exit 0; gate 27 s (Vitest 276/16 in bash 5), ops-check 25 s, image 8 s. An earlier scratch run `3ad1fba` went red in `gate` on TS2769 in the review's own test edit, fixed before the commit |
| Leftovers / tag invariant | no `label=ad-ci-local` container, no `ad-ci-app` image, no lock, no `ad-ci.*` temp dir; ids of `ubuntu:24.04`, `node:22.22.3-bookworm`, `node:22.22.3-bookworm-slim`, `node:22-bookworm` unchanged |
| `gh api …/commits/27e9a4f…` `--jq .sha` (read-only) | the sha. An unpushed sha returns HTTP 422 with error JSON on stdout, which does not equal the sha, so the script exits 2 with "push it first" |
| `gh api …/commits/27e9a4f…/status` (read-only) | `{"state":"pending","total_count":0,"statuses":[]}`; the script's reuse jq prints empty, so there is no reuse. No status posted |
| Deliberate break: sweep filter changed to `label=ci-local` | 3 isolation tests red; restored; 49/49 green. Meta-check: the tests spawn the real script and assert on the docker argv |
| TDD for the fixes | 4 tests went red first (lock wipe, two sweep-by-reference tests, context check), then green |
| Hook bypass | none: `.claude/settings.json` and hooks are older than the branch; no `--no-verify` |
| E2E | none in phase 1 (profile § 11 E2E=off) |

## 4. Next command

`/10x-archive ci-local`

## 5. Open

- [ ] 4.11 `[reviewer]` (CI at ship): after the push, run `scripts/ci-local.sh <PR head sha>` with the status on, then `gh api repos/vince307/ai-digest/commits/<sha>/status` must show `ci-local` `success` with the specified description.
- [ ] 4.12 `[human]` optional: add `scripts/ci-local.sh *` to `sandbox.excludedCommands`.
- [ ] 4.13 `[human]` acknowledge the narrowed reuse rule (code files under `context/` disable reuse in `reuse_from`).
- Follow-ups in `follow-ups/review-fixes.md`:
  - F-02 retires `Image`.
  - test-plan refresh.
  - Archive closes the ci-gate entry.
  - `job_image` runs with a reduced env (F4).
  - Signal and lock windows in `post_status`/`finish`/lock block (F6, F7).
- Observations F8 (`reuse_from` on a root commit), F9 (`job_ops_check` uses `ls-tree` without `-z`) and F10 (order and description drifts) are recorded in the review only.
- `$TMPDIR` holds `ad-ci-idx2`/`ad-ci-idx3` index files left by earlier phase agents. Not this step's; not removed.
- Archived plan `2026-11-08-vps-agent-ops` expects an `Image` run via `workflow_run`; name it in the PR body (`gh workflow run Image --ref main`).
- Bootstrap: `main` has no `ci-local` status until the ship step runs the script on the merge sha.

## 6. Autonomous decisions

- **Triage** (no human). F1–F3 and F5 were fixed now, because each fix is cheap and covered by a test or a doc. F4 was deferred: a reduced env for the smoke needs a new proof of how Docker Desktop resolves its context. It would be fixed now if a run of a third-party commit were planned. F6–F10 are recorded only: their windows are theoretical for one maintainer running by hand. A stuck `pending` would change that.
- **`rmi -f` by reference rather than plain `rmi`.** `-f` on a tag only untags when other tags share the id. A plain `rmi` would leave a killed run's image in place while a stopped smoke container still uses it.
- **Row 4.11 left open.** It needs a status posted on the PR head, and this step must never post one. **MERGE: CLEAR** is still correct because the row is an at-ship check, not a criterion unmet now. It would be BLOCKED if the ship run were red.
- **Rows 1.9, 2.5, 3.7, 4.10 ticked** with the fix sha. 2.5 holds for every non-signal path; the signal windows are F7.
- **Real runs.** HEAD was not pushed, so the full run used `--no-status` on HEAD and on a scratch commit object with the fixed tree (`commit-tree`, no ref moved). No push, no status posted, no dispatch, no GHCR.
