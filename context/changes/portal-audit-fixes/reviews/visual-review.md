# Visual review — `portal-audit-fixes`, 2026-11-15

Scope: plan rows 1.7 (error pages: `error.tsx` signed in on `/`, `error.tsx` on `/login`, `global-error.tsx`) and 4.6
(„Ostatnie przebiegi” with and without the stale „Piątkowy” mark). Screenshots: `../screenshots/` (24 files, index in
`../screenshots/README.md`), desktop 1280 × 900 and mobile 400 × 860, both themes, full page.

## Method

- **Capture: Playwright, not Claude-in-Chrome.** Chrome's screenshot tool returns the image to the agent only; it
  cannot write the PNG files this gate commits. The same fallback was used by the accepted
  `portal-theme-refresh` gate. Repo `@playwright/test` Chromium, a capture script in the scratchpad (outside the repo).
- **Server:** `pnpm build` + `scripts/portal-local.sh serve 3101` (visual port only), env as `playwright.config.ts`
  sets it (`SMTP_*` → the test-only sink `tests/e2e/support/smtp-sink.ts` on 3102, `PORTAL_LOGIN_EMAIL`,
  `PORTAL_PUBLIC_URL`), `AI_DIGEST_ROOT` and `AI_DIGEST_ENGINE_ROOT` under the scratchpad, never `data/`.
- **Login:** through the UI (profile § 9 flow): „Wyślij link logowania”, link read from the sink's mailbox, „Zaloguj”;
  `storageState` reused by the signed-in shots.
- **Run states:** `tests/e2e/support/engine-seed.ts <scratch root>` (its Friday run ended 9 days ago → stale); a copy of
  that root plus `pnpm run record-run --mode friday` ended 2 days ago (→ not stale). The server was restarted with
  `AI_DIGEST_ENGINE_ROOT` on each root; the session in `portal.db` survived the restart.
- **Error states:** temporary throws gated by an env name (`VISUAL_THROW=page|layout`), applied with a script, built once,
  then reverted with `git checkout --` before any commit: `src/app/page.tsx` `Dashboard` after `requireSession`,
  `src/app/login/page.tsx` `NextField`, and a Suspense-wrapped `await connection()` child in `src/app/layout.tsx` (a
  request-time throw in the root layout; a build-time throw would fail the build). The light capture of `05` before the
  fix showed `html.class="dark"`, which proves that state is `global-error.tsx` (it replaces the layout's `<html>`),
  not `error.tsx`. `git diff` after the revert shows no product change from the throws.
- **Comparison:** the accepted screenshots of `context/archive/2026-11-14-portal-theme-refresh/screenshots/`
  (`01-overview-full-*` for the dashboard, `09-not-found-*` for a card-only message page) and `theme-values.md` tokens;
  the board has no error page or stale line (DESIGN-GAP 8 and 9 of `change.md`).

## Findings

- **V1 — `global-error.tsx` ignored the stored theme (fixed, `3f30b81`).** It rendered `<html className="dark">` with no
  head script, so a light-theme owner saw the root-layout error page dark (first `05-*-light-*` capture:
  `html.class="dark"`). Fix: `<head><ThemeScript /></head>` plus `suppressHydrationWarning` (a server-rendered global
  error) and `useStoredTheme()` (the client-rendered one; the layout effect of `theme-toggle.tsx` extracted and shared,
  so `ThemeToggle` keeps the same behaviour). Recaptured: `05-*-light-*` and `06-*-light-*` assert `html.class="light"`.
  No literal colour; `scripts/ui-literals.test.ts` green.
- **Error page (`03`–`06`)** matches the card-only message pattern of the accepted 404 (`Card` + `EmptyState`,
  `font-display` title, muted body), with the primary `Button` „Spróbuj ponownie” and the shared underlined link style
  (same classes as `items/item-not-found.tsx`). No navigation, as planned (row 1.6: the boundary also serves `/login`).
  At 400 px the card fills the gutter, the button and link sit in one row, no horizontal scroll. Copy as DESIGN-GAP 8.
  No message, digest or path on the page.
- **Run summary (`01`, `02`).** Stale: the „Piątkowy” line keeps „Zakończono” with the success icon and adds the muted
  warning line „Brak nowszego przebiegu — zapis przebiegów mógł się zatrzymać” in the same detail-line pattern as
  „Powód:”/„Krok:” (DESIGN-GAP 9); fresh: the line has no detail rows. At 400 px the tag wraps under the date and the
  warning wraps inside the row. Same layout and tokens as the accepted `01-overview-full-*`.
- **Hand check of the stale rule** (`src/core/status/runs.ts` `isStale`, friday limit 8 × 86 400 000 ms): stale root
  Friday ended 6 lis 23:13, captured 15 lis ≈ 22:15 Warsaw → 8 d 23 h ≈ 215 h > 192 h → stale ✓; fresh root ended
  13 lis 23:13 → ≈ 47 h < 192 h → no mark ✓; Dzienny ended 15 lis 21:15 → ≈ 1 h < 30 h → no mark ✓ (both roots).
- **Contrast:** no new colour pair. The page uses `foreground`/`text-muted` on `surface`, `accent-foreground` on
  `accent` and `warning` on `surface-raised`, all ≥ 4.5:1 in both themes in the accepted table (`portal-theme-refresh`
  `visual-review.md` § Contrast).
- **Keyboard:** the only controls are „Spróbuj ponownie” and „Przegląd”; neither is destructive, no initial focus is set.
- **Observation O1 (follow-up F6, not a UI defect):** across 4–8 requests of the same throw the server printed Next's
  `⨯ Error` every time but one `portal: request_error … digest=<d>` line per distinct digest — Next calls
  `onRequestError` once per error digest per process. Recorded in `../follow-ups/review-fixes.md` F6.

## Gate after the fix

`pnpm lint && pnpm format:check` OK; `next typegen && tsc --noEmit` OK; Vitest 81 files / 1811 tests (= previous step,
+0); `pnpm build` OK; `scripts/portal-local.sh smoke 3100` `portal-local: ok`; `pnpm exec playwright test` 26 passed
(= previous step). Ports 3100–3103 free after.

VISUAL: PASS — both [visual] rows captured in both themes at 1280 and 400 px (24 shots); global-error ignoring the stored theme found and fixed (3f30b81), recaptured light; stale rule hand-checked.
