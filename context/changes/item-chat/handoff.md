# Handoff — `item-chat` (slice S-04)

Written by the `/10x-tdd item-chat phase 2` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 2 is committed (`9215f4a`, rows 2.1-2.4 ticked). The next agent must know that `runChatTurn(env, req, emit, deps)` is the one operation for the route, that `deps.signal` is the request's abort signal, and that `src/core/chat/context.ts` imports `src/core/summarise/input.ts`, which holds module-level `new URL(..., import.meta.url)` prompt paths (see §5, the bundling risk).

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | Phase 1 `102c6e9`, Phase 2 `9215f4a`, plus docs commits and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`); the orchestrator sets `implementing` |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/chat/agent.ts` (+ test) | `createChatAgent({query, claudeExecutable, env, now})` -> `ChatAgent`; `ChatOutcome`, `childEnv(source)` (exactly five names), `CHAT_MODEL` (= `SUMMARY_MODEL`); one `query` call, no retry; `limit` carries `resetsAt` (s/ms parsed, else now + 5 h) |
| `src/core/chat/context.ts` (+ test) | `buildChatInput`, `historyFromTurns(turns)` (newest `complete`/`stopped` version per user message), `ChatContextError` (`code NO_CONTEXT`), caps 20 messages / 40 000 chars |
| `src/core/chat/guards.ts` (+ test) | `chatAvailability(env, item, now, {claudeExecutable, fake, log})` -> `ok` or `disabled\|no_context\|run_active\|window\|paused\|budget` (+ `until`), `runActiveMarker`, `QUIET_WINDOWS`, `CHAT_DAILY_TURNS = 30`; re-exports `resolveClaudeExecutable`, `TURN_MAX_MS` |
| `src/core/chat/claude-bin.ts` | `resolveClaudeExecutable({cwd, platform, arch})` through the SDK's realpath (tested in `guards.test.ts`) |
| `src/core/chat/turn.ts` (+ test) | `runChatTurn`, `stopTurn(turnId)`, `activeTurn()`, `TurnEvent` (`meta`, `delta`, `done`, `stopped`, `paused`, `error`), `TurnResult` (`busy`, `refused` with `disabled\|no_context\|run_active\|window\|paused\|budget\|unavailable\|invalid`, `finished` with status/reason/ids); `TurnDeps` (`now`, `readItem`, `agent`, `claudeExecutable`, `prompt`, `signal`, `pollMs`, `queryDeps`, `log`) |
| `src/core/chat/query-source.ts`, `e2e-query.ts` (+ `query-source.test.ts`) | `chatQueryFor(env, deps)` (lazy SDK, or the scripted fake only under the three conditions), `fakeAccepted(env)`, `resetQuerySourceLog()`; `createE2eQuery({delayMs, now})` (20 chunks, `[e2e:limit]`, `[e2e:error]`) |
| `src/core/prompts/chat.md` | Polish chat system prompt, item text fenced as data |
| `src/core/summarise/input.ts` | now exports `TRIM_LIMITS`, `neutralise`, `neutralisePost` |
| `src/core/db/chat.ts` (+ test) | `countTurnsSince` now counts **assistant** rows (regenerations count against the budget, as the plan's guard says); its test updated |
| `next.config.ts` | `outputFileTracingIncludes` also names `src/core/prompts/chat.md` |
| `context/changes/item-chat/plan.md` | rows 2.1-2.4 ticked with `9215f4a` |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs returning wrong values), `agent.test.ts` | 30 failed; first assertion: `AssertionError: expected [] to deeply equal [ 'Cz', 'eść' ]` (deltas) |
| RED, `context.test.ts` | 12 failed: `expected '' to be 'SYSTEM CHAT PROMPT'` |
| RED, `guards.test.ts` | 40 failed: `expected { state: 'disabled' } to deeply equal { state: 'ok' }` |
| RED, `query-source.test.ts` | 15 failed: `expected 'sdk' to be 'fake'` |
| RED, `turn.test.ts` | 15 failed: `expected { state: 'busy' } to match object { state: 'finished', status: 'paused' }` |
| Break A: adapter calls `query` a second time on a `rate_limit_event` | red: only `calls query exactly once on a limit (no retry)`. Meta-check: the classification cases stay green, so the break proves the no-retry rule, not the limit classification |
| Break B: token check dropped from `chatAvailability` | red: guards "is disabled without a token…", the order case, and turn "refuses without calling the agent…" |
| Break C: E2E-root check dropped in `fakeAccepted` | red: query-source "root outside", "sibling sharing the prefix", "dot-dot escape", "E2E dir itself", and the turn test that proves the fake is refused outside the E2E dir. Meta-check: this is the production guard of the fake; the relative-root row stays green because the absolute-path check is separate (not part of the break) |
| `pnpm lint && pnpm format:check` | OK (two lint findings in a new test fixed before the commit) |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 87 files / 1958 tests passed (baseline 82 / 1842: +5 files, +116 tests: agent 31, context 12, guards 41, query-source 17, turn 15) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; port 3100 free afterwards |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Hooks | no hook report left unfixed |

