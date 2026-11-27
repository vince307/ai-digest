# Handoff — `digest-always-one-pick` (slice fix:digest-always-one-pick)

Written by the trimmed ship step (archive + PR + CI) of run `2026-11-27-one-pick`. The change is archived to
`context/archive/2026-11-27-digest-always-one-pick/`, pushed and opened as a PR against `main`; the run STOPS at the
open PR on the owner's word (2026-11-27: „startuj digest-always-one-pick, zatrzymaj na PR”). Nothing is merged or
deployed; the next agent must not merge without the owner.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-always-one-pick`, cut from `main` at `74b8780` |
| Commits | `3878686`..HEAD: docs, `ded2f50` Phase 1, `4de0df6` Phase 2, docs, `06bf26f` impl review, this handoff, `chore(archive): close digest-always-one-pick`, then the CI-proof docs commit |
| Pushed / PR / merged | PR/CI recorded in `context/runs/2026-11-27-one-pick/run-log.md`; stopped at open PR by the owner; not merged |
| `change.md` status | `archived` |
| `## Progress` rows remaining | 2.7 [reviewer] (CI at ship) ticked by the ship step from this head's ci-local e2e log; 2.8, 2.9, 2.10 [human] open |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/archive/2026-11-27-digest-always-one-pick/` | the archived change folder (`git mv`), `change.md` stamped `archived` |
| `context/archive/2026-11-27-digest-always-one-pick/handoff.md` | this file, final state written before the push |
| `context/archive/2026-11-27-digest-always-one-pick/plan.md` | row 2.7 ticked with ` — CI ci-local@<short sha>` after the CI log was read |

## 3. Verification

| Command | Result |
|---|---|
| Local gate | not re-run in this step: the archive and handoff commits are docs only; impl-review observed 207 files / 3970 tests = baseline 206 / 3938 + 1 / + 32, e2e 113 = baseline 113 + 0 |
| `scripts/ci-local.sh <head>` | run on the pushed PR head and again on the final head; results in the run log and the PR comment |
| Deploy note | no file under `deploy/systemd/` or `deploy/ops/` changed, so no reinstall is needed at deploy |

## 4. Next command

`none — stopped at PR (merge + DEPLOY_CMD on the owner's word)`

## 5. Open

- [human] 2.8 Polish copy (read `reviews/sample-auto-pick.md`), 2.9 ranking (`src/core/digest/auto-pick.ts` `autoPick`), 2.10 PRD FR-009 departure (PRD update through `/10x-prd` after ship).
- Observation (impl-review F4): the summary line still counts the pick inside „pomiń” (`src/core/digest/render.ts` `renderDigest`, `counts.skip`); `follow-ups/review-fixes.md` § 3.
- Follow-up § 2: `deploy/README.md` still names `Deploy` as the live path.
- Known risk: pick line beside unreadable watch/skim items (`renderDigest` pick block).
- Carried: portal pick mark (DESIGN-GAP), model-score hybrid (c), PRD update through `/10x-prd`.
- Deploy target: before the W49 send on Friday 2026-12-04; `DEPLOY_CMD` needs no reinstall content change (no `deploy/systemd`, `deploy/ops` file in the diff).

## 6. Autonomous decisions

- **Archived with open [human] rows 2.8–2.10**: they are a post-run checklist for the owner (profile § 11 `RUN_HUMAN_CHECKPOINTS=end`), not a blocker; the code they judge is complete and reviewed. Would change: the owner asking to hold the archive until the copy is accepted.
- **SHA repoint offer declined**: the phase SHAs are the run's evidence; Progress stays unchanged. Would change: none (step prompt fixes it).
- **Roadmap untouched**: non-roadmap change, no item with this Change ID.
- **Handoff final state written before the archive** so the archived copy is not stale.
