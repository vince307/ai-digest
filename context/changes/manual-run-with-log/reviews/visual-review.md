# Visual review — `manual-run-with-log` „Ręczny przebieg” on `/`, 2026-11-17

Scope: plan row 4.10, states (a)–(l), plus the remaining refusal reasons (`schedule-unknown`, `cooldown`, `stale`),
`timeout`, the portal-side `busy` answer, the stale running state („Stan nieznany”) and keyboard focus. Each state was
captured in light and dark, at 1280 and 400 px. Screenshots: `../screenshots/` (21 states, 84 files, indexed in
`../screenshots/README.md`).

## Method

- **Claude-in-Chrome first (live look).** I used the preselected browser, never selecting or switching it, in my own
  tab, closed at the end. The session:
  1. I logged in on `127.0.0.1:3101` through the sink link.
  2. I clicked „Pobierz teraz”. The section showed „Czeka na serwer” and both buttons were disabled.
  3. `pickupRunning` moved it to „W toku”: the log opened with the start line `run: mode=manual kind=fetch id=… start`,
     and both buttons stayed disabled.
  4. `settleRun(done)` moved it to „Zakończono · 17 lis, 22:33”. The log showed the lines and the `exit=0` end line, and
     both buttons were enabled again. There was no reload: the page followed by itself.
  5. Across both transitions, the `role="status"` element was the **same DOM node** (`===` check in the page) and only its
     text changed. That is the polite live region announcing transitions, with the log outside it.
- **Playwright for the committed PNGs.** The Chrome screenshot tool returns images, not files, and a desktop Chrome
  window does not reach 400 px. This follows the same practice as the accepted `filters-prompts-model` and
  `portal-landing-page` gates.
