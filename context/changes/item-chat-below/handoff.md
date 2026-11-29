# Handoff — `item-chat-below` (slice S-05)

Written by the `/10x-implement item-chat-below phase 3` step of run `2026-11-28-m3`: Phases 1-3 are committed and green; only the E2E Phase 4 remains. The next agent must not get wrong that following is instant (never smooth), that the follow unpins on upward scroll or wheel/touch/key intent, and that the final follow is keyed on the live copy clearing (`phase` becoming `undefined`), never on the thread id.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat-below`, cut from `main` at `b5cb325` |
| Commits | plan commits, p1 `f4ed9ef`, p2 `3c6cbee`, p3 `285b733`, progress commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 11 (3.1-3.6 ticked with `285b733`) |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/chat/use-answer-follow.ts` | client hook `useAnswerFollow({text, phase})` -> `{showJump, jumpToLatest, pin}` over `reduceFollow`; window scroll/wheel/touchmove/keydown listeners; layout effects for the per-delta follow and the final follow when the live copy clears |
| `src/app/items/[id]/chat/chat-pane.tsx` | calls the hook, `pin()` before every send/regenerate, fixed „↓ do najnowszej” `Button` (`z-40`, DESIGN-GAP 2 comment) |
| `src/app/items/[id]/chat/composer.tsx` | „Zatrzymaj” gets `id="chat-stop"` |
| `src/app/items/[id]/chat/answer-follow-imports.test.ts` | no-`src/core` scan of the hook, `chat-jump.tsx`, `answer-follow.ts`; instant-scroll scan |
| `src/core/chat/e2e-query.ts` | `[e2e:long]`: 40 one-line chunks (only inside `createE2eQuery`) |
| `src/core/chat/query-source.test.ts` | rows: long marker (40 deltas, result = joined deltas), unreachable unless `fakeAccepted`, marker text only in `e2e-query.ts` |
| `AGENTS.md` | item chat bullet names the hook, rule, jump and `[e2e:long]`; breakpoint sentence says only sources go two-column |
| `plan.md` | rows 3.1-3.6 ticked |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat-below` |
| lint + format:check, typegen + tsc | clean |
| Vitest full (last run after final edit) | 229 files / 4255 tests (baseline 228/4248; +1 file, +7 tests) |
| `pnpm build` / smoke 3100 | OK / all PASS |
| Playwright full suite | 124 passed (baseline 124, +0), ports 3100-3103 empty after |
| Deliberate break | `[e2e:long]` 39 chunks instead of 40: `query-source.test.ts` "streams 40 line chunks" went red (1 failed / 27 passed); restored, 28 pass |
| Meta-check | proves the marker's shape only, not the follow, nor the hook glue, nor real scroll timing: Phase 4 (browser). The unreachability rows are green by construction of `fakeAccepted`; they would go red only if `chatQueryFor` handed the fake out unguarded |
| Seam sweep greps | no `container-chat`/`max-w-chat` in src, scripts, AGENTS.md (token already gone); no `smooth` under `src/app/items/[id]`; one `FOLLOW_THRESHOLD_PX` definition; no second bottom-distance helper; no stale side-column comment; `item-detail.tsx` untouched (item-browse-and-page #7 not fired); no follow-up written |

## 4. Next command

`/10x-e2e item-chat-below phase 4`

## 5. Open

- Manual rows: 1.6 `[human]` DESIGN-GAP 1 + 4 — blocks: S-03; 1.7 `[visual]`; 3.7 `[reviewer]` (seam sweep done by this step, reviewer confirms); 3.8 `[visual]`; 3.9 `[human]` DESIGN-GAP 2 and 3 — blocks: S-03; 4.4 `[human]`; 4.5, 4.6 reviewer rows.
- DESIGN-GAP 2 (the „↓ do najnowszej” form/place) is a code comment in `chat-pane.tsx`; no new gap row.
- `prefers-reduced-motion`: the hook never animates (instant scroll), the button has no transition of its own beyond the shared `Button` class (`motion-reduce:transition-none`).
- Known risks unchanged (`plan.md` § Known risks): scroll anchoring while unpinned (Phase 4 ICB-E2), button vs the S-04 toast at 400 px, suite-wide `CHAT_DAILY_TURNS` headroom, scrollbar drag vs one delta.
- Phase 4 uses `[e2e:long]`, a `chat-below` project in `playwright.config.ts`; `pin()` scrolls once before the live copy exists.

## 6. Autonomous decisions

1. Phase 3 stopped after its commit; commit message of my own wording in the contract's form. Would change: n/a.
2. The hook settles (final follow + `settled`) on any `phase` -> `undefined` while the rule is not idle, not only after an `end`; covers a clear without a prior `end` safely. Would change: Phase 4 showing a spurious scroll on a thread switch (it cannot: idle state never scrolls).
3. Button variant `outline` (solid `bg-surface`) so the floating control stays readable over text. Would change: owner feedback on DESIGN-GAP 2.
4. Unreachability proof is `chatQueryFor` rows plus a source scan that the marker string exists only in `e2e-query.ts`; no new switch.
