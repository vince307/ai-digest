# Screenshots — `chat-share-obs-fixes` visual gate (2026-11-16)

Playwright (repo `@playwright/test` Chromium, capture script in the scratchpad, never committed), standalone build on the
visual port 3101, 1280 × 900 and 400 × 860, the viewport grown to the page height (no `fullPage` stitch). Theme from
`localStorage` `ai-digest-theme` (init script); every capture asserted that the `html` class equals the theme. Login
through the UI with the link read from the test-only SMTP sink (`tests/e2e/support/smtp-sink.ts`, port 3102). Engine
roots seeded with `tests/e2e/support/engine-seed.ts` under the scratchpad, never `data/` (four fresh roots: the chat's
daily budget of 30 turns per root). Every turn and note went through the real route and adapter with the guarded E2E
fake `query` (`chat=fake bin=missing` on `/api/health/ready`, token unset by `portal-local.sh`); every mail went to the
sink. Each state has four files `<name>-{dark,light}-{desktop,mobile}.png`. All shots were taken after the fix `21d8c9d`.
Judgement: `../reviews/visual-review.md`.

| # | State (plan row 5.6) | Files | How reached |
|---|---|---|---|
| 01 | Answer after a subscription warning (OB-111): complete, no pause, composer open | `01-warning-answer-*` | new thread, question with `[e2e:warning]` (allowed_warning event, then the full answer); status „Odpowiedź gotowa.” |
| 02 | Paused until (G1), live | `02-paused-until-*` | new thread, question with `[e2e:limit]` (rejected rate-limit event); status „Rozmowa wstrzymana: limit subskrypcji (do 22:14).”; the pause row was lifted between variants (as `tests/e2e/support/chat-state.ts` does) |
| 02b | Paused until (G1), after a reload: state block with the end time, „Wyślij” disabled | `02b-paused-until-reload-*` | the same page reloaded |
| 03 | Busy (G1) | `03-busy-*` | two tabs of one session: tab A streams an answer, tab B sends at the same time → route `error` `busy`; tab B shown („Trwa inna odpowiedź modelu. Spróbuj za chwilę.”) |
| 04 | Token rejected (G2), live line and the saved history line | `04-token-rejected-*` | question with `[e2e:auth]` (401 result) in the thread of 01 |
| 05 | Disabled `no_token` (G3) on the chat pane | `05-disabled-no-token-chat-*` | server restarted without the fake (`chat=disabled reason=no_token`), thread with a complete answer |
| 05b | Disabled `no_token` (G3) on the share page (`stateBlock` reuse) | `05b-disabled-no-token-share-*` | same server, that thread's draft |
| 06 | Partial send, live (G5): counts and the refused list | `06-partial-live-*` | new thread → answer → „Podsumuj i wyślij” → recipients `zespol-<ts>@e2e.invalid, rejected@e2e.invalid` (`SINK_REJECT_ADDRESS`, 550 at RCPT) → „Wyślij” |
| 07 | Partial send after refresh (G5): „Serwer odrzucił część adresów.” | `07-partial-after-refresh-*` | the same share URL loaded again |
| 08 | Uncertain after a failed send action (G6) | `08-uncertain-after-failed-send-*` | dark desktop first: the send action request aborted on the network by Playwright while the row was moved `draft → sending → uncertain` with the store functions `beginSend`/`finishSend` (scratchpad script, as the S-05 gate's 07); the composer refreshed and showed the uncertain block. Every variant (incl. a retake of the first) then: „Wyślij ponownie” → confirm accepted → that request aborted too → refresh → uncertain block, no `send_lost` line |
| 08b | Failed send action with the row still `draft` (G6 draft branch) | `08b-send-lost-draft-*` | recipients typed and autosaved („Szkic zapisany.”), then the send action request aborted → refresh → „Nie udało się wysłać wiadomości. Szkic i adresy zachowano.” |
| 09 | Draft not saved (G7) | `09-draft-not-saved-*` | the autosave request (`saveDraftAction`) aborted on the network by Playwright after an edit → „Nie zapisano szkicu. Zmiany są tylko w tej karcie.” |

Not captured, copy-proven by Vitest (unreachable in a test root without editing product code or `scripts/portal-local.sh`,
which unsets `ANTHROPIC_API_KEY` and `CLAUDE_CODE_OAUTH_TOKEN`):

| State | Proof |
|---|---|
| Disabled `api_key` (G3) | `src/app/items/[id]/chat/status-copy.test.ts` › „G3: the disabled sentence per reason” › `api_key`; `src/core/chat/guards.test.ts` › „chatAvailability carries the same reason in the same order” |
| Disabled `no_binary` (G3) | the same `it.each` › `no_binary`; `guards.test.ts` › „reports the reasons in the guard's order, with bin resolved independently” |
| Share page `auth` ending (G2 on share) | `src/app/items/[id]/share/status-copy.test.ts` › „says the token was rejected for an auth ending, like the chat” (the fake's share reply has no auth marker) |
