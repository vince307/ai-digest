# Handoff — `item-chat-below` (slice S-05)

Written by the `/10x-plan-review item-chat-below` step of run `2026-11-28-m3`: the plan is reviewed (PROCEED) and
fixed in place, no code yet. The next agent must not get wrong that the follow rule unpins on any **upward** scroll
or user intent (wheel up / touch / PageUp-ArrowUp-Home) and that the final follow is keyed on the live copy being
cleared, never on the thread id (`plan.md` § Critical Implementation Details, plan-review F1/F2).

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat-below`, cut from `main` at `b5cb325` (merge of #137, S-04) |
| Commits | 5 on the branch: change identity, research, plan, `docs(item-chat-below): plan review` (c2de727) and its handoff fix |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 26 (all `[ ]`; 4 phases: impl / tdd / impl / e2e) |
| Working tree | clean after the commit (five files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat-below/reviews/plan-review.md` | the review: 2 critical, 2 warnings, 2 observations, all triaged; ends `VERDICT: PROCEED` |
| `context/changes/item-chat-below/plan.md` | fixed: intent event + direction rule (F1), final follow on live cleared, hook `{ text, phase }` (F2), own Playwright project `chat-below` + serial + mouse over the article (F3), ≤3 turns and budget Known risk (F4); rows 2.1 and 4.1 retitled |
| `context/changes/item-chat-below/plan-brief.md` | decision table row „At the bottom” and Phase 4 row updated |
| `context/changes/item-chat-below/change.md` | `status: plan_reviewed` |
| `context/changes/item-chat-below/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat-below` (observed) |
| code reads | `item-body.tsx`/`.test.ts`, `chat-pane.tsx` (`[selected]` effect → `clearLive`, `onEnd` → `router.refresh`), `use-chat-stream.ts` (one `setLive` per delta, `start` returns early when busy), `composer.tsx` (`#chat-question`, „Zatrzymaj” no id), `primitives.tsx` `Card` `focusableHeading`, `action-message.tsx` `ActionToast` `z-50`, `app-shell.tsx` sidebar `nav:overflow-y-auto`, `globals.css` smooth scroll only on the landing, `e2e-query.ts`, `guards.ts` `CHAT_DAILY_TURNS` 30, `active-turn.ts` process slot, `playwright.config.ts` projects |
| `grep -E "^\s+[0-9]+ passed" .ci-local/5aff188…/e2e.log` | `124 passed (2.6m)` (row 4.5 cites a real line) |
| `grep -E "Tests .*[0-9]+ passed" .ci-local/5aff188…/gate.log` | the 4229 passed / 4 skipped (4233) line, ANSI-coloured (row 4.6) |
| e2e log turn count | 15 `chat_turn=`, 2 `share_generate=draft`, 1 `settings_preview=done` (budget headroom, F4) |
| `grep -c '^- \[ \]' plan.md` | 26 |
| lint / typecheck / unit / build / smoke / e2e | not run: review step, no code changed |

## 4. Next command

`/10x-implement item-chat-below phase 1`

## 5. Open

- Human checklist (Progress rows): 1.6 `[human]` DESIGN-GAP 1 + 4 — blocks: S-03; 3.9 `[human]` DESIGN-GAP 2 + 3 +
  instant scroll — blocks: S-03; 4.4 `[human]` VoiceOver; visual rows 1.7, 3.8; reviewer rows 3.7 (seam sweep),
  4.5/4.6 (CI at ship).
- Phase 4 edits `playwright.config.ts` (new project `chat-below` between `chromium` and `share`) — only that project.
- Known risks (`plan.md` § Known risks): scroll anchoring while unpinned (`use-answer-follow.ts`, ICB-E2); button vs
  the S-04 toast at 400 px (`ActionToast`); suite-wide `CHAT_DAILY_TURNS` headroom; a scrollbar drag can lose to one
  delta before its first upward frame.
- Follow-ups: Markdown answers deferred (justified in the review); `2026-11-13-item-browse-and-page` #7 and
  `2026-11-29-portal-feedback-overview` #1/#7 not fired.

## 6. Autonomous decisions

1. **PROCEED, not RETHINK.** The approach fits the code; the defects are in the follow rule's details and E2E
   isolation, fixable in place. Would change: a finding that the window cannot be the scroller (it is: `main` is not a
   scroll box).
2. **F1 fixed with intent listeners plus a direction rule**, rejected: a time-based grace after each programmatic
   scroll (timing-fragile) and smooth scroll with a `returning` state (the plan's `[human-review]` instant decision
   stands). Would change: an E2E flake showing intent events missing on some input.
3. **F3 fixed with an own project `chat-below`**, rejected: lowering `delayMs` (does not remove the slot race) or
   `workers: 1` globally (slows every local run). Would change: the E2E setup owner preferring another order.
4. **F4: at most three turns**, ICB-E2/E3 share one stream. Would change: a `budget` refusal in a later project.
5. **No product decision overturned**; the existing `[human-review]` entries (instant scroll, no sticky composer, 68ch
   text, jump form) keep their `[human]` rows 1.6 and 3.9.
