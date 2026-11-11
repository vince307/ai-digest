# Handoff — `observability-fixes` (slice none — non-roadmap fix slice)

Written by the `/10x-tdd observability-fixes phase 3` step of run `2026-11-10-s03-s04`. Phase 3 is committed (`c628915`, driver `tdd`, no redirect). The next agent must not get wrong: `SummariseOutcome` failures now carry `limit: boolean` (a rate limit stops the batch, exit 1), and the opening batch line is `summarise: <n> videos waiting no_transcript=<n>` on both the empty and non-empty path.

## 1. State

| | |
|---|---|
| Branch | `feat/observability-fixes`, cut from `main` at `8eea528449a981ed08d4e936dc34a380a557764b` |
| Commits | Phase 3 `c628915` on top of the Phase 2 handoff, plus this handoff/sha docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | not touched by this step (`plan_reviewed`) |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/summarise/agent.ts` | `SummariseOutcome` failure has `limit`; `attempt` reads assistant `error`, `is_error`, `api_error_status`, `terminal_reason`, `errors[]`, `result`; `stderr` option keeps a ~500 char tail (`tailSuffix`); `oneLine` scrubs and caps; `Attempt` kind `limit` |
| `src/core/db/summaries.ts` | `countNoTranscript()` on `SummaryStore` |
| `src/core/run-summarise.ts` | `no_transcript=` on the opening line; `not_tried=` on every `stopped:` line; limit stop (`stopped: usage or rate limit (<reason>) not_tried=<n>`, exit 1) |
| tests | `agent.test.ts` (describe "is_error results and assistant errors", pinned `stderr` option), `summaries.test.ts` (`countNoTranscript`), `run-summarise.test.ts` (limit stop, auth `not_tried`, `no_transcript` on both paths; `FAIL`/`AUTH` fixtures gained `limit`) |
| `context/changes/observability-fixes/plan.md` | rows 3.1-3.4 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/observability-fixes` |
| RED (tests + a `countNoTranscript: () => -1` stub + `limit: false` typing only) | 17 failed in 3 files (2 are tsx-spawn, sandbox); first: `AssertionError: expected 'invalid structured output: Invalid in…' to contain '529'`; also `expected 'result error_during_execution' to contain 'boom detail'`, `expected 'undefined' to be 'function'` (stderr option), `expected -1 to be 4`, `expected 'summarise: 1 videos waiting' to be 'summarise: 1 videos waiting no_transcript=1'` |
| GREEN: `src/core/summarise src/core/run-summarise.test.ts src/core/db/summaries.test.ts` (sandbox disabled) | all pass; `rg claude-agent-sdk src` imports only in `agent.ts` and `run-summarise.ts` |
| `pnpm lint` / `next typegen && tsc --noEmit` / `pnpm build` | clean / clean / OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 33 files (baseline 33, +0); 611 tests (Phase 2 handoff 600, +11; main 577) |
| Break (a) `is_error` ignored | red: 7 failed (all new is_error cases); restored |
| Break (b) no stderr tail | red: the stderr-tail case; restored |
| Break (c) `not_tried` = waiting − ok (ignores failed) | red: streak, limit and auth `not_tried` cases; restored. Meta-check: the streak case pins failed items counted as tried |
| E2E | skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd observability-fixes phase 4`

## 5. Open

- **`[reviewer]` rows 1.5, 2.6, 2.7, 3.5** unticked (3.5: no real query in tests, no token in reasons, API-key refusal untouched; reviewer to confirm).
- **`[human]` rows** (plan Progress): 5.8 reinstall `deploy/ops/`; 6.11 first live `scripts/prod-drift.sh`; 6.12 C3 threshold; 6.13 T-3 egress proof at S-07; 6.14 confirm the summarise rate-limit stop.
- Local image tag `ai-digest:of-p2` can be removed.
- Docs owed to Phase 6: `AGENTS.md` `fetch` line (`truncated=`), `transcripts` line (`degraded=`, a rate limit is now `blocked`), `summarise` line (`no_transcript=`, `not_tried=`, limit stop).
- Real shapes of `is_error` results for an expired token / usage limit / 529 are pinned with fakes only (plan Known risks).

## 6. Autonomous decisions

- **Stub for RED**: added `countNoTranscript: () => -1` and the `limit` field typing so tests failed on assertions, not missing symbols. Would change: nothing.
- **`no_transcript=` always printed** (also `=0`), so the line has one shape; existing empty-path test updated. Would change: a consumer wanting it only when non-zero.
- **Reason shapes**: `api error status=<s> <terminal>: <result>[: <errors>]` for `is_error`; `result <subtype> terminal=<t>: <errors>` otherwise; stderr tail appended as ` (stderr: <tail>)` to `query failed` and `no result message`. Would change: Phase 6 docs needing another shape.
- **Assistant `error` wins over status** when both present (per plan order); status only decides when no assistant error.
- **Two tsx-spawn tests** fail inside the sandbox only; full suite rerun with sandbox disabled is green.
- **Manual gate, commit message, unrelated dirty paths, mixed-phase question**: decided in place (planned set only, `feat(...)` title, stop after the phase).
