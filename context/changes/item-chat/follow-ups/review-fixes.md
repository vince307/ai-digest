# Follow-ups — item-chat

## Render chat answers as Markdown with explicit code copy

Answers are plain text in S-04. SCREENS.md asks for safe rendering of incomplete Markdown and keyboard-accessible code-copy buttons, and for sharing completed answers.

Trigger: S-05

## Revisit the usage API for the chat budget

The chat stops at any `rate_limit_event` status other than `allowed` and keeps a fixed daily budget; the SDK's usage API is experimental. Replace the guess when a stable one exists.

Trigger: SDK upgrade

## Impl-review follow-ups (2026-11-16, `reviews/impl-review.md`)

### F5 — chat failures leave no journal line

`src/core/chat/turn.ts` `runChatTurn` and the route's `.catch` in `src/app/api/items/[id]/chat/route.ts` `POST` never log `ChatOutcome.reason`: an `auth` failure, a CLI spawn error or an unexpected throw is visible only in the pane, and `ssh ad-ops runs` cannot tell why a turn failed. Add a bounded `portal: chat_turn=<status> reason=<word>` line (error name only for a throw) and the matching allowlist word in `ad-ops-root`.

Trigger: before row 5.6 (first live turn in production), or the next ops slice

### F6 — a bad `chat.db` takes down the whole item page

`src/app/items/[id]/page.tsx` `chatProps` calls `chatAvailability`, `listThreads` and `readThread` unguarded, and `src/core/db/chat.ts` `readHandle` opens through `openDatabase`: a corrupt, busy or newer-than-code `chat.db` (`DB_TOO_NEW` after a rollback from an image with chat migration 0002) throws and the item page fails, not just the pane. Degrade the pane to an „unavailable” state like the read-only tolerance policy.

Trigger: the first `src/core/db/chat-migrations/0002_*.sql`, or any `chat.db` error seen in production

### F7 — smaller hardening of the chat surface

- `scripts/image-smoke.sh` pins the CLI `version 2.1.322`: an SDK bump turns the smoke red on purpose; update the pin together with `@anthropic-ai/claude-agent-sdk`.
- `src/core/chat/turn.ts`: `TURN_MAX_MS` only aborts; an SDK generator that ignored the abort would keep the process `busy` until a restart (a hard deadline with `Promise.race` would close it).
- `src/app/items/[id]/chat/actions.ts` `renameThreadAction`/`setPinnedAction` do not tie the thread to the page's item (the route does); single owner, low risk.
- `route.ts` `POST` buffers the body before the `QUESTION_MAX` check (after the session check); a `content-length` cap would bound it.
- `tests/e2e/item-page.spec.ts` uses `main.locator("details").first()` since the chat pane added a second `<details>`; scope it to the item-detail section.
- Third Warsaw time helper (`src/core/chat/guards.ts` `warsawClock`/`warsawMidnight` beside `src/core/status/format.ts` and `src/core/digest/week.ts`).

Trigger: SDK upgrade (pin), S-05 (chat surface reused for sharing) for the rest
