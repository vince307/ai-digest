# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-e2e manual-run-with-log phase 5` (run 2026-11-17-landing-obs-s07-s08). Phases 1–5 are committed; the next step is the implementation review. The reviewer must not tick 4.10 (visual), 5.4/5.5 are `[reviewer]`, 5.6/5.7/5.9 are `[human]`.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f`; `main` `e30c22d` merged in as `5f16481` |
| Commits | phase 1 `0f3ff80`, phase 2 `e303d23`, phase 3 `5889aec`, phase 4 `acde934`, phase 5 `e62ecec` (`test(manual-run-with-log): E2E ręcznego przebiegu (p5)`), plus docs commits with sha suffixes and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 13 (`grep -c '^- \[ \]' plan.md`); 5.1–5.3 ticked; 5.4/5.5 `[reviewer]`, 5.6/5.7/5.9 `[human]`, plus the open rows of phases 1–4 |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/manual-run.spec.ts` | risk `manual-run-state-visible`: 7 serial tests (fetch click, one request, stale second tab refused as busy, queued, running, done with log; reload during running; build request and partial; failed; every refusal reason via `REASON_COPY`; not picked up; fresh scheduled run last) |
| `tests/e2e/manual-run.anon.spec.ts` | risk `manual-run-only-after-login`: `GET /api/manual-run` 401 with no state field, `/` shows no manual section |
| `tests/e2e/support/manual-pickup.ts` | test-only `pickupRunning` and `settleRun` added beside `pickup` (running state left open, ended later) |
| `playwright.config.ts` | `projects` only: `chromium` `testIgnore` gains `manual-run\.spec\.ts`; new project `manual` after `usage`; `webServer` untouched |
| `plan.md` | rows 5.1–5.3 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm exec playwright test tests/e2e/manual-run.spec.ts tests/e2e/manual-run.anon.spec.ts` | green (runs the dependency chain too) |
| Full Playwright, all projects | 74 passed (baseline 66, +8: 7 manual + 1 anon); 3102 and 3103 free afterwards |
| Vitest full (sandbox off) | 158 files, 3034 passed (unchanged) |
| lint / format:check / typecheck | OK |
| build / smoke 3100 | not rerun: no product file changed in this phase (the Playwright `webServer` builds each run) |
| Break 1: `requestManualRun` without the pending check (`requestPresent && !hasStateFile`) | the fetch-click test red (the stale tab's click wrote a second request, no „Poprzednie żądanie jeszcze trwa.”); restored. Meta-check: the first spec draft stayed green here because the client already disables both buttons, so the stale second tab was added; only then the break is observable |
| Break 2: poll interval cleared after its first tick | the fetch-click test red at `Zakończono · ` (stuck on „W toku”); restored. Meta-check: the first draft reloaded between running and done and stayed green (the reload restarts polling), so the reload moved into its own test. The six later tests are skipped by serial mode when the first fails, so „only its own test red” is not separately shown for them |
| Break 3: route session check disabled and `/api/manual-run` in the proxy `OPEN_PATHS` | the anon test red (200 instead of 401); restored. Meta-check as in phase 4: the proxy alone answers 401, so only the pair removes the gate |
| Unrelated flake | one earlier full chain run failed `team-summary-share` copy-buttons (clipboard, `## ` in text), not my files; green in the next and the full run |

## 4. Next command

`/10x-impl-review manual-run-with-log`

## 5. Open

- `[visual]` 4.10 and `[reviewer]` 4.12, 5.4, 5.5 are not mine; `[human]` 5.6, 5.7, 5.9 stay open.
- Spec 5.4 evidence for the reviewer: role locators and `expect` state waits, no sleeps; log lines and refusal copy from `deploy/manual-fixtures.ts` (`STATE_FIXTURES`, `logStartLine`, `logEndLine`) and `REASON_COPY`/`REQUEST_REFUSAL_COPY`; no product code added in P5; the spec runs only in project `manual`.
- Follow-ups remain in `follow-ups/review-fixes.md` (a request nobody picks up keeps the buttons disabled).

## 6. Autonomous decisions

1. **Commit message, manual gate, next phase:** took the proposed message and stopped after phase 5. Would change: a dirty unrelated path.
2. **Added `pickupRunning`/`settleRun` to `manual-pickup.ts`** because `pickup` goes running to done in one call, so „W toku” and the transition could not be observed. Rejected: a product test hook. Would change: the wrapper grammar changing.
3. **Seven tests under one risk slug** (the plan lists many states in its Contract); the stale-second-tab step and the separate reload test exist only to make breaks 1 and 2 observable. Would change: a reviewer wanting fewer tests.
