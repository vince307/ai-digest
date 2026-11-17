# Screenshots — `usage-metering` visual gate (2026-11-17)

Playwright (the repo's `@playwright/test` Chromium, capture script in the scratchpad, never committed), standalone build
on the visual port 3101 (`scripts/portal-local.sh serve 3101`), the test-only SMTP sink on 3102, 1280 × 900 and
400 × 860. Login through the UI with the link read from the sink's mailbox. Theme: `localStorage` `ai-digest-theme` set
and the `html` class swapped in place (what the `<head>` script does before paint), so a transient state (a saved
message) is captured in both themes without a reload. Every capture asserted that the `html` class equals the theme and
that `scrollWidth` ≤ the viewport width: 44 shots, no horizontal scroll. Viewport shots with the state's region scrolled
to the middle. Engine roots seeded with `tests/e2e/support/engine-seed.ts` under the scratchpad (never `data/`). Chat runs
on the guarded E2E fake `query` (`AI_DIGEST_CHAT_FAKE=1`): every scripted answer reports 1 000 in + 200 out tokens and
0,01 USD, `[e2e:heavy]` 300 000 in, `[e2e:error]` an error result with no usage. Judgement: `../reviews/visual-review.md`.

Files: `<name>-{light,dark}-{desktop,mobile}.png`.

| # | State (plan row 6.4) | Name | How reached |
|---|---|---|---|
| 01 | Dashboard card: none | `01-dashboard-none` | fresh root, no `usage.db` |
| 02 | Dashboard card: data | `02-dashboard-data` | the chat turns of 04–07, then two `summarise` calls written through the engine's `recordCall` and one summary with a cost through the summary store (scratch helper), then `pnpm run build-digest` on the root (claims it into W47) |
| 03 | Dashboard card: unavailable | `03-dashboard-unavailable` | separate root whose `usage.db` has `user_version` 99 (a newer image's file; readiness `usage_db=DB_TOO_NEW`) |
| 04 | Pane meter: normal | `04-meter-normal` | third new thread, an ordinary question |
| 05 | Pane meter: unknown („—”) | `05-meter-unknown` | first new thread, question with `[e2e:error]` (the only call of the day, unmeasured) |
| 06 | Pane meter: `pool_thread` refusal | `06-meter-pool-thread` | second new thread, `[e2e:heavy]` (300 200 > 200 000) |
| 07 | Pane meter: `pool_day` refusal | `07-meter-pool-day` | day pool lowered to 250 000 in `/settings` (09), item page reopened on the normal thread |
| 08 | `/settings` „Pula czatu”: default | `08-settings-pool-default` | fresh root, no `settings.db` („Rozmiary wbudowane.”) |
| 09 | `/settings` „Pula czatu”: saved | `09-settings-pool-saved` | day pool 250 000 → „Zapisz pulę” |
| 10 | `/settings` „Pula czatu”: out of range | `10-settings-pool-out-of-range` | browser validation off, thread pool 5 → „Zapisz pulę” (server refusal) |
| 11 | Pane meter: store fault (extra) | `11-meter-unavailable` | the root of 03, item page |

No board or kit frame exists for these surfaces (change.md DESIGN-GAP usage-metering, 17 and 18); the comparison is
the accepted shell of `context/archive/2026-11-14-portal-theme-refresh/screenshots/` and the `/settings` shots of
`context/archive/2026-11-17-filters-prompts-model/screenshots/`.
