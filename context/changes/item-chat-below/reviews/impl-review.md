<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: item-chat-below Implementation Plan

- **Plan**: context/changes/item-chat-below/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-29
- **Verdict**: APPROVED (after the fixes below; NEEDS ATTENTION before them, because of F1)
- **Findings**: 1 critical, 2 warnings, 4 observations

Reviewer: autonomous run 2026-11-28-m3, impl-review step. The diff is small (≈ 300 code lines over 12 source files), so
the drift and the safety/pattern passes were done inline, not by two sub-agents (decision in handoff §6). No
`lessons.md` exists in the foundation folder.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (FAIL before F1 was fixed) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Suites re-run in this step (baseline on main b5cb325: unit 227 files / 4233 tests, e2e 124)

| Suite | Before the fix | After the fix (8f4c888) |
|---|---|---|
| `pnpm lint && pnpm format:check` | clean | clean |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | clean | clean |
| Vitest full | 229 files / 4255 passed (227 + 2 files; 4233 + 22: answer-follow 14, answer-follow-imports 4, query-source 3, item-body 1) | 229 / 4256 (+1, the F1 row) |
| `pnpm build` | OK | OK (by the Playwright webServer) |
| `scripts/portal-local.sh smoke 3100` | 9 PASS | 9 PASS |
| `pnpm exec playwright test` run 1 | **1 failed** `[chat-below] ICB-E1` (`bottomDistance` 3562 > 64 after the end), 44 did not run, 83 passed | — |
| run 2 / run 3 (default workers) | — | 128 passed / 128 passed (124 + 4) |
| run 4 (`CI=true`, one worker, retries 2) | — | 128 passed, no retry, no flaky |

Chat budget in run 3: 17 `chat_turn=` + 3 `share_generate=`/`settings_preview=` lines, 20 of `CHAT_DAILY_TURNS` 30.
Ports 3100–3103 empty before and after every run. List-reporter logs: scratchpad `icb-e2e-run1.log` … `icb-e2e-run4-ci.log`.

## Deliberate breaks re-executed

| Driver | Break | Result |
|---|---|---|
| tdd (P2 rule) | `atBottom` `<=` → `<` | red: „is true at exactly the threshold and false one pixel beyond”; restored |
| tdd (F1 fix) | the new row written before the fix | red: `pinned: false` where `true` was expected (`reduceFollow` while `ending`); green after the fix |
| impl (P1 surface) | `ItemBody` renders `<ChatJump />` without the `chat !== null` guard | red: „renders the detail and no chat column” (guest row); restored |
| e2e (ICB-E3 alone) | the focus line removed from `use-answer-follow.ts` `jumpToLatest` | red at `toBeFocused` on „Zatrzymaj”, after every ICB-E2 step passed; restored. ICB-E3's own behaviour is proven although E2 and E3 share one test |

Meta-check: the ICB-E3 break leaves the scroll and the button intact, so the red can only come from the focus; the
guest row proves the `ItemBody` condition, not the page's role gate (`reader-chat.ts` `chatForRole`, its own tests).

## Seam checks

- Plan-review F1/F2 contract: user scroll up wins (intent listeners + direction rule in `reduceFollow`); the hook's
  own `scrollTo` only moves down or stays, so it re-pins; the final follow is keyed on the live copy clearing, not the
  thread id — all hold. The plan's assumption „the clamp's `scroll` event arrives while idle” did not hold: see F1.
- `[e2e:long]`: only in `src/core/chat/e2e-query.ts` (grep row in `query-source.test.ts`); `chatQueryFor` refuses
  the fake without `fakeAccepted` (four guard rows). The marker is unreachable in production.
- No `src/core` in client files (`answer-follow-imports.test.ts`); `chat/` imports only `core/chat/active-turn` as
  before; `turn.ts` is not imported by the item page.
- Guest page: `ChatJump` only with a chat (unit row + GA-E2 link count 0).
- S-04 toast and focus restore: untouched (`ActionToast`, `ThreadPicker`); the button is `z-40` under the toast
  `z-50`; the thread toast cannot coincide (thread actions are disabled while streaming). Overlap at 400 px stays for
  the visual row 3.8.
- Seam sweep (row 3.7): no `container-chat`/`max-w-chat` in `src scripts AGENTS.md`, no `smooth` in the item leaf, one
  `FOLLOW_THRESHOLD_PX`, one bottom-distance formula (`atBottom`), no stale side-column comment; AGENTS.md names
  `use-answer-follow.ts`, `src/lib/answer-follow.ts`, `chat-jump.tsx`, `[e2e:long]` and „only sources go two-column”.
- No hook bypass: no `--no-verify` in the log, no new `eslint-disable`, `ts-ignore`, `.skip`, `.only` or `fixme`.

## Findings

