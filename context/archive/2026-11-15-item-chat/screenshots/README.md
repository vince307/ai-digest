# Screenshots — `item-chat` visual gate (2026-11-16)

Playwright (repo `@playwright/test` Chromium, script outside the repo), standalone build on the visual port 3101,
desktop 1280 × 900 (viewport grown to the page height, so the sticky sidebar is drawn as on screen) and mobile 400 × 860
(full page). Theme from `localStorage` `ai-digest-theme` (init script, or the theme switch's own class swap in place for
live states); every capture asserted the `html` class equals the theme. Login through the UI with the link read from the
test-only SMTP sink (port 3102). Engine roots seeded with `tests/e2e/support/engine-seed.ts` under the scratchpad, never
`data/`. Every turn went through the real route and adapter with the guarded E2E fake `query` (`chat=fake` on
`/api/health/ready`; `AI_DIGEST_CHAT_FAKE=1` + `AI_DIGEST_E2E_DIR`, root inside it, token unset by `portal-local.sh`).
Each state has four files: `<name>-{dark,light}-{desktop,mobile}.png`. Judgement: `../reviews/visual-review.md`.

| # | State (plan row) | Files | How reached |
|---|---|---|---|
| 01 | Item with no thread: starters, empty-history line (5.5) | `01-empty-item-*` | `/items/e2eVidClaim01` on the fresh seed |
| 02 | Same, thread list open: „Brak zapisanych wątków.” (4.5) | `02-empty-item-threads-open-*` | click on „Wątki tego materiału (0)” |
| 03 | Filled draft (5.5) | `03-draft-*` | click on the starter „Porównaj z tym, co robimy teraz” |
| 04 | Empty thread with starters (5.5) | `04-empty-thread-*` | „Nowy wątek”, then `?thread=<new>` |
| 05 | Saved thread: complete, stopped, interrupted answers, „Poprzednie wersje (1)” open, thread list closed (4.5) | `05-saved-thread-*` | four questions: one complete, one stopped with „Zatrzymaj”, one interrupted by a page reload mid-stream, one complete then „Wygeneruj ponownie” |
| 06 | Thread list open with the pinned thread (4.5) | `06-threads-open-pinned-*` | „Przypnij” on the saved thread, list opened |
| 07 | Inline rename (4.5) | `07-rename-*` | „Zmień nazwę” |
| 08 | Streaming: „Generowanie odpowiedzi…”, „Zatrzymaj”, thread actions disabled (5.5) | `08-streaming-*` | a question in a new thread, captured mid-stream (one turn per variant) |
| 09 | Complete, „Odpowiedź gotowa.” (5.5) | `09-complete-*` | the same turn after `done` |
| 10 | Stopped, „Generowanie zatrzymane.” (5.5) | `10-stopped-*` | new thread, „Zatrzymaj” mid-stream |
| 11 | Error, „Nie udało się dokończyć odpowiedzi.” (5.5) | `11-error-*` | new thread, question with `[e2e:error]` |
| 12 | No-context item with its saved thread (4.5) | `12-no-context-*` | `/items/e2eVidNoCap01` (seeded thread) |
| 13 | Run active (4.5) | `13-run-active-*` | marker `data/run-active` (`mode=daily started=<now>`) written in the seeded root, removed after |
| 14 | Paused live, „Rozmowa wstrzymana.” (5.5) | `14-paused-live-*` | new thread, question with `[e2e:limit]`; variants switched in place |
| 15 | Paused after reload, „limit subskrypcji (do 02:21)” (4.5) | `15-paused-*` | reload of the saved thread |
| 16 | Daily budget used, „Limit rozmów” (extra) | `16-budget-*` | second seeded root: 29 turns through `POST /api/items/<id>/chat` + the seeded thread = 30 |
| 17 | Disabled, „Nowy wątek” disabled (4.5) | `17-disabled-*` | server restarted without `AI_DIGEST_CHAT_FAKE` (`chat=disabled`) |

Not captured: the quiet-window state („przed zaplanowanym przebiegiem”): the accepted fake skips the windows by design
(`src/core/chat/guards.ts` `chatAvailability`), so it is reachable only with a real token or a clock change; code-reviewed
only (same block component and copy pattern as 13 and 15).
