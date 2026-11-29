# Handoff — `item-chat-below` (slice S-05)

Written by the `/10x-impl-review item-chat-below` step of run `2026-11-28-m3`: all four phases reviewed, one critical
found and fixed (`8f4c888`), verdict APPROVED, `MERGE: CLEAR`. The next agent must not get wrong that the end-of-turn
`router.refresh()` can scroll the window to the top (Next.js), which is why `reduceFollow` ignores `scroll` events
while `ending`; an unpinned reader still loses the position (follow-up #1, not a merge blocker).

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat-below`, cut from `main` at `b5cb325` |
| Commits | plan commits, p1 `f4ed9ef`, p2 `3c6cbee`, p3 `285b733`, `00bc83c` (jump focus fix), p4 `fbedf0c`, review fix `8f4c888`, docs commits; `git log main..HEAD` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 7: 1.6 `[human]`, 1.7 `[visual]`, 3.8 `[visual]`, 3.9 `[human]`, 4.4 `[human]`, 4.5 and 4.6 `[reviewer] (CI at ship)` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat-below/reviews/impl-review.md` | the review report: suites, breaks, seams, F1–F7, `MERGE: CLEAR` |
| `context/changes/item-chat-below/follow-ups/review-fixes.md` | #1 unpinned reader moved to the top at the turn's end (F2), #2 scrollbar drag in `ending` (F5); each with a `Trigger:` |
| `src/lib/answer-follow.ts` | `reduceFollow`: a `scroll` while `ending` only records `lastY` (F1) |
| `src/lib/answer-follow.test.ts` | new row „a scroll while ending … keeps the pin; an intent still unpins” |
| `src/app/items/[id]/chat-jump.tsx` | `ChatJump` `onClick` returns early on a modifier or non-primary click (F3) |
| `context/changes/item-chat-below/plan.md` | row 3.7 ticked; rows 4.5/4.6 name job, regex and expected `128 passed` / `(4256)` |
| `context/changes/item-chat-below/change.md` | `status: impl_reviewed` |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| lint + format:check; typegen + tsc | clean, before and after the fix |
| Vitest full | before the fix 229 files / 4255 (baseline 227 / 4233, +2 files, +22 tests); after 229 / 4256 (+23) |
| `pnpm build`; smoke 3100 | OK; 9 PASS (also after the fix) |
| Playwright full, run 1 (before the fix) | 1 failed `[chat-below] ICB-E1` (`bottomDistance` 3562 > 64 after the end), 44 did not run, 83 passed |
| Instrumented diagnosis (temporary, reverted) | in the refresh commit after the end `scrollY` read 0 (Next.js `InnerScrollHandler` `scrollTop = 0`), then the final follow; the `scroll` event racing the clear commit unpinned the rule |
| Playwright full, runs 2, 3 and 4 (`CI=true`) after the fix | 128 passed each (baseline 124, +4), no retry, no flaky; chat budget 20 of 30 in run 3 |
| Break tdd: `atBottom` `<` | red (threshold row), restored |
| Break tdd F1: new row before the fix | red (`pinned: false`), green after |
| Break impl: `ChatJump` without the chat guard | red (guest row of `item-body.test.ts`), restored |
| Break e2e ICB-E3: focus line removed from `jumpToLatest` | red at `toBeFocused` „Zatrzymaj” after every E2 step passed, restored — E3 proven inside the merged test |
| Hook bypass | none (`--no-verify`, new disables, `.skip`/`.only`: none) |
| ADAPT | plan § Critical Implementation Details said the clamp's `scroll` arrives while idle; reality: Next's refresh scroll arrives while `ending` → the rule ignores `scroll` while `ending` |
| Ports | 3100–3103 empty before and after |

## 4. Next command

`visual gate (item page owner with chat, guest without, streaming with „↓ do najnowszej”, empty thread)`

## 5. Open

- Manual rows (human checklist): 1.6 `[human]` DESIGN-GAP 1 + 4 — blocks: S-03; 1.7 `[visual]`; 3.8 `[visual]`
  (button vs „Zatrzymaj” and the S-04 toast at 400 px); 3.9 `[human]` DESIGN-GAP 2 + 3 and instant scroll — blocks:
  S-03; 4.4 `[human]` VoiceOver; 4.5, 4.6 `[reviewer] (CI at ship)` (job `e2e` `128 passed`, job `gate` `(4256)`).
- Follow-ups: `follow-ups/review-fixes.md` #1 (`chat-pane.tsx` `onThread`/`onEnd`: unpinned reader moved to the top,
  Trigger S-03 or a chat-pane slice), #2 (`answer-follow.ts` `reduceFollow`, scrollbar drag while `ending`).
- Known risks unchanged otherwise (`plan.md` § Known risks).

## 6. Autonomous decisions

1. Reviewed inline instead of two sub-agents (≈ 300 code lines, 12 source files; the skill's sub-agents exist for
   context economy). Would change: a larger diff.
2. F1 fixed in the pure rule (`scroll` ignored while `ending`) rather than in `chat-pane.tsx` (avoid Next's scroll):
   one line, red-first, keeps S-04 stream handling untouched as the plan requires. Rejected: `router.replace(…,
   { scroll: false })` (changes S-04 behaviour, needs docs reading and a new E2E case). Would change: F2 being taken up.
3. F2 deferred to a follow-up, not fixed: likely pre-existing since S-04 and not cheap. Would change: the owner
   reporting the jump, or the visual gate showing it in normal use.
4. F3 fixed (cheap). Would change: n/a.
5. Rows 4.5/4.6 kept open for ship and rewritten to name the job, regex and expected `128 passed` / `(4256)` (the
   prompt's 4255 predates the +1 review row). Would change: n/a.
