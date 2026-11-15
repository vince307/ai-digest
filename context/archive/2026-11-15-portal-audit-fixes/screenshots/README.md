# Screenshots — `portal-audit-fixes` visual gate (2026-11-15)

Playwright (repo `@playwright/test` Chromium, script outside the repo), standalone build on the visual port 3101,
desktop 1280 × 900 and mobile 400 × 860, full page. Theme from `localStorage` `ai-digest-theme` (init script); every
capture asserted `html` class equals the theme. Details and judgement: `../reviews/visual-review.md`.

| State | Dark (desktop · mobile) | Light (desktop · mobile) | How reached |
|---|---|---|---|
| Run summary, stale „Piątkowy” | `01-runs-stale-dark-{desktop,mobile}.png` | `01-runs-stale-light-{desktop,mobile}.png` | E2E seed root (`tests/e2e/support/engine-seed.ts`, Friday run ended 9 days ago) via `AI_DIGEST_ENGINE_ROOT` |
| Run summary, no stale mark | `02-runs-fresh-dark-*` | `02-runs-fresh-light-*` | copy of that root plus `record-run --mode friday` ended 2 days ago |
| `error.tsx` signed in on `/` | `03-error-overview-dark-*` | `03-error-overview-light-*` | temporary throw in `src/app/page.tsx` `Dashboard` (reverted, never committed) |
| `error.tsx` on `/login` (no session) | `04-error-login-dark-*` | `04-error-login-light-*` | temporary throw in `src/app/login/page.tsx` `NextField` (reverted) |
| `global-error.tsx` on `/login` | `05-global-error-dark-*` | `05-global-error-light-*` | temporary throw in a Suspense-wrapped child of `src/app/layout.tsx` (reverted); light recaptured after fix `3f30b81` |
| `global-error.tsx` signed in on `/` | `06-global-error-signed-in-dark-*` | `06-global-error-signed-in-light-*` | same layout throw, after `3f30b81` |
