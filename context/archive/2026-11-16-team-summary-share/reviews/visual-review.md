# Visual review — `team-summary-share`, 2026-11-16

Scope: plan row 5.6 (entry link, generating, draft, regenerate confirm, invalid address, cap, SMTP unconfigured, sent,
uncertain, disabled, no complete answer, unavailable) plus the handoff's check that the preview stays a light canvas in
the dark theme. Screenshots: `../screenshots/` (14 states × 2 themes × 2 widths = 56 files, index in
`../screenshots/README.md`).

## Method

- **Capture: Playwright, not Claude-in-Chrome**, as in the accepted `item-chat`, `portal-audit-fixes` and
  `portal-theme-refresh` gates: Chrome's screenshot tool returns the image to the agent only and cannot write the PNG
  files this gate commits. Repo `@playwright/test` Chromium, script in the scratchpad.
- **Server:** `pnpm build` + `scripts/portal-local.sh serve 3101` (visual port only), env as `playwright.config.ts` sets
  it (`SMTP_*` → the test-only sink on 3102, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`, `AI_DIGEST_CHAT_FAKE=1`,
  `AI_DIGEST_E2E_DIR`), `AI_DIGEST_ROOT` (session) and `AI_DIGEST_ENGINE_ROOT` in fresh scratchpad roots seeded with
  `tests/e2e/support/engine-seed.ts` (never `data/`). `/api/health/ready` showed `chat=fake` before any generation;
  `portal-local.sh` unsets `CLAUDE_CODE_OAUTH_TOKEN` and `ANTHROPIC_API_KEY`. Restarts on the same root: without the
  mail variables (`config=invalid problems=MAIL_FROM,SMTP_HOST,SMTP_PASS,SMTP_PORT,SMTP_USER`), without the fake
  (`chat=disabled`); a second root with a non-SQLite `share.db` for „unavailable”.
- **States through the product**, except the three the step allows through the store: `uncertain` (the store's
  `beginSend` + `finishSend`) and the cap (8 extra rows through `createShare`/`finishGeneration`/`beginSend`/`finishSend`),
  both on the temporary root's `share.db`, and the unreadable file. No product code was edited for a state.
- **Comparison:** the board has no share view (DESIGN-GAP 14); against `theme-values.md` tokens, the accepted item-chat
  shots (`context/archive/2026-11-15-item-chat/screenshots/`, the pane and its refusal blocks) and the accepted item page,
  copy against `designs/docs/SCREENS.md` „Summarise and send” and DESIGN-GAPs 11–15 in `../change.md`.

## Findings

- **V1 — at 400 px the „Wróć do materiału” link squeezed the intro sentence into half the card (fixed, `55ed15b`).** The
  sentence was `flex-1` beside the link, so it wrapped to seven lines in ~190 px while the link sat alone on the right.
  Fix: `grow basis-64` on the sentence, so below ~400 px the link wraps under it (four full-width lines at 400 px), 1280 px
  unchanged. No literal, `ui-literals` green. All 56 shots were taken after the fix.
- **Layout.** 1280 px: the composer is one `Card`; subject 3/4 + language 1/4, recipients full width with „Ostatnio:”
  chips, editor and preview side by side from `xl` (50/50, SCREENS.md), action row below. 400 px: everything stacks in
  the SCREENS.md order (subject, language, recipients, editor, preview, actions), buttons wrap, the shell keeps the theme
  switch and „Wyloguj”, no horizontal scroll in any mobile shot. The item page with the entry link matches the accepted
  item-chat layout (link under the history, DESIGN-GAP 11).
- **Preview canvas.** In the dark theme the preview iframe is a white canvas with dark text and the blue source link
  (03, 06, 07 dark) — `PREVIEW_HEAD` holds; in light it is the same canvas inside a `border` frame.
- **Tokens.** `Card`, `Button` (primary „Wyślij”, outline copy/chips/„Zatrzymaj”, ghost „Wygeneruj ponownie”), `Input`,
  `Textarea`, `FilterSelect`, `text-text-muted`; `border-warning` for uncertain (07), `text-destructive` for the alert
  line (05, 08) with the recipients field outlined red on the invalid address only; disabled „Wyślij”, locked fields
  after a send (06) and the disabled language select (11b) are visibly dimmed in both themes.
- **States.** All twelve named states render as planned: the link only with a complete answer (01) and not when the chat
  is disabled (11c, plan § „Entry link”); generation auto-starts from the link (02); „Przekazano do wysyłki” with the
  recipients, the Warsaw time and the „nie jest to potwierdzenie dostarczenia” line, fields locked, „Wyślij” gone (06);
  the uncertain block replaces „Wyślij” with „Wyślij ponownie” behind a confirm (07); SMTP note names the missing
  variables only, never values, and copy still works (10); refusal, no answer and unavailable use `EmptyState` with
  „Wróć do materiału” (09, 11, 12).
- **Keyboard.** Initial focus on `body` on the draft, sent and uncertain pages (never on „Wygeneruj ponownie” or „Wyślij
  ponownie”). Tab order on the uncertain page: shell → „Wróć do materiału” → subject → language → recipients → chips →
  editor → preview → „Wyślij ponownie” → copy buttons; on the sent page the locked fields are skipped. Visible outline on
  focus. Both actions that discard or repeat (regenerate after an edit, resend after uncertain) sit behind a confirm.
- **Observations for owner row 5.7 (follow-up, not blocking):** the disabled refusal reuses the chat copy, so the share
  page heading says „Rozmowa niedostępna” and the sentence repeats it („Rozmowa niedostępna: portal nie ma dostępu do
  subskrypcji.”, 11, 11b), while the generation end text says „Notatka niedostępna: …”; the „Ostatnio:” chips also list
  addresses already in the field (07, 08); the sandboxed preview iframe is a tab stop.
- **Not drawn:** the native `confirm` of „Wygeneruj ponownie” (04) — Playwright cannot screenshot a native dialog; its
  text was read from the dialog event in all four variants and the edit was kept after dismissing it.

## Hand check of computed values

- **Sent time in Warsaw (06):** `share.db` row 4 (thread 2) `sent_at = 2026-11-16T04:46:17.451Z`. November is CET =
  UTC+1, so 04:46 UTC → **05:46**, and the sent block shows „zespol@e2e.invalid, anna@e2e.invalid · 05:46” ✓
  (`formatWarsawTime`, hours:minutes).
- **Daily send cap (08):** `SENDS_PER_DAY` = 10, counted from `warsawDayStart(now)` = `2026-11-15T23:00:00.000Z` (16 lis
  00:00 CET). Rows with status `sending|sent|uncertain` and `send_started_at` ≥ that: 1 sent through the product (06) + 1
  uncertain (07) + 8 seeded = **10** (`select count(*)` on the root's `share.db` = 10); 10 ≥ 10 → `beginSend` answers
  `cap` and the composer shows „Dzienny limit wysyłek wykorzystany. Spróbuj jutro albo skopiuj treść.” ✓.

## Gate after the fix

`pnpm lint && pnpm format:check` OK; `next typegen && tsc --noEmit` OK; Vitest 110 files / 2320 tests (= impl-review;
contract baseline 96 / 2189 + 14 files / +131), `scripts/ui-literals.test.ts` included; `pnpm build` OK;
`scripts/portal-local.sh smoke 3100` `portal-local: ok`; `pnpm exec playwright test` 47 passed (baseline 41 + 6). Ports
3100–3103 free after.

VISUAL: PASS — 12 named states (+2 disabled variants, 56 shots) in both themes at 1280 and 400 px; mobile intro squeeze found and fixed (55ed15b); sent time and daily cap hand-checked; native regenerate confirm not drawable (text verified).
