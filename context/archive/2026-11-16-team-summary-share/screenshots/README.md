# Screenshots — `team-summary-share` visual gate (2026-11-16)

Playwright (repo `@playwright/test` Chromium, capture script in the scratchpad, never committed), standalone build on the
visual port 3101, 1280 × 900 and 400 × 860, the viewport grown to the page height at both widths (a `fullPage` stitch
left the out-of-view preview `<iframe>` unpainted at 400 px, so it is not used). Theme from `localStorage`
`ai-digest-theme` (init script, or the theme switch's own class swap in place for the live generation); every capture
asserted that the `html` class equals the theme. Login through the UI with the link read from the test-only SMTP sink
(`tests/e2e/support/smtp-sink.ts`, port 3102). Engine roots seeded with `tests/e2e/support/engine-seed.ts` under the
scratchpad, never `data/`. Every generation went through the real route and adapter with the guarded E2E fake `query`
(`chat=fake` on `/api/health/ready`; `AI_DIGEST_CHAT_FAKE=1` + `AI_DIGEST_E2E_DIR`, root inside it, token unset by
`portal-local.sh`); every mail went to the sink. Each state has four files: `<name>-{dark,light}-{desktop,mobile}.png`.
All shots were taken after the fix `55ed15b`. Judgement: `../reviews/visual-review.md`.

| # | State (plan row 5.6) | Files | How reached |
|---|---|---|---|
| 01 | Entry link „Podsumuj i wyślij” under the history | `01-entry-link-*` | `/items/e2eVidClaim01`: a question through the pane, answer complete, reloaded with `?thread=` |
| 02 | Generating: „Generowanie notatki…”, live text, „Zatrzymaj” | `02-generating-*` | the entry link (auto-start), then „Wygeneruj ponownie” for each further variant; captured mid-stream |
| 03 | Draft: subject, language, recipients, editor + preview | `03-draft-*` | the same share page after „Szkic gotowy.”, reloaded |
| 04 | Edited + regenerate confirm | `04-regenerate-confirm-*` | an edit autosaved („Szkic zapisany.”), then „Wygeneruj ponownie”: the native confirm „Wygenerowanie od nowa odrzuci Twoje poprawki. Kontynuować?” was raised and dismissed in every variant (a native dialog is not drawn in a screenshot); the shot shows the edit kept |
| 05 | Invalid address | `05-invalid-address-*` | recipients `zespol@e2e.invalid, to-nie-adres`, „Wyślij” → „Niepoprawne adresy: to-nie-adres.” |
| 06 | Sent | `06-sent-*` | two valid recipients, „Wyślij” → one mail in the sink; reloaded („Przekazano do wysyłki”, Warsaw time) |
| 07 | Uncertain | `07-uncertain-*` | second thread's draft moved `draft → sending → uncertain` with the store functions `beginSend`/`finishSend` (scratchpad script), reloaded |
| 08 | Cap reached | `08-cap-*` | third thread's draft; 8 more `sent` rows written with `createShare`/`finishGeneration`/`beginSend`/`finishSend` (10 sends today); „Wyślij” → „Dzienny limit wysyłek wykorzystany…” |
| 09 | No complete answer | `09-no-complete-answer-*` | „Nowy wątek” (empty), then `/items/e2eVidClaim01/share?thread=<it>` |
| 10 | SMTP unconfigured (send disabled, copy works) | `10-smtp-unconfigured-*` | server restarted without `SMTP_*`/`MAIL_FROM`; third thread's draft; „Kopiuj Markdown” → „Skopiowano Markdown.” (clipboard permission granted) |
| 11 | Disabled: share page refusal | `11-disabled-*` | server restarted without the fake (`chat=disabled`); fourth thread (complete answer, no note) |
| 11b | Disabled: an existing draft (copy only, refusal line instead of „Wygeneruj ponownie”) | `11b-disabled-draft-*` | same server, third thread's draft |
| 11c | Disabled: no entry link in the chat pane (plan § 2 „Entry link”) | `11c-disabled-entry-link-*` | same server, `/items/e2eVidClaim01?thread=<fourth>` |
| 12 | Unavailable (bad `share.db`) | `12-unavailable-*` | a second seeded root (`AI_DIGEST_ENGINE_ROOT`) whose `data/share.db` is a text file; journal `portal: share_db=error \| SqliteError SQLITE_NOTADB` |
