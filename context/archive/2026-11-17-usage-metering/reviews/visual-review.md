# Visual review — `usage-metering`, 2026-11-17

Scope: plan row 6.4: the dashboard „Zużycie Claude” card (data, none, unavailable), the chat pane meter (normal, unknown,
`pool_thread` refusal, `pool_day` refusal), the `/settings` „Pula czatu” card (default, saved, out of range); light and
dark, 1280 and 400 px. Also captured: the pane meter on a store fault. Screenshots: `../screenshots/` (11 states, 44
files, index in `../screenshots/README.md`).

## Method

- **Capture: Playwright.** The accepted `filters-prompts-model` and `portal-landing-page` gates did the same, for the same
  reasons: the Claude-in-Chrome screenshot tool returns images, not files, and a desktop Chrome window does not reach
  400 px. Chrome was not used for a live look this time. The states needed two roots and a login per root, and
  Playwright covered every state.
- **Server:** `pnpm build` + `scripts/portal-local.sh serve 3101` (visual port only). The env is the one
  `playwright.config.ts` sets: `SMTP_*` point at the test-only sink on 3102, plus `PORTAL_LOGIN_EMAIL`,
  `PORTAL_PUBLIC_URL`, `AI_DIGEST_E2E_DIR` and `AI_DIGEST_CHAT_FAKE=1`. The roots live in the scratchpad and are seeded
  with `tests/e2e/support/engine-seed.ts`; `data/` and production were never used.
- **States reached through the product:**
  - turns in the pane, on the fake;
  - pool saves and refusals in `/settings`;
  - `build-digest` through the CLI.