### F1 — The end-of-turn refresh's scroll to the top unpins the follow (ICB-E1 flake)

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/lib/answer-follow.ts `reduceFollow` (`scroll`), src/app/items/[id]/chat/use-answer-follow.ts
- **Detail**: Full E2E run 1 failed ICB-E1: after the end the page sat at `scrollY` 0 (`bottomDistance` 3562). An
  instrumented re-run showed why: in the `router.refresh()` commit after the end, Next.js' `InnerScrollHandler` sets
  `scrollTop = 0` (a carried-forward scroll target after `onThread`'s `replaceState(?thread=…)`). Its `scroll` event
  reached `reduceFollow` while the phase was `ending` and unpinned it whenever the event fired before the clear commit's
  final follow (the next animation frame vs the passive effect `clearLive`) — a race, so the gate and the product's
  end-of-turn follow both failed at random.
- **Fix**: while `ending`, a `scroll` event only records `lastY`; an intent still unpins. New unit row (red first).
  - Strength: Next's scroll happens in the refresh commit, always before the `clearLive` commit whose layout effect now
    follows; one pure-rule line, proven by the unit row and three green full runs (one in CI mode).
  - Tradeoff: a scrollbar drag in the sub-second `ending` window no longer unpins (F5).
  - Confidence: HIGH — the instrumented trace shows the exact order; MED that no other path scrolls after the clear.
  - Blind spot: an unpinned reader is still moved to the top (F2).
- **Decision**: FIXED (8f4c888)

### F2 — An unpinned reader is moved to the top when a turn ends

- **Severity**: ⚠️ WARNING
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Safety & Quality
- **Location**: src/app/items/[id]/chat/chat-pane.tsx `onThread` / `onEnd`
- **Detail**: Same mechanism as F1: the refresh can scroll the window to 0; a pinned reader is followed back to the end,
  a reader who scrolled up to read loses the position. FR-019 asks that „the reading position stays put” while
  unpinned; likely pre-existing since S-04, not proven on main. Not cheap: the fix changes how the thread id reaches the
  URL or adds a position restore, and needs a new E2E case.
- **Fix**: `follow-ups/review-fixes.md` #1 (`router.replace(url, { scroll: false })` at the end, or restore the `end`
  position at `settled` when unpinned), with a Trigger.
- **Decision**: DEFERRED to follow-ups/review-fixes.md #1

### F3 — A modifier click on „Rozmowa” moved focus in the current tab

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/items/[id]/chat-jump.tsx `ChatJump` `onClick`
- **Detail**: Cmd/Ctrl/Shift-click opens `#chat` elsewhere and does not navigate here, but the deferred focus still
  moved focus to the off-screen heading (`preventScroll`) — focus theft in the tab the user stays in.
- **Fix**: return early for `button !== 0` or any modifier.
- **Decision**: FIXED (8f4c888)

### F4 — Phase 4 product fix (deferred focus) reviewed as code

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/items/[id]/chat-jump.tsx `ChatJump`
- **Detail**: `setTimeout(…, 0)` has no cleanup: on unmount `getElementById` returns null and `?.` makes it a no-op, so
  none is needed. Keyboard: Enter on the link fires `click` (no modifiers) and focuses the heading. Reduced motion:
  the hash jump is instant (no smooth scroll on app pages). Focus theft: one task is shorter than any user action; the
  modifier case is F3. ICB-E4 and its break prove it.
- **Fix**: none.
- **Decision**: RECORDED

### F5 — Scrollbar drag during `ending` is followed once

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/answer-follow.ts `reduceFollow`
- **Detail**: Cost of F1; between the end frame and the refreshed list only intents unpin.
- **Fix**: `follow-ups/review-fixes.md` #2.
- **Decision**: RECORDED

### F6 — ICB-E2 and ICB-E3 merged into one test (124 + 4, not + 5)

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: tests/e2e/item-chat-below.spec.ts „ICB-E2 and ICB-E3”
- **Detail**: Recorded as ADAPT in the p4 handoff; the plan's budget allowed one turn for both. The E3 break above
  shows the merged test still proves E3's own behaviour. Rows 4.5/4.6 now name `128 passed` and `(4256)`.
- **Fix**: none.
- **Decision**: RECORDED

### F7 — `pin()` before `start()` assumes `start` always creates a live copy

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/app/items/[id]/chat/chat-pane.tsx `onSend`/`onRegenerate`, `use-chat-stream.ts` `start`
- **Detail**: `start` returns early only while a stream is active, and both callers are disabled then, so the rule
  never sits in `streaming` without a live copy (which would show „↓ do najnowszej” with nothing streaming). Holds
  today; a future caller of `start` while streaming would break it.
- **Fix**: none now.
- **Decision**: RECORDED

## Reviewer rows

- 3.7 `[reviewer]` seam sweep: ticked (above).
- 4.5, 4.6 `[reviewer] (CI at ship)`: left open for the ship step; they name job `e2e` with regex `^\s+[0-9]+ passed`
  expecting `128 passed`, and job `gate` with regex `Tests .*[0-9]+ passed` expecting the total `(4256)`.

MERGE: CLEAR — the one critical (follow lost to Next's refresh scroll, ICB-E1 flake) is fixed in 8f4c888 with a red-first unit row; full E2E 128/128 three times after the fix (once in CI mode), Vitest 229/4256, lint, typecheck, build and smoke green; F2 deferred with a Trigger.