- **Server.** `pnpm build` then `scripts/portal-local.sh serve 3101`. The engine root lives in the scratchpad, seeded
  by `tests/e2e/support/engine-seed.ts`, which also creates the empty `manual/` spool. States are set through the
  test-only `tests/e2e/support/manual-pickup.ts` (the wrapper's grammar from `deploy/manual-fixtures.ts`). Requests are
  written by the product's own buttons. No database write; never `data/`.
- **Comparison.** There is no board or kit frame for this section (change.md DESIGN-GAP 1–6). I checked against the
  kit's text sketch and interaction contract in `designs/docs/SCREENS.md` § Dashboard, and against the accepted shell of
  the theme-refresh gate.

## Findings — fixed on the branch

1. **Scheduled run: disabled buttons with no reason in the section.** With the wrapper's `run-active` marker present,
   both buttons were disabled and the section said nothing. The only explanation, „Trwa: Dzienny od …”, stands in the
   „Ostatnie przebiegi” card, a full screen above at 400 px (shot `18-scheduled-run-top`).
   - **Fix:** the section now shows the copy the owner already accepted (DESIGN-GAP 6, `REQUEST_REFUSAL_COPY.scheduled`)
     „Trwa przebieg z harmonogramu.” as a muted line under the helper. It comes from the new pure
     `scheduledNote(status)` in `src/app/dashboard/manual-copy.ts`, rendered in `manual-run.tsx`. It is null when not
     installed (that line already explains), and it is not repeated beside the same portal refusal.
   - **Proof, red first:** the new unit cases in `manual-copy.test.ts` failed before the fix (2 failed).
   - **E2E:** the `manual-run.spec.ts` scheduled-run case now also asserts the note.
   - **Deliberate break:** I removed the render line and ran `tests/e2e/manual-run.spec.ts` with its project chain. Only
     that case went red (`1 failed, 53 passed`). Restored. Meta-check: the E2E assertion is on the rendered text, so it
     proves the leaf renders it, not just the pure function.
   - **Commit:** `8ccd948`. All 84 shots are after the fix.

## Findings — verified

- **States and copy.** Every row-4.10 state renders the planned copy (`manual-copy.ts`; DESIGN-GAP 1–6 accepted by the
  owner, row 4.11):
  - „Czeka na serwer”, „W toku”, „Zakończono · …”, „Częściowo · …” and „Błąd · …”.
  - „Zobacz dziennik” on partial and failed; „Dziennik przebiegu” otherwise.
  - Five root refusals as „Odmówiono: <reason>”, and the portal's `busy` sentence in the warning colour.
  - „Serwer nie podjął żądania.”, „Stan nieznany”, and „Ręczne uruchamianie nie jest włączone na serwerze.”
  - Buttons are disabled for queued, running, not picked up, not installed and scheduled, and enabled for idle,
    terminal states, refusals and unknown (`actionsDisabled`).
- **Kit contract (SCREENS.md § Dashboard):**
  - Two distinct actions in a row.
  - The log disclosure is open after a start and on reload of a running run (`03`).
  - The log `<pre>` is max-height **256 px** (measured `h=256`, `scrollHeight=8058`, `overflow-y: auto`, so it scrolls).
  - Mono 13 px: `text-mono` = `0.8125rem`.
  - The text is copyable plain text.
  - Transitions are announced through `role="status"` only (the log is outside the region).
  - Failures stay visible with „Zobacz dziennik”.
  - A refresh reconnects, as the Chrome session and the `03` shots show.
- **Tokens only.** The `scripts/ui-literals.test.ts` check was green in the full Vitest run. Computed colours are the
  theme's:
  - light: muted `rgb(95,94,117)` (= `#5f5e75`), warning `rgb(143,90,0)`, focus outline `rgb(107,79,216)`;
  - dark: muted `rgb(166,165,187)`, warning `rgb(240,196,108)`, focus outline `rgb(185,166,255)`.
- **Contrast** (WCAG ratio against the nearest painted background, measured in every shot):

  | Element | Light | Dark |
  |---|---|---|
  | Status line, log text, summary | 16.92 | 14.93 |
  | Helper and muted notes (not installed, scheduled) | 6.28 | 7.33 |
  | Warning (`busy`) | 5.78 | 10.77 |

  All are ≥ 4.5. Disabled buttons are exempt.
- **No colour-only state.** Every state is a word in the status line or a sentence. The warning colour always carries
  text.
- **Focus visible.** Tabbing from the top lands on „Pobierz teraz” with a `solid 2px` accent outline in both themes
  (`20-focus-*`).
- **Touch targets.** Both buttons are 44 px high in every shot.
- **No horizontal scroll at 400 px** (`scrollWidth` ≤ viewport in all 84 shots). Long log lines scroll inside the
  `<pre>` (07 and 19 mobile), and the page does not.
- **No secrets.** The page HTML never contained the server's `SMTP_PASS` value (checked in all 84 shots). The log is
  rendered as text (React text node in `<pre>`). Masking is the wrapper's job (`manual_mask_cut`), and the portal shows
  only what the wrapper wrote.

## Observations (not fixed)

- „Stan nieznany” (a `running` state older than its bound) leaves both buttons enabled, as `actionsDisabled` decides:
  a dead run should not block a new one, and the wrapper's lock still refuses a parallel run.
- In the `busy` shot the warning „Poprzednie żądanie jeszcze trwa.” stands above „Czeka na serwer”, because the
  refusal line renders before the status line. This reads well, so I left it.
- Neither button is destructive (a click only queues a request), so where focus lands after a click was not checked.

## Hand check of computed values

1. **End time.** In the Chrome run, `settleRun` wrote `ended=1794951201`.
   - `TZ=Europe/Warsaw date -r 1794951201` gives `2026-11-17 22:33:21 CET` (UTC 21:33:21; November is CET, UTC+1).
   - The status line said „Zakończono · 17 lis, 22:33” ✓ (`formatWarsaw`, minutes truncated).
2. **Log height.** Shot 19's log has 1 start line, 398 lines, the truncation line and 1 end line, which is 401 lines.
   - The line height is 13 px × 1.54 = 20.02 px, and the padding is 2 × 16 px.
   - (8058 − 32) / 20.02 = 400.9 ≈ **401 lines** ✓, inside a box of 256 px.
3. **Contrast.** Light helper: L(`#5f5e75`) = 0.1172, so (1 + 0.05) / (0.1172 + 0.05) = **6.28** ✓ (the script's value).

## Gate

After fix `8ccd948`:

- lint + `format:check`: OK, after `prettier --write` of the new test.
- `next typegen` + `tsc`: OK.
- Vitest: 158 files, 3039 passed (impl review 3037, +2 new cases).
- `pnpm build` and `scripts/portal-local.sh smoke 3100`: OK.
- Full Playwright: 74 passed (impl review 74, +0; one assertion added to an existing case).
- Ports 3100–3103 free after.

VISUAL: PASS — „Ręczny przebieg”: 21 states × light + dark × 1280 and 400 px (84 shots), with every row-4.10 state and every refusal reason; one discrepancy fixed in `8ccd948` (a scheduled run disabled both buttons with no reason in the section); tokens only, contrast ≥ 5.78, focus visible, 44 px targets, no horizontal scroll, live region announces transitions, the log scrolls at 256 px and shows no secret.
