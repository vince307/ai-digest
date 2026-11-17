# Handoff — `usage-metering` (slice fix:usage-metering)

The `/10x-tdd usage-metering phase 3` step wrote this. Phase 3 (token pools: gate, settings, CLI, view states and copy) is committed as `eb9d9e2`. The next agent must not get these wrong: the pool readers fail closed (a fault is a `StoreFault`, refused `unavailable`, never an unpooled run), a pool refusal is a `paused` frame and never retried, and the nightly summarise never consults the pool.

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | phase 1 `3004c90`, phase 2 `39cebf4`, phase 3 `eb9d9e2`, plus handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 20 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/settings/pool.ts` | `POOL_DEFAULTS` 200k/1M, `POOL_BOUNDS`, `readPoolSizes` (throws on a newer/unreadable file, defaults when absent, an out-of-bounds stored value falls back per key) |
| `src/core/db/settings.ts` | `readPoolRows`, `setPoolRows` (one transaction, kv keys `pool_thread`, `pool_day`) |
| `src/core/settings/operations.ts` | `setPool` (`invalid_input`, `out_of_range`, thread above day refused; refusals before any write) |
| `src/core/chat/guards.ts` | `Refusal` gains `pool_day|pool_thread`; `restRefusal` checks the day pool after `budget`; `until` = Warsaw midnight of start+36 h; `StoreFault`, `faultWord`, `threadPoolRefusal(env, threadId)`; `warsawMidnight` exported |
| `src/core/chat/turn.ts`, `share.ts`, `settings/preview.ts` | pool words in the `paused` set; catch sites log `faultWord(e, fallback)`; the thread pool is checked in `turn.ts` right after `readThread`, before any row or agent |
| `src/core/run-settings.ts` | `set-pool <thread> <day>`; `show` prints `pool thread= day= source=` (or `pool unreadable`) before `settings=` |
| `src/app/items/[id]/chat/{types,availability-copy,status-copy}.ts`, `share/status-copy.ts`, `chat-props.ts`, `share-props.ts` | view states `pool_thread{size}`, `pool_day{size,until}`; `availabilityView(avail, sizes?)`; `chatProps` folds `pool_thread` for the selected thread only over ok |
| tests | new `chat/pool.test.ts`, `settings/pool.test.ts`, `settings/preview.pool.test.ts`; additions in `run-settings`, `run-summarise`, `chat-props`, `share-props`, `chat/status-copy`, `share/status-copy`, `settings/nav` tests |

## 3. Verification

| Command | Result |
|---|---|
| RED | stubs first (`readPoolSizes` defaults, `setPool` failed, `threadPoolRefusal` ok); 20 of 21 cases red, first `AssertionError: expected { result: 'failed', …(1) } to deeply equal { result: 'ok' }` (setPool); behavioural reds followed once setPool existed |
| GREEN / REFACTOR | all green; `_now` dropped from `threadPoolRefusal` (unused, lint) |
| lint / format:check / typecheck | OK |
| unit (sandbox off) | 143 files / 2801 tests (baseline 140/2753: +3 files, +48 tests) |
| build / smoke 3100 | OK / OK |
| e2e | 60 passed (baseline 60); ports 3100/3102/3103 free afterwards |
| Break 1: pool reader returns 0 on a fault | red: 7 fail-closed cases (turn, share, thread guard, chat-props, share-props). Restored. Meta: the cases use a newer and a non-database file, so they prove the refusal word, not only "no run" |
| Break 2: `pool_*` dropped from the `turn.ts` paused set | red: "a refused turn makes no query call … never error" and the paused-frame case. Restored |
| Break 3: thread pool sums all chat rows | red: "distinct pools" and the chat-props "another thread ok" case. Restored |
| Break 4a: thread check moved after the rows are written | red only on the message-row/frame assertions; the zero-`query`-calls assertion stayed green (the call is still not made). Reported as such |
| Break 4b: thread check disabled | red: `expected { state: 'finished' } to match { state: 'refused' }` with calls counted by the fake agent. Restored. Meta: the case counts fake `query` invocations |
| Break 5: `run-summarise` consults `runAvailability` | red: the nightly-never-pooled case (and four other summarise cases). Restored |
| Edited Phase 2 tests | `usage-capture` and `preview.usage` "recorder fault" cases now inject `recordUsage` that throws: a newer usage.db now refuses before the call by design |
| Hooks | no findings left |

## 4. Next command

`/10x-implement usage-metering phase 4`

## 5. Open

- Row 3.4 `[reviewer]`: `CHAT_DAILY_TURNS` and its order unchanged (budget before pool_day); no retry on any refusal; `run-summarise.ts` imports no guard.
- The live `paused` frame carries no pool size, so `pausedText("pool_*")` omits the „(<n> tokenów)” part; the page state block has it. A frame size would need an SSE field.
- Known-risk F9 guard (`sumThreadTokens` by `created_at`) not taken.
- A newer `settings.db` now makes budget's preview count a `settings_db=error` for chat too (before: `chat_db=error`).
- `DESIGN-GAP 17` comments added for the pool copy (availability-copy, share status-copy). `AGENTS.md` not yet updated for `set-pool` (Phase 6 docs).
- Phase 1 and 2 open items remain; human rows 6.5–6.7, `[visual]` 6.4, `[reviewer]` 5.6, Phase 5 follow-ups.

## 6. Autonomous decisions

1. **Driver stays `tdd`:** no pool code existed. Confirmation prompts decided in place.
2. **`size` in the view state** (null when only the fixed word is known), carrying the pool size for the copy. Would change: a frame field.
3. **`threadPoolRefusal` takes no `now`:** unused. Would change: the F9 guard.
4. **Preview count wrapped as a settings `StoreFault`** so a newer settings.db names `settings_db=error` in every caller (plan test). Would change: keeping chat's old word.
5. **Phase 2 recorder-fault tests re-pointed to an injected throwing recorder** (see §3).
6. **Phase commit `eb9d9e2`;** Progress ticks cite it in the handoff commit.
