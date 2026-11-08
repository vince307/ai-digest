# Handoff — `ci-local` (slice fix:ci-local)

The `/10x-tdd ci-local phase 2` step wrote this: Phase 2 (status hardening and reuse) is committed (`b9f3c0c`), rows 2.1-2.4 ticked. The next agent (Phase 3, `tdd`) adds jobs `ops-check` and `image` and a full real run; it must keep `ad-ci-*` names only and not break the status/reuse paths (reuse runs before `docker info`).

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local` (cut from `main` at `53c7bb4`) |
| Commits | plan-stage, phase 1 (+ docs sha), `test(ci-local): utwardzenie statusu i reuse zielonego rodzica (p2)` `b9f3c0c`, a `docs(ci-local)` sha write-back |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 21 (P1 1 `[reviewer]`, P2 1 `[reviewer]`, P3 7, P4 13 minus none) |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local.sh` | adds `--full`, commit-known check, `post_final` (one retry, `CI_LOCAL_RETRY_SLEEP`), `reuse_from`, `error` status from `die`/`cleanup` while `pending_posted` and not `final_done` |
| `scripts/ci-local.test.ts` | 40 tests (+17): describes `status hardening`, `reuse of a green parent`; gh stub now handles commits/<sha>, commits/<sha>/status (green-/red- files hold the context), refuse-<state> counters |
| `context/changes/ci-local/plan.md` | rows 2.1-2.4 ticked with sha |
| `context/changes/ci-local/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, new tests vs Phase 1 script) | 10 failed / 30 passed; e.g. `AssertionError: expected 2 to be +0` for `--full runs the job` (unknown flag -> usage) and `expect(dockerCalls()).toBe("")` for the CI_LOCAL_CONTEXT reuse test. Assertion failures (the script existed, so no missing-module RED) |
| GREEN | `vitest run scripts/ci-local.test.ts` 40/40 (fixups were in test fixtures only: bash brace in template literal, missing `context/` dir for the rename) |
| `bash -n` + shellcheck `koalaman/shellcheck:v0.11.0` | clean |
| Break (a): reuse predicate without the code-extension exclusion | red: only `runs the job when a .ts under context/ changed`; restored (cmp identical). Meta-check: the .md reuse test stays green, so it is the narrowing, not the `context/` prefix, that is protected; real script spawned |
| Break (b): `post_final` without the retry | red: only `retries a refused final status once`; restored. Real script spawned |
| `git diff --stat main -- src deploy Dockerfile scripts/image-smoke.sh` | empty |
| Local gate | `pnpm lint` OK; typegen + `tsc` OK; Vitest 16 files / 265 tests (baseline 225/15, +40 tests, +1 file; Phase 2 delta +17); `pnpm build` OK. E2E skipped: phase says `Full e2e in phase gate: no`. No real Docker run (no Docker-path change; stubs only) |
| Real posting to GitHub | none (stubbed `gh`) |

## 4. Next command

`/10x-tdd ci-local phase 3`

## 5. Open

- Manual rows: 1.9 and 2.5 [reviewer], 3.7, 4.10, 4.11 (CI at ship); 4.12 [human]; 4.13 [human].
- Reuse reads the parent's status via the combined status endpoint (`commits/<parent>/status`, jq select on context); the plan only said "newest status". Real GitHub behaviour is exercised first at ship.
- `CI_LOCAL_RETRY_SLEEP` (default 2) is an addition for tests; document in the Phase 4 runbook.
- The EXIT trap posts `error` best-effort (failure ignored); a kill -9 still leaves `pending`.
- Known risks and follow-ups unchanged (plan "Known risks"; Phase 4 writes `follow-ups/review-fixes.md`).

## 6. Autonomous decisions

- Gate prompts (mixed phase, manual gate, next phase, commit message, dirty paths) decided without asking: phase is `Driver: tdd`, no implementation existed, no redirect; commit the planned set only, stop after Phase 2. Would change: an unrelated dirty path.
- RED was assertion-based because the script already existed (Phase 1) and the new flag/behaviour failed assertions.
- Replaced the plan's vague "newest status" with the combined-status endpoint; rejected listing `/statuses` (pagination, order). Would change: GitHub behaving differently at ship.
- Added `CI_LOCAL_RETRY_SLEEP` so the retry test does not sleep 2 s. Rejected: a fixed sleep (slow tests).
- Two commits (phase, then sha write-back) as in Phase 1.
- No sub-agent, no `AskUserQuestion`.
