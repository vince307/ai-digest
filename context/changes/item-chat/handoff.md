# Handoff — `item-chat` (slice S-04)

Written by the `/10x-e2e item-chat phase 6` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 6 is committed (`2481299`, rows 6.1-6.3 ticked); it is the last phase, so `change.md` status is `implemented`. Next is the impl-review.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | Phase 1 `102c6e9`, 2 `9215f4a`, 3 `b9158c2`, 4 `431f0d7`, 5 `818ceaa`, 6 `2481299`, plus docs commits and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | only the [reviewer], [visual] and [human] rows (see §5) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/item-chat.spec.ts` | serial, 6 tests `item-chat-turns: …` (stream + reload, Stop + immediate new turn, regenerate, no-context saved thread, run-active marker, limit pause last); assertions inside `region "Rozmowa"` |
| `tests/e2e/item-chat.anon.spec.ts` | anonymous POST to the chat route = 401, item page redirects to `/login` |
| `tests/e2e/support/engine-seed.ts`, `seed-constants.ts` | seed one saved thread (`SEED_CHAT`) on `SEED_ITEMS.noCaptionsOld` through `src/core/db/chat.ts` |
| `src/core/chat/active-turn.ts` (+ `active-turn.test.ts`) | BUG FIX found by the Stop test: the running-turn registry now lives on `globalThis` (`Symbol.for`), because the route handler and the Server Action are separate module graphs in the standalone build; before, `stopTurnAction` never saw the turn and Stop was recorded `interrupted/disconnected` with the partial text lost |

## 3. Verification

| Command | Result |
|---|---|
| Break 1: `stopTurn` made a no-op (`if (turnId !== "break" \|\| !active) return false`) | red: "Stop keeps the partial answer…" expected „Zatrzymano. Zachowano częściową odpowiedź.”, received „Połączenie przerwane…” (1 failed / 3 passed before the serial skip); restored. Meta-check: the red is the server not honouring Stop (status stored `interrupted`), not copy; with the original unfixed code the same test was red too, which is how the bug was found |
| Break 2: marker ignored in `chatAvailability` (removed the `runActiveMarker` line) | red: only the run-active test (expected „Rozmowa wstrzymana: biegnie przebieg z harmonogramu.”); 6 passed; restored |
| Note | `request.signal` alone was not exercised separately: the plan's "drop request.signal wiring too" combo was reduced to the `stopTurn` no-op, which suffices to go red; the abort case stays proved by `route.test.ts` (Phase 5) |
| lint, format:check, typegen + tsc | OK |
| `vitest run` (sandbox disabled) | 90 files / 2001 tests = baseline 89/2000 + 1/+1 (`active-turn.test.ts`) |
| `pnpm exec playwright test` | 33 passed = baseline 26 + 7 (6 serial + 1 anon); ports 3100-3103 free |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK |
| Hooks | no report left unfixed |

## 4. Next command

`/10x-impl-review item-chat`

## 5. Open

Reviewer rows pending: 1.6, 1.7, 2.5, 2.6, 3.6, 3.7, 4.4, 5.4, 6.4. Visual rows pending: 4.5, 5.5 (port 3101 on the E2E-seeded root with the fake query). Manual-only rows (human, after merge): 1.8, 3.8, 3.9, 3.10, 5.6, 5.7. The production-image Stop path is now browser-proved on the standalone build; the human live-token row 5.6 still covers the real CLI.

## 6. Autonomous decisions

- Risk id: no chat id in `test-plan.md`; specs use the slug `item-chat-turns` as the plan says.
- The Stop test failed on the real product (separate module instances for route and action). Chosen: fix it minimally in `active-turn.ts` (globalThis slot) with a Vitest case that loads the module twice, rather than weaken or delete the test. Rejected: moving Stop into the route (bigger change). Would change: Next bundling the action and route into one graph.
- The Stop test waits for the live answer (`data-chat-live="streaming"` plus first words) before clicking, so the turn id from `meta` exists; the one CSS-attribute locator is the plan's documented hook.
- Only the browser-level aspects are in E2E; the abort-signal wiring stays in `route.test.ts`.
- `prettier --write` touched `tests/e2e/support/mailbox.ts` by accident; reverted, not committed.
- Rows 6.4 [reviewer] left unticked (not mine). `lessons.md` absent.
