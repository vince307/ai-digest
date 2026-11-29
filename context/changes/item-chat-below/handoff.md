# Handoff — `item-chat-below` (slice S-05)

Written by the `/10x-e2e item-chat-below phase 4` step of run `2026-11-28-m3`: Phases 1-4 are committed and green; only impl-review and ship remain. The next agent must not get wrong that the E2E spec merges ICB-E2 and ICB-E3 into one test (one stream, 4 tests, not 5) and that the jump's focus is deferred one task on purpose (a hash navigation blurs a synchronously focused heading).

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat-below`, cut from `main` at `b5cb325` |
| Commits | plan commits, p1 `f4ed9ef`, p2 `3c6cbee`, p3 `285b733`, fix `chat-jump` focus (see log), p4 `fbedf0c`, progress commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 6 manual (3.7-3.9, 4.4-4.6) |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/item-chat-below.spec.ts` | serial spec, 4 tests: ICB-E1 pinned follow, ICB-E2+E3 scroll-up stops follow then „↓ do najnowszej” returns with focus on „Zatrzymaj”, ICB-E4 jump „Rozmowa” focuses the heading, ICB-E5 layout (one column, same width, no overflow at 400 px); 2 chat turns |
| `playwright.config.ts` | project `chat-below` (after `chromium`, before `share`); `chromium` ignores the spec |
| `tests/e2e/guest-access.spec.ts` | GA-E2 asserts no „Rozmowa” link for the guest |
| `src/app/items/[id]/chat-jump.tsx` | product fix found by ICB-E4: focus runs in `setTimeout(…, 0)` |

## 3. Verification

| Command | Result |
|---|---|
| lint + format:check, typegen + tsc | clean |
| Vitest full | 229 files / 4255 tests |
| `pnpm build` (by the Playwright webServer) / smoke 3100 | OK / all PASS |
| Playwright full suite | 128 passed (baseline 124, +4: ICB-E1, ICB-E2/E3, ICB-E4, ICB-E5; GA-E2 gained an assertion only), ports 3102/3103 empty after |
| Repeat runs | spec + guest-access 3 times in a row green (90 passed each, with dependencies) |
| ADAPT | plan said 5 cases and 124+5; ICB-E2 and ICB-E3 are one test on one stream, so 124+4 |
| First red | ICB-E4 failed on the first run for real: `#chat-heading` was not focused after clicking the jump (also with a 1.5 s wait, so not hydration). Cause: the hash navigation after `onClick` blurs a heading focused synchronously. Fixed in `chat-jump.tsx` (deferred focus), then green |
| Break ICB-E2 | scroll, wheel and touchmove listeners removed from `use-answer-follow.ts`: red (`„↓ do najnowszej”` never visible), restored |
| Break ICB-E4 | the deferred focus removed from `ChatJump`: red (`toBeFocused` on the heading), restored |
| Break ICB-E1 | the per-delta `scrollToBottom` removed: red (bottom distance over 64 px), restored |
| Break ICB-E5 | `item-body.tsx` `flex-col` to `flex-row`: red, restored |
| Not broken | the GA-E2 link assertion (covered by `item-body.test.ts` without-chat row); ICB-E3's focus branch alone (E2+E3 are one test; the E2 break stops it before E3) |

## 4. Next command

`/10x-impl-review item-chat-below`

## 5. Open

- Manual rows: 1.6 `[human]` DESIGN-GAP 1 + 4 — blocks: S-03; 1.7 `[visual]`; 3.7 `[reviewer]`; 3.8 `[visual]`; 3.9 `[human]` DESIGN-GAP 2 and 3 — blocks: S-03; 4.4 `[human]` VoiceOver; 4.5, 4.6 reviewer rows (expected e2e 128 now, not 129: the plan's 129 assumed 5 cases).
- Known risks unchanged (`plan.md` § Known risks): button vs the S-04 toast at 400 px, suite-wide `CHAT_DAILY_TURNS` headroom (this spec adds 2 turns), scrollbar drag vs one delta.

## 6. Autonomous decisions

1. Fixed `chat-jump.tsx` in a separate `fix(item-chat-below)` commit before the spec commit, since the new test found a real bug (focus blurred by hash navigation). Would change: n/a.
2. Merged ICB-E2 and ICB-E3 into one test (one turn, as the plan's budget allows). Would change: a reviewer wanting separate titles.
3. The deliberate break of ICB-E2 removed all three user-intent listeners (scroll, wheel, touchmove), not only `scroll`, because the wheel intent alone unpins and would have kept the test green.
