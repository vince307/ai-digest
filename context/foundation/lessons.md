# Lessons Learned

> Append-only register of recurring rules and patterns. Re-read at start by /10x-frame, /10x-research, /10x-plan, /10x-plan-review, /10x-implement, /10x-impl-review.

## Accept a retry-only pass only for a known flaky with an open issue

- **Context**: any gate or ship step that reads a test run (Vitest, Playwright, `scripts/ci-local.sh`) where a test failed and passed on retry
- **Problem**: S-05 (2026-11-29) ticked CI row 4.5 as „128 passed” on „127 passed + 1 flaky” (`team-summary-share.spec.ts:39`, passed on retry); a retry-only pass hides a new race or an order dependency and the gate looks green
- **Rule**: Accept a test that passes only on retry only when it is a known flaky with an open issue, and name the issue in the row; a new flaky stops the step until it is fixed or an issue is opened and the owner accepts it.
- **Applies to**: implement, impl-review
