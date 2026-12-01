# Handoff — `audit-s09-fixes` (slice fix:audit-s09-fixes)

Written by the `/10x-tdd audit-s09-fixes phase 1` step: phase 1 is implemented test-first and committed (`a98a33c`), phases 2–4 untouched.
The next agent must keep both copies of every ERE (fixture + wrapper) in the same phase and must not change visitor-facing copy (H-254) nor the snapshot file set (H-220).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-s09-fixes`, cut from `main` at `350d342` |
| Commits | 5 on the branch: identity, research, plan, plan review, `feat(audit-s09-fixes): bramy publiczne … (p1)` `a98a33c` (+ this handoff/plan docs commit) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 24 (`grep -c '^- \[ \]' plan.md`): 7 ticked in phase 1 (1.1–1.7); 1.8 reviewer, 1.9–1.11 human left |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/public-form.ts` | `originCause`, `OriginCause`; `originAllowed` derived from it; `NO_STORE`, `JSON_TYPE`, `answer`, `accepted` moved here |
| `src/core/newsletter/door.ts`, `src/core/tester/door.ts` | import the shared helpers; refused-origin line gains ` cause=<absent|null|mismatch>` |
| `deploy/engine-line-fixtures.ts` | `doorFailed` widened, new `originMismatch` |
| `deploy/systemd/ai-digest-run.sh` | `portal_errors_line`: widened `door_failed`, fourteenth field `origin_mismatch=`, `PORTAL_ORIGIN_MISMATCH_MAX=1` |
| `public-form.test.ts`, both `door.test.ts`, `journal-seam.test.ts`, `ai-digest-run.test.ts` | new/flipped rows |
| `context/changes/audit-s09-fixes/plan.md` | Progress rows 1.1–1.7 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub `originCause` returning `"ok"`) | `AssertionError: expected 'ok' to be 'absent'` (public-form.test.ts `originCause`); doors: `expected [ Array(1) ] to deeply equal [ Array(1) ]` (cause= line missing); wrapper/seam: 13 tests red (`expected false to be true` for `doorFailed`/`originMismatch`, 13-vs-14 field tails) |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| Vitest full | 246 files / 4915 tests passed (baseline 246 / 4905, +10 tests, +0 files) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| Playwright full | local run 1 (parallel, CI unset): `portal-boundary.anon.spec.ts:35` failed „mailbox: no login link in the mail”, 3 did not run; run 2: `team-summary-share.spec.ts:39` failed, 41 did not run; run 3 with `CI=true` (one worker, as ci-local): 139 passed + 1 flaky (`team-summary-share.spec.ts:39`, passed on retry, known flaky, open issue #143). Baseline 140 total. The run-1 failure is unexplained and did not recur; the landing newsletter and tester specs passed in every run |
| shellcheck (`koalaman/shellcheck:v0.11.0`) | rc 0, no findings |
| Docker installer test | `ALL PASSED` |
| Deliberate break 1: `originCause` answers `mismatch` for an absent header | red: public-form `originCause` and `originAllowed(required:false)`, tester and newsletter door `cause=absent` rows, newsletter confirm/unsubscribe door rows; restored. Meta-check: proves the word AND that `originAllowed` for the mailed-link pages derives from it |
| Deliberate break 2: wrapper copy of `doorFailed` drops `uncertain` only | red: `the script spells the EREs of the fixtures verbatim` and the wrapper row for the three lost requests (the seam test stayed green, as expected: it reads the fixture); restored. Meta-check: the verbatim check, not the seam, catches a wrapper-only drift |

ADAPT: the plan says RED on a missing symbol; `originCause` was stubbed (returns `"ok"`) so the first run failed on assertions, not on imports.

## 4. Next command

`/10x-tdd audit-s09-fixes phase 2`

## 5. Open

- Human checklist (phase 1): 1.9 `door_failed=` widened (tester failed|uncertain, unsubscribe busy) at threshold 1; 1.10 fourteenth field `origin_mismatch=` threshold 1; 1.11 post-ship first real fourteen-field daily line. Reviewer row 1.8 (ci-local ops-check) at ship.
- `deploy/README.md` still says thirteen fields / `door_failed=` last: due in phase 4 (docs sweep), not phase 1.
- Phases 2–4 as in plan.md (mail clauses D/O + `verdict-skew` ending; `orphanedEditions` `sent_at` rule + check; docs/seam sweep). DESIGN-GAPs still to add: clauses D and O, `ADVISORY_SENTENCE["verdict-skew"]`, `FRIDAY_SENTENCE["edition-orphaned"]`.
- Known flaky E2E: `tests/e2e/team-summary-share.spec.ts:39` (issue #143); run locally with `CI=true` to match ci-local.
- Follow-up fired: tester-request-form #2 (public-form helpers) handled in this phase.

## 6. Autonomous decisions

- TDD gate: implementation absent, driver stays `tdd`; no redirect. Mixed phase question not applicable (wrapper/fixtures are tested through Vitest).
- Commit set: only the ten phase-1 code/test files; the message follows the plan title in Polish. Would change: nothing.
- E2E acceptance: the `CI=true` run's one flaky is the known #143 (lesson: accepted only with an open issue, named in row 1.4). The unexplained run-1 failure in `portal-boundary.anon.spec.ts` is recorded, not hidden; the orchestrator's/CI full E2E is the arbiter. Would change: it recurring.
