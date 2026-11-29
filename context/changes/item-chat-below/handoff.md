# Handoff — `item-chat-below` (slice S-05)

Written by the `/10x-tdd item-chat-below phase 2` step (Phase 1 by `/10x-implement`) of run `2026-11-28-m3`: Phases 1 (layout, jump) and 2 (follow rule, `src/lib/answer-follow.ts`) are committed and green; Phases 3–4 remain. The next agent must not get wrong that the follow
rule unpins on any **upward** scroll or user intent and that the final follow is keyed on the live copy being cleared,
never on the thread id (`plan.md` § Critical Implementation Details).

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat-below`, cut from `main` at `b5cb325` |
| Commits | plan commits, `f4ed9ef` (p1), p2 commit `3c6cbee`, progress commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 17 (2.1–2.4 ticked with `3c6cbee`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/lib/answer-follow.ts` | pure client-safe rule: `FOLLOW_THRESHOLD_PX`, `atBottom`, `reduceFollow` (start/scroll/intent/jump/end/settled; `lastY` direction rule), `shouldFollow`, `showJumpToLatest` |
| `src/lib/answer-follow.test.ts` | 14 rows incl. no-core/no-React import scan |
| `plan.md` | rows 2.1–2.4 ticked; Phase 2 keeps `Driver: tdd` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat-below` |
| RED (stubs returned wrong values) | 10 failed, e.g. `AssertionError: expected false to be true` (atBottom at the very bottom) and `expected { phase: 'idle', pinned: false, …(1) } to deeply equal { phase: 'streaming', …(2) }` (start) |
| GREEN | 14 passed |
| Deliberate breaks | scroll ignored while streaming: 2 red (scroll away/back, upward within threshold); `<=` to `<`: 1 red (threshold row); direction rule `y >= lastY` removed: 1 red (upward within 64 px); each restored |
| Meta-check | breaks prove the reducer rows, not the hook glue (Phase 3) nor real wheel/touch timing (Phase 4) |
| lint + format:check, typegen + tsc | clean |
| Vitest full (last run after final edit) | 228 files / 4248 tests (after p1 227/4234; +1 file, +14 tests) |
| `pnpm build` / smoke 3100 | OK / all PASS |
| E2E | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-implement item-chat-below phase 3`

## 5. Open

- Human/visual rows: 1.6 `[human]` DESIGN-GAP 1 + 4 — blocks: S-03; 1.7 `[visual]` (owner with chat, guest, empty thread; 1280/1000/400 px; both themes) not done by this step; 3.9 `[human]`, 4.4 `[human]`; reviewer rows 3.7, 4.5, 4.6.
- DESIGN-GAP 1 (jump form and place) and 4 (full-width pane, 68ch text) are in code comments; `change.md` already records them as claims; no new gap.
- Known risks unchanged (`plan.md` § Known risks): scroll anchoring while unpinned, button vs the S-04 toast at 400 px, suite-wide `CHAT_DAILY_TURNS` headroom, scrollbar drag vs one delta.
- Phase 4 edits `playwright.config.ts` (new project `chat-below`) only.
- The `AGENTS.md` breakpoint sentence (`wide` two-column) is still stale: Phase 3 seam sweep.

## 6. Autonomous decisions

1. Phase 2 stopped after its commit; commit message taken as proposed; only the planned two files committed. Would change: n/a.
2. Gate: implementation absent (no `answer-follow.ts` before), phase kept `Driver: tdd`.
3. `end`/`intent` while idle return the state unchanged (the contract says only "ignored" for intent); `end` while idle staying idle is my reading. Would change: Phase 3 needing `end` from idle.
4. `settled` keeps `pinned` and `lastY` (only the phase goes idle); the hook's next `start` re-pins anyway.
