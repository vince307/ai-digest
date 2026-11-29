# item-chat-below Implementation Plan

## Overview

Slice S-05 of M-3 (`context/foundation/roadmap.md` `### S-05`, PRD v4 FR-019): on the item page the owner talks
about the material in the chat pane **under** the material at the full content width, at every viewport width; while
an answer streams the page follows it as long as the user stays at the bottom; the transcript stays collapsed by
default (already true); a jump „Rozmowa” at the top of the page leads to the chat and moves focus to it.

Inputs: `context/changes/item-chat-below/research.md` (layout switch, the window as the scroller, the follow rule, jump
focus, toast interplay, E2E selectors), `change.md` (claims, DESIGN-GAPs 1–4, decisions 1–6), the owner's words in
`context/ideas/m3-scope.md` `### M3-04`. No `lessons.md` exists in the foundation folder (nothing to apply). Format
example: `context/archive/2026-11-29-portal-feedback-overview/plan.md`.

## Current State Analysis

- `src/app/items/[id]/item-body.tsx` `ItemBody`: `flex flex-col gap-8 wide:flex-row wide:items-start`; the chat
  wrapper is `w-full wide:max-w-chat wide:shrink-0`. Below 1150 px the pane is already under the material; from
  1150 px it is a 26rem side column (`--container-chat` in `src/app/globals.css` `@theme`, its only user).
- `src/app/items/[id]/page.tsx` `Detail` renders „← Materiały”, then `ItemBody` with `chat={chatForRole(role, …)}`;
  `reader-chat.ts` `chatForRole` returns `null` for a guest, so a guest gets no pane.
- `src/app/items/[id]/chat/chat-pane.tsx` `ChatPane`: `Card title="Rozmowa" id="chat"` (no `focusableHeading`), then
  thread picker, `MessageList`, `LiveAnswer`, „Podsumuj i wyślij”, the availability block, `UsageMeter`, `Composer`
  („Zatrzymaj” while streaming), one `role="status"` line. `useChatStream` sets `live` once per `delta` frame.
- No scroll code anywhere in `src/` (no `scrollTo`, `scrollIntoView`, scroll listener, observers). The **window** is the
  scroller (`AppShell` `main` is not a scroll box; the sidebar is sticky from 800 px; the top bar below 800 px is in
  normal flow). App pages have no CSS smooth scroll; the reduced-motion block in `globals.css` turns it off anyway.
- Messages (`message-list.tsx` `MessageList`/`Answer`, `chat-pane.tsx` `LiveAnswer`) have no measure; the summary
  body and title use `max-w-reading` (68ch, `item-detail.tsx`).
- Vitest runs in `environment: "node"` (`vitest.config.ts`), no DOM: client behaviour is proven by a pure module in
  `src/lib/` plus Playwright (the S-04 pattern, `src/lib/action-message.ts`).
- The E2E fake (`src/core/chat/e2e-query.ts` `createE2eQuery`) answers in 20 word chunks 150 ms apart — too short to
  grow past a viewport; it is handed out only by `src/core/chat/query-source.ts` `chatQueryFor` when `fakeAccepted`
  holds (`AI_DIGEST_CHAT_FAKE=1`, `AI_DIGEST_E2E_DIR` set, engine root inside it).
- E2E: all chat specs locate the pane as `getByRole("region", { name: "Rozmowa" })`; `item-page.spec.ts` scopes the
  transcript disclosure with `details:not(#chat details)`; `guest-access.spec.ts` "GA-E2" asserts
  `heading "Rozmowa"` count 0 for a guest; `signal-portal.spec.ts` "signal-portal-shell-400" checks no horizontal
  overflow on an item page at 400 px. Every project runs at 1280×720, so today every spec sees the side column.
- Baseline (contract): unit 227 files / 4233 tests, e2e 124 (`scripts/ci-local.sh --log 5aff188… e2e` shows
  `124 passed (2.6m)`; the gate log shows `Tests  4229 passed | 4 skipped (4233)`, `Test Files  227 passed`).

## Desired End State

- At every width the item page reads: „← Materiały”, the jump „Rozmowa” (owner only), the article, then the pane
  „Rozmowa” spanning the content column (`max-w-page`). Question bubbles and answer text stay at `max-w-reading`.
  No `wide:` side-column class and no `--container-chat` token remain.
- The jump is a plain `<a href="#chat">` with the accessible name exactly „Rozmowa”: it works before hydration;
  with JS it also moves focus to the pane heading `#chat-heading`. A guest's page has no link and no heading
  named „Rozmowa”.
- While an answer streams: if the user is at the bottom (distance to the document bottom ≤ 64 px) the page jumps
  instantly to the bottom on every delta, keeping the answer end, „Zatrzymaj” and the status line in view; a user
  scroll away from the bottom stops following, the reading position stays put, and a fixed button „↓ do najnowszej”
  appears; pressing it returns to the bottom, resumes following and moves focus to „Zatrzymaj”. Sending a question
  or „Wygeneruj ponownie” pins the follow. After the end the persisted list replaces the live copy and, if still
  pinned, the page follows once more. Switching threads never scrolls. Following never moves focus and adds no
  live region.
