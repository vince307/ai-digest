# Handoff — `ci-local` (slice fix:ci-local)

The ARCHIVE + SHIP step wrote this final pre-merge state: the change is archived, the branch is pushed with a PR, and the PR head gets its `ci-local` status from `scripts/ci-local.sh`. PR URL, CI statuses, `prev_sha`, merge sha and the merge sha's `ci-local` are recorded in `context/runs/2026-11-08-ci-local/run-log.md`, not here: after the merge this file is on `main` and must not be committed again.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local` (cut from `main` at `53c7bb4`; `origin/main` 27e9a4f merged in at `b02419a`) |
| Commits | plan-stage docs, phases 1–4 (`1b57c0a`, `b9f3c0c`, `a262de8`, `02ced84`), impl-review fixes `1abfdba`, `docs(ci-local): impl review` `d3d299a`, ship docs (human rows, ci-gate follow-up closed, this handoff), `chore(archive): zamknij ci-local`, then `docs(ci-local): dowody z CI` (row 4.11) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in `context/runs/2026-11-08-ci-local/run-log.md` |
| `change.md` status | `archived` (folder `context/archive/2026-11-08-ci-local/`) |
| `## Progress` rows remaining | 1 at the archive commit: 4.11 `[reviewer]` (CI at ship), ticked by the `docs(ci-local): dowody z CI` commit from the PR head's `ci-local` status |
| Working tree | clean at each commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local/plan.md` (archived) | rows 4.12 and 4.13 ticked from the maintainer's chat acceptance (run-log 2026-11-08); 4.11 ticked after CI |
| `context/archive/2026-11-07-ci-gate/follow-ups/review-fixes.md` | "Widen the standing authorisation" closed with a pointer to this change (follow-up 3 of this change) |
| `context/changes/ci-local/handoff.md` (archived) | this file |
| `context/changes/ci-local/change.md` (archived) | `status: archived`, `archived_at` |

## 3. Verification

| Command | Result |
|---|---|
| Local gate | not re-run in this step: only `context/` files changed since `d3d299a`, whose gate the impl-review step and the orchestrator observed (inherited: 276 tests / 16 files = baseline 225/15 + 51 / +1) |
| `scripts/ci-local.sh <PR head>` | the real CI of this change; results in the run log and the PR |
| E2E | none in phase 1 (profile § 11 E2E=off) |

## 4. Next command

`none — shipped`

## 5. Open

- [human] 4.12 accepted: the maintainer adds `scripts/ci-local.sh *` to `sandbox.excludedCommands` after the run.
- [human] remove the stale `Bash(ssh ad-ops *)` exclusion entry (the working form is the bare pattern, profile § 8).
- A new server image now needs `gh workflow run Image --ref main`; the archived `2026-11-08-vps-agent-ops` plan's [human] row expecting an `Image` run via `workflow_run` no longer applies.
- `.github/workflows/image.yml`: inert `pull_request`/`workflow_run` expressions remain in job `if` and `concurrency`.
- Follow-ups in `follow-ups/review-fixes.md` (archived): F-02 retires `Image`; test-plan refresh; F4 reduced env for `job_image`; F6/F7 signal and lock windows in `post_status`/`finish`.
- Bootstrap: `main` has a `ci-local` status only after the ship step runs the script on the merge sha.

## 6. Autonomous decisions

- **Archive with 1 pending manual row (4.11).** Chosen: `Continue archiving (Recommended)` (0 automated, 1 manual pending). Rejected: resume implementation. Why: 4.11 is an at-ship row that only a posted status can prove; the step prompt orders archive before push. Would change it: an automated row left pending.
- **No SHA repointing.** The PR merges with `--merge` (no squash), so every phase sha stays in `main`'s history. Would change it: a squash merge.
- **4.12 and 4.13 ticked without a sha** from the run-log line "Maintainer (in chat, mid-run)" (rows then numbered 3.13/3.14). Would change it: the maintainer retracting either acceptance.
