# Screenshots — `filters-prompts-model` visual gate (2026-11-17)

Playwright (the repo's `@playwright/test` Chromium, capture script in the scratchpad, never committed), standalone build on
the visual port 3101, 1280 × 900 and 400 × 860. Theme from `localStorage` `ai-digest-theme` (init script); every capture
asserted that the `html` class equals the theme and that `scrollWidth` ≤ the viewport width (64 shots, no horizontal
scroll). Shots named `*-top`, `01-default`, `10-nav-on-sources` and `14-store-unavailable` are the whole page (viewport
grown to the page height, no `fullPage` stitch); the others are viewport shots with the state's control scrolled into
view. Engine roots seeded with `tests/e2e/support/engine-seed.ts` under the scratchpad (never `data/`); login through the
UI with the link read from the test-only SMTP sink (`tests/e2e/support/smtp-sink.ts`, port 3102). The preview uses the
guarded E2E fake `query` (`AI_DIGEST_CHAT_FAKE=1`, so the result names the model `e2e-fake`). Judgement:
`../reviews/visual-review.md`.

| # | State (plan row 6.4) | Files (`-{dark,light}-{desktop,mobile}.png`) | How reached |
|---|---|---|---|
| 01 | Default, no `settings.db` | `01-default`, `01-default-top` | fresh root, `GET /settings` |
| 02 | Unsaved edit | `02-unsaved-edit` | text typed into „Treść promptu” (counter „· niezapisane zmiany”) |
| 03 | Preview running | `03-preview-running` | unsaved edit, „Materiał do podglądu” = the seeded item, „Podgląd” (status „Generowanie podglądu…”, „Zatrzymaj”) |
| 04 | Preview done, side by side (stacked at 400) | `04-preview-done` | same run, „Podgląd gotowy. Nic nie zostało zapisane.” |
| 05 | Filters out of range | `05-filters-out-of-range` | browser validation off, 99999 → „Zapisz filtry” (server refusal) |
| 06 | Filters saved | `06-filters-saved` | 180 → „Zapisz filtry” |
| 07 | Model saved | `07-model-saved` | the other model → „Zapisz model” |
| 08 | Saved versions list | `08-versions-list` | two saves, then „Przywróć” on version 1 (version 3 „przywrócona z wersji 1”, aktywna) |
| 09 | Restore over an unsaved edit | `09-restore-confirm` | unsaved edit, „Przywróć” on version 2: inline question, focus on „Anuluj” |
| 10 | Nav entry on another page | `10-nav-on-sources` | `GET /sources` („Ustawienia” after „Źródła”) |
| 11 | Preview refused: budget | `11-preview-refused-budget` | 30 previews through `POST /api/settings/preview` on a separate root, then „Podgląd” |
| 12 | Preview refused: run active | `12-preview-refused-run-active` | root with the wrapper's `data/run-active` marker (`mode=daily started=<now>`) |
| 13 | Preview refused: disabled | `13-preview-refused-disabled` | portal served without the fake (no token, `portal-local.sh` unsets it) |
| 14 | Store unavailable (`too_new`) | `14-store-unavailable` | root whose `settings.db` has `user_version` 99 |
| 15 | No preview candidates | `15-no-candidates` | `engine-seed.ts <root> empty` |

No board or kit frame exists for `/settings` (change.md DESIGN-GAP S-07); the comparison is `designs/DESIGN.md`
§ Settings and the accepted shell shots of `context/archive/2026-11-14-portal-theme-refresh/screenshots/`.