- Verify: `src/lib/answer-follow.test.ts` (the rule), `item-body.test.ts` (layout, jump presence), the E2E spec
  `tests/e2e/item-chat-below.spec.ts` (ICB-E1…E5) and the extended GA-E2.

### Key Discoveries:

- `item-body.tsx` `ItemBody` already holds the `chat !== null` condition → the jump lives there, guest-safe for free.
- `primitives.tsx` `Card` `focusableHeading` gives `${id}-heading` `tabIndex={-1}` and switches to the header-row
  variant (same border/padding) — the pane adopts it so the jump can focus `#chat-heading`.
- `composer.tsx` `Composer`: `#chat-question` exists always; „Zatrzymaj” has no id yet.
- `src/components/reading-desk/action-message.tsx` `ActionToast`: fixed `right-4 bottom-4 left-4 z-50`
  (`nav:right-6 nav:bottom-6 nav:left-auto`); chat sends never raise it; the only chat toast is `ThreadPicker`'s, whose
  actions are disabled while streaming.
- `AGENTS.md` § Phase 2 web app says the `wide` breakpoint makes „detail and sources go two-column” — stale after
  this slice (seam sweep).

## What We're NOT Doing

- No sticky composer (DESIGN-GAP 3; M3-04 proposal not taken, `[human-review]`).
- No smooth scrolling anywhere (the follow and both controls scroll instantly; `[human-review]`).
- No following on the share page (`share-composer.tsx`) or the settings preview (`preview-pane.tsx`) (change.md
  decision 4); follow-up `2026-11-29-portal-feedback-overview` #7 (share status line) stays unfired.
- No Markdown rendering of answers (follow-up `2026-11-16-team-summary-share` „Chat answers rendered as Markdown”:
  fired by a chat UI slice, deliberately deferred; new trigger: the owner asks, or S-03 guests reading answers).
- No edit of `item-detail.tsx` (the jump is in `ItemBody`), so follow-up `2026-11-13-item-browse-and-page` #7
  (`transcriptSentence`) does not fire. The transcript is already collapsed by default — kept, not reworked.
- No store, migration, SSE frame, journal word, `deploy/` change or reinstall; no stored follow preference.
- No change to `run-stream.ts`, `use-chat-stream.ts` frame handling, the toast or the Suspense fallback of the page.
- No guest chat (S-03).

## Implementation Approach

Four phases. Phase 1 is the visible layout plus the jump (server markup and one tiny client leaf). Phase 2 is the
follow rule as a pure, client-safe module led by failing tests. Phase 3 wires the rule into a client hook in the chat
leaf directory, adds „↓ do najnowszej”, the E2E-only long-answer marker and the docs, and closes with the seam sweep.
Phase 4 proves the browser-only risks (window scroll, overflow anchoring, focus) in a new spec.

## Critical Implementation Details

- **Instant, never smooth, follow.** A smooth programmatic scroll emits intermediate `scroll` events whose position is
  not at the bottom; the rule would read them as „the user left” and unpin. Every programmatic scroll is
  `window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })`. Growth fires no `scroll`
  event, so only a real scroll can unpin.
