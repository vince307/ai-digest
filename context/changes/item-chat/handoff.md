# Handoff — `item-chat` (slice S-04)

Written by the `/10x-implement item-chat phase 5` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 5 is committed (`818ceaa`, rows 5.1-5.3 ticked). The item page has the composer, streaming, Stop and regenerate; the seam sweep is done. Phase 6 adds the E2E specs.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | Phase 1 `102c6e9`, 2 `9215f4a`, 3 `b9158c2`, 4 `431f0d7`, 5 `818ceaa`, plus docs commits and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`); the orchestrator sets `implementing` |
| `## Progress` rows remaining | see `grep -c '^- \[ \]' plan.md` (Phase 6 and the manual rows) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/chat/composer.tsx` | `Composer`: „Twoje pytanie” `Textarea`, starters (verbatim SCREENS.md) as underlined buttons in an empty thread, „Wyślij”/„Zatrzymaj”; mounted with `key=<thread|new>`, draft in state + `sessionStorage` (try/catch), Ctrl/Cmd+Enter sends |
| `.../chat/use-chat-stream.ts` | `useChatStream`: POST to the route, `getReader()` SSE frames (`meta` -> `onThread`, `delta` appends, `done|stopped|paused|error`), a cut stream = `interrupted`; `stop` = `stopTurnAction(turnId)` then fetch abort; no retry anywhere |
| `.../chat/chat-pane.tsx` | live answer block (`data-chat-live=<phase>`), thread id into the URL by `history.replaceState`, `router.refresh()` after every end, live copy cleared when the refreshed `selected` arrives, one status region („Odpowiedź gotowa.” etc.), regenerate on the last answer, composer disabled (draft editable) in any refusal state |
| `.../chat/message-list.tsx`, `thread-picker.tsx` | „Wygeneruj ponownie” (`regenerateOf` = the turn's user message id); picker `busy` prop disables links, „Nowy wątek”, rename, pin while streaming |
| `src/components/ui/textarea.tsx` | port of the kit textarea on `input.tsx`'s focus tokens |
| `src/core/chat/active-turn.ts` | running-turn registry (`beginTurn`, `clearTurn`, `activeTurn`, `endTurn`, `stopTurn`); `turn.ts` re-exports `activeTurn`/`stopTurn`; `stopTurnAction` imports it statically (the lazy import is gone) |
| `AGENTS.md`, `deploy/README.md` | item chat bullet (files, `chat.db` exception, route, token, `chat=`, marker, fake guard), Vitest globs incl. `src/app/**`, runbook sentence for the fake guard |
| `context/changes/item-chat/follow-ups/review-fixes.md` | two rows: Markdown + code copy (`Trigger: S-05`), usage API (`Trigger: SDK upgrade`) |

## 3. Verification

| Command | Result |
|---|---|
| Break: removed the `request.signal` abort wiring in `route.ts` | red: `route.test.ts` "aborts the turn's signal when the request signal aborts" (1 failed / 21 passed); restored by `git checkout`. Meta-check: only that case went red, the other route cases stayed green, so it proves the signal wiring |
| `scripts/ui-literals.test.ts` over the new files; seam greps | green; `rg "512m\|seven names\|siedem"` only the intended runbook "(było 512m)"; no `TODO` in the new paths; one `SNAP_FILE_RE` (in the wrapper) |
| lint, format:check, typegen + tsc | OK (one react-hooks directive needed for the `sessionStorage` draft load; no other suppression) |
| `vitest run` (sandbox disabled) | 89 files / 2000 tests = baseline (delta 0; the actions test mock moved to `active-turn`) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK (static import of `active-turn` builds; no prerender failure) |
| `pnpm exec playwright test` | 26 passed (delta 0); ports 3100-3103 free |
| Hooks | no report left unfixed |

## 4. Next command

`/10x-e2e item-chat phase 6` (Phase 6, `Driver:` per its line in plan.md; confirm there)

## 5. Open

Manual-only rows (human, after merge): 1.8, 3.8, 3.9, 3.10, 5.6, 5.7. Reviewer rows pending: 1.6, 1.7, 2.5, 2.6, 3.6, 3.7, 4.4, 5.4. Visual rows pending: 4.5, 5.5 (needs port 3101 on the E2E-seeded root with the fake query; empty with starters, draft, streaming, complete, stopped, error, paused; light/dark, 1280 and 400 px). The streaming client, Stop and regenerate have no browser test yet (Phase 6): the `meta`-to-URL `replaceState` plus `router.refresh()` path and the live-copy clearing on a new `selected` are proved only by build and types.
Notes for Phase 6:
- Test ids/selectors available: `data-chat-live`, `data-chat-state`, `#chat-question` (label „Twoje pytanie”), buttons „Wyślij”, „Zatrzymaj”, „Wygeneruj ponownie”; the status region is `role=status` in the pane.
- The pane adds a second `<details>` on the item page; scope past the thread disclosure.
- No auto-scroll is implemented at all (satisfies "no auto-scroll once the user scrolled up").
- A turn cut by the connection stays `streaming` in the store until settled to `interrupted` on the next read; regenerate is hidden while the last answer shows `streaming`.

## 6. Autonomous decisions

- Skill gates answered in place: implemented in this context, commit only the planned set by path, message as proposed, stop after Phase 5.
- Lazy-import workaround judged: a clean fix was small, so done. The running-turn registry moved to `src/core/chat/active-turn.ts` (no `import.meta`), re-exported from `turn.ts` so core tests are unchanged; the action imports it statically. Rejected: moving the prompt path out of `turn.ts` (touches more). Would change: another module needing `turn.ts` in the page graph.
- Stop order: `stopTurnAction` first, then the fetch abort, so the server records `stopped` rather than a disconnect; an abort before `meta` is treated locally as stopped.
- Composer disabled in refusal states (server refuses anyway); starters shown only in an empty thread, hidden while streaming.
- Drafts: per thread (`new` for no thread) in `sessionStorage`, loaded in an effect after hydration (an SSR-safe choice; one `set-state-in-effect` disable with a reason).
- No auto-scroll code (see §5). No new DESIGN-GAP beyond 5-8 (composer wording is SCREENS.md's „Twoje pytanie”, „Wyślij”, „Zatrzymaj”, „Wygeneruj ponownie” from the plan; the announcement texts „Odpowiedź gotowa.” and „Generowanie zatrzymane.” are the plan's/this run's proposal).
- Rows 5.4 [reviewer], 5.5 [visual], 5.6, 5.7 [human] left unticked (not mine). `lessons.md` absent.
