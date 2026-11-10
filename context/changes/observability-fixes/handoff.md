# Handoff — `observability-fixes` (slice none — non-roadmap fix slice)

Written by the `/10x-plan observability-fixes` step of run `2026-11-10-s03-s04`. `plan.md` has six `tdd` phases with
`## Progress` (45 open rows) and `plan-brief.md` summarises it; `change.md` is `planned`. The next agent must not get
two things wrong: `deploy.yml`'s name, input `sha`, `status` trigger, job ids, both `if:` strings, `concurrency.group`
and `Verify` keys are pinned and the new `decide` job must always exit 0; and `ad-deploy-root` keeps exit 1 for every
failure (text and `reason=` only).

## 1. State

| | |
|---|---|
| Branch | `feat/observability-fixes`, cut from `main` at `8eea528449a981ed08d4e936dc34a380a557764b` |
| Commits | 3 on top of `8eea528`: change identity, research, `docs(observability-fixes): plan` (this step) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 45 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/observability-fixes/plan.md` | the plan: six phases (engine errors; transcript classification; summarise SDK boundary; local CI; `ad-deploy-root`; `deploy.yml` + `scripts/prod-drift.sh` + docs + follow-ups + seam sweep), each `Driver: tdd`, deliberate breaks, local gate, CI-at-ship rows, `## Autonomous decisions`, `## Progress` |
| `context/changes/observability-fixes/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/observability-fixes/change.md` | frontmatter `status: preparing → planned` |
| `context/changes/observability-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/observability-fixes` |
| Success Criteria ↔ Progress mapping (awk count per phase) | 1:1 for all six phases (5, 7, 5, 6, 8, 14 rows) |
| `Driver:` / `Full e2e in phase gate: no` lines under each `## Phase N:` body heading | 6 phases × 3 lines = 18 |
| `metadata-guard.mjs inspect` then `mark-planned` | `changed: true`; `status: planned` |
| `grep -c observability-fixes context/foundation/roadmap.md` | 0 (non-roadmap: no roadmap edit) |
| `.ci-local/9be6146…/{gate,ops-check,image}.log` | the log lines cited by the CI-at-ship rows exist (`::: typegen + tsc`, `Test Files 33 passed (33)`, `PASS: ad-deploy deploy reads the token from stdin through sudo`, `PASS: probe-transcripts through a fake proxy: …`, `ALL PASSED`) |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step. Baseline inherited from the contract, unverified: `8eea528`, 33 test files / 577 tests; Phase 1 measures it |
| Deliberate break | none: no code changed |

## 4. Next command

`/10x-plan-review observability-fixes`

## 5. Open

- **`[human]` rows** (plan Progress):
  - 5.8 reinstall `deploy/ops/` with `install-ops.sh` as root after the merge, then read one journald `reason=` line;
  - 6.11 first live `scripts/prod-drift.sh` and whether it joins profile § 5;
  - 6.12 C3 stale-pending threshold in the skill's `ci-status.sh`;
  - 6.13 T-3 egress proof at S-07;
  - 6.14 confirm or reverse the summarise rate-limit stop against the PRD rule "Błąd pojedynczej pozycji nie zatrzymuje runu".
- **Unproven runtime shapes** pinned with fakes only: Claude CLI sequences (expired token, usage limit, 529); YouTube primary `reason` under a rate limit; tinyproxy wording; conclusion of an all-skipped `Deploy` run.
- **Harness changes budgeted in the plan:** `scripts/ci-local.test.ts` `GH_STUB` 422 text and the live-holder test (holder command must contain `ci-local.sh`); exact summary strings in `run-fetch.test.ts`, `run-transcripts.test.ts`, `run-summarise.test.ts`; `agent.test.ts` pinned options (`stderr`); `deploy-workflow.test.ts` job set → `["build","decide","deploy"]`; `ad-deploy.test.ts` docker stub stderr variables.
- **Follow-ups:** `follow-ups/review-fixes.md` is created in Phase 6 with 23 `Trigger:` lines (every deferral of `change.md` § Scope plus the P-5 zero-channel half).
- **Image smoke** (`scripts/image-smoke.sh` CONNECT-403 check) depends on `primary.ts` `errorDetail` keeping `fetch failed: Request was cancelled.` within the 200-char cap; Phase 2 rebuilds and smokes the image.

## 6. Autonomous decisions

- **Interview replaced.** Chosen: no AskUserQuestion, no subagents; complexity HIGH by surface but 0 open product questions after research. Why: contract rule 1 and a complete research. Would change: a research anchor found wrong during plan-review.
- **Six phases, all `tdd`.** Rejected: merging Phases 5+6, splitting Phase 2, `impl` for Phase 6. Why: one harness per phase; workflow steps get extract-and-run tests that fail first. Would change: a phase nearing the context limit (cut Phase 2 at TR-1+T-5), or the extract-and-run harness proving impractical (`tdd → impl`).
- **SU-1 limits.** Chosen: `rate_limit`/429 stops the batch (exit 1, `limit` flag); `overloaded` keeps one retry. Rejected: retry on rate limit; stop on overloaded. Why: quota is account-wide; 529 is transient. Would change: live evidence a 429 clears in seconds. Borderline against the PRD's per-item rule, so `[human]` row 6.14.
- **No `new_terminal=` count.** Why: the transcripts line already lists `unavailable=`/`age_restricted=`. Would change: a consumer needing per-run terminal counts.
- **F5 set.** Chosen: every status-mode `die` after the sha check and before pending posts `error:`, except a live holder on the same sha. Would change: a `die` reason that could hold a secret.
- **Image smoke tightened** (require `403` on the 4 proxy rows). Would change: the fake proxy not answering 403 (assert `proxy:` instead).
- **Docs and follow-ups in Phase 6.** Why: one seam sweep checks them. Would change: phases shipping separately.
- **`prod-drift.sh` never run live by the run, profile § 5 untouched.** Why: profile § 5 limits server access to the named scripts. Would change: the maintainer adding it to § 5.
