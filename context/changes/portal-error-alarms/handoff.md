# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

Written by the `/10x-tdd` Phase 3 step of run `2026-11-23-audit-fixes-2`. Phases 1 (`d77d3ca`), 2 (`b186896`) and 3 (`46507c4`) are committed. Phase 4 (views: share notice, removal sentence, landing boundary) must not get wrong: new user-facing sentences are DESIGN-GAP rows `[human]`, accepted copy stays unchanged; `reportActionFailure` and `StalePageNotice` already exist.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | Phase 1 `d77d3ca`, Phase 2 `b186896`, Phase 3 `46507c4`, plus docs commits |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | Phase 1: 1.7 `[reviewer]`; Phase 2: 2.7 `[reviewer]`; Phase 3: 3.6 `[reviewer]`; Phases 4-6 untouched |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/lib/client-error.ts` | `reportClientError`: key reserved in `inFlight`, marked in `sent` only after a final answer (2xx, or any 4xx incl. 429), one retry 2 s after a throw or 5xx, `attempts` capped at 10 per load; body gains `build` (`CLIENT_BUILD`, 40 hex or `none`); reason checked with `POLL_REASON` for kind `poll`, else `STREAM_REASON` |
| `src/app/items/[id]/chat/run-stream.ts` | fetch/reader throw = `interrupted` + `network`, `onFrame` throw = `client`, end without end frame = `interrupted` + `cut`; error passed to the report; option `isStopping` turns an interrupted end into `stopped`, no report |
| `src/app/items/[id]/chat/stop-turn.ts` | `performStop` (flag up before the action, `reportActionFailure` in the catch, then abort); used by `use-chat-stream.ts`, `use-share-stream.ts`, `use-preview-stream.ts` |
| `src/app/dashboard/poll-report.ts` | `createPollReporter`: `kind=poll` `http_<n>`/`network`, once per page load, never 401; wired in `manual-run.tsx` `poll` |
| `scripts/image-smoke.sh` | `PASS: client bundle carries the build id` / `client bundle build id none …` |
| tests | `src/lib/report-client-error.test.ts` (new), `run-stream.test.ts`, `stop-turn.test.ts`, `poll-report.test.ts`, `tests/e2e/client-errors.spec.ts` and `.anon.spec.ts` (key list with `build`, `body.build` is `none`) |

## 3. Verification

| Command / check | Result |
|---|---|
| RED (observed against the old reporter and stubs) | `AssertionError: expected "vi.fn()" to be called 2 times, but got 1 times` (retry), `expected [ false, false ] to deeply equal [ true, false ]` (in-flight), `expected 'cut' to be undefined` (poll reason), `expected { end: 'interrupted', …(4) } to match object { end: 'interrupted', fault: 'cut' }`, `expected null to be true` (stop flag), `expected "vi.fn()" to be called 1 times, but got 0 times` (poll once) |
| GREEN / full Vitest (sandbox disabled) | 188 files / 3530 tests = Phase 2 185 / 3512 + 3 files / +18 tests (baseline 183 / 3451) |
| Deliberate breaks | (a) `sent.add` before fetch again: 2 rows red (`leaves the key unmarked after two lost sends…`: `expected false to be true`; `counts attempts…`); (b) throw mapped to `client`: 2 rows red (`maps a fetch throw to interrupted with network…`); (c) `stopping.current = true` removed from `performStop`: 2 rows red (`expected false to be true`). All restored, 24 green. Meta-check: (a) rejects fetch once, as a lost keepalive does, so it proves the marking order; (c) proves the helper the three hooks call, NOT that each hook passes `stoppingRef` and `isStopping` (hooks are not testable in node; that wiring is covered by tsc, review and the Phase 6 browser proofs only) |
| lint, format:check, typegen, tsc | clean |
| `bash -n scripts/image-smoke.sh`, shellcheck (Docker) | clean |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok / `portal-local: ok` |
| Playwright (full, `Full e2e in phase gate: yes`) | 109 passed = baseline 109 + 0; ports 3100-3103 free after |

## 4. Next command

`/10x-implement portal-error-alarms phase 4`

## 5. Open

- Manual: 1.7, 2.7, 3.6 `[reviewer]`; 5.11, 5.12, 6.4 `[reviewer]`; 4.6-4.8 `[visual]`; 4.5, 5.9, 5.10, 5.13-5.15 `[human]`.
- The image-smoke build-id check needs a Docker image build to run; this phase ran only `bash -n` and shellcheck on it (gates never build the image); impl-review builds it.
- The retry timer is a plain `setTimeout` in the page: a report in flight when the page is left may be lost. Accepted.
- Known risks F6, F7, F9 of `plan.md` stand.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill gates | commit the planned set of Phase 3 by path, stop after the phase | AskUserQuestion | contract rule 1 | - |
| 2 | Driver | stays `tdd` | `tdd → impl` | retry, split reasons, stop flag, poll report were absent | - |
| 3 | Hook logic testability | pure helpers `performStop` and `createPollReporter` carry the testable logic; hooks and `poll` call them | testing hooks with a DOM | node env, no jsdom in the repo | a jsdom test setup |
| 4 | RED method | tests run against the old reporter/`runStream` (assertion failures) and stubbed helpers | missing-module red | contract | - |
| 5 | Stop vs `isStopping` | only an `interrupted` end becomes `stopped`; `done`/`paused`/`error` keep their end | any end | a real end frame is truer than the flag | - |
