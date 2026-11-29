# Visual review — `item-chat-below` rows 1.7 and 3.8 (2026-11-29)

Visual gate step of run `2026-11-28-m3`, slice S-05. Subjects: the item page in one column (the chat pane under the
article, the jump „Rozmowa ↓” at the top, FR-019 / M3-04) and following a streaming answer with „↓ do najnowszej”.
Capture method, root and file list: `../screenshots/README.md`. Claude-in-Chrome (preflight browser), visual port 3101
only, standalone build of the branch at `a09087e`, engine root seeded by `tests/e2e/support/engine-seed.ts` under the
scratchpad, chat through the guarded E2E fake, SMTP to the test sink on 3103.

## Captured (42 frames)

| state | widths × themes |
|---|---|
| owner top of the page with the jump | 1280, 1000, 400 × dark, light |
| owner, no thread (empty pane) | 1280, 1000, 400 × dark, light |
| owner, thread with two answers | 1280, 1000, 400 × dark, light (+ composer end 1280 dark) |
| owner after the jump (heading focused) | 1280 dark |
| streaming scrolled up, „↓ do najnowszej” | 1280, 1000, 400 × dark, light |
| streaming pinned | 1280, 1000, 400 × dark, light |
| after „↓ do najnowszej” (focus „Zatrzymaj”) | 400 dark |
| guest item page | 1280 × dark, light (top and end); 1000 × dark, light; 400 × dark, light (+ end 400 dark) |

## DOM and keyboard checks (in the frame, not from the picture)

- Layout (row 1.7), `getBoundingClientRect` in the frame: the pane sits under the article and has its width at every
  width — 1280: article x 268 w 968 ends at 902, pane y 934 w 968; 1000: x 218 w 754, pane y 934; 400: x 16 w 368, article
  ends at 995, pane y 1027 w 368. `scrollWidth` = frame width (1280/1000/400) on all 42 frames, so no horizontal overflow
  at 400 px. The pane heading is the header-row variant (title, rule under it) like the accepted
  `2026-11-22-signal-portal` `detail-1280-*` chat card; question bubbles and answer text are bounded (68ch), controls
  and composer span the pane.
- Jump: owner frames carry `a[href="#chat"]`, the guest frames none (`jump: false`) and no `#chat-heading`; the guest
  nav is „Materiały” only. A click on the jump set `#chat`, focused `chat-heading` („Rozmowa”, visible focus ring) and
  brought it into view (heading at y 15).
- Streaming scrolled up (row 3.8), all six frames: „↓ do najnowszej” visible, fixed bottom-centre of the viewport
  (1280: x 571 w 138, y 700–744; 1000: x 431; 400: x 131–269, inside the 400 px frame), „Zatrzymaj” below the fold
  (y 1051 > 760, so the button cannot cover it), the position held while the text grew (bottom distance 440 → 464 after
  two more lines), and the page did not move when the turn ended (`scrollY` equal before and after the end on five of
  five measured runs — follow-up #1 (F2) was not reproduced here).
- Streaming pinned, all six frames: no jump button, bottom distance 0, „Zatrzymaj” in view (y 627–671 of 760) with the
  live text, „Generowanie odpowiedzi…” and the meter above it; bottom distance 0 again after „Odpowiedź gotowa.”.
- „↓ do najnowszej” pressed (400 dark): bottom distance 440 → 0, the button hides, `document.activeElement` is
  „Zatrzymaj” with its focus ring.
- Toast: the action toast region (`aria-label="Wynik akcji"`) was empty in every streaming frame. During a turn no
  chat-pane action can raise one (the thread picker's rename/pin/create are disabled while busy and report success
  through `announce`, failures inline), so the button-vs-toast overlap is not reachable through the product; by code the
  button is `z-40` under the toast's `z-50` (`chat-pane.tsx`, DESIGN-GAP 2 comment) — code-reviewed only.

## Hand-checked values

- Answer text vs the fake: `src/core/chat/e2e-query.ts` `WORDS` (20 words) joined with spaces is „To jest przykładowa
  odpowiedź testowa o tym materiale. Omawia narzędzia i workflow z transkryptu, bez żadnego wywołania Claude. Koniec
  odpowiedzi.” — the rendered answer (DOM `innerText` of „Historia wątku”) is the same string. `[e2e:long]` gives
  `LONG_LINES` „Linia N długiej odpowiedzi testowej.”, N = 1…40; the frames show those lines in order. Match.
- Meter: every scripted turn reports 1000 input + 200 output tokens and 0.01 USD (`usageFields`). After 2 turns:
  2 × 1200 = 2 400 tokens, ~0,02 USD („Ta rozmowa: 2 400 / 200 000”, „Dziś: 2 400 / 1 000 000 … ~0,02 USD”). During
  the 9th turn (8 completed): 8 × 1200 = 9 600, ~0,08 USD; 10th: 10 800, ~0,09; 11th: 12 000, ~0,10; 13th: 14 400,
  ~0,12. All match the frames.
- Title vs the store: `sqlite3 -readonly <root>/data/ai-digest.db "select id,title from items where id='e2eVidClaim01'"`
  → „E2E łańcuch dostaw agentów”, the page heading in every frame. Match.

## Against the kit and the accepted frames

- `designs/signal/screenshots/detail-dark.jpg` and the accepted `2026-11-22-signal-portal` `detail-*` frames put the chat
  beside the article; this slice moves it under the article on the owner's decision (M3-04 / FR-019), so the
  side-by-side layout is the intended departure, not a gap. Card, header row, bubble and „Claude” label styling, tokens
  and the sidebar/top bar are unchanged from the accepted frames; panels carry no shadow.
- The jump „Rozmowa ↓” uses the „← Materiały” link style (DESIGN-GAP 1, `[human]` row 1.6). „↓ do najnowszej” uses the
  outline button with the raised surface (DESIGN-GAP 2, `[human]` row 3.9).

## Discrepancies

None fixed; no code changed in this step. Observations for the owner rows (not defects):

1. „↓ do najnowszej” is centred on the viewport, not on the content column: with the sidebar (1000 and 1280) it sits
   left of the column's centre and covers the start of the answer lines behind it (it is a floating control over
   text). Placement is the plan's proposal (DESIGN-GAP 2) and belongs to `[human]` row 3.9.
2. After the jump „Rozmowa” the heading lands about 15 px from the viewport top with the card's top edge just above
   it; heading and focus ring are fully visible. A `scroll-margin-top` would show the card edge; cosmetic, left to row 1.6.
3. The gap between „← Materiały” and „Rozmowa ↓” (the link's 44 px touch height plus the column gap) reads a little loose
   at 400 px; within DESIGN-GAP 1 (row 1.6).

VISUAL: PASS — owner with chat (empty and with answers), guest without chat or jump, streaming scrolled up with „↓ do najnowszej” and pinned, and the jump at the top, at 1280/1000/400 in both themes: pane under the article at its width, no overflow at 400 px, the button never over „Zatrzymaj”, values hand-checked; three placement observations go to the [human] rows 1.6 and 3.9
