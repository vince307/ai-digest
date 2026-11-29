# Handoff — `item-chat-below` (slice S-05)

Written by the `/10x-implement item-chat-below phase 1` step of run `2026-11-28-m3`: Phase 1 (chat under the material
and the jump „Rozmowa”) is committed and green; Phases 2–4 remain. The next agent must not get wrong that the follow
rule unpins on any **upward** scroll or user intent and that the final follow is keyed on the live copy being cleared,
never on the thread id (`plan.md` § Critical Implementation Details).

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat-below`, cut from `main` at `b5cb325` |
| Commits | plan commits plus `f4ed9ef` (`feat(item-chat-below): czat pod materiałem i skok „Rozmowa” (p1)`) and the progress commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 21 (rows 1.1–1.5 ticked with `f4ed9ef`; 1.6 `[human]` and 1.7 `[visual]` left) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/item-body.tsx` | single `flex flex-col gap-8` stack: jump (only with a chat), detail, chat wrapper; no `wide:` class |
| `src/app/items/[id]/chat-jump.tsx` | new client leaf `ChatJump`: `<a href="#chat">Rozmowa ↓</a>`, onClick focuses `#chat-heading` (`preventScroll`), DESIGN-GAP 1 comment |
| `src/app/items/[id]/chat/chat-pane.tsx` | `Card` `focusableHeading`; question bubble and live text `max-w-reading`; DESIGN-GAP 4 comment |
| `src/app/items/[id]/chat/message-list.tsx` | question bubble and answer text `max-w-reading` |
| `src/app/globals.css` | `--container-chat` removed |
| `src/app/items/[id]/item-body.test.ts` | layout rows (detail before chat, no `wide:`, one `#chat` link), guest rows (no link, no „Rozmowa”) |
| `context/changes/item-chat-below/plan.md`, `change.md`, `handoff.md` | rows ticked, status, this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat-below` |
| `pnpm lint && pnpm format:check` | clean |
| `next typegen && tsc --noEmit` | clean |
| Vitest full (last run after the final edit) | 227 files / 4234 tests (baseline 227/4233, +1) |
| `pnpm build` / `scripts/portal-local.sh smoke 3100` | OK / all PASS |
| `pnpm exec playwright test` (whole suite) | 124 passed (baseline 124, +0); existing item-page, item-chat, guest-access, signal-portal specs unchanged and green |
| `grep -rn "max-w-chat\|container-chat" src scripts` | empty; `scripts/ui-literals.test.ts` green |
| Deliberate break | `ChatJump` rendered without the `chat !== null` condition: the guest row of `item-body.test.ts` went red (1 failed, 4 passed), restored |
| Meta-check | the row proves the `ItemBody` condition only, not the page's role gate (`chatForRole` returns null for a guest; GA-E2 covers the page, its link assertion is Phase 4) |
| Ports 3100–3103 | empty after the run |

## 4. Next command

`/10x-tdd item-chat-below phase 2`

## 5. Open

- Human/visual rows: 1.6 `[human]` DESIGN-GAP 1 + 4 — blocks: S-03; 1.7 `[visual]` (owner with chat, guest, empty thread; 1280/1000/400 px; both themes) not done by this step; 3.9 `[human]`, 4.4 `[human]`; reviewer rows 3.7, 4.5, 4.6.
- DESIGN-GAP 1 (jump form and place) and 4 (full-width pane, 68ch text) are in code comments; `change.md` already records them as claims; no new gap.
- Known risks unchanged (`plan.md` § Known risks): scroll anchoring while unpinned, button vs the S-04 toast at 400 px, suite-wide `CHAT_DAILY_TURNS` headroom, scrollbar drag vs one delta.
- Phase 4 edits `playwright.config.ts` (new project `chat-below`) only.
- The `AGENTS.md` breakpoint sentence (`wide` two-column) is still stale: Phase 3 seam sweep.

## 6. Autonomous decisions

1. Commit message taken as proposed by the plan title. Stop after Phase 1 (orchestrator dispatches Phase 2).
2. `change.md` status set to `implementing`. Would change: the orchestrator owning status transitions.
3. The jump link has `self-start` so it does not stretch across the flex column; `gap-1` between text and the arrow. Would change: owner rejecting the form (row 1.6).
4. The `DESIGN-GAP 4` comment sits at the `LiveAnswer` question bubble in `chat-pane.tsx` and in the `MessageList` doc comment. Would change: a reviewer preferring one place.
5. No `[visual]` capture taken in this step (rows are not the implementer's).
