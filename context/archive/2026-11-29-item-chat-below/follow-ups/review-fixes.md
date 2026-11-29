# Follow-ups — item-chat-below

## From the implementation review (2026-11-29, `reviews/impl-review.md`)

1. **F2 — an unpinned reader is moved to the top of the page when a turn ends** (`src/app/items/[id]/chat/chat-pane.tsx`
   `onThread` writes `?thread=<id>` with `window.history.replaceState`, then `onEnd` calls `router.refresh()`; in that
   refresh commit Next.js' `InnerScrollHandler` (`node_modules/next/dist/client/components/layout-router.js`) can run a
   carried-forward scroll target and set `document.documentElement.scrollTop = 0`). Observed in the impl-review's
   instrumented ICB-E1 (a synchronous `scrollY` 0 in the refresh commit, then the hook's final follow). For a pinned
   reader the impl-review fix (`src/lib/answer-follow.ts` `reduceFollow`, `scroll` ignored while `ending`) restores the
   end; a reader who scrolled up to read is left at the top. Likely pre-existing since S-04 (`item-chat`), not proven on
   main. Fix shape: let the refresh not scroll (e.g. `router.replace(url, { scroll: false })` at the end instead of
   `replaceState` + `refresh`, after reading the Next 16 docs), or keep the position recorded at `end` and restore it at
   `settled` when unpinned; an E2E case scrolls up, lets the turn end and asserts `scrollY` is unchanged.
   Trigger: S-03 (guest chat) or any slice touching `chat-pane.tsx` `onThread`/`onEnd`, or the owner reporting a jump
   to the top after an answer.
2. **F5 — a scrollbar drag during the short `ending` window no longer unpins** (`src/lib/answer-follow.ts`
   `reduceFollow` `scroll` while `ending`): between the end frame and the refreshed list (usually under a second) only
   an intent (wheel, touch, PageUp/ArrowUp/Home) unpins; a pure scrollbar drag there is followed back to the end once.
   Accepted as the price of F1.
   Trigger: the owner reporting a pull back to the end after dragging the scrollbar right as an answer finished.
