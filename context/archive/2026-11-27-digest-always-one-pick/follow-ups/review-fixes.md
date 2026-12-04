# Review fixes — digest-always-one-pick

Follow-ups from `reviews/impl-review.md` (2026-11-27). Each carries a `Trigger:` line.

## 1. Row 2.7 cites the previous slice's sha (F2)

`plan.md` row 2.7 names `scripts/ci-local.sh --log fa0b82e601fe33c803fe6cce77b041046b5e2690 e2e`, the head of PR #131
(`summarise-failure-visibility`), not this slice. The ship step must read the same job and line for the slice's own
head: `scripts/ci-local.sh --log <slice head sha> e2e`, regex `^\s+[0-9]+ passed`, expected `113 passed` (observed
locally by the impl-review: `pnpm exec playwright test` 113 passed). The row title is not renamed (progress format).
Trigger: ship of `digest-always-one-pick`.

## 2. deploy/README.md still describes `Deploy` as the normal deploy path (F3)

`deploy/README.md` header, the file table row for `.github/workflows/deploy.yml` and § 13 („Normalnie obraz wypycha i
wdraża workflow `Deploy`”) describe the workflow as live; `gh workflow list --all` says `Deploy disabled_manually`
(owner, 2026-11-27, billing). AGENTS.md carries the clause; the runbook does not. Also
`context/foundation/autonomous-run.md` § 5 (skill-owned, edit through `/10x-autonomous-run --setup`).
Trigger: the next change touching `deploy/README.md`, or the owner re-enabling / retiring the workflow.

## 3. Summary-line „pomiń” count includes the pick (F4)

On a pick week the summary line counts the picked video in „pomiń” (stored verdicts, by plan), so the sample reads
„2 pomiń” while „⏭ Pomiń” lists one video (`src/core/digest/render.ts` `renderDigest`, `counts.skip`). Owner judges
in row 2.8 (`reviews/sample-auto-pick.md`).
Trigger: owner row 2.8 asking for a different count.

## Closed by `audit-batch-2026-12` (phase 6)

- #2 (runbook still describes `Deploy` as the normal path): `deploy/README.md` header, file-table row, the manual-path
  sentence and § 13 now name `scripts/prod-deploy-local.sh` as the path and `Deploy` as disabled since 2026-11-27.
  `context/foundation/autonomous-run.md` § 5 stays with `/10x-autonomous-run --setup`.
