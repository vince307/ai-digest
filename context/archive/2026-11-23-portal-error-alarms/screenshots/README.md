# Screenshots — `portal-error-alarms`

Judgement: `../reviews/visual-review.md`. No package frame exists for these states (DESIGN-GAP: `designs/signal/` has no
landing error state, no refresh prompt in the share composer and no removal-failure line); neighbours used for the
judgement: `designs/signal/screenshots/landing-desktop.jpg`/`landing-mobile.jpg` (landing buttons and type) and the
accepted gate shots of `context/archive/2026-11-23-portal-client-errors/screenshots/gate/` (refresh prompt, „Usuń” dialog).

## `gate/` (visual gate, 2026-11-24, 20 files)

Playwright (the repo's `@playwright/test` Chromium, headless; a temporary spec and config, moved out of the repo after
the run, never committed) against the standalone build of `fd5d719` plus the two local edits below, on the visual port
3101; test-only SMTP sink on 3102 (login link only); the E2E engine seed and the scripted chat fake
(`AI_DIGEST_CHAT_FAKE=1`, engine root inside `AI_DIGEST_E2E_DIR`) under a temporary run dir, never `data/`; login
through the UI (`auth.setup.ts`). Theme through `localStorage` `ai-digest-theme`. Viewports: `1280` = 1280×900,
`400` = 400×860. Every file: no horizontal scroll (`scrollWidth <= clientWidth`), `<html>` theme class as named.

Local edits, uncommitted and reverted right after the capture (`git checkout --`; `git diff` empty afterwards):
1. `src/app/landing/product-preview.tsx`: a throw at the top of `ProductPreview` in the browser only, and only when
   `localStorage["vg-crash"] === "1"` (set by the capture for the logged-out contexts, so the login setup still saw the landing).
2. `src/app/sources/remove-source.tsx`: the `removeSourceAction` call replaced by the result `{ tone: "error", code: "unavailable" }`.

Every row exists as `-light` and `-dark`, at `1280` and `400`.

| State | Files | How reached |
|---|---|---|
| 4.6 Landing error boundary (logged out) | `landing-error-*` | edit 1, `GET /` without a session (proxy rewrite to `/landing`); document 200, boundary report `{kind:boundary, route:/, digest:none, build:none}` answered 204; `href="/login"` on „Zaloguj” asserted |
| 4.6 same, first Tab | `landing-error-focus-*` | as above, one Tab: focus ring on „Zaloguj” |
| 4.7 Share composer skew notice, draft kept (viewport) | `share-skew-*` | chat turn „Bramka wizualna” on `e2eVidClaim01` (fake answer), „Podsumuj i wyślij”, fake draft; then on each shot the action POSTs fulfilled 409 + `x-nextjs-action-not-found` (the route interception of `team-summary-share.spec.ts`), new Markdown typed; notice shown, editor value equal to the typed draft (`draft_kept=true` in all four) |
| 4.7 same, the composer card | `share-skew-card-*` | element shot of the region „Podsumuj i wyślij” |
| 4.8 Removal dialog `unavailable` | `remove-unavailable-*` | edit 2, `/sources`, „Usuń” on hollow.e2e.invalid, „Usuń bezpowrotnie”: „Lista źródeł jest niedostępna.” in the dialog, dialog open, focus on „Anuluj” |
