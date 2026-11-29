# Handoff — `item-chat-below` (slice S-05)

Written by the visual-gate step of run `2026-11-28-m3`: the item page was captured on the branch build in 42 frames
(owner empty/with answers, guest, streaming scrolled up and pinned, the jump), verdict `VISUAL: PASS`, no code changed.
The next agent must not get wrong that rows 1.6, 3.9 and 4.4 stay `[human]` (the gate's three placement observations
feed them) and 4.5/4.6 are checked at ship from the ci-local logs.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat-below`, cut from `main` at `b5cb325` |
| Commits | plan commits, p1 `f4ed9ef`, p2 `3c6cbee`, p3 `285b733`, `00bc83c`, p4 `fbedf0c`, review fix `8f4c888`, docs commits, this step's `docs(item-chat-below): bramka wizualna`; `git log main..HEAD` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-28-m3/run-log.md |
| `change.md` status | `archived` by the ship step (`chore(archive): close item-chat-below`) |
| `## Progress` rows remaining | 5: 1.6 `[human]`, 3.9 `[human]`, 4.4 `[human]`, 4.5 and 4.6 `[reviewer] (CI at ship)` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat-below/reviews/visual-review.md` | the gate report: frames, DOM/keyboard checks, hand-checked values, kit comparison, observations, `VISUAL: PASS` |
| `context/changes/item-chat-below/screenshots/*.png` | 42 frames (`owner-top-jump-*`, `owner-empty-*`, `owner-thread-*`, `owner-jump-focus-heading-1280-dark`, `streaming-scrolled-up-*`, `streaming-pinned-*`, `streaming-after-jump-focus-stop-400-dark`, `guest-*`) |
| `context/changes/item-chat-below/screenshots/README.md` | method, root, env, table state × width × how reached |
| `context/changes/item-chat-below/plan.md` | rows 1.7 and 3.8 ticked with the gate reference |
| `context/changes/item-chat-below/handoff.md` | this file |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `pnpm build` (branch at `a09087e`) | OK |
| `/api/health/ready` on 3101 | `ready=yes`, `chat=fake bin=missing`, `engine_db=ok version=8/8` |
| Capture | Claude-in-Chrome, same-origin iframes 1280/1000/400 × 760, both themes; 42 frames; `scrollWidth` = frame width on every frame |
| Layout rects | pane under the article at the article's width at 1280 (968), 1000 (754), 400 (368) |
| Streaming scrolled up × 6 | button shown, „Zatrzymaj” below the fold, position held while text grew and after the end (`scrollY` before = after, 5/5) |
| Streaming pinned × 6 | no button, bottom distance 0, „Zatrzymaj” in view; 0 after „Odpowiedź gotowa.” |
| „↓ do najnowszej” pressed | bottom distance 440 → 0, focus „Zatrzymaj” |
| Hand-checks | answer text = `e2e-query.ts` `WORDS`; meter 2 400 / 9 600 / 10 800 / 12 000 / 14 400 tokens = n × 1200, USD n × 0,01; title = store row of `e2eVidClaim01` |
| Lint, typecheck, Vitest, smoke, E2E | not run: no code changed in this step (docs and PNGs only); last observed by impl-review (inherited, unverified here): Vitest 229/4256, E2E 128 passed |
| Ports | 3101 and 3103 empty after the step (servers stopped) |

## 4. Next command

none — shipped

## 5. Open

- Manual rows (human checklist): 1.6 `[human]` DESIGN-GAP 1 + 4 — blocks: S-03 (gate observations 2 and 3: heading
  lands ~15 px from the top after the jump; loose gap between „← Materiały” and „Rozmowa ↓” at 400 px); 3.9 `[human]`
  DESIGN-GAP 2 + 3 and instant scroll — blocks: S-03 (gate observation 1: „↓ do najnowszej” centred on the viewport, not
  the column, `chat-pane.tsx` jump button); 4.4 `[human]` VoiceOver; 4.5, 4.6 `[reviewer] (CI at ship)` (job `e2e`
  `128 passed`, job `gate` `(4256)`).
- Follow-ups: `follow-ups/review-fixes.md` #1 (F2, `chat-pane.tsx` `onThread`/`onEnd`; not reproduced in this gate:
  five scrolled-up runs kept `scrollY` across the end) and #2 (F5, `answer-follow.ts` `reduceFollow`), triggers unchanged.
- Button vs toast (row 3.8): not reachable through the product during a turn (thread actions disabled while busy,
  success via `announce`); code-reviewed only (`z-40` under the toast's `z-50`).

## 6. Autonomous decisions

0. Ship step: archived despite 5 open Progress rows (1.6, 3.9, 4.4 `[human]` — a post-run checklist, not a
   blocker; 4.5/4.6 `[reviewer] (CI at ship)` ticked from the ci-local logs after the push). The archive's SHA-repoint
   offer declined (step prompt). Restated triggers: F2 — S-03 or any edit of `chat-pane.tsx` `onThread`/`onEnd`, or the
   owner reporting a jump to the top; F5 — the owner reporting a pull back to the end after a scrollbar drag.
   Would change: the owner asking for rows 1.6/3.9 before merge.

1. Captured with Claude-in-Chrome and same-origin iframes (the worked example's method) rather than the Playwright
   fallback: the extension answered at once. Would change: the extension not answering.
2. „Empty thread” read as the owner's pane with no thread on the item (fresh seed: „Wątki tego materiału (0)”, „Nie ma
   jeszcze rozmów…”); „Nowy wątek” only clears the selection, so there is no separate stored empty thread to show.
   Would change: a product path that stores an empty thread.
3. The scroll-up was produced by a scripted `wheel` (negative `deltaY`) plus `scrollBy` in the frame, the signals the
   hook listens to, instead of a physical wheel over the iframe (timing within a ~6 s stream). Would change: the hook
   gaining another intent source.
4. No fix made: the three observations are placement choices that the plan already routes to the owner's `[human]`
   rows 1.6 and 3.9, not defects against the plan or the kit. Would change: the owner asking for column-centred
   placement or a scroll margin before ship.
5. Toast overlap left code-reviewed (not provoked through a hand-made state), as the gate forbids reaching states
   outside the product. Would change: a chat-pane action that raises a toast while a turn streams.
