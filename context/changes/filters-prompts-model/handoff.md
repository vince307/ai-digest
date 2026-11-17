# Handoff — `filters-prompts-model` (slice S-07)

Written by the `/10x-tdd phase 3` step: Phase 3 is committed (`0dd2daa`). The preview operation, its adapter, the guard split and the route exist; no page calls them yet. The next agent must not get wrong: `preview.ts` and `summarise/input.ts` stay route-only (a page or Server Action importing `preview.ts` pulls the `import.meta` prompt readers into a page bundle); Stop reuses `stopTurnAction`.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model` |
| Commits | `51604b8` P1, `e134355` P2, `0dd2daa` P3 (code + tests) on top of the docs commits; this handoff and the Progress ticks follow |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `in_progress` |
| `## Progress` Phase 3 | 3.1-3.4 ticked; 3.5 `[reviewer]`, 3.6 `[human]` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/chat/guards.ts` (+ test) | `runAvailability(env, now, deps)` = disabled, run_active, window, paused, budget; `chatAvailability` = config, `no_context`, same rest; budget sum adds `countPreviewsSince` |
| `src/core/chat/agent.ts` | only `export` added to `toLimitType`, `CHILD_ENV_NAMES`, `API_KEY_SOURCES`, `AUTH_ERRORS`, `assistantCause`, `statusCause`, `oneLine`, `parseResetsAt` (reused by the preview adapter) |
| `src/core/settings/preview-agent.ts` (+ test) | `createPreviewAgent({ query, claudeExecutable, env, now })`: one call, `json_schema` from `cliJsonSchema()`, `summarySchema.safeParse`, limit/auth/API-key words, never retries; input takes `signal` (not `abortController`) |
| `src/core/settings/preview.ts` (+ test) | `runSettingsPreview(env, { kind, itemId, text, model }, emit, deps)`; `readPreviewInput` (read-only engine pass: message, kind, stored summary); events `meta|done{summary,model,stored}|stopped|paused|error`; journal `settings_preview=<done\|failed\|stopped\|paused\|refused\|busy> reason=… [cause=…][ limit_*]` and `settings_db=error` |
| `src/app/api/settings/preview/route.ts` (+ test) | `POST`: session first (401), JSON type (415), 128 KiB cap (413), body 400, SSE frames, fixed words |
| `src/core/chat/e2e-query.ts` (+ `e2e-query.test.ts`) | structured-output branch: `[e2e:limit\|error\|auth]` read from `systemPrompt`, else a fixed valid summary (TL;DR „Testowy podgląd E2E …”) after `20 x delayMs` |
| `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts` | portal journal filter adds `settings_save=`, `settings_preview=`, `settings_db=` |

## 3. Verification

| Command | Result |
|---|---|
| First RED | adapter vs stub: `AssertionError: expected { kind: 'error', reason: 'stub', …(1) } to deeply equal { kind: 'complete', …(2) }`; guards: `AssertionError: expected 'ok' to be 'budget'`; operation vs stub: `AssertionError: expected { state: 'busy' } to match object { state: 'finished', …(2) }`; route vs stub: `AssertionError: expected 500 to be 401`; fake: `AssertionError: expected 'error' to be 'complete'`; ad-ops: filter dropped the three new words (1 failed) |
| GREEN | each unit green after its implementation |
| Deliberate breaks | `beginPreview` before `runAvailability`: 3 red incl. „refuses … without creating settings.db” (disabled leaves a file); `countPreviewsSince` dropped: red budget case and the fail-closed case; retry loop in the adapter: 2 red (`toHaveLength(1)` got 2); `requireSession`-equivalent check removed from the route: 3 red (401 cases). All restored. Meta-check: the route break is proven by the route unit test with mocked session; the proxy gate is a separate layer (S07-E4 in Phase 6) |
| lint / format / typecheck | green (prettier --write on the two new route files) |
| unit (sandbox off) | 127 files / 2674 tests; baseline 123 / 2623: delta +4 files / +51 tests |
| build / smoke 3100 | green / `portal-local: ok` |
| e2e (full) | 55 passed (baseline 55, no new spec); ports 3102/3103 free before and after |
| shellcheck (ops/scripts list) / install-ops container test | clean / `ALL PASSED` |

## 4. Next command

`/10x-implement filters-prompts-model phase 4`

## 5. Open

- Rows left in Phase 3: 3.5 `[reviewer]`, 3.6 `[human]` (owner accepts the shared budget, refusals, model list; one live `claude-opus-5-5` preview after the token).
- Earlier: 2.5 `[reviewer]`, 2.6 `[reviewer] (CI at ship)`, 2.7 `[human]`; `[human]` 6.5, 6.6; `[visual]` 6.4.
- Phase 4 reads the candidate frames from `done` (`summary`, `model`, `stored`) and calls `stopTurnAction` with the `meta` `turnId`; the E2E fake needs the E2E root and `AI_DIGEST_CHAT_FAKE=1` as for chat.
- `README` runbook text for the three new journal words is not written yet (Phase 5 docs).
- `chat/agent.ts` follow-ups of Phase 2 remain deferred to Phase 5 (`follow-ups/review-fixes.md`).

## 6. Autonomous decisions

1. Driver kept `tdd`: no preview adapter, operation, route or fake branch existed. For `preview.ts` I wrote the implementation before the test file, then swapped it for a stub, saw the 12 cases red, and restored it; the other units were red-first. Would change: nothing.
2. The adapter input takes `signal: AbortSignal` (the chat adapter's shape, the operation's `turn.controller.signal`), not `abortController` as the plan wrote; behaviour is identical.
3. Invalid requests (empty/oversize/NUL text, off-list model, kind/item mismatch) are refused `invalid` by the operation before `beginTurn`, so even a busy slot answers `invalid` first; the route only checks shape (400).
4. `no_text` covers an unknown id, a not-accepted item and an item with no ok transcript/post text (the summariser's `findInput` verdict); an item whose kind does not match the chosen prompt is `invalid`.
5. A stored summary that does not parse is shown as `stored: null` (no comparison), never a read failure.
6. E2E fake scripts the structured reply after `delayMs * 20` so Stop can land mid-run, mirroring the chat reply length.
7. Vitest, the container test and E2E ran with the sandbox disabled; no lessons file exists, none applied.
