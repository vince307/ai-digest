# Visual review — `chat-share-obs-fixes`, 2026-11-16

Scope: plan row 5.6 (chat answer after a warning, paused until, busy, token rejected, disabled `no_token`/`api_key`/
`no_binary` on chat and share, share partial live and after refresh, uncertain after a failed send, draft not saved).
Screenshots: `../screenshots/` (12 captured states × 2 themes × 2 widths = 48 files, index in `../screenshots/README.md`).

## Method

- **Capture: Playwright, not Claude-in-Chrome**, as in the accepted `team-summary-share` gate (Chrome's screenshot tool
  cannot write the PNG files this gate commits). Repo `@playwright/test` Chromium, script in the scratchpad.
- **Server:** `pnpm build` + `scripts/portal-local.sh serve 3101` (visual port only), env as `playwright.config.ts` sets
  it (`SMTP_*` → the test-only sink on 3102, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`, `AI_DIGEST_CHAT_FAKE=1`,
  `AI_DIGEST_E2E_DIR`), `AI_DIGEST_ROOT` in fresh scratchpad roots seeded with `tests/e2e/support/engine-seed.ts` (never
  `data/`). `/api/health/ready` showed `chat=fake bin=missing` before every fake run and `chat=disabled reason=no_token
  bin=missing` for the disabled run; `portal-local.sh` unsets `CLAUDE_CODE_OAUTH_TOKEN` and `ANTHROPIC_API_KEY`.
- **States through the product**: the fake's `[e2e:warning]`, `[e2e:limit]`, `[e2e:auth]` markers; busy from two tabs
  of one session; the partial send through the sink's `SINK_REJECT_ADDRESS`. Network failures of a Server Action
  (G6, G7) were simulated test-side by Playwright aborting that one request (`next-action` POST whose body carries
  `recipientsText`); the uncertain row was set with the store functions `beginSend`/`finishSend`, as the S-05 gate did.
  The chat pause row was lifted between the four limit variants with the same delete `tests/e2e/support/chat-state.ts`
  does. No product code was edited for a state.
- **Copy-proven, not captured:** G3 `api_key` and `no_binary` (the run script unsets the key; a real token would be
  needed to reach `no_binary`), G2 on the share page (the fake's share reply has no auth branch). Cases in
  `../screenshots/README.md`. Busy, G6 and G7, which the plan allowed as copy-proven, were captured.
- **Comparison:** the board has no chat or share view (DESIGN-GAPs 8–10, 14); against `theme-values.md` tokens and the
  accepted shots of `context/archive/2026-11-16-team-summary-share/screenshots/` (07 uncertain, 11/11b disabled) and
  `context/archive/2026-11-15-item-chat/screenshots/`; copy against the G1–G7 table in `../change.md`.

## Findings

- **V1 — the saved history contradicted the token sentence (fixed, `21d8c9d`).** After an `[e2e:auth]` turn the live
  status said „Rozmowa niedostępna: subskrypcja odrzuciła token portalu.” but the answer's history line right above it
  (and after any reload) said the generic „Nie udało się dokończyć odpowiedzi.”, so after a refresh the owner lost the
  only sign of a rejected token (OB-116). The row stores `reason = 'auth'`; `chat-props.ts` now passes `reason` into
  `AnswerView` and `statusLine(status, hasContent, reason)` returns `TOKEN_REJECTED` for `error` + `auth`. New Vitest
  case in `status-copy.test.ts`; break (auth branch removed) → that case red, restored. All 48 shots after the fix.
- **Layout.** 1280 px: the pane keeps the accepted item-chat layout (summary left, „Rozmowa” card right), share composer
  as accepted in S-05. 400 px: everything stacks, shell with the theme switch and „Wyloguj”, no horizontal scroll in any
  shot (the script measured `scrollWidth` ≤ viewport on every capture).
- **Tokens.** Refusal blocks use the existing `bg-surface-raised` state block (02b); the uncertain block keeps
  `border-warning` (08); the failed-send line is `text-destructive` (08b); the partial block is the sent block's border
  with the counts line (06/07); live lines `text-text-muted`. No new colour or arbitrary value; `ui-literals` green.
- **States.** All 12 captured states show the planned sentence: G1 paused with „(do 22:14)” both live and in the state
  block after reload, composer disabled; G1 busy in the second tab; OB-111 warning answer complete with the composer
  open; G2 token sentence live and (after V1) in history; G3 `no_token` on both pages (share page: the draft stays,
  copy only, refusal line in the action row); G5 counts + refused list live, „Serwer odrzucił część adresów.” after
  refresh with only the accepted address and the Warsaw time; G6 uncertain block replaces „Wyślij” after the lost action
  (no extra failed line), draft branch shows the failed sentence; G7 sentence after the lost autosave.
- **Observations for owner row 5.7 (not blocking):** G7 „Nie zapisano szkicu…” is a muted status line in the action
  row, the same weight as „Szkic zapisany.” — easy to miss; a `text-destructive` line would match the failed-send line.
  In 08b the simulated network loss also failed the autosave the refresh triggered, so the action row shows the G7 line
  under the failed-send line (a real outage would do the same). The „Ostatnio:” chips grow with every address used
  (already noted at S-05).
- **Keyboard.** No new control in this slice: the paused and disabled states disable „Wyślij”; „Wyślij ponownie” stays
  behind its confirm (accepted in every 08 variant). Tab order and initial focus were not re-walked (unchanged since the
  S-05 gate, which checked them).

## Hand check of computed values

- **„do HH:MM” of the pause (02):** `chat.db` `chat_pause` row `until = 2026-11-16T21:14:39.000Z` (the fake's
  `resetsAt` = now + 3600 s, set at 20:14:39 UTC). November is CET = UTC+1, so 21:14 UTC → **22:14**; status and state
  block show „Rozmowa wstrzymana: limit subskrypcji (do 22:14).” ✓ (`warsawClock`, `hourCycle: h23`).

## Gate after the fix

`pnpm lint && pnpm format:check` OK; `next typegen && tsc --noEmit` OK; Vitest 113 files / 2419 tests (baseline 110 /
2320 → +3 / +99; +1 case over impl-review's 2418), `scripts/ui-literals.test.ts` included; `pnpm build` OK;
`scripts/portal-local.sh smoke 3100` `portal-local: ok`; `pnpm exec playwright test` 51 passed (baseline 47 + 4). Ports
3100–3103 free after.

VISUAL: PASS — 12 states (48 shots) in both themes at 1280 and 400 px, G3 api_key/no_binary and share auth copy-proven; history line contradicting the token sentence fixed (21d8c9d); pause end time hand-checked.
