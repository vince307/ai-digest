# Handoff — `item-chat` (slice S-04)

Written by the `/10x-implement item-chat phase 4` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 4 is committed (`431f0d7`, rows 4.1-4.3 ticked). The item page now renders the chat pane (threads, saved history, refusal-state blocks) with no composer yet; Phase 5 adds it.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | Phase 1 `102c6e9`, Phase 2 `9215f4a`, Phase 3 `b9158c2`, Phase 4 `431f0d7`, plus docs commits and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`); the orchestrator sets `implementing` |
| `## Progress` rows remaining | 23 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/page.tsx` | `Detail` also takes `searchParams`; `chatProps` reads `listThreads`, the selected thread (`?thread=<id>`, default first in store order, other item's/unknown id selects none) and `chatAvailability` (with `fakeAccepted`), maps to serialisable props; layout `flex-col xl:flex-row`, pane column `xl:max-w-chat` |
| `src/app/items/[id]/chat/chat-pane.tsx` (client) | `ChatPane`: `Card` „Rozmowa”, `ThreadPicker`, `MessageList`, state block (`data-chat-state=<state>`), one `role=status aria-live=polite` region (`status` state, fed by the picker's `announce`) |
| `.../chat/thread-picker.tsx` (client) | disclosure „Wątki tego materiału (n)” with links `?thread=<id>`, „Nowy wątek”, inline rename („Zapisz”/„Anuluj”), „Przypnij”/„Odepnij”; calls the Phase 3 actions, then `router.push`/`refresh` |
| `.../chat/message-list.tsx`, `types.ts` | plain-text history („Ty”/„Claude”), status lines for stopped/interrupted/error/paused/streaming, „Poprzednie wersje (n)” disclosure; local view types (no core import in client files) |
| `.../chat/actions.ts` | `stopTurnAction` imports `core/chat/turn` at call time: a static import made `pnpm build` fail prerendering `/items/[id]` (`input.ts` `new URL(…, import.meta.url)` "Received an instance of URL") |
| `src/app/globals.css` | token `--container-chat: 26rem` in `@theme` |
| `src/core/status/format.ts` | `formatWarsawTime` (`HH:MM` Warsaw) for pause ends |
| `tests/e2e/item-page.spec.ts` | `main.locator("details")` -> `.first()` (the pane adds a second `<details>`) |
| `context/changes/item-chat/change.md` | table „DESIGN-GAP rows (Phase 4)”, gaps 5-8 |
| `context/changes/item-chat/plan.md` | rows 4.1-4.3 ticked with `431f0d7` |

## 3. Verification

| Command | Result |
|---|---|
| `scripts/ui-literals.test.ts` over the new files | green, no new exception |
| Break: `text-blue-500` in `message-list.tsx` | red: `message-list.tsx:26: text-blue-500: expected [ Array(1) ] to deeply equal []`; restored by `git checkout`. First attempt (a failed `sed`) changed nothing and stayed green, so it proved nothing and was redone with a real edit. Meta-check: the guard scans the new directory recursively (`src/app` recursive), nothing else went red |
| `pnpm lint && pnpm format:check`; `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 89 files / 2000 tests = baseline from the previous phase (delta 0) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK after the lazy `stopTurn` import (first build red as above) |
| `pnpm exec playwright test` | 26 passed (delta 0); first run 2 failed on the ambiguous `details` locator, fixed in the spec; ports 3100-3103 free |
| Hooks | no report left unfixed |

## 4. Next command

`/10x-implement item-chat phase 5` (Phase 5, `Driver: impl`)

## 5. Open

Manual-only rows (human, after merge): 1.8, 3.8, 3.9, 3.10, 5.6, 5.7. Reviewer rows pending: 1.6, 1.7, 2.5, 2.6, 3.6, 3.7, 4.4. Visual row pending: 4.5 (not done by this step: needs the visual port 3101 on the E2E-seeded root, light/dark, 1280 and 400 px; states list in plan Phase 4).
Notes for Phase 5:
- `ChatPane` is already a client component holding the status region; the composer goes into it, using `setStatus` for announcements; `ThreadPicker` receives `announce`.
- Server-side page has no composer; for `ok` availability the pane shows no block.
- Any static import of `core/chat/turn` (or `summarise/input`) reachable from the page's module graph breaks the build; keep such imports lazy or in the route only.
- Phase 6 E2E specs that use `<details>` on the item page must scope past the thread disclosure.

## 6. Autonomous decisions

- Skill gates answered in place: implemented in this context (no subagent), commit only the planned set by path, message as proposed, stop after Phase 4.
- Pane implemented fully as a client component (state region needs `announce` callback); view types are local in `types.ts` so no `src/core` import enters a client file. Rejected: a server pane with only the picker client (a function prop cannot cross). Would change: a need to server-render the history for size.
- Layout without bracketed values: `flex` with `xl:max-w-chat` and a new token `--container-chat`.
- DESIGN-GAPs 5-8 recorded in `change.md` (copy of states, versions disclosure, thread control wording, pane layout/refusal copy); copy as proposed by the plan.
- `stopTurnAction` lazy-imports the turn module (build fix), kept behaviour; `actions.test.ts` unchanged and green.
- `item-page.spec.ts` adapted with `.first()` rather than a new test id. `lessons.md` absent.
- Visual row 4.5 and reviewer row 4.4 left unticked (not mine).
