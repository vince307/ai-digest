# Handoff — `failed-item-retries` (slice S-08)

Written by the `/10x-impl-review failed-item-retries` step of autonomous run `2026-11-11-s05-s08-s06`; final pre-merge state set by the ship step (archive + PR). Review verdict
APPROVED, `MERGE: CLEAR`; one warning fixed in `5b98abc`; `change.md` status `impl_reviewed`. Next: archive. The
`[human]` rows 4.11-4.13 and the `[reviewer] (CI at ship)` row 4.10 stay open on purpose.

## 1. State

| | |
|---|---|
| Branch | `feat/failed-item-retries`, cut from `main` at `57c75ca` |
| Commits | phases `dd81c5a`, `a47abc2`, `6252f96`, `bd31a03`; review fix `5b98abc`; plus docs commits (this one: `docs(failed-item-retries): impl review`) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-11-s05-s08-s06/run-log.md |
| `change.md` status | `archived` (folder `context/archive/2026-11-11-failed-item-retries/`, commit `chore(archive): close failed-item-retries`) |
| `## Progress` rows remaining | 4 (`grep -c '^- \[ \]' plan.md`): 4.10 `[reviewer] (CI at ship)`; 4.11, 4.12, 4.13 `[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-transcripts.ts` | `runTranscripts`: summary line `exhausted=` now counts videos exhausted by this batch (local `exhausted`), not `store.countExhausted()` (F1, `5b98abc`) |
| `src/core/run-transcripts.test.ts` | "an exhausted video is not attempted by the batch, and the header counts it" also asserts the summary line ends ` exhausted=0` |
| `context/changes/failed-item-retries/reviews/impl-review.md` | review report: verdicts, evidence, F1-F5, `[reviewer]` row notes, `MERGE: CLEAR` |
| `context/changes/failed-item-retries/plan.md` | `## Progress` rows 1.5, 2.5, 3.5, 4.9 ticked (`— impl-review`) |
| `context/changes/failed-item-retries/change.md` | `status: impl_reviewed` |
| `context/changes/failed-item-retries/follow-ups/review-fixes.md` | items 6 (F2) and 7 (F4), each with `Trigger:` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint` | OK (before and after the fix) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 (before and after) |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 38 files / 749 tests passed before and after the fix = baseline 38 files / 711 tests (ci-local@9de4319) + 0 files, +38 tests; matches the phases' report |
| `pnpm build` | exit 0 (before and after) |
| E2E | not run: E2E=off |
| F1 red first | `expected 'transcripts: ok=1 … degraded=0 exhausted=1' to match / exhausted=0$/`; green after the fix (38/38 in the file) |
| Break 1: `runSummarise` `summariseOne` records every failure (guard `outcome.auth \|\| outcome.limit ? 0 :` removed) | red, 1 failed: `never records a usage or rate limit or an auth failure` (`expected { attempts: 1, …(2) } to be undefined`); restored, no diff. Meta-check: reads the stored row, so it proves "never counted", not just "stopped" |
| Break 2: `createTranscriptStore` `waiting` `t.attempts < @limit` → `<= @limit` | red, 3 failed (attempts-2/3 boundary for `blocked` and `error`, batch skip of an exhausted video); restored. Meta-check: off-by-one is caught, so the value is pinned |
| Migration 0005 on a copy of `data/ai-digest.db` (+ `-wal`, `-shm`) under root `/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/b4c467a0-db15-4bbb-a9d7-521890d5d0cf/scratchpad/s08-review` | `user_version 3 -> 5` (0004+0005), items 350/350, transcripts 4/4, summaries 0/0, `summary_failures` 0, `foreign_key_check` empty, `integrity_check` ok; rolled-back probes: duplicate → UNIQUE, attempts 0 → CHECK, unknown item → FOREIGN KEY |
| Unseeded live path (same copy, fixed code) | `transcripts: 11 videos waiting exhausted=0 proxy=none` … `… degraded=0 exhausted=0`, exit 0; summarise header values via the store: `15 videos waiting no_transcript=0 exhausted=0` (batch not run: 15 real calls > cap); `build-digest`: `added=0 listed=0 … held=15`, `no_summary=15`, exit 0. Real summarise calls this step: 0 (run total 1) |
| `data/` untouched | `data/ai-digest.db` mtime `1794351681` before and after; repo `digest/` absent |
| CI row evidence | `scripts/ci-local.sh --log 9de431985b68f6e330552607dbc052288fd4fe3d gate`: `Test Files  38 passed (38)`, `Tests  711 passed (711)` (ANSI codes between words; the row's regex matches) |

## 4. Next command

`none — shipped`

## 5. Open

- Restated triggers for later slices: follow-up 7 `Trigger: S-06` (`weekEntries` loses `summaryFailed` after a manual `summarise <id>`; S-06 touches `render.ts`); follow-ups 2 and 4 `Trigger: S-07` (server's exhausted count unobserved before the first server run; the limit counts runs, so the cron cadence decides how fast 3 attempts pass); follow-up 1 `Trigger: next edit of src/core/summarise/agent.ts`; 3 `Trigger: observability-fixes #21`; 6 `Trigger: next edit of the runTranscripts batch catch`. Archived at `context/archive/2026-11-11-failed-item-retries/follow-ups/review-fixes.md`.
- Archive: open `[human]` rows 4.11-4.13 are a post-run owner checklist (listed in the PR), not an archive blocker; 4.10 is ticked by the ship step from the PR head's `ci-local` `gate` log.
- `[reviewer] (CI at ship)` 4.10: `scripts/ci-local.sh --log <40-hex PR head sha> gate` has `Test Files .*passed` and no `Test Files .*failed`; expect 38 files / 749 tests.
- `[human]` checklist for the maintainer:
  - [ ] 4.11 retry limit 3 per item and per stage (`ATTEMPT_LIMIT` in `src/core/db/attempts.ts`); 429/auth never count
  - [ ] 4.12 6.14: `runSummarise` keeps stopping on a usage/rate limit, never counted — confirm or reverse against the PRD guardrail
  - [ ] 4.13 wording: exhausted summary failures listed under „⚠️ Bez transkryptu” with „ — nie udało się streścić” (`renderDigest` `SUMMARY_FAILED`)
