# Handoff — `failed-item-retries` (slice S-08)

Written by the `/10x-tdd failed-item-retries phase 1` step of autonomous run `2026-11-11-s05-s08-s06`. Phase 1
(transcript attempt limit and batch policy) is done test-first and committed as `dd81c5a`; phases 2–4 are untouched.
The next agent (Phase 2, `tdd`) adds migration 0005 and the summary failure store, importing `ATTEMPT_LIMIT` from
`src/core/db/attempts.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/failed-item-retries`, cut from `main` at `57c75ca` |
| Commits | 5 on the branch: identity, research, plan, plan review, `feat(failed-item-retries): limit prób transkryptu i polityka batcha (p1)` (`dd81c5a`) plus this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 24 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/attempts.ts` | new: `ATTEMPT_LIMIT = 3`, the one home of the limit |
| `src/core/db/transcripts.ts` | `waiting` excludes `blocked`/`error` at `attempts >= ATTEMPT_LIMIT`, orders by `COALESCE(attempts,0), published_at, id`; `countExhausted()` |
| `src/core/run-transcripts.ts` | `FAILURE_STREAK_LIMIT` over `blocked`+`error`; `exhausted` lines; error row in the batch `catch` unless `attempt` already recorded (flag, review F2); `record=failed` note |
| `src/core/db/transcripts.test.ts`, `src/core/run-transcripts.test.ts` | new `attempt limit` and `attempt limit and failure policy` describes; existing order, header, summary and streak cases updated |
| `context/changes/failed-item-retries/plan.md` | Progress 1.1–1.4 ticked with `dd81c5a`; 1.5 left for the reviewer |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub `countExhausted: () => -1`, no logic) | 13 failed in the two files, e.g. `AssertionError: expected -1 to be 2` (countExhausted), `expected [ 'v1', 'w' ] to not include 'w'` (limit), `expected [ …(6) ] to include 'stopped: 3 videos failed in a row (bl…'` (streak); all other files green |
| GREEN | the two files: 53 passed |
| Break a: `< @limit` to `<= @limit` | red: both `attempts 2 and not at 3` cases and the exhausted-not-attempted case; restored |
| Break b: streak counts `blocked` only | red: the mixed-streak case; restored |
| Break c: no `recordAttempt` in the `catch` | red: the stored-row case and `record=failed` case; the existing "summary still prints" case stayed green (meta-check: the new tests read the stored row); restored |
| Break d: `ORDER BY published_at` only | red: the new ordering case and the updated retryable-order case; restored |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | baseline 38 files + 0 files; Tests 724 passed (baseline 711 + 13 new) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |

The case "throw after `attempt` stored the row" (F2: `blocked` stays `blocked`, attempts +1) was green from the start:
the old code never recorded in the `catch`; it guards the new flag, and was not claimed as a RED.

## 4. Next command

`/10x-tdd failed-item-retries phase 2`

## 5. Open

- `[human]` rows (plan Progress): 4.11 limit 3 per item per stage (`ATTEMPT_LIMIT`); 4.12 6.14 keep the 429 stop,
  never counted (`src/core/run-summarise.ts` `runSummarise`); 4.13 suffix „— nie udało się streścić” under
  „⚠️ Bez transkryptu” (`src/core/digest/render.ts`). Row 1.5 is `[reviewer]`, not ticked.
- Risks O1, O2 and the Phase 4 bookkeeping as in `plan.md` `## Known risks`.
- Hooks fired no complaints; the `exhausted=K` summary suffix and header field changed the log format of
  `transcripts` (checked no other consumer in the tests; Phase 4 sweeps docs and `scripts/image-smoke.sh`).

## 6. Autonomous decisions

1. **TDD gate**: no implementation existed (no `ATTEMPT_LIMIT`, `countExhausted`); driver stays `tdd`, no redirect.
2. **Manual gate, commit message, unrelated dirty paths, next-phase prompts** decided in place (contract rule 1):
   planned set only (5 code/test files, `plan.md`, `change.md`), proposed-style message, stop after Phase 1.
3. **Stub for RED**: `countExhausted` stub returned -1 so failures are assertions, not missing symbols.
4. **`exhausted=K` in the summary** = `countExhausted()` after the batch (all accepted exhausted videos), header
   `exhausted=M` = the same count before. Would change: the plan wanting per-run counts.
5. **Throw in the catch still counts as status `error` in the streak and counts** even when the stored row is
   `blocked` (flag true). Would change: a reviewer wanting the stored status used.
6. **Streak counters reset on an ok/non-failing status**, per-run `blocked=B error=E` over the current streak only.
