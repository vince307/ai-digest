<!-- PLAN-REVIEW-REPORT -->
# Plan Review: item-chat-below Implementation Plan

- **Plan**: context/changes/item-chat-below/plan.md
- **Mode**: Deep (code checks done inline by the reviewer; no sub-agent)
- **Date**: 2026-11-29
- **Verdict**: REVISE → SOUND after the fixes applied below
- **Findings**: 2 critical, 2 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1, F3, F4 |
| Plan Completeness | WARNING → PASS after F2 |

## Grounding

Paths 7/7 ✓ (`item-body.tsx`, `item-body.test.ts`, `chat/chat-pane.tsx`, `chat/composer.tsx`, `chat/message-list.tsx`,
`src/core/chat/e2e-query.ts`, `tests/e2e/guest-access.spec.ts`); symbols ✓ (`ItemBody` `wide:max-w-chat`, `Card`
`focusableHeading` → `${id}-heading` `tabIndex={-1}` header-row variant, `ChatPane` `[selected]` effect → `clearLive`,
`onEnd` → `router.refresh()`, `useChatStream` one `setLive` per `delta`, `Composer` `#chat-question` and „Zatrzymaj”
without id, `ActionToast` `fixed … z-50`, `createE2eQuery` 20 chunks at 150 ms, marker read from the last „Pytanie:”,
`CHAT_DAILY_TURNS` 30, process-wide slot in `active-turn.ts`); the only CSS smooth scroll is `html:has(.signal-landing)`
(landing only) ✓; AppShell sidebar is `nav:sticky nav:h-dvh nav:overflow-y-auto` ✓; GA-E2 asserts `heading "Rozmowa"`
count 0 ✓; `details:not(#chat details)` survives (pane keeps `id="chat"`) ✓; brief↔plan ✓ (brief updated for F1/F3).
CI rows: `124 passed (2.6m)` present in `.ci-local/5aff188…/e2e.log` (regex `^\s+[0-9]+ passed` matches);
`Tests  4229 passed | 4 skipped (4233)` present in `gate.log` in ANSI form, regex `Tests .*[0-9]+ passed` matches.
Drivers: P1 impl, P2 tdd, P3 impl, P4 e2e (after the P3 seam sweep) — right. Full e2e: P1 yes (rendered layout), P2 no
(pure `src/lib` module), P3 yes (chat pane, fake), P4 yes — right. Progress ↔ criteria 1:1.
Follow-ups with a Trigger naming this slice or a chat UI slice: Markdown answers (`2026-11-15-item-chat` „Trigger:
S-05” = M-2 S-05, and `2026-11-16-team-summary-share` „a chat UI slice”) — deferral justified (FR-019 is layout and
following; Markdown needs a sanitiser decision and changes the follow height logic); `2026-11-13-item-browse-and-page`
#7 not fired (no `item-detail.tsx` edit); `2026-11-29-portal-feedback-overview` #1 (skew announce wording) not fired
(thread picker untouched). Product decisions (instant scroll, no sticky composer, 68ch text, jump form) all carry
`[human]` rows 1.6 / 3.9 — not overturned.

## Findings

### F1 — The user's own scroll loses to the next delta

- **Severity**: ❌ CRITICAL
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Blind Spots
- **Location**: Phase 2 contract (`scroll` event), Phase 3 hook, Phase 4 ICB-E2
- **Detail**: The rule was `pinned = atBottom(metrics)` on every scroll event. A wheel notch or touch fling in Chromium
  is animated; its first scroll frames are often still within 64 px of the bottom, so the follow stays pinned and the
  next delta's instant `scrollTo` (every ~150 ms with the fake, ~7/s live) cancels the user's scroll. That is the core
  promise of FR-019 („dopóki użytkownik jest przy dole”) failing in real use, and ICB-E2 (`mouse.wheel(0, -600)`)
  becomes timing-dependent. The plan's "growth fires no scroll event" point is right; the gap is the opposite race.
- **Fix (applied)**: an `intent` event (wheel up, touchmove, PageUp/ArrowUp/Home outside text fields) unpins at once;
  `scroll` sets `pinned = atBottom && scrollY >= lastY` (any upward move unpins, only a downward/still position at the
  bottom re-pins; the hook's own `scrollTo` never unpins). New § Critical Implementation Details bullet, `FollowState`
  gains `lastY`, `start` carries `scrollY`, unit rows and row 2.1 extended.
- **Decision**: FIXED

### F2 — Final follow keyed on the thread id never fires in an existing thread

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Critical Implementation Details „Timing”, Phase 3 hook contract (`selectedKey`)
- **Detail**: `ChatPane` clears the live copy in an effect on the `selected` **object** after `router.refresh()`. A turn
  in an existing thread refreshes to the same thread id, so a `selectedKey` (id) change never happens: `settled` never
  dispatches, the phase stays `ending`, and the end-of-turn follow (ICB-E1 „after the end the persisted answer is in
  view”) is lost.
- **Fix (applied)**: the hook takes only `{ text, phase }` from `live`; the final follow and `settled` run when the live
  copy disappears (`phase` becomes `undefined`) after an `end`.
- **Decision**: FIXED

### F3 — New 6 s stream in the parallel `chromium` project meets the process-wide chat slot

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 4 spec file and project
- **Detail**: `active-turn.ts` keeps one active turn per process; `playwright.config.ts` has `fullyParallel: true` and
  several workers without `CI` (the local phase gate). `item-chat.spec.ts` is serial only within its file; a long
  `[e2e:long]` stream beside it, `stream-reports` or `action-skew` would get `busy`. Also `mouse.wheel` at the default
  pointer position may land on the sidebar, its own scroller at 1280 px.
- **Fix (applied)**: the spec gets its own project `chat-below` (`dependencies: ["chromium"]`, ignored by `chromium`,
  `share` then depends on it — the pattern the share/settings/usage projects already use), runs serial, and ICB-E2
  moves the mouse over the article before the wheel.
- **Decision**: FIXED

### F4 — Suite-wide daily chat budget not considered

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4
- **Detail**: `CHAT_DAILY_TURNS` 30 counts turns, generations and previews of the whole E2E run in one root; the 5aff188
  e2e log shows about 18. Five ICB cases each sending a turn would leave little room for the later share/settings/usage
  projects.
- **Fix (applied)**: at most three turns (ICB-E2 and ICB-E3 share one stream); recorded in § Known risks.
- **Decision**: FIXED

### F5 — Gate log line is ANSI-coloured

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Progress 4.6
- **Detail**: the quoted `Tests  4229 passed | 4 skipped (4233)` is the ANSI-stripped form; the cited regex matches the
  raw line anyway. No change.
- **Decision**: RECORDED

### F6 — Hash jump focus order

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 1 `ChatJump`
- **Detail**: `onClick` runs before the default fragment navigation, so `focus({ preventScroll: true })` inside it and
  the following hash scroll compose as the plan wants; no `next/link` (a plain `<a>`) is right. `focus-visible` may not
  ring on a mouse click — ICB-E4 asserts `toBeFocused`, not the ring. No change.
- **Decision**: RECORDED

VERDICT: PROCEED — the approach (one column, pure follow rule plus a thin window hook, E2E fake marker) fits the code; two follow-logic defects and two E2E-isolation gaps are fixed in plan.md.