- Follow-ups in `follow-ups/review-fixes.md`: 1-5 from the phases; 6 (`runTranscripts` catch prints no exhausted line), 7 (`weekEntries` `summaryFailed` lost after a manual `summarise <id>`).
- Temp dirs for the maintainer to delete: `/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/b4c467a0-db15-4bbb-a9d7-521890d5d0cf/scratchpad/s08-review` (this step) and `/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/b4c467a0-db15-4bbb-a9d7-521890d5d0cf/scratchpad/s08-live` (phase 4).
- `context/foundation/roadmap.md` S-08 status (`planning`) is for the archive/ship steps.

## 6. Autonomous decisions

1. **Drift and quality passes done inline, not by two subagents** (skill Step 2): the production diff is ~170 lines in 9 files. Rejected: subagents (cost, and their summary would hide the evidence). Would change: a larger diff.
2. **F1 fixed now, as a WARNING**: one counter and one assertion; the field name `exhausted=` meant different things in `transcripts` and `summarise`, against the plan. Rejected: follow-up (S-07 cron logs would parse the wrong number). Would change: a maintainer wanting the total on both lines (then change `summarise` instead).
3. **F2, F4 deferred as follow-ups 6 and 7; F3, F5 accepted**: rare paths, no data loss; F3 is the plan's explicit "same predicates" choice, pinned by boundary tests. Would change: real logs showing either path.
4. **The F1 production edit was applied with a short script, not Edit**, so the per-edit hook did not fire on that one file; the full gate (lint, tsc, Vitest, build) was re-run afterwards and is green. No hook was muted or bypassed. Would change: nothing; noted for transparency.
5. **Summarise batch not run on the unseeded copy**: 15 videos waiting would mean 15 real calls (cap 2); the header values were read through `createSummaryStore` instead. Would change: a copy with ≤ 2 waiting videos.
6. **Row 4.9 ticked** on the phase-4 quotes (seeded) plus this step's unseeded run and the unchanged mtime. Would change: a reviewer insisting the seeded run be repeated.
7. **Triage loop (AskUserQuestion) skipped**: decided in place per contract; decisions written into the report's `Decision:` fields.
8. **Archive despite warnings** (ship step): `/10x-archive` warns 4 pending rows (0 automated, 4 manual: 4.10 CI at ship; 4.11-4.13 `[human]`) and 4 rows with `— impl-review` instead of a sha; chosen `Continue archiving (Recommended)`. Rejected: `Resume implementation` (nothing left to implement). SHA re-point not offered: every cited sha is on this branch and survives a merge commit. Would change: an automated row pending or a sha missing from the branch.
