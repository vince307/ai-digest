---
date: 2026-11-29T04:09:16+01:00
researcher: Claude (autonomous run 2026-11-28-m3, research step)
git_commit: a9fdec74485808fcae55ad1405fef7b5b36c1bb6
branch: feat/item-chat-below
repository: ai-digest
topic: "S-05 item-chat-below: chat under the material at full width, follow the growing answer, jump „Rozmowa”"
tags: [research, portal, item-page, chat, scroll-follow, a11y, e2e]
status: complete
last_updated: 2026-11-29
last_updated_by: Claude (autonomous run 2026-11-28-m3)
---

# Research: chat under the material, answer following, jump „Rozmowa” (S-05)

**Date**: 2026-11-29T04:09:16+01:00 · **Git Commit**: `a9fdec7` · **Branch**: `feat/item-chat-below` · **Repository**: ai-digest

## Research Question

From `change.md` (claims table, DESIGN-GAPs 1–4, decision 3 `[human-review]`, triggered follow-ups) and PRD v4 FR-019:
how does „strona podąża za rosnącą odpowiedzią, dopóki użytkownik jest przy dole” work when the **window** is the
scroller; how the S-04 toast and focus restore meet the composer; the jump link's target and focus; the guest page;
which E2E specs/selectors read the item page or the pane and which change; how to test following in Playwright; the
bound kit view and copy vs gaps; a coarse phase shape for `/10x-plan`.

## Summary

- **Layout is a one-class change.** `src/app/items/[id]/item-body.tsx` `ItemBody` stacks detail and chat below
  1150 px and goes side by side only through `wide:flex-row wide:items-start` plus the chat wrapper's
  `wide:max-w-chat wide:shrink-0`. Dropping those `wide:` classes gives the one-column order at every width. The
  wrapper's `wide:max-w-chat` is the only user of `--container-chat` in `src/` (grep over `src/` and `scripts/`,
  `.ts/.tsx/.css`, besides its definition in `src/app/globals.css` `@theme`). `item-body.test.ts` "ItemBody without a
  chat (a guest)" asserts `not.toContain("wide:max-w-chat")` and must be rewritten with the layout.
