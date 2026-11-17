# Handoff — `usage-metering` (slice fix:usage-metering)

The `/10x-tdd usage-metering phase 2` step wrote this. Phase 2 (capture in all four adapters, callers, summary line,
journal, E2E fake and seed) is committed as `39cebf4`. Nothing refuses on usage yet (that is Phase 3). The next agent must
not get these wrong: a recorder fault never changes an outcome, a frame, a journal status word or an exit code, and a
zeroed SDK error result is `measured: "none"`.

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | phase 1 `3004c90`, phase 2 `39cebf4`, plus handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 23 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/usage/record.ts` | `bindUsage(env, bind, {now, log, record})`: the portal's recorder (binds ids, never throws, one `portal: usage_db=error` line per call), `tokensWord` |
| `src/core/summarise/agent.ts` | `Summariser = (message, opts?: { onUsage })`; one `record` per attempt (1 or 2), try/catch inside; `NO_USAGE` for no result, throw and the API-key abort |
| `src/core/run-summarise.ts` | `RunSummariseDeps.recordUsage?`; `summariseOne` binds source, item, prompt sha; summary line ends ` tokens=<n|-> cost_usd=<x.xxxx|-> usage=<ok|record_failed>` |
| `src/core/chat/agent.ts` | `ChatAgentInput.onUsage`; the adapter body moved to inner `run`; exactly one row per call (result `full`, else stream `partial`, else `none`) |
| `src/core/settings/preview-agent.ts` | same for the preview (`full` or `none`) |
| `src/core/chat/{turn,share}.ts`, `src/core/settings/preview.ts` | `bindUsage` per call; `words.tokens` adds ` tokens=<n>` after `cause=`; `deps.recordUsage` injection |
| `src/core/chat/e2e-query.ts` | every result carries `modelUsage` (1000 in, 200 out, 0.01); chat yields `message_start`/`message_delta`; `[e2e:heavy]` = 300 000 in |
| `tests/e2e/support/engine-seed.ts` | deletes `usage.db`, `-wal`, `-shm` |
| new tests | `summarise/agent.usage`, `chat/agent.usage`, `chat/usage-capture` (turn, share, late result), `chat/e2e-query.usage`, `settings/preview-agent.usage`, `settings/preview.usage`; `run-summarise.test.ts` gained a `usage capture` block |

## 3. Verification

| Command | Result |
|---|---|
| RED | before any code: 11 of 14 adapter and fake cases failed on assertions, first `expected [] to have a length of 1 but got +0` (chat adapter); integration cases failed on a missing `usage.db`. The recorder-fault cases pass vacuously until a recorder exists, so their proof is the breaks below |
| GREEN | all new cases green after the implementation |
| lint / format:check / typecheck | OK |
| unit | 140 files / 2753 tests (baseline 134/2727: +6 files, +26 tests) |
| build / smoke 3100 | OK / OK |
| e2e | OK, 60 passed (baseline 60, unchanged); the preview spec journal shows `tokens=1200`; ports 3102/3103 free afterwards |
| Break 1: chat `record` without try/catch | red: "a throwing recorder changes no outcome" (chat adapter). Restored. Meta-check: compares against the same script run with a harmless recorder |
| Break 2: `run-summarise` record without try/catch | red: "a recorder that throws changes neither the exit code nor any other line" and the too_new case. Restored. Meta-check: the exit code is compared with the clean run of the same batch, not a hard-coded 0 |
| Break 3: no record on the `invalid` branch | red: "records every attempt … two rows with their attempt numbers". Restored. Meta-check: it proves per-attempt recording for the failing first attempt |
| Break 4: finalizer ignores the stream sample | red: the Stop case and the rejected-limit case (both partial). Restored |
| Byte identity (summarise) | the only edits to existing `run-summarise.test.ts` assertions are the planned ` tokens=- cost_usd=- usage=ok` suffix on the batch summary line; the other output lines, exit codes and classification are asserted unchanged (68/68, plus the faulty-recorder batch equals the clean batch line for line after the suffix). `query-source.test.ts` was adjusted: the fake's chat stream gains two usage events, so the "20 chunks" case now counts `content_block_delta` only |
| Hooks | no findings left |

## 4. Next command

`/10x-tdd usage-metering phase 3`

## 5. Open

- Row 2.5 `[reviewer]`: classification and reason text in `summarise/agent.ts` unchanged (diff adds only `record(...)` calls); no text in rows or journal; recorder placement: in the summariser and adapters `usageOfResult(m)` is the first statement of the result branch and `record` runs just before each return (the outcome word needs the classification first).
- `tokens=` is journaled whenever a sample was seen, also when the write failed (the sample counts, the row does not).
- A late result after the deadline is recorded (the agent's own recorder fires), but its tokens are not in that turn's journal line.
- The API-key abort in the summariser records a `none` row with outcome `auth`; the plan listed only no-result and throw.
- Phase 1 open items remain (row 1.4 `[reviewer]`, `usageReport` shape, `sumThreadTokens` without a `created_at` guard).
- Everything else from the plan stays open: `## Known risks`, human rows 6.5–6.7, `[visual]` 6.4, `[reviewer]` 5.6, the DESIGN-GAP copy, the Phase 5 follow-ups.

## 6. Autonomous decisions

1. **Summariser takes `onUsage` as a second argument of the `Summariser` call, not a factory dep.** `defaultRunSummariseDeps` builds summarisers once, so per-call ids need a per-call channel. Would change: a deps-level binder.
2. **`RunSummariseDeps.recordUsage` default writes through `recordCall({ AI_DIGEST_ROOT: root })`.** Rejected: using `deps.env` (empty in tests, and the engine's root is `deps.root`). Would change: the engine moving to `AI_DIGEST_ENGINE_ROOT`.
3. **Portal callers share one `bindUsage` helper** in `src/core/usage/record.ts` instead of three copies; the summarise engine keeps its own recorder (stdout, no `portalLog`).
4. **Outcome mapping at the end of a call without a result** (chat/preview): stopped→`aborted`, limit→`limit`, auth→`auth`, error with cause `no_result`→`no_result`, else `thrown`; preview `invalid_output`→`invalid`.
5. **Commit split:** the phase commit is `39cebf4`; the Progress ticks cite it from the following handoff commit, as in phase 1.
6. **TDD gate:** no implementation existed, so the driver stays `tdd`. Confirmation prompts decided in place.
