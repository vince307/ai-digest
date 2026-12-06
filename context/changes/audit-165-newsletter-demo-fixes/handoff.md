# Handoff — `audit-165-newsletter-demo-fixes` (slice fix:audit-165-newsletter-demo-fixes)

Written by the `/10x-tdd phase 4` step of run `2026-12-06-audit-165-fixes`: phase 4 (the last) committed as `950eb054`. A lost demo link now counts in `door_failed=`, an owner-side refusal of the sample in `faults=`; docs, follow-ups and the seam sweep are done. All four phases are implemented.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-165-newsletter-demo-fixes` |
| Commits | phase 1 `b2c0d80b`, phase 2 `ee4ce156`, phase 3 `2c63b8b9`, phase 4 `950eb054`, plus this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | `[human]`/`[reviewer]` only: 1.7–1.9, 2.9, 2.10, 3.10–3.12, 4.7–4.14 |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/engine-line-fixtures.ts` | `PORTAL_ERROR_EREs.doorFailed` gains `demo_request=failed`; `fault` gains `demo_sample=refused reason=(config\|file\|compose)` |
| `deploy/systemd/ai-digest-run.sh` | the two `portal_errors_line` copies of those EREs (kept byte-equal by the equality loop) |
| `src/core/run-notify-failure.ts` | `DOOR_FAILED_CLAUSE` names the lost demo link (DESIGN-GAP) |
| `src/core/portal/journal-seam.test.ts` | positive and negative rows for `doorFailed` and `fault`; the `demo_sample=refused reason=config` line moved from STATE to FAULTS |
| `src/core/run-notify-failure.test.ts` | clause D names `demo_request=failed` |
| `AGENTS.md`, `deploy/README.md` | `send --confirm`, `newsletter check partial`, `door_failed=`, `faults=`, `demo_db=` surfaces |
| `follow-ups/review-fixes.md` (new) | closures with evidence, and every not-taken finding with a `Trigger:` |

## 3. Verification

| Command | Result |
|---|---|
| RED | 3 failed: `AssertionError: portal: demo_sample=refused reason=config: expected false to be true` (fault rows), `portal: demo_request=failed stage=conn \| Error ECONNREFUSED: expected false to be true` (doorFailed), and the clause row `expected '…' to contain 'link demo mógł nie dotrzeć (\`demo_request=failed\`'` (no stub needed, assertions on existing symbols) |
| GREEN | `journal-seam`, `run-notify-failure`, `deploy` and `src/core/portal` green (30 files / 1889 tests) |
| Break 1: `demo_request=rejected` added to the `doorFailed` ERE | red: `portal: demo_request=rejected smtp=550: expected true to be false`; restored |
| Break 2: `demo_request=failed` dropped from the wrapper's `door_failed` copy only | `journal-seam` alone stayed green (it reads the fixture, not the wrapper); the equality loop in `deploy/systemd/ai-digest-run.test.ts` went red (`expected '#!/usr/bin/env bash…' to contain '^portal: (newsletter_unsubscribe=(fai…'`); restored. Row 4.5 names the fixture-only break: the wrapper copy is the check of the same loop, red from the other side |
| Break 3: `demo_sample=refused` without the reason restriction in `fault` | red: `portal: demo_sample=refused reason=session: expected true to be false` (two rows); restored |
| Seam sweep | `PORTAL_DEMO_DB` resets: 3 beside the 3 `PORTAL_EDITIONS_DB` resets (plus the parser arm); every `CHECK_SENTENCE` key has a literal `check_fail` in the wrapper; `NEWSLETTER_CHECK_ERE` wrapper copy has `partial` and `edition=…\|none`; no stale text found for `ignored by the parsers`, `ponowienie 07:30`, `sent_at = send_started_at`; no duplicated token-hash helper found in `core/demo|guests|newsletter` |
| lint / format / typecheck | OK |
| Vitest | baseline 267 files / 5372 tests at `f185e03`; now 270 / 5513 (+3 files, +141 vs baseline; phase 4 alone +1 test, the rest are rows inside loops). A first full run beside shellcheck and the installer container had 13 timing failures in `scripts/*` and `deploy/ops/*`; the same files alone: 24 files / 1138 passed, and the next full run alone was green: load, not code |
| shellcheck / `install-ops.test.sh` | clean / `ALL PASSED` |
| build / smoke 3100 | OK / OK |
| E2E | skipped: `Full e2e in phase gate: no` (the phase changes ERE copies, a clause and docs only; phase 3's full run was 153 passed) |

## 4. Next command

`/10x-impl-review audit-165-newsletter-demo-fixes`

## 5. Open

- `[human]` rows 1.7, 1.8, 2.9, 2.10, 3.10, 3.11, 4.7 (DESIGN-GAP `DOOR_FAILED_CLAUSE`), 4.12–4.14; `[reviewer]` 1.9, 3.12, 4.8–4.11.
- `ARTIFACT GAP`: none.
- Not taken, with triggers: `follow-ups/review-fixes.md`.
- Note for the gate: a full E2E run needs `CI=true`; `team-summary-share.spec.ts:39` is the known flaky #143.

## 6. Autonomous decisions

1. Gate prompts decided in place; committed the planned set only and stopped after the last phase. Driver stays `tdd`; the docs, follow-ups and sweep were done inline in the same commit.
2. `change.md` status set to `implemented` in this commit (the skill's last-phase rule; phases 1–3 left it at `plan_reviewed`).
3. `[human-review]` the extended `DOOR_FAILED_CLAUSE` sentence and the new `demo_sample=refused reason=config|file|compose` fault words are the plan's own proposals (row 4.7).
4. Break 2 of the plan (fixture only) is covered from the wrapper side by the equality loop; both directions of the copy are protected.