- **Written by hand:** two inputs the portal cannot produce, both only in throwaway scratchpad roots:
  - the nightly `summarise` usage rows and a summary with a known cost (the E2E fake has no engine path; written
    through the engine's own `recordCall` and summary store);
  - a `usage.db` with `user_version` 99, a newer image's file, for „unavailable”.
- **Comparison:** no board or kit frame exists (DESIGN-GAP 17 and 18 in change.md). Checked against the DESIGN-GAP
  usage-metering description, decision 10 (refusal copy) and the accepted shell and `/settings` shots of the earlier
  gates.

## Findings: fixed on the branch

1. **Wrong Polish plural forms on the dashboard card.** The card read „3 wywołań”, „2 wywołań” and „1 nieudanych”:
   `figureDetail` knew only 1 versus everything else. A new pure helper `plPlural`/`countCalls` in
   `src/lib/usage-format.ts` now gives 1 / 2–4 (not 12–14) / the rest, and `UsageCard` uses it for the calls and
   „nieudane/nieudanych”.
   - Tests: a new case in `src/app/dashboard/usage-card.test.ts` (1, 3, 5, 12 and 22, plus the source list). It was red
     before the fix (2 failed) and green after. `src/lib/usage-format.test.ts` gained a helper case.
   - Commit `5f5f829`. Shots 02 are after the fix: „3 wywołania, 1 bez pomiaru”, „2 wywołania, 1 nieudane”.

## Findings: verified

- **Tokens only.** `scripts/ui-literals.test.ts` was green in the full Vitest run. The computed muted text matches the
  earlier gates' tokens:
  - light `rgb(95, 94, 117)` on the card `rgb(255, 255, 255)`;
  - dark `rgb(166, 165, 187)` on `rgb(22, 24, 36)`.

  The refusal block, warning and saved messages use the same tokens as the S-07 gate.
- **Contrast** of the meter, the card's notes and the pool hints (computed WCAG ratio): light 6.28, dark 7.33. Both are
  ≥ 4.5.
- **Layout, 1280:**
  - The card has three equal `StatTile`s, the 7-day source list and the note.
  - The meter is two muted lines between the refusal block and „Twoje pytanie”.
  - The pool card has two fields side by side, with the range under each.
- **Layout, 400:**
  - The tiles stack.
  - The meter's USD note wraps inside the pane.
  - The pool fields stack.
- **No horizontal scroll** on any of the 44 shots (`scrollWidth` = viewport).
- **Copy (Polish):**
  - The not-a-bill sentence is present everywhere a USD figure is: the card („Kwoty w USD to równowartość ceny API, nie
    rachunek: subskrypcja nie nalicza opłat za wywołanie.”, also in none and unavailable), the meter and the pool's
    „Dziś zużyto …” line.
  - The refusal copy matches decision 10 (DESIGN-GAP 17) word for word, with the size grouped since F4:
    - thread: „Ta rozmowa wykorzystała swoją pulę (200 000 tokenów). Zacznij nową rozmowę albo zwiększ pulę w
      Ustawieniach.” under „Pula rozmowy wykorzystana”;
    - day: „Dzisiejsza pula czatu wykorzystana (250 000 tokenów). Odnowi się o północy.” under „Pula czatu
      wykorzystana”.
  - Out of range: „Wartość poza dozwolonym zakresem.” Saved: „Zapisano pulę. Obowiązuje od następnej wiadomości w
    czacie.”
- **Unknown is never 0.** After an unmeasured error turn the meter reads „Ta rozmowa: — / 200 000 tokenów” and „Dziś: —
  / 1 000 000 tokenów, — (…)”.
- **Composer on a refusal:** the textarea stays editable and „Wyślij” is disabled (handoff decision 1 of impl-review).
- **Store fault:**
  - The card shows a single muted tile „Zużycie — Niedostępne”.
  - The pane shows „Zużycie: niedostępne.”
  - Readiness shows `usage_db=DB_TOO_NEW`.

## Hand check of computed values

Day pool on the dashboard and in the meter: „301 400 / 1 000 000”, „~0,02 USD · 3 wywołania, 1 bez pomiaru”. The rows of
the scratch `usage.db` (`source IN ('chat','share','preview')`, today):

| Turn | Outcome | Input | Output | Cache | USD |
|---|---|---|---|---|---|
| `[e2e:error]` | `error_result`, measured `none` | — | — | — | — |
| `[e2e:heavy]` | `ok` | 300 000 | 200 | 0 | 0,01 |
| ordinary | `ok` | 1 000 | 200 | 0 | 0,01 |

- Tokens: (300 000 + 200) + (1 000 + 200) + 0 = **301 400** ✓. The SQL sum over the file gave 301 400 too.
- USD: 0,01 + 0,01 = 0,02 → „~0,02 USD” ✓.
- Calls: 3, of which 1 unmeasured ✓.
- Last night: two `summarise` rows after the seeded daily run, (9 000 + 100) + (12 000 + 900 + 3 000) = **25 000** ✓,
  0,003 + 0,0421 = 0,0451 → „~0,05 USD” ✓, 1 not `ok` → „1 nieudane” ✓.
- Week: the only known `summaries.cost_usd` among the W47 digest items is 0,0421 → „~0,04 USD” ✓.

## Observations for owner row 6.5 (not fixed)

- At 1280 the „Dziś” tile value „301 400 / 1 000 000” wraps after the slash. The number itself never breaks (no-break
  spaces).
- The pool fields show „200000” ungrouped beside hints in grouped form („Od 10 000 do 5 000 000”). This is how a number
  input behaves.
- After a refused pool save the fields show the stored values again, as after a refused filters save (S-07 follow-up
  #14).
- When the day is unknown, „—” is followed by „— (równowartość ceny API, …)”: the dash and the note read a little
  oddly together.
- The store-fault journal line is `portal: usage_db=error | Error` with no code, while readiness names `DB_TOO_NEW`.
  This affects the journal only, not the UI.

## Gate after the fix

| Check | Result |
|---|---|
| lint, format, typegen + tsc | OK |
| Vitest | 149 files / 2854 passed (handoff 2852, +2) |
| build, smoke 3100 | OK |
| full Playwright | 66 passed (handoff 66, +0) |

Ports 3100–3103 were free afterwards.

VISUAL: PASS — usage card, pane meter and pool card, 11 states light + dark at 1280 and 400 px (44 shots); one discrepancy fixed (Polish plural forms on the card, 5f5f829); tokens only, contrast ≥ 6.28, no horizontal scroll, not-a-bill sentence on every USD figure, refusal copy = DESIGN-GAP 17.
