# Visual review — `item-chat`, 2026-11-16

Scope: plan rows 4.5 (thread list, saved answers, versions, rename, no-context, disabled, run-active, paused) and 5.5
(empty thread with starters, draft, streaming, complete, stopped, error, paused). Screenshots: `../screenshots/`
(17 states × 2 themes × 2 widths = 68 files, index in `../screenshots/README.md`).

## Method

- **Capture: Playwright, not Claude-in-Chrome**, as in the accepted `portal-audit-fixes` and `portal-theme-refresh`
  gates: Chrome's screenshot tool returns the image to the agent only and cannot write the PNG files this gate commits.
  Repo `@playwright/test` Chromium, the capture script in the scratchpad (never committed).
- **Server:** `pnpm build` + `scripts/portal-local.sh serve 3101` (visual port only), env as `playwright.config.ts`
  sets it (`SMTP_*` → the test-only sink `tests/e2e/support/smtp-sink.ts` on 3102, `PORTAL_LOGIN_EMAIL`,
  `PORTAL_PUBLIC_URL`, `AI_DIGEST_CHAT_FAKE=1`, `AI_DIGEST_E2E_DIR`), `AI_DIGEST_ROOT`/`AI_DIGEST_ENGINE_ROOT` in a fresh
  scratchpad E2E directory seeded with `tests/e2e/support/engine-seed.ts` (never `data/`). `/api/health/ready` showed
  `chat=fake` before any turn; `portal-local.sh` unsets `CLAUDE_CODE_OAUTH_TOKEN` and `ANTHROPIC_API_KEY`, so no turn
  could reach the subscription. Disabled state: same root, server without the fake (`chat=disabled`). Budget: a second
  seeded root via `AI_DIGEST_ENGINE_ROOT` (the session in `portal.db` under `AI_DIGEST_ROOT` survived the restarts).
- **Login:** through the UI (profile § 9): „Wyślij link logowania”, link from the sink's mailbox, „Zaloguj”;
  `storageState` reused.
- **States through the product only:** every turn, stop, regenerate, pin, new thread and rename through the pane; the
  interrupted answer by reloading mid-stream; run-active by the wrapper's marker file in the seeded root (the E2E spec's
  own method); the paused state last on its root (it leaves a one-hour `chat_pause`, handoff § 5). Nothing written to a
  database by hand.
- **Comparison:** the accepted `context/archive/2026-11-14-portal-theme-refresh/screenshots/08-item-page-*` (the item
  page this pane joins) and `theme-values.md` tokens. The board has no chat screen (DESIGN-GAP 8); behaviour and copy
  against `designs/docs/SCREENS.md` „Chat threads and generation”.

## Findings

- **V1 — the thread list and „Poprzednie wersje” had no disclosure marker (fixed, `d3d2cd5`).** Both `<summary>`
  elements carried `flex`, which drops the `list-item` display and with it the triangle, so neither looked expandable,
  unlike „Transkrypcja” on the same page (`item-detail.tsx`). Fix: `min-h-11 cursor-pointer py-3` (44 px target kept,
  no literal, `ui-literals` green). All 68 shots were taken after the fix (the first `01`–`03` were recaptured).
- **Layout.** 1280 px: the pane sits beside the item at `xl` in `max-w-chat` (26 rem), the item column keeps the
  accepted layout of `08-item-page-*` (same header, verdict badge, sections, tags, „Transkrypcja”). 400 px: the pane
  stacks below the item, full width inside the 16 px gutter; buttons wrap („Nowy wątek”, „Zmień nazwę”, „Przypnij” in
  one row; rename's input + „Zapisz” + „Anuluj” in one row); the shell keeps „Wyloguj” and the theme switch visible; no
  horizontal scroll in any mobile shot.
- **Tokens.** `Card`, `Button` (primary, outline, ghost), `Input`, `Textarea`, `text-text-muted`, `surface-raised`
  state blocks, `border` on the disclosures; both themes keep the accepted palette (violet accent on „Wyślij”, muted
  labels „Ty”/„Claude”). Disabled „Wyślij”/„Nowy wątek” are visibly dimmed in both themes.
- **States.** All named states render as planned: starters only in an empty thread (01, 04) and not while streaming
  (08); a draft from a starter (03); streaming text grows with „Generowanie odpowiedzi…” and „Zatrzymaj”, thread switch,
  new thread and pin disabled (08); the saved thread shows each answer status line (05); „Poprzednie wersje (1)”
  (05, 06); pinned thread first with „Przypięty” (06); refusal blocks for no context, run active, paused, budget,
  disabled (12, 13, 15, 16, 17) with the composer kept editable and „Wyślij” disabled; the single `role=status` line
  announces „Odpowiedź gotowa.”, „Generowanie zatrzymane.”, „Nie udało się dokończyć odpowiedzi.”, „Rozmowa
  wstrzymana.” (09, 10, 11, 14).
- **Keyboard.** No control takes initial focus; no destructive action exists in the pane (no delete); „Zatrzymaj”
  replaces „Wyślij” in place. „Zmień nazwę” does not move focus into the title field (follow-up F8).
- **Copy observations (follow-up F8, not blocking, owner row 5.7):** a paused answer with no text says „Zachowano
  otrzymany tekst.” (14); „Generowanie odpowiedzi…” appears twice while streaming (08).
- **Not captured:** the quiet-window state, unreachable with the accepted fake (it skips the windows by design);
  code-reviewed only: the same state block and copy pattern as run-active and paused.

## Hand check of computed values

- **Pause end in Warsaw time (15):** the `[e2e:limit]` question was sent at `2026-11-16T00:21:09.491Z`. The fake's
  `resetsAt` = ⌊(1 794 788 469 491 + 3 600 000) / 1000⌋ s = `2026-11-16T01:21:09Z`; `chat_pause.until` in `chat.db`
  reads `2026-11-16T01:21:09.000Z` ✓. Warsaw in November is CET = UTC+1, so 01:21 UTC → **02:21**, and the pane shows
  „Rozmowa wstrzymana: limit subskrypcji (do 02:21).” ✓ (`formatWarsawTime`, hours:minutes, seconds dropped).
- **Daily budget (16):** `CHAT_DAILY_TURNS` = 30, counted from the latest Warsaw midnight (16 lis 00:00 CET =
  2026-11-15T23:00Z). The budget root holds 30 user messages (`chat.db`: `user|complete|30`): 1 seeded thread
  (written 00:16:23Z, after that midnight) + 29 route turns; 30 ≥ 30 → the 30th POST answered `{"reason":"budget"}` and
  the pane shows „Limit rozmów — Dzisiejszy limit rozmów wykorzystany.” ✓.

## Gate after the fix

`pnpm lint && pnpm format:check` OK; `next typegen && tsc --noEmit` OK; Vitest 90 files / 2003 tests (= previous step,
+0; contract baseline 81 / 1811 + 9 files / +192); `pnpm build` OK; `scripts/portal-local.sh smoke 3100`
`portal-local: ok`; `pnpm exec playwright test` 33 passed (= previous step; baseline 26 + 7). Ports 3100–3103 free after.

VISUAL: PASS — 17 states (68 shots) of both [visual] rows in both themes at 1280 and 400 px; missing disclosure marker found and fixed (d3d2cd5); pause time and budget hand-checked; quiet-window state not reachable with the fake (code-reviewed).