## 4. Next command

`/10x-tdd item-chat phase 3` (Phase 3, `Driver: tdd`)

## 5. Open

Manual-only Progress rows (human checklist after the merge, unchanged): 1.8, 3.8, 3.9, 3.10, 5.6, 5.7. Reviewer rows pending: 1.6, 1.7, 2.5, 2.6.
Notes for Phase 3:
- Route: call `runChatTurn(process.env, {itemId, threadId?, question?, regenerateOf?}, emit, {signal: request.signal})`; map `TurnEvent` to the stream; `stopTurnAction` calls `stopTurn(turnId)` (turnId arrives in the `meta` event). A `refused` result already emitted its event (`error` for `disabled|no_context|unavailable|invalid`, `paused` for the rest).
- Bundling risk: `context.ts` imports `src/core/summarise/input.ts`, whose module-level `PROMPT_PATH`/`POST_PROMPT_PATH` use `new URL("../prompts/...", import.meta.url)` (`channel-label.ts` says this cannot be bundled into the portal). If the Next build complains, move `neutralise`, `neutralisePost`, `oneLine`, `trimTranscript`, `TRIM_LIMITS` into a new asset-free module (e.g. `src/core/summarise/trim.ts`) and re-export from `input.ts`. The chat prompt path in `turn.ts` is built from `import.meta.url` with `join`, like `chatMigrationsDir`. The build and smoke are green now only because nothing in `src/app` imports `turn.ts` yet.
- `chatQueryFor` imports `@anthropic-ai/claude-agent-sdk` lazily; the standalone output carries it only when the route imports `turn.ts` (Phase 3 packaging item).
- The `portal: run_active=stale mode=<m>` and `portal: chat_fake=refused` lines are emitted by the core; nothing else logs chat events (Known risks).
- `TurnDeps.queryDeps.delayMs` is the E2E fake's chunk delay (150 ms default).

## 6. Autonomous decisions

- Skill gates answered in place (no `AskUserQuestion`): commit only the planned set by path, stop after Phase 2, commit message as proposed. Mixed phase: the whole phase kept `Driver: tdd`; the inline (non-TDD) parts were the `chat.md` prompt text, the `next.config.ts` tracing entry and the `input.ts` export edits.
- The five suites were written first against stubs that return wrong values (not missing modules), so every RED is an assertion.
- `historyFromTurns` is an addition to the plan's contract: the plan's `buildChatInput(item, history: ChatMessage[], …)` takes the flattened list and the store's `Turn[]` needs a filter (newest complete/stopped version) somewhere; it lives in `context.ts`. Would change: Phase 3 wanting the filter in the store.
- `countTurnsSince` was changed from user to assistant rows (plan: "assistant rows started since Warsaw midnight"); a regenerate adds no user row but spends a turn. Rejected: leaving Phase 1's user count (a regenerate loop would bypass the budget).
- Reasons end as the fixed vocabulary only: a timeout is `error`/`error`, a lost connection `interrupted`/`disconnected`, a stop `stopped`/`stopped`, the marker `paused`/`run_active`, a limit `paused`/`limit`; the adapter's free-text `reason` is never stored or emitted. Rejected: a `timeout` word (the table vocabulary is fixed by migration 0001).
- A request error (`unknown thread`, `empty question`, `unknown regenerate target`) is `refused` with `invalid`; an item the engine DB cannot answer is `unavailable`. Both are additions to the refusal union.
- The marker poll and the turn limit use `setInterval`/`setTimeout` (fake-timer tested); the poll never reads `ANTHROPIC_API_KEY`. `ANTHROPIC_API_KEY` is read only for presence in `chatAvailability` (never returned or logged).
- `resolveClaudeExecutable` tries the glibc and musl packages on linux (likelier first), so the pnpm-layout test passes on any CI platform. `lessons.md` absent, nothing applied.