- **The user's own scroll must win over the next delta** (plan-review F1). A wheel notch or a touch fling in Chromium
  is animated: its first `scroll` frames can still lie within 64 px of the bottom, so a pure „pinned = atBottom” rule
  keeps the follow pinned and the next delta's instant `scrollTo` (about every 150 ms) cancels the user's scroll. Two
  guards: (a) an **intent** event — `wheel` with `deltaY < 0`, `touchmove`, `keydown` of `PageUp`/`ArrowUp`/`Home`
  whose target is not a text field — unpins at once, before any scroll frame; (b) a `scroll` event sets
  `pinned = atBottom && scrollY >= lastY` (`lastY` the previous scroll event's `scrollY`): any upward movement unpins,
  even within 64 px (a scrollbar drag, an animated fling), and only a downward or still position at the bottom
  re-pins. The hook's own `scrollTo` moves down or stays, so it re-pins (never unpins). Content never shrinks while
  streaming; the one shrink (live copy → persisted list) happens in the commit whose layout effect does the final
  follow and goes idle, so the clamp's `scroll` event arrives while idle and is ignored.
- **Timing.** The per-delta follow runs in a layout effect keyed on `live.text` (after the DOM grew, before paint).
  The final follow runs when the live copy is **cleared** (`live` becomes `null` after an `end`: `ChatPane`'s
  `[selected]` effect calls `clearLive` once `router.refresh()` delivered the persisted list, so it is in the DOM),
  then the rule goes idle. Key it on the live copy disappearing, never on the selected thread **id**: a turn in an
  existing thread refreshes to the same id, so an id-keyed `settled` would never fire there (plan-review F2). A
  thread switch without an `end` (no live copy) must not scroll.
- **Focus.** The jump „Rozmowa” never calls `preventDefault` (the hash navigation scrolls, also without JS); its
  `onClick` focuses `#chat-heading` with `preventScroll: true` after the navigation. „↓ do najnowszej” disappears
  when pressed, so it must move focus to „Zatrzymaj” (`#chat-stop`), falling back to `#chat-question`, or focus would
  drop to `<body>`.

## Phase 1: Chat under the material and the jump „Rozmowa”

Driver: impl
Driver why: a server-markup layout change plus a tiny link leaf over the existing pane, not test-led logic.
Full e2e in phase gate: yes

### Overview

One column at every width, the pane at full column width with messages at the reading measure, and the owner-only
jump that focuses the pane heading.

### Changes Required:

#### 1. Layout

**File**: `src/app/items/[id]/item-body.tsx`, `src/app/items/[id]/item-body.test.ts`, `src/app/globals.css`

**Intent**: drop the side column so the pane always follows the article at the column width; remove the token that
loses its only user.

**Contract**: `ItemBody` keeps its props; the ok branch is a single `flex flex-col gap-8` stack — jump (when
`chat !== null`), detail, chat wrapper `w-full` — with no `wide:` class. `--container-chat` deleted from `@theme`.
`item-body.test.ts`: ok renders detail before chat in document order and no `wide:` class; with a chat it renders
one `href="#chat"` link named „Rozmowa”; without a chat (guest) no `#chat` link and no „Rozmowa” text.

#### 2. Jump leaf

**File**: `src/app/items/[id]/chat-jump.tsx` (new, `"use client"`)

**Intent**: the PRD's „skok „Rozmowa”” at the top of the page (DESIGN-GAP 1).

**Contract**: `ChatJump()` renders `<a href="#chat">` with the repo link style of „← Materiały”
(`inline-flex min-h-11 items-center text-small underline underline-offset-4`), visible text „Rozmowa” plus an
`aria-hidden` „↓”, accessible name exactly „Rozmowa”; `onClick` keeps the default and then focuses `#chat-heading`
(`preventScroll: true`). A `DESIGN-GAP 1` comment names the kit's absence of a jump. Imports nothing from `src/core`.

#### 3. Pane heading and measure

**File**: `src/app/items/[id]/chat/chat-pane.tsx`, `src/app/items/[id]/chat/message-list.tsx`

**Intent**: let the jump focus the heading; keep long lines readable at full column width (DESIGN-GAP 4).

**Contract**: the pane `Card` gains `focusableHeading` (`#chat-heading` gets `tabIndex={-1}`; region name stays
„Rozmowa”). The question bubble and the answer text in `MessageList`/`Answer` and `LiveAnswer` get `max-w-reading`;
the pane frame, the composer and the controls keep the full width. A `DESIGN-GAP 4` comment at the measure.

### Success Criteria:

#### Automated Verification:

- `item-body.test.ts`: detail before chat, no `wide:` class, one `#chat` link „Rozmowa” with a chat, none and no „Rozmowa” for a guest
- `grep -rn "max-w-chat\|container-chat" src scripts` empty; `scripts/ui-literals.test.ts` green
- Existing item-page, item-chat, guest-access and signal-portal specs green unchanged (`pnpm exec playwright test tests/e2e/item-page.spec.ts tests/e2e/item-chat.spec.ts tests/e2e/guest-access.spec.ts tests/e2e/signal-portal.spec.ts`)
- Deliberate break (render `ChatJump` also when `chat === null`) turns the guest row of `item-body.test.ts` red, restored; meta-check recorded (the row proves the `ItemBody` condition, not the page's role gate)
- Gate: lint, typecheck, Vitest baseline 227/4233 + delta, build, smoke 3100, full E2E 124 + 0

#### Manual Verification:

- [human] Owner accepts DESIGN-GAP 1 and 4: the jump „Rozmowa ↓” under „← Materiały” in the link style, and the pane at the full column width with question and answer text at 68ch — blocks: S-03
- [visual] Item page, owner with chat (a thread with answers), guest without chat, owner on an empty thread; 1280, 1000 and 400 px; both themes: pane under the article at every width, no horizontal overflow at 400 px, the header-row variant of the pane heading reads like the other cards

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Follow rule

Driver: tdd
Driver why: the rule is absent and its transitions (start pins, user scroll unpins, growth never unpins, final follow) can fail first as pure rows.
Full e2e in phase gate: no

### Overview

The one definition of „at the bottom” and of when to follow, client-safe, no React, no DOM, no `src/core`.

### Changes Required:

#### 1. Pure module

**File**: `src/lib/answer-follow.ts` (new), `src/lib/answer-follow.test.ts` (new)

**Intent**: decide follow/unfollow from scroll metrics and stream events, so the hook is only DOM glue.

**Contract**:

```ts
export const FOLLOW_THRESHOLD_PX = 64;
export type ScrollMetrics = { scrollHeight: number; scrollY: number; innerHeight: number };
export type FollowPhase = "idle" | "streaming" | "ending";
export type FollowState = { phase: FollowPhase; pinned: boolean; lastY: number };
export type FollowEvent =
  | { type: "start"; scrollY: number }         // send or regenerate: phase streaming, pinned true, lastY = scrollY
  | { type: "scroll"; metrics: ScrollMetrics } // while phase !== "idle": pinned = atBottom(metrics) && scrollY >= lastY; always records lastY; ignored when idle
  | { type: "intent" }                         // wheel up / touchmove / PageUp|ArrowUp|Home outside a text field: unpins while phase !== "idle"
  | { type: "jump" }                           // „↓ do najnowszej”: pinned true
  | { type: "end" }                            // end frame: phase ending, pinned kept
  | { type: "settled" };                       // persisted list rendered: phase idle
export const initialFollowState: FollowState;  // { phase: "idle", pinned: true, lastY: 0 }
export function atBottom(m: ScrollMetrics, threshold?: number): boolean; // scrollHeight - (scrollY + innerHeight) <= threshold
export function reduceFollow(state: FollowState, event: FollowEvent): FollowState;
export function shouldFollow(state: FollowState): boolean; // phase !== "idle" && pinned
export function showJumpToLatest(state: FollowState): boolean; // phase === "streaming" && !pinned
```

### Success Criteria:

#### Automated Verification:

- `answer-follow.test.ts`: `atBottom` at 0, at exactly 64, at 65 px, and a page shorter than the viewport; start pins from unpinned; scroll away unpins, scroll back down to the bottom re-pins; a scroll moving up within 64 px of the bottom unpins (and does not re-pin after an intent); intent unpins while streaming and is ignored when idle; scroll while idle changes nothing; jump pins; end keeps pinned and phase ending, settled goes idle; `shouldFollow` only while streaming/ending and pinned; `showJumpToLatest` only while streaming and unpinned (not while ending)
- The module imports nothing from `src/core` and nothing from React (a grep row in `answer-follow.test.ts`, the `action-message.test.ts` pattern)
- Deliberate break (`scroll` ignored while streaming; `atBottom` with `<` instead of `<=`) turns the matching rows red, restored; meta-check recorded
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: Following in the pane, „↓ do najnowszej”, the long fake answer and the seam sweep

Driver: impl
Driver why: DOM glue and a control over the finished rule, plus an E2E fake marker and docs; nothing a unit test can lead without a DOM.
Full e2e in phase gate: yes

### Overview

Wire the rule to the window, add the return control, give E2E an answer long enough to outgrow the viewport, and
leave the docs and code consistent.

### Changes Required:

#### 1. Follow hook

**File**: `src/app/items/[id]/chat/use-answer-follow.ts` (new, client)

**Intent**: keep the document bottom in view while pinned; read the user's scroll.

**Contract**: `useAnswerFollow({ text, phase }): { showJump: boolean; jumpToLatest(): void; pin(): void }`
(`text`/`phase` are `live?.text`/`live?.phase`, `undefined` when there is no live copy) over `reduceFollow` (a
reducer or ref + state). A passive `window` `scroll` listener dispatches `scroll` with
`document.documentElement.scrollHeight`, `window.scrollY`, `window.innerHeight`; passive `wheel` (`deltaY < 0`),
`touchmove` and `keydown` (`PageUp`/`ArrowUp`/`Home`, target not `input`/`textarea`/contenteditable) listeners
dispatch `intent`. A layout effect on `text` scrolls instantly to the bottom when `shouldFollow`. `phase` leaving
`streaming` dispatches `end`; `phase` becoming `undefined` (the live copy cleared) after an `end` follows once (when
pinned) and dispatches `settled`; without a live copy nothing scrolls. `pin()` dispatches `start` and scrolls once (called by `ChatPane` before `start(...)` of a send or a
regenerate). `jumpToLatest()` dispatches `jump`, scrolls instantly, focuses `#chat-stop` or else `#chat-question`.
Listeners removed on unmount. Imports nothing from `src/core`.

#### 2. Pane wiring and the control

**File**: `src/app/items/[id]/chat/chat-pane.tsx`, `src/app/items/[id]/chat/composer.tsx`

**Intent**: follow the live answer; offer the way back (DESIGN-GAP 2).

**Contract**: `ChatPane` calls the hook with `live?.text`, `live?.phase`; `onSend` and
`onRegenerate` call `pin()` before `start`. While `showJump`, a fixed bottom-centred `Button` „↓ do najnowszej”
(`min-h-11`, `z-40` so the S-04 toast at `z-50` stays on top; tokens only) calls `jumpToLatest`; a `DESIGN-GAP 2`
comment. The „Zatrzymaj” button gets `id="chat-stop"`. No new live region; the end announcement stays in the pane's
`role="status"`.

#### 3. Long fake answer

**File**: `src/core/chat/e2e-query.ts`, `src/core/chat/e2e-query.test.ts`

**Intent**: E2E needs an answer that grows past a 1280×600 viewport while streaming.

**Contract**: a question containing `[e2e:long]` gets 40 chunks of one short Polish line each ending in `\n`
(`delayMs` apart, ~6 s at 150 ms), then the normal result and usage; every other path unchanged. The marker exists
only inside `createE2eQuery`, which `chatQueryFor` hands out solely when `fakeAccepted` holds
(`AI_DIGEST_CHAT_FAKE=1` and the engine root inside `AI_DIGEST_E2E_DIR`) — no new switch; the doc comment of
`createE2eQuery` lists it. Unit rows: 40 deltas, text ends with the last line, result text equals the joined deltas;
the existing `query-source.test.ts` guard rows stay green.

#### 4. Docs and seam sweep

**File**: `AGENTS.md`, `context/changes/item-chat-below/change.md`, `context/changes/item-chat-below/follow-ups/review-fixes.md` (only if a follow-up arises)

**Intent**: rule files match the code.

**Contract**: `AGENTS.md` item chat bullet names `use-answer-follow.ts`, `src/lib/answer-follow.ts`, `chat-jump.tsx`
and the marker `[e2e:long]` beside `[e2e:warning]`/`[e2e:auth]`; § Phase 2 breakpoints sentence says only sources go
two-column at `wide`. `change.md` records the DESIGN-GAP outcomes. Sweep: no duplicated bottom-distance helper
outside `answer-follow.ts`, no stale side-column comment, no `--container-chat`/`max-w-chat`, no `scroll-behavior`
or `behavior: "smooth"` in the chat leaf.

### Success Criteria:

#### Automated Verification:

- `e2e-query.test.ts`: `[e2e:long]` gives 40 line deltas and a matching result; other markers unchanged; `query-source.test.ts` guard rows green
- `chat-imports`-style scan green: `use-answer-follow.ts`, `chat-jump.tsx` and `src/lib/answer-follow.ts` import nothing from `src/core` (existing client import tests, or a row added to `answer-follow.test.ts`)
- Existing chat specs green unchanged (`pnpm exec playwright test tests/e2e/item-chat.spec.ts tests/e2e/usage.spec.ts tests/e2e/team-summary-share.spec.ts tests/e2e/stream-reports.spec.ts tests/e2e/action-skew.spec.ts tests/e2e/plan-reading.spec.ts`)
- Seam sweep greps: `grep -rn "container-chat\|max-w-chat" src scripts AGENTS.md` empty; `grep -rn "smooth" "src/app/items/[id]"` empty; one `FOLLOW_THRESHOLD_PX` definition
- Deliberate break (`[e2e:long]` yields 39 chunks instead of 40) turns the `e2e-query.test.ts` row red, restored; meta-check recorded (it proves the marker's shape, not the follow — the follow's browser proof is Phase 4, since no existing spec reads the scroll position)
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 124 + 0

#### Manual Verification:

- [reviewer] Seam sweep: duplicated helpers, stale comments, unused `--container-chat` token gone, AGENTS.md item chat bullet and breakpoint sentence match the code; follow-ups file written if any
- [visual] Owner streaming a `[e2e:long]` answer scrolled up with „↓ do najnowszej” shown, and pinned while streaming (no button, „Zatrzymaj” in view); 1280, 1000 and 400 px; both themes: the button never covers „Zatrzymaj” or the toast, never overflows at 400 px
- [human] Owner accepts DESIGN-GAP 2 and 3 and the instant scroll: „↓ do najnowszej” fixed bottom-centre only while streaming and scrolled up, no sticky composer, no smooth scrolling — blocks: S-03

**Implementation Note**: phase commit only on the local gate. The visual gate reaches the streaming state through
the product on the visual port served with the E2E seed root and the fake guard env set for that server only
(`AI_DIGEST_CHAT_FAKE=1`, `AI_DIGEST_E2E_DIR`; never `portal.env`), or from a Playwright capture inside the E2E run.

---

## Phase 4: Browser proof of following, the jump and the layout

Driver: e2e
Driver why: the risks (window scroll position, overflow anchoring, focus after a hash jump) exist only in a rendered page and Phases 1–3 build the feature.
Full e2e in phase gate: yes

### Overview

No test-plan risk id covers it (`context/foundation/test-plan.md` § 2 lists engine risks); cases carry the slice ids
`item-chat-below ICB-E1…ICB-E5`. Modelled on `tests/e2e/item-chat.spec.ts`; every case calls `clearChatPause()`
(`tests/e2e/support/chat-state.ts`) first and waits for the region „Rozmowa” (never the fallback h1, follow-up
`2026-11-29-portal-feedback-overview` #8).

### Changes Required:

#### 1. Spec

**File**: `tests/e2e/item-chat-below.spec.ts` (new; its own project `chat-below`, `dependencies: ["chromium"]`,
listed in `chromium`'s `testIgnore`, and `share` then depends on `chat-below`), `playwright.config.ts` (that project
only), `tests/e2e/guest-access.spec.ts`

The chat slot is process-wide (`src/core/chat/active-turn.ts`) and the local gate runs Playwright with several
workers (`fullyParallel`, `workers: undefined` without `CI`): a 6 s `[e2e:long]` stream in `chromium` beside
`item-chat`/`stream-reports`/`action-skew` would meet `busy` (plan-review F3). The spec is
`test.describe.configure({ mode: "serial" })` and spends at most three turns of the suite-wide `CHAT_DAILY_TURNS` 30
(ICB-E1 one; ICB-E2 and ICB-E3 one turn together, ICB-E3 continuing the ICB-E2 stream; Known risks).

**Contract**: positions read by `page.evaluate(() => [scrollY, innerHeight, document.documentElement.scrollHeight])`
and asserted with `expect.poll`; viewport `1280×600` unless stated. ICB-E1 pinned follow: send `[e2e:long]`, while
`data-chat-live="streaming"` the bottom distance stays ≤ 64 px and „Zatrzymaj” is in the viewport; after the end the
persisted answer is in view. ICB-E2 user scroll stops follow: during the stream `page.mouse.move` over the article (never over the sidebar, which is
its own `nav:overflow-y-auto` scroller at 1280 px), `page.mouse.wheel(0, -600)`, then
`scrollY` stays equal while the text grows, „↓ do najnowszej” is visible. ICB-E3 return: clicking it brings the bottom
distance ≤ 64 px, the button hides and focus is on „Zatrzymaj” (`#chat-stop`); then press „Zatrzymaj” to end the turn.
ICB-E4 jump: from the top, the link „Rozmowa” (exact name) navigates to `#chat`, the heading „Rozmowa” is focused and
its top is in the viewport. ICB-E5 layout: at 1280×720 the pane's box top is below the article's box bottom and its
width equals the article's (±1 px); at 400×800 no horizontal overflow. GA-E2 gains
`getByRole("link", { name: "Rozmowa" })` count 0 for the guest.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/item-chat-below.spec.ts tests/e2e/guest-access.spec.ts` green (5 ICB cases in project `chat-below`, at most 3 chat turns, GA-E2 with the link assertion)
- Deliberate break (the hook's `scroll` listener removed, so a user scroll never unpins; then `ChatJump` `onClick` not focusing) turns ICB-E2 and ICB-E4 red, restored; quoted in handoff §3 before the spec is committed
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 124 + 5

#### Manual Verification:

- [human] With VoiceOver: the jump „Rozmowa” lands on the pane heading and announces „Rozmowa”; following never moves the reading cursor; the end of a turn is announced once by the pane's status line
- [reviewer] (CI at ship) ci-local e2e: whole suite green — line `124 passed (2.6m)` seen in `scripts/ci-local.sh --log 5aff188a4bfc7169b6653cd03f09e27bd8adafab e2e` (regex `^\s+[0-9]+ passed`), expected 128 (4 new cases, ICB-E2 and E3 are one test)
- [reviewer] (CI at ship) ci-local gate: Vitest green — line `Tests  4229 passed | 4 skipped (4233)` seen in `scripts/ci-local.sh --log 5aff188a4bfc7169b6653cd03f09e27bd8adafab gate` (regex `Tests .*[0-9]+ passed`), expected 4233 + this slice's unit delta

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Phase 1: `src/app/items/[id]/item-body.test.ts` (order, no side-column class, jump presence by chat).
- Phase 2: `src/lib/answer-follow.test.ts` (the whole rule, boundaries 64/65 px, client-safe imports).
- Phase 3: `src/core/chat/e2e-query.test.ts` (`[e2e:long]`).

### Integration Tests:

- E2E: existing specs unchanged in Phases 1 and 3; `tests/e2e/item-chat-below.spec.ts` and GA-E2 in Phase 4.

### Manual Testing Steps:

1. Ask a long question at 1280 px with the window short: the page keeps the end of the answer and „Zatrzymaj” in view.
2. Scroll up during the answer: the text you read stays put; „↓ do najnowszej” appears; press it: back at the end, focus on „Zatrzymaj”.
3. From the top of the page press „Rozmowa”: the pane heading is focused.
4. As a guest: no „Rozmowa” link, no pane.

## Performance Considerations

One passive scroll listener per item page and one instant `scrollTo` per delta (about 7 per second with the real
stream); no observer, no timer.

## Migration Notes

None: markup, client state and an E2E-only fake path; rollback is a plain image swap.

## Autonomous decisions

- **One column at every width** (change.md decision 2; owner's words M3-04, FR-019). Rejected: the kit's two columns.
  Would change it: a new Signal detail screen from the owner.
- **Pane frame at the column width, question and answer text at `max-w-reading`** `[human-review]` (change.md
  decision 3, DESIGN-GAP 4; a reading of „na całą szerokość” that bounds the text lines; `[human]` row 1.6). Rejected:
  unbounded lines; the whole pane at 68ch. Would change it: the owner wanting full-width text lines.
- **Jump in `ItemBody`, under „← Materiały”, text „Rozmowa” + `aria-hidden` „↓”, focus to `#chat-heading`**
  (research recommendation, DESIGN-GAP 1, `[human]` row 1.6). Rejected: `page.tsx` (would need the chat condition
  twice), `ItemDetailView` meta row (new prop, fires follow-up #7). Would change it: the visual gate showing it reads
  poorly above the article.
- **Follow threshold 64 px, measured against the document bottom (the window scroller)** (research). Rejected: an
  `IntersectionObserver` sentinel (two sources of truth with the scroll listener). Would change it: an E2E flake
  showing 64 px too tight on a real device's fractional scroll.
- **Instant scroll for the follow and for both controls; no smooth scrolling** `[human-review]` (the M3-04 note
  proposed `prefers-reduced-motion` for smooth scrolling; instant needs no reduced-motion branch and cannot unpin
  itself; `[human]` row 3.9). Rejected: smooth for the explicit controls (needs a „returning” state ignoring scroll
  until `scrollend`). Would change it: the owner asking for smooth — add that state to `reduceFollow`.
- **Send and „Wygeneruj ponownie” pin; a thread switch does not scroll** (research). Would change it: the owner wanting
  a switched thread to open at its end.
- **„↓ do najnowszej” exists, fixed bottom-centre, only while streaming and scrolled up, `z-40` under the toast,
  focus to „Zatrzymaj” on press** (DESIGN-GAP 2, M3-04 proposal; `[human]` row 3.9). Rejected: in-flow in the pane
  (invisible when the user is above it). Would change it: the visual gate showing it collides with the toast at 400 px
  (then lift it above the toast lane below `nav`).
- **No sticky composer** `[human-review]` (DESIGN-GAP 3; M3-04 proposal the owner was open to, not required by
  FR-019; `ActionToast` computes `data-top` without a scroll recompute; `[human]` row 3.9). Would change it: the owner
  asking for it — then the toast placement rule must learn about it.
- **`--container-chat` removed, not kept** (one user, none after the change). Would change it: a later side panel.
- **E2E marker `[e2e:long]` inside the existing fake, under `fakeAccepted` only** (no new switch). Would change it:
  the follow provable with the 20-word answer at a tiny viewport (it is not reliably: ~3 s, one line).
- **Markdown answers deferred, share/preview following out of scope** (change.md decision 4 and table). Would change it:
  the owner asking.

## Known risks

- `overflow-anchor` behaviour while unpinned is an inference (growth is below the viewport); ICB-E2 asserts `scrollY`
  stays put — if Chromium shifts it, the hook must compensate and the plan records `ADAPT:`.
- The S-04 toast (an `ok` thread toast can live 5 s) and the fixed button share the bottom of a 400 px screen; `z-40`
  keeps the toast readable; the visual row 3.8 checks the overlap.
- Suite-wide chat budget: `CHAT_DAILY_TURNS` 30 counts turns, share generations and previews of the whole E2E run in
  one root; the 5aff188 e2e log shows 15 `chat_turn=` lines, 2 `share_generate=draft`, 1 `settings_preview=done`
  (about 18). The new spec adds at most 3 and runs before `share`/`settings`/`usage`; a `budget` refusal there means
  ICB-E1 must reuse the ICB-E2 turn (plan-review F4).
- Real-device wheel and touch: the intent guard covers wheel, touch and keys; a scrollbar drag fires no intent event
  and relies on the direction rule (its first upward frame unpins); a delta landing between the drag start and that
  first frame can still win once — accepted.
- `focusableHeading` changes the pane header markup (flex row): `item-chat.spec.ts` reads the heading by role only,
  so no selector breaks; the visual row 1.7 checks the look.

## References

- Research: `context/changes/item-chat-below/research.md`
- Identity, claims, DESIGN-GAPs: `context/changes/item-chat-below/change.md`
- PRD: `context/foundation/prd-v4.md` FR-019; owner note `context/ideas/m3-scope.md` `### M3-04`
- Kit (read-only): `designs/signal/dist/app/app.js` `detailPage()`, `dist/app/app.css` `.detail-grid`, `.chat-message`
- Format example: `context/archive/2026-11-29-portal-feedback-overview/plan.md`
- Similar implementation: `src/lib/action-message.ts` (pure client rule + hook), `src/components/reading-desk/primitives.tsx` `Card` `focusableHeading`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Chat under the material and the jump „Rozmowa”

#### Automated

- [x] 1.1 item-body.test.ts: detail before chat, no wide: class, one #chat link „Rozmowa” with a chat, none for a guest — f4ed9ef
- [x] 1.2 No max-w-chat or container-chat left in src/scripts; ui-literals green — f4ed9ef
- [x] 1.3 item-page, item-chat, guest-access and signal-portal specs green unchanged — f4ed9ef
- [x] 1.4 Deliberate break (jump rendered without a chat) red then restored, meta-check recorded — f4ed9ef
- [x] 1.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 124 + 0 — f4ed9ef

#### Manual

- [x] 1.6 [human] Owner accepts DESIGN-GAP 1 and 4 (jump form and place; pane full column width, text at 68ch) — blocks: S-03 — decyzja właściciela 2026-11-29: skok „Rozmowa”, panel na pełną szerokość kolumny i tekst 68ch przyjęte (H-128)
- [x] 1.7 [visual] Owner with chat, guest without, empty thread; 1280, 1000 and 400 px; both themes; pane under the article, no overflow at 400 px — visual gate 2026-11-29 (reviews/visual-review.md, screenshots/owner-*, guest-*)

### Phase 2: Follow rule

#### Automated

- [x] 2.1 answer-follow.test.ts: atBottom boundaries, start pins, scroll unpins and re-pins, idle ignores scroll, jump pins, end/settled, shouldFollow, showJumpToLatest, intent unpins, upward scroll within 64 px unpins — 3c6cbee
- [x] 2.2 answer-follow.ts imports nothing from src/core or React — 3c6cbee
- [x] 2.3 Deliberate breaks (scroll ignored while streaming; atBottom strict) red then restored, meta-check recorded — 3c6cbee
- [x] 2.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 3c6cbee

### Phase 3: Following in the pane, „↓ do najnowszej”, the long fake answer and the seam sweep

#### Automated

- [x] 3.1 e2e-query.test.ts: [e2e:long] gives 40 line deltas and a matching result; query-source guard rows green — 285b733
- [x] 3.2 New client files import nothing from src/core — 285b733
- [x] 3.3 item-chat, usage, team-summary-share, stream-reports, action-skew and plan-reading specs green unchanged — 285b733
- [x] 3.4 Seam sweep greps: no container-chat/max-w-chat, no smooth in the item leaf, one FOLLOW_THRESHOLD_PX — 285b733
- [x] 3.5 Deliberate break ([e2e:long] one chunk short) red then restored, meta-check recorded — 285b733
- [x] 3.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 124 + 0 — 285b733

#### Manual

- [x] 3.7 [reviewer] Seam sweep: duplicated helpers, stale comments, unused --container-chat token, AGENTS.md item chat bullet and breakpoint sentence; follow-ups file if any — 8f4c888 (impl-review: greps clean, follow-ups/review-fixes.md written)
- [x] 3.8 [visual] Streaming scrolled up with „↓ do najnowszej”, and pinned while streaming; 1280, 1000 and 400 px; both themes; no cover of „Zatrzymaj” or the toast — visual gate 2026-11-29 (screenshots/streaming-*; toast overlap unreachable during a turn, code-reviewed: button z-40 under toast z-50)
- [x] 3.9 [human] Owner accepts DESIGN-GAP 2 and 3 and the instant scroll (control placement and copy, no sticky composer, no smooth scrolling) — blocks: S-03 — decyzja właściciela 2026-11-29: natychmiastowe przewijanie, przycisk „↓ do najnowszej” i brak przyklejonego pola wpisywania przyjęte (H-135)

### Phase 4: Browser proof of following, the jump and the layout

#### Automated

- [x] 4.1 item-chat-below.spec.ts (ICB-E1…E5, own project chat-below, ≤3 turns) and GA-E2 with the link assertion green — fbedf0c
- [x] 4.2 Deliberate break (no scroll listener; jump not focusing) red then restored, quoted in handoff §3 — fbedf0c
- [x] 4.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 124 + 5 — fbedf0c

#### Manual

- [ ] 4.4 [human] VoiceOver: jump lands on and announces „Rozmowa”; following never moves the cursor; end announced once
- [x] 4.5 [reviewer] (CI at ship) ci-local job `e2e` whole suite green, regex `^\s+[0-9]+ passed` (seen `124 passed (2.6m)` in the 5aff188 e2e log), expected `128 passed` (4 new cases, ICB-E2 and E3 are one test; impl-review saw 128 locally four times after the fix); seen `127 passed (3.3m)` + `1 flaky` = 128 cases green (the flaky one `team-summary-share.spec.ts:39` share auto-start, passed on retry #1, known flake of archive `2026-11-16-chat-share-obs-fixes`) — CI ci-local@d977474
- [x] 4.6 [reviewer] (CI at ship) ci-local job `gate` Vitest green, regex `Tests .*[0-9]+ passed` (seen `Tests  4229 passed | 4 skipped (4233)` in the 5aff188 gate log), expected total `(4256)` with 229 files (4233 + 23: 22 from phases 1-4, 1 from the impl-review fix; the 4 env-dependent skips may stay skipped in the container); seen `Test Files 229 passed (229)`, `Tests 4252 passed | 4 skipped (4256)` — CI ci-local@d977474
