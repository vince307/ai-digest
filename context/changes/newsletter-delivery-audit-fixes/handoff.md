# Handoff — `newsletter-delivery-audit-fixes` (slice fix:newsletter-delivery-audit-fixes)

Written by the `/10x-tdd` step for phase 1 (wrapper half: OB-419, OB-423), committed as `6ee6507`. Phase 2 and 3 remain.
The next agent must not change the field sequence of the `newsletter: send edition=…` counts line (the wrapper's anchored
`NEWSLETTER_SEND_ERE` keeps matching); the `held` split goes on its own line, and must match neither wrapper ERE.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery-audit-fixes`, from `main` at `efd5874` |
| Commits | docs x4, `6ee6507` fix p1, then this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 22 (`grep -c '^- \[ \]' plan.md`); phase 1: 1.1–1.7 ticked, 1.8 [human], 1.9 [reviewer] left |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `mode_friday`: list start moved above the alert line, failed start = `check_fail newsletter-start`; `step` newsletter branch stores `NEWSLETTER_OUTCOME`; `mode_newsletter` prints the outcome line or `result=none` (exit 1); `NEWSLETTER_OUTCOME_ERE` copy |
| `deploy/engine-line-fixtures.ts` | `NEWSLETTER_OUTCOME_ERE` |
| `deploy/systemd/ai-digest-run.test.ts` | rewritten list-start row (friday/tuesday), 4 outcome rows + equality row; two existing newsletter rows now feed a result line |
| `src/core/run-notify-failure.ts` / `.test.ts` | `FRIDAY_SENTENCE["newsletter-start"]` (DESIGN-GAP), test rows (friday + tuesday) |
| `plan.md` | rows 1.1–1.7 ticked with `6ee6507` |

## 3. Verification

| Check | Result |
|---|---|
| RED (first run, symbols existed as the fixture only) | `AssertionError: expected 'run: mode=newsletter app_tag=01234567…' to contain 'run: mode=newsletter skipped reason=n…'`; `expected '#!/usr/bin/env bash…' to contain 'NEWSLETTER_OUTCOME_ERE=\'^newsletter:…'`; `expected 246 to be less than 220` (start line vs alert line order) |
| GREEN | targeted 610 passed; full Vitest 250 files / 5020 tests (baseline 5013, +7 tests, files +0), sandbox disabled |
| Breaks (each red, restored) | B1 start block after alert: both order rows red (on `indexOf` order); B2 drop `check_fail newsletter-start`: reasons rows + FRIDAY_SENTENCE orphan-key test red; B3 `result=none` guard off: silent-run row red; B4 one char of the ERE copy: equality row red (and the outcome rows) — all red as claimed |
| Meta-check | B1 goes red on the line order, not only on the exit (the exit-1 and `--reasons` assertions precede it in the same row but the order assertion is the one that failed: `246 < 220` is the pre-change order, and after the reorder B1 re-fails on it); B2 also red through the key test |
| Lint, format:check | OK |
| typecheck (`next typegen` + `tsc`) | OK |
| build, smoke 3100 | OK (`portal-local: ok`) |
| shellcheck (wrapper) | clean |
| `install-ops.test.sh` | `ALL PASSED` |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Note | inside the sandbox `scripts/deploy-workflow.test.ts` and the tsx entry test fail on mktemp/tsx; unrelated, green with the sandbox disabled |

## 4. Next command

`/10x-tdd newsletter-delivery-audit-fixes phase 2`

## 5. Open

- `[human]` rows: 1.8 accept `FRIDAY_SENTENCE["newsletter-start"]` and decision 1 `[human-review]`; 3.9, 3.10 post-ship
  reinstall checks — all `blocks: none`. 1.9 `[reviewer]` (CI at ship).
- `[human-review]`: a failed list start now raises the Friday/Tuesday exit and mails (reverses the S-08 rule).
- DESIGN-GAP: `FRIDAY_SENTENCE["newsletter-start"]` text.
- Follow-ups: `follow-ups/review-fixes.md` #1 OB-424 deferred; #2 closed list filled by phase 3.
- Timing: Friday 2026-12-04 05:00–09:15 refuses deploy and reinstall.
- `Refs: #155` goes in the phase 2 commit body.

## 6. Autonomous decisions

1. **Skill gates decided in place**: manual confirmation, how to proceed, commit message → proposed message, one commit, stop
   after phase 1. Phase stays `Driver: tdd` (no implementation existed; no inline-scaffolding part).
2. **Two existing newsletter-mode rows adapted** (`with portal.env…`, run-active marker): they ran the step with no output
   and exit 0, which by the new OB-419 rule is `result=none`/exit 1; they now feed `skipped reason=no_subscribers`. Would
   change: nothing.
3. **`missing=` assertion narrowed** to the `run: mode=newsletter refused…` line, since the step's echoed output legitimately
   contains it. Would change: nothing.
4. **Fixture ERE added before the wrapper copy** so RED was an assertion failure, not a missing symbol.
