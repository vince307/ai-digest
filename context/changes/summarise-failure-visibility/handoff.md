# Handoff — `summarise-failure-visibility` (slice fix:summarise-failure-visibility)

Written by the `/10x-tdd` Phase 3 step: invalid stored summaries are reclaimed, committed as `7bac271`. Phase 4 (digest build and render) is next.

## 1. State

| | |
|---|---|
| Branch | `feat/summarise-failure-visibility`, cut from `main` at `b2d50f7` |
| Commits | docs steps, `f356dd5` Phase 1, `6148e58` Phase 2, `7bac271` Phase 3 (+ this handoff docs commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing`-equivalent (unchanged by this step) |
| Progress rows remaining | 21 (`grep -c '^- \[ \]' plan.md`); 1.5, 2.6, 3.6 are not mine |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/summaries.ts` | `waiting`/`waitingPosts` and the exhausted counters select rows with no summary or an unclaimed one (`UNCLAIMED`, `NOT EXISTS digest_items`) plus `s.json`; code keeps only `needsSummary` rows (no json or `validateSummary` fails); `countExhausted`/`countPostsExhausted` use the same filter; `get` returns `undefined` for an invalid or non-JSON row (imports `validateSummary` from `digests.ts`, no cycle) |
| `src/core/db/digests.ts` | `classifyVideo`/`classifyPost`: invalid JSON with `sAttempts >= ATTEMPT_LIMIT` -> `ready` + `summary_failed` (video section `no_transcript`, post section `post`); `weekEntries` selects `attempts`, `entries` sets `summaryFailed = attempts >= LIMIT && (no json || invalid)` and `summary: null` then |
| Tests | `summaries.test.ts` describe "invalid stored summaries are reclaimed (OB-335)" (6 rows); `digests.test.ts` entries row + classify rows; `run-build-digest.test.ts` (exhausted invalid -> exit 0 and „nie udało się streścić”, under limit -> exit 1); `run-summarise.test.ts` describe "invalid stored summaries are reclaimed (OB-335)" (batch + single id without `--force`); `status/items.test.ts` (invalid + exhausted -> `summary_failed`); `status/dashboard.test.ts` (`counts.invalid` drops, exhausted invalid post -> `withoutVerdict`, no verdict) |
| `plan.md` | Progress 3.1-3.5 ticked with `7bac271` |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run) | 12 new rows red by assertion, e.g. `expected [] to deeply equal [ 'v1', 'v3' ]` (invalid video not waiting), `expected { itemId: 'v1', …(8) } to be undefined` (get on invalid), `expected 1 to be +0` (build exit with exhausted invalid), `expected { kind: 'invalid', …(1) } to deeply equal { kind: 'ready', …(2) }` (classify), `expected [] to have a length of 1 but got +0` (batch did not call the summariser) |
| GREEN | all six touched files pass; `src/core` 127 files / 2137 tests |
| Break (a) `UNCLAIMED` -> `(1 = 1)` (no claim guard) | 1 row red: "a claimed invalid row does not wait"; restored. Meta-check: the row claims through the real `digests.claim`, so it proves the guard |
| Break (b) `classifyVideo` ignores attempts | 4 rows red (video classify row, build exit 0 row, dashboard row, items row); restored. Only the video branch was broken; the post branch is covered by the classify-post row and the dashboard post row, not by this break |
| `git diff` of the `run-summarise.ts` | unchanged: no production edit needed there, `summariseOne`'s `store.get` already goes through the validated `get` |
| lint + format:check, `next typegen` + `tsc --noEmit` | OK |
| Vitest (sandbox disabled) | 206 files / 3912 tests (baseline 3877; Phase 2 gave 3898; +14 this phase) |
| `pnpm build` / `smoke 3100` | OK / `portal-local: ok` |
| E2E | skipped (`Full e2e in phase gate: no`); `grep tests/e2e` finds no invalid-summary dependency (3.6 stays a reviewer row) |

Driver stays `tdd`: no redirect. Hooks reported nothing to fix.

## 4. Next command

`/10x-tdd summarise-failure-visibility phase 4`

## 5. Open

- Human checklist: 2.6 item-hold rule; 5.9 `verdict-skew`; 5.10 `summarise-exhausted`; 5.11 `digest-skipped`; 5.12 three Polish sentences; 5.13 post-deploy nightly run; 5.14 first Friday after the deploy.
- Reviewer rows: 1.5 map in `agent.ts` against research (a); 3.6 no E2E spec or seed depends on an invalid summary.
- Phase 5 must read the new summary-line words in the wrapper (`watch= … recent_*`, `uncounted=`); an old wrapper ignores them.
- Follow-ups to file in Phase 5: `src/core/chat/agent.ts` `AUTH_ERRORS` gap, by-id `weekEntries` suffix (still carried: needs a stored claim cause); single-id save still throws instead of `record=failed`.
- Known risk F4 (accepted): a reclaimed invalid row has an old `waitingSince`, so environment failures while reclaiming it count at once (`counted=age`).

## 6. Autonomous decisions

1. **Mixed question / gates**: none asked; everything TDD'd, no inline scaffolding part.
2. **Exhausted counters use the unclaimed filter too** (same set as the waiting lists), so a claimed invalid row is neither waiting nor exhausted; its week entry shows it through `summaryFailed`. Would change: owner wants claimed invalid rows counted in the header.
3. **`summaries.ts` imports `validateSummary` from `digests.ts`** rather than moving it; `digests.ts` does not import `summaries.ts`, so no cycle. Would change: a later phase needs the reverse import.
4. **Portal readers needed no code edit**: they follow `classifyVideo`/`classifyPost` and the validated `get`; Phase 3 only added the proving tests.