- **No scroll code exists today.** In `src/` there is no `scrollIntoView`, `scrollTo`, scroll listener,
  `IntersectionObserver`, `ResizeObserver` or `matchMedia("(prefers-reduced-motion…")` (sweep by the kit/repo worker; the
  only `matchMedia` is the toast's `(min-width: 50rem)` in `action-message.tsx` `ActionToast`). The S-04 item chat plan
  wrote „No auto-scroll once the user scrolled up” (`context/archive/2026-11-15-item-chat/plan.md`, composer phase) and
  shipped no auto-scroll at all.
- **The window is the scroller** (`src/components/reading-desk/app-shell.tsx` `AppShell`: `<main id="main" … max-w-page
  …>` is not a scroll box; the sidebar is `nav:sticky nav:top-0 nav:h-dvh` from 800 px; below 800 px the top bar is in
  normal flow, neither sticky nor fixed). The pane is the last thing in `main`, and inside the pane the live answer
  (`chat-pane.tsx` `LiveAnswer`) sits **above** `UsageMeter`, `Composer` (with „Zatrzymaj”) and the `role="status"`
  line. So „at the bottom” = the document bottom, and following = keeping the document bottom in view, which also keeps
  „Zatrzymaj” visible.
- **Recommended follow rule** (evidence-based design, for the plan): a client hook in `src/app/items/[id]/chat/` keeps a
  `pinned` ref; a passive `scroll` listener sets `pinned = (scrollHeight − (scrollY + innerHeight)) ≤ threshold`
  (proposal 64 px ≈ one line + padding). Content growth fires no scroll event, so growth never unpins; only a user
  scroll away from the bottom does. On every `live.text` change (deltas arrive through `use-chat-stream.ts`
  `useChatStream` `setLive(liveOf("streaming"))` per `delta` frame from `run-stream.ts` `runStream` `onFrame`) a layout
  effect scrolls to the bottom **instantly** when pinned. Instant, not smooth: a smooth programmatic scroll emits
  intermediate scroll events that would read as „user left the bottom” and unpin falsely, and it jitters at the fake's
  150 ms cadence. `prefers-reduced-motion` then only governs the explicit controls (jump, „↓ do najnowszej”), where a
  JS `scrollTo({behavior})` ignores the CSS rule (`globals.css` reduced-motion block sets `scroll-behavior: auto
  !important` on `*`, and app pages have no `scroll-behavior: smooth` — it exists only on `html:has(.signal-landing)`),
  so the hook must read `matchMedia("(prefers-reduced-motion: reduce)")` itself if it ever scrolls smoothly.
- **Turn start:** the send comes from the composer at the bottom, so the user is normally pinned; the plan should set
  `pinned = true` at `start()` (send and „Wygeneruj ponownie”) and scroll once, because the user's own action is the
  intent. Thread switching (`ThreadPicker`, a navigation to `?thread=`) does not follow. After the end frame,
  `ChatPane` `onEnd` calls `router.refresh()` and the `selected` effect clears the live copy, so the persisted
  `MessageList` replaces it (height changes: „Wygeneruj ponownie”, „Podsumuj i wyślij” appear) — one last follow when
  still pinned keeps the end visible.
- **Jump „Rozmowa”:** a plain `<a href="#chat">` (works before hydration and without JS; PRD word, FR-019) rendered
  only when the chat pane exists. Focus: `Card` `focusableHeading` gives `#chat-heading` `tabIndex={-1}` but takes no
  ref (`primitives.tsx` `Card`), and a fragment navigation is not guaranteed to move focus, so a tiny client leaf (or
  an `onClick`) calls `document.getElementById("chat-heading")?.focus()` after the hash scroll. `focusableHeading`
  switches `Card` to its header-row variant (same border/padding, heading wrapped in a flex row) — check the visual
  gate. No `scroll-margin` is needed: no sticky top bar below 800 px, and from 800 px the sidebar is beside `main`.
- **Toast vs composer:** chat sends never use the toast; only `ThreadPicker` does (`useActionMessage("chat:thread")`,
  `useRestoreFocus`), and its actions are `busy`-disabled while streaming. An `ok` toast expires after `SUCCESS_MS`
  5000 ms (`src/lib/action-message.ts`); error toasts stay (`null` timeout) until the next action. `ActionToast` computes
  `data-top` only when text/anchor change — no scroll or resize listener — so a toast can cover a fixed control that
  appears later. A **sticky composer or a fixed „↓ do najnowszej”** therefore needs its own placement rule; an in-flow
  control does not. Recommendation: no sticky composer in this slice (DESIGN-GAP 3, `[human-review]`), and the
  „↓ do najnowszej” control as a fixed, bottom-centred button shown only while streaming and unpinned (gap 2), with the
  toast's `data-top` rule untouched because no thread toast can be raised while streaming.
- **Guest:** `reader-chat.ts` `chatForRole` returns `null` for a guest, so `ItemBody` gets `chat={null}`; if the jump
  is rendered by `ItemBody` (or under the same `chat !== null` condition) a guest gets neither pane nor jump.
  `guest-access.spec.ts` "GA-E2" asserts `heading "Rozmowa"` count 0 (non-exact) — the jump must not be a heading;
  nothing asserts the absence of a link today (add `getByRole("link", { name: "Rozmowa" })` count 0).
- **E2E:** no existing spec breaks by design (details below). Following needs a **new fake marker** (no long or slow
  answer exists: 20 `WORDS` chunks `delayMs` 150 apart in `src/core/chat/e2e-query.ts` `createE2eQuery`) or a small
  viewport; both together are the reliable path.

## Detailed Findings

### Layout (`ItemBody`, tokens, measure)

- `item-body.tsx` `ItemBody`: `flex flex-col gap-8 wide:flex-row wide:items-start`; detail `min-w-0 flex-1`; chat
  `w-full wide:max-w-chat wide:shrink-0`. Below `wide` (1150 px, `--breakpoint-wide: 71.875rem`) it is already stacked.
- `--container-chat: 26rem` (`globals.css` `@theme`): one user. Remove it with the layout (recommended; the token list
  in `AGENTS.md` § Phase 2 does not name it) or keep it unused — plan decides; `scripts/ui-literals.test.ts` unaffected.
- Measure (decision 3 `[human-review]`): the summary body is `max-w-reading` (`item-detail.tsx` `Body`), the article
  frame is full column width (`ItemDetailView` `<article … p-7>`). Messages in `message-list.tsx` `MessageList`/`Answer`
  and `chat-pane.tsx` `LiveAnswer` have no measure. The kit: `.reading p { max-width: var(--reading-width) }` (68ch),
  `.chat-message` has none (kit was a 1fr side column). Proposal consistent with M3-04: pane frame full column width,
  question bubble and answer paragraphs `max-w-reading`.

### Following the stream

- Data path: `runStream` (`run-stream.ts`) reads frames and calls `onFrame` per frame; `useChatStream` appends
  `delta` text and calls `setLive` each time; `ChatPane` renders `LiveAnswer` from `live`. The hook belongs beside them
  (client, `src/app/items/[id]/chat/`), fed by `live?.text` and `live?.phase`; nothing in `src/core` is involved.
- Pure logic worth unit tests (`src/lib/` is client-safe and in Vitest's include): `atBottom(scrollHeight, scrollY,
  innerHeight, threshold)` and the state transitions (start → pinned; user scroll away → unpinned; „↓ do najnowszej” →
  pinned; end → one final follow then idle). DOM glue stays in the hook.
- `aria-live`: the streamed text is not in a live region; only the pane's `<p role="status" aria-live="polite">`
  announces the end (`endAnnouncement`). Keep (decision 6; kit DESIGN.md motion rule). Following moves scroll only,
  never focus.
- Scroll anchoring: growth happens below the viewport bottom when pinned, so browser `overflow-anchor` does not shift
  the view; when unpinned the user reads above and growth below does not move their text (inference, verify in E2E).

### Jump link and focus

- Placement options (DESIGN-GAP 1): (a) in `page.tsx` `Detail` beside „← Materiały” — but `Detail` must then know the
  chat exists (owner and `result.state === "ok"`); (b) in `ItemBody` above the detail when `chat !== null` — the
  condition is already there (recommended); (c) in `ItemDetailView`'s meta row — needs a new prop and fires follow-up
  `2026-11-13-item-browse-and-page` #7 (`transcriptSentence` default branch; note: the default is reached when
  `transcriptStatus` is `null` or an unlisted word, `readItem` maps it from `row.tStatus`, so „unreachable” should be
  rechecked before dropping it). Copy: the PRD fixes the word „Rozmowa”; an arrow („Rozmowa ↓”) changes the accessible
  name unless `aria-hidden` — keep the accessible name exactly „Rozmowa”.
- Kit link style: `.helper` („Otwórz archiwum →”, overview panel, muted small) — no jump exists in the kit; repo links
  use `inline-flex min-h-11 items-center text-small underline underline-offset-4` („← Materiały”).
- The `#chat` hash stays in the URL; `ChatPane` `onThread` rebuilds the URL from `window.location.href` and keeps the
  hash; a reload then lands on the chat (acceptable).

### Toast, focus restore, composer

- `action-message.tsx` `ActionToast`: fixed wrapper `right-4 bottom-4 left-4 z-50`, `nav:right-6 nav:bottom-6
  nav:left-auto`, `data-top` from `toastCoversAnchor` (`src/lib/action-message.ts`) against the last touched control;
  no scroll/resize recompute. `useRestoreFocus` (thread picker) returns focus to the pressed button after pending —
  unaffected by the move. Composer focus: `Composer` keeps the textarea; nothing focuses it after send; following does
  not change that.
- A fixed „↓ do najnowszej” must not take focus away when it hides: on click, scroll to bottom and move focus to the
  composer's „Zatrzymaj” (it exists while streaming) or keep focus where it was — plan picks; button `min-h-11`,
  `Button` from `src/components/ui/button.tsx`.

### E2E selectors

- Region locator `getByRole("region", { name: "Rozmowa" })`: `item-chat.spec.ts` `pane`, `team-summary-share.spec.ts`
  `pane`, `usage.spec.ts` `pane`, `plan-reading.spec.ts`, `stream-reports.spec.ts`, `action-skew.spec.ts` — a link does
  not match role region; all chat texts are pane-scoped. No page-level `getByText("Rozmowa")` or link by /Rozmowa/.
- `item-page.spec.ts` `DETAIL_DISCLOSURE = "details:not(#chat details)"` `.first()` — needs `id="chat"` kept.
  Links there are by name („Otwórz na YouTube”, „← Materiały”).
- `guest-access.spec.ts` "GA-E2" heading count 0; the nav link count (`toHaveCount(1)`) is scoped to the nav on
  `/items`.
- `signal-portal.spec.ts` "signal-portal-shell-400" opens an item at 400×800 and checks `noHorizontalOverflow` — the
  full-width pane must not overflow.
- No `toHaveScreenshot`; the only `boundingBox` (`signal-portal-settings.spec.ts`) is on `/sources`. All projects use
  `devices["Desktop Chrome"]` (1280×720, above `wide`), so today every spec sees the side column — after the change
  they see the stacked one; locators are layout-free.
- Expected: no existing spec needs an edit; additions: a follow spec, a jump spec, a guest link-count assertion.

### Testing following in Playwright

- Need height: a new marker in `createE2eQuery` (e.g. `[e2e:long]`: many lines, same chunk count or more) — E2E-only,
  guarded by `fakeAccepted` like the others; plus `page.setViewportSize` (e.g. 1280×600) so the pane bottom is below
  the fold. Read positions with `page.evaluate(() => [scrollY, innerHeight, document.documentElement.scrollHeight])`;
  assert with `expect.poll` (pinned: distance ≤ threshold during streaming; after `page.mouse.wheel(0, -400)` the
  `scrollY` stays put while text grows, and the „↓ do najnowszej” button shows; clicking it returns to the bottom).
- Wait for content the Suspense fallback lacks (follow-up `2026-11-29-portal-feedback-overview` #8): the region
  „Rozmowa” or the article, never the h1 alone. Call `clearChatPause()` (`tests/e2e/support/chat-state.ts`) first.
- `page.emulateMedia({ reducedMotion: "reduce" })` covers the reduced-motion branch of the explicit controls.

## Code References

- `src/app/items/[id]/item-body.tsx` `ItemBody` — the layout switch; `item-body.test.ts` — asserts `wide:max-w-chat`.
- `src/app/items/[id]/page.tsx` `Detail` — `chatForRole(role, …)`, „← Materiały”, Suspense fallback with `AppShell role={null}`.
- `src/app/items/[id]/reader-chat.ts` `chatForRole` — owner only.
- `src/app/items/[id]/chat/chat-pane.tsx` `ChatPane`, `LiveAnswer`, `onEnd` (`router.refresh()`), `selected` effect.
- `src/app/items/[id]/chat/use-chat-stream.ts` `useChatStream` `start` (per-delta `setLive`).
- `src/app/items/[id]/chat/run-stream.ts` `runStream` — shared by chat, share, preview (do not change).
- `src/app/items/[id]/chat/composer.tsx` `Composer`; `message-list.tsx` `MessageList`, `Answer`.
- `src/components/reading-desk/primitives.tsx` `Card` (`id`, `${id}-heading`, `focusableHeading` = `tabIndex -1`).
- `src/components/reading-desk/action-message.tsx` `ActionToast`, `useActionMessage`, `useRestoreFocus`; `src/lib/action-message.ts` `SUCCESS_MS`, `toastCoversAnchor`.
- `src/components/reading-desk/app-shell.tsx` `AppShell` — skip link `#main`, `main` classes, sidebar sticky from `nav`.
- `src/app/globals.css` — `--container-chat`, `--container-reading`, reduced-motion block, landing-only smooth scroll.
- `src/core/chat/e2e-query.ts` `createE2eQuery`, `WORDS`, markers; `src/core/chat/query-source.ts` `chatQueryFor`.
- `designs/signal/dist/app/app.js` `detailPage()`, `app.css` `.detail-grid`, `.chat-message`, `.chat-composer` (CSS only, not sticky), `html { scroll-behavior: smooth; scroll-padding-top: 24px }`, reduced-motion `html{scroll-behavior:auto}`; `DESIGN.md` „Szczegół materiału”, „Reduced motion wyłącza przejścia”; `DIRECTION.md` „`prefers-reduced-motion` wyłącza przejścia i płynny scroll”.

## Architecture Insights

- Client logic stays in the chat leaf directory; pure decisions go to `src/lib/` (client-safe, tested), as
  `thumb-report.ts` / `action-message.ts` do. No `src/core` import into the new leaf (`AGENTS.md` Phase 2 rule).
- No store, migration, SSE frame, journal word or `deploy/` change (change.md § Migration confirmed by the paths above);
  the only server-side touch is an E2E-only fake marker in `src/core/chat/e2e-query.ts`.
- Docs consistency: `AGENTS.md` § Project Structure (item chat bullet: the pane location, the new hook, the fake
  marker list) and `context/foundation/test-stack.md` only if a fact there changes (it does not record markers).

## Historical Context (from prior changes)

- `context/archive/2026-11-15-item-chat/plan.md` (composer phase): „No auto-scroll once the user scrolled up” — supported
  as intent, contradicted as shipped (no auto-scroll code exists).
- `context/archive/2026-11-22-signal-portal/research.md`: the reduced-motion block (animation, transition,
  scroll-behavior off) copied into `globals.css` — supported (block present).
- `context/archive/2026-11-29-portal-feedback-overview` follow-up #8 (fallback h1) — applies to new specs.

## Related Research

- `context/archive/2026-11-13-item-browse-and-page/research.md`, `context/archive/2026-11-22-signal-portal/research.md`.

## Open Questions (for `/10x-plan`, all decidable from disk; DESIGN-GAPs need `[human]` acceptance rows)

1. DESIGN-GAP 1 jump form/place — recommend `ItemBody`, small underlined link „Rozmowa” (+`aria-hidden` arrow), focus to `#chat-heading`.
2. DESIGN-GAP 2 „↓ do najnowszej” — recommend: exists, fixed bottom-centre, only while streaming and unpinned.
3. DESIGN-GAP 3 sticky composer — recommend: not in this slice (`[human-review]`; toast placement has no scroll recompute).
4. DESIGN-GAP 4 / decision 3 width — recommend full column frame, messages at `max-w-reading`.
5. Follow-up `item-browse-and-page` #7 — only if `item-detail.tsx` is edited; recheck reachability of the default branch first.

## Proposed phase shape (coarse)

1. **Layout under the material + jump** — `impl`. `ItemBody` one column, `--container-chat` removed, message measure,
   jump link + focus leaf, `item-body.test.ts` rewritten. Touches rendered UI/route `/items/[id]` (Full e2e: yes).
2. **Follow logic** — `tdd`. `src/lib/` pure `atBottom`/state reducer with Vitest, then the client hook wired into
   `ChatPane` (start pins, scroll unpins, per-delta instant follow, final follow after refresh) and the
   „↓ do najnowszej” control; reduced-motion for the explicit controls. Rendered UI (Full e2e: yes).
3. **Fake marker + docs consistency** — `impl`. `[e2e:long]` in `createE2eQuery` with its unit test; `AGENTS.md` item
   chat bullet (layout, hook, marker); change.md DESIGN-GAP rows. Not UI (Full e2e: no).
4. **Browser proof** — `e2e`. New spec(s): follow while pinned, stop after a user scroll, „↓ do najnowszej” returns,
   jump focuses the pane heading, guest has no jump link (extend GA-E2), 400 px no overflow. Routes `/items/[id]` (yes).
