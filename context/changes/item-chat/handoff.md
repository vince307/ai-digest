# Handoff — `item-chat` (slice S-04)

Written by the `/10x-tdd item-chat phase 3` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 3 is committed (`b9158c2`, rows 3.1-3.5 ticked). The next agent must know that `POST /api/items/[id]/chat` and the four thread actions exist but nothing in the UI calls them yet, and that the `turnId` for `stopTurnAction` arrives in the stream's `meta` frame.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | Phase 1 `102c6e9`, Phase 2 `9215f4a`, Phase 3 `b9158c2`, plus docs commits and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`); the orchestrator sets `implementing` |
| `## Progress` rows remaining | 26 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/api/items/[id]/chat/route.ts` (+ `route.test.ts`) | `POST`: `connection()`, `readSessionCookie` + `hasSession` (401 JSON), `itemIdFromParam` (404), body check (400: `threadId?` positive int, exactly one of `question` 1-4000 trimmed chars or `regenerateOf` positive int, `regenerateOf` needs `threadId`), SSE `ReadableStream` from `runChatTurn`; frames `meta {threadId,messageId,turnId}`, `delta {text}`, `done {}`, `paused {reason,until?}`, `stopped {reason}`, `error {reason}` built field by field (no message ever); `busy` result -> `error` reason `busy`; a throw -> `error` reason `error`; `request.signal` and the stream's `cancel()` abort the turn's signal |
| `src/app/items/[id]/chat/actions.ts` (+ `actions.test.ts`) | `createThreadAction(itemId)` (title „Nowy wątek”, `not_found` for an unknown item), `renameThreadAction(threadId, title)` (trim, 1-80 else `invalid_title`; unknown -> `not_found`), `setPinnedAction`, `stopTurnAction(turnId)` -> `{ok}`; each calls `requireSession` first and revalidates `/items/<id>` (not stop) |
| `vitest.config.ts` | `include` gains `src/app/**/*.test.ts`; `resolve.alias` `@` -> `src` |
| `src/core/chat/guards.ts` | new `chatMode(env, {claudeExecutable})` -> `enabled\|disabled\|fake` (config part only) |
| `src/core/portal/readiness.ts` (+ test) | last line `chat=<word>` after `runs_db=`; `ReadinessDeps.claudeExecutable`; never in `problems`, never in `ready` |
| `deploy/readiness-fixtures.ts` | two rows carrying `chat=` (parsers unchanged; ad-ops, wrapper and prod-verify tests pass) |
| `deploy/systemd/ai-digest-run.sh` (+ test), `scripts/image-smoke.sh` | `PORTAL_FLAGS` ≡ `portal_flags`: `--tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000`, `-e CLAUDE_CONFIG_DIR=/home/node/.claude`, `-e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`, `--memory 1g`; smoke check `PASS: portal starts the bundled Claude CLI under the server flags` (resolve binary through the portal code, config dir writable, `--version`, one adapter call with no token ending `auth\|error\|limit`); the readiness regex gains ` chat=disabled`; the wrapper test that forbade `CLAUDE` in the portal run now forbids `CLAUDE_CODE_OAUTH_TOKEN` |
| `scripts/portal-local.sh` (+ test) | `serve` no longer `exec`s: it unsets `CLAUDE_CODE_OAUTH_TOKEN` and `ANTHROPIC_API_KEY`, sets `CLAUDE_CONFIG_DIR` to a fresh `mktemp -d` removed on exit (TERM/INT stop the server first); `smoke` does the same |
| `next.config.ts` | `serverExternalPackages: ["@anthropic-ai/claude-agent-sdk"]` |
| `playwright.config.ts`, `tests/e2e/portal-readiness.anon.spec.ts` | `webServer` env `AI_DIGEST_CHAT_FAKE=1`, `AI_DIGEST_E2E_DIR=<run dir>`; the spec expects `chat=fake` |
| `deploy/README.md` § 16 | new „Czat przy pozycji” subsection: optional token in `portal.env`, blast radius, the new flags, memory to be measured |
| `context/changes/item-chat/plan.md` | rows 3.1-3.5 ticked with `b9158c2` |

## 3. Verification

| Command | Result |
|---|---|
| RED, `route.test.ts` + `actions.test.ts` (stub route returns 500, stub actions return `not_found`) | 27 failed; first: `AssertionError: promise resolved "{ ok: false, reason: 'not_found' }" instead of rejecting` (actions), route `expected 500 to be 401` |
| RED, `readiness.test.ts` | 5 failed; first: `expected [ 'ready=yes', 'config=ok', …(4) ] to have a length of 7 but got 6`, then `expected 'runs_db=missing' to be 'chat=fake'` |
| RED, `portal-local.test.ts` | 2 failed: `expected 'tok-not-real' to be undefined`, `expected '/tmp/…/own-claude-…' not to be '/tmp/…/own-claude-…'` |
| RED, `ai-digest-run.test.ts` | 2 failed: `expected 'DOCKER run --name ai-digest-portal --…' to contain '--tmpfs /home/node:rw,nosuid,nodev,si…'`, smoke lacks the check |
| `vitest list` | shows `src/app/api/items/[id]/chat/route.test.ts` and `src/app/items/[id]/chat/actions.test.ts` (collected) |
| Break A: `requireSession` removed from `setPinnedAction` | red: `every action checks the session…` (`promise resolved "{ ok: true, threadId: 1 }" instead of rejecting`). Meta-check: proves the `src/app` tests run under the widened `include` and that the session check is the thing asserted; the other 28 stay green |
| Break B: chat added to `ready` in `checkReadiness` | red: 7 readiness cases incl. `chat=enabled needs the token and the binary… ready and status unchanged`. Meta-check: also proves the line cannot flip `ready`; `problems` is covered by the case with an invalid config |
| Break C: token/API-key unset removed from `portal-local.sh` | red: `never hands the served portal a subscription token or an API key`. Meta-check: the config-dir case stays green (separate line), so it proves the unset only |
| Break D: `/home/node` tmpfs dropped from both flag sets | FIRST attempt stayed GREEN (the CLI tolerates an unwritable home and still reports auth failure), so the check proved nothing; strengthened with a writable-config-dir assertion (`config writable`); second attempt red (`config ENOENT`, exit 1), restored, `ALL PASSED` again. Meta-check: the new assertion is what the tmpfs provides; the `--version`/query part alone does not prove it |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 89 files / 2000 tests (baseline 87 / 1958: +2 files, +42 tests: route 17, actions 7, readiness +7 net, portal-local +2, run +2, fixtures +2 parser rows through existing loops) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK (route `ƒ /api/items/[id]/chat` listed); port free afterwards |
| `pnpm exec playwright test` | 26 passed (baseline 26, no delta; readiness spec expects `chat=fake`); ports 3100-3103 free |
| `docker build --platform linux/amd64 -t ai-digest:local .`; `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED` incl. `PASS: portal starts the bundled Claude CLI under the server flags` and `PASS: portal healthy under the server flags` |
| shellcheck (AGENTS.md command) | exit 0 |
| Hooks | no hook report left unfixed |

## 4. Next command

`/10x-implement item-chat phase 4` (Phase 4, `Driver: impl`)

## 5. Open

Manual-only Progress rows (human checklist after the merge, unchanged): 1.8, 3.8, 3.9, 3.10, 5.6, 5.7. Reviewer rows pending: 1.6, 1.7, 2.5, 2.6, 3.6, 3.7.
Notes for Phase 4 and 5:
- The route answers SSE; the client (Phase 5) must send `{threadId?, question}` or `{threadId, regenerateOf}`, read frames, keep `turnId` from `meta`, and on Stop abort its `fetch` AND call `stopTurnAction(turnId)`.
- Actions return `{ok:true,threadId?}` or `{ok:false,reason:"invalid_title"|"not_found"}`; `stopTurnAction` returns `{ok}`.
- Bundling: the build is green with `turn.ts` imported by the route (the `import.meta` risk named in the previous handoff did not materialise; the traced standalone carries `chat.md`, `chat-migrations/0001_chat.sql` and the SDK JS under `node_modules/.pnpm`; Turbopack hashes the external name `@anthropic-ai/claude-agent-sdk-<hash>` through `.next/node_modules`, as it does for `better-sqlite3`). The standalone has no `node_modules/@anthropic-ai/...` for the CLI binary package: in the image `resolveClaudeExecutable` finds it in `/app/node_modules` (the parent of `/app/portal`), proven by the smoke. A live turn through the route in a built server is first exercised by Phase 6 E2E (the fake `query`); Phase 3 proves the route by unit tests and the CLI start by the image smoke.
- `/tmp` stayed without `exec`: the smoke proved the CLI starts without it (no change to the flag set beyond the plan).
- `lint-edited-file` flagged nothing; `prettier --write` was needed once on the new route (format check is part of the gate).
- Known risk unchanged: chat failures in production are visible only in the pane (ops allowlist).

## 6. Autonomous decisions

- Skill gates answered in place (no `AskUserQuestion`): commit only the planned set by path, stop after Phase 3, commit message as proposed. Mixed phase: the whole phase kept `Driver: tdd`; the inline (non-TDD) parts were `next.config.ts` `serverExternalPackages`, the flag sets in `ai-digest-run.sh`/`image-smoke.sh`, the smoke script itself, the Playwright env and `deploy/README.md` § 16.
- The plan's split point (packaging and smoke as a separate phase) was not needed: everything fit in this session.
- Route validation additions beyond the plan: `regenerateOf` requires `threadId`; `question` and `regenerateOf` are mutually exclusive (400); a malformed item id answers 404 JSON; a busy turn answers one `error` frame with reason `busy` (the core returns `busy` without emitting). Would change: Phase 5 wanting a distinct busy word.
- `createThreadAction` checks the item with `itemExists` (`not_found` otherwise) so an empty thread cannot hang on an unknown id; `renameThreadAction`/`setPinnedAction` read the thread first for `not_found` and for the item path to revalidate.
- `portal-local.sh serve` stopped using `exec` (needed to remove the temporary `CLAUDE_CONFIG_DIR` on exit); a TERM/INT trap kills the server first. Rejected: leaving the config dir behind (a stale directory per run). Would change: Playwright failing to stop the server cleanly (the E2E suite passed and ports were free).
- The old wrapper test assertion `not.toContain("CLAUDE")` for the portal run was narrowed to `CLAUDE_CODE_OAUTH_TOKEN` (the plan adds `CLAUDE_CONFIG_DIR` and the traffic switch on purpose); the new test asserts none of the four secret/fake names is a flag.
- Smoke check uses the real adapter (`createChatAgent`) under `node --import tsx` from `/app/portal`, accepting outcomes `auth|error|limit` and rejecting spawn error words; the first version did not depend on the tmpfs, so a `config writable` assertion was added (Break D). `lessons.md` absent, nothing applied.
- `chat=` is computed by `chatMode` in `guards.ts` (config only, `fake` through the same `fakeAccepted` guard as the turn), with `ANTHROPIC_API_KEY` set -> `disabled` first, mirroring `chatAvailability`.
