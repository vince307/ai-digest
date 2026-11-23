# Screenshots — `portal-client-errors`

Judgement: `../reviews/visual-review.md`. No package frame exists for these states (DESIGN-GAP: the Signal package
`designs/signal/` has no error page, no refresh prompt and no unreadable-summaries sentence); neighbours used for the
judgement: the gate shots of `context/archive/2026-11-22-signal-portal-settings/screenshots/gate/` (dialog, settings,
prompt editor) and `2026-11-22-signal-portal` (Przegląd).

## `gate/` (visual gate, 2026-11-23, 42 files)

Playwright (the repo's `@playwright/test` Chromium, headless; scratch script outside the repo, not committed) against
the standalone build of `72d6760` on the visual port 3101; test-only SMTP sink on 3102 (login link only); login
through the UI. Engine root: a throw-away copy of the E2E seed under the session scratchpad (never `data/`), with one
stored summary (`e2eVidSkim01`) overwritten by an invalid JSON `{"verdict":"skim"}` — the same shape as
`src/core/status/items.fixture.ts` `IDS.invalid`. The crash probe env (`AI_DIGEST_E2E_CRASH=1`, `AI_DIGEST_E2E_DIR`,
root inside it) was set only on that local server's command line. Theme through `localStorage` `ai-digest-theme`.
Viewports: `1280` = 1280×900, `400` = 400×860. `-card`/`-queue` are element shots of the named card. Every file: no
horizontal scroll (`scrollWidth <= clientWidth`), `<html>` theme class as named.

Every row exists as `-light` and `-dark`, at `1280` and `400`.

| State | Files | How reached |
|---|---|---|
| Server error, signed in („Kod błędu”) | `error-server-*` | header `x-ai-digest-e2e-crash: server` on `GET /`; report 204 `{kind:boundary, route:/, name:Error, digest:<n>}`, page code = report digest |
| Client error, signed in (no code line) | `error-client-*` | header `…: client` on `GET /`; report 204 with `digest:none` |
| Client error, logged out on `/login` | `error-login-anon-*` | no session, header `…: client` on `GET /login`; URL stays `/login`; report 204 |
| Server error, logged out on `/login` (extra) | `error-login-anon-server-*` | no session, header `…: server` on `GET /login` |
| Skew on the prompt editor, draft kept | `skew-settings-*` (viewport), `skew-settings-card-*` (card) | `/settings`, draft typed into „Prompt streszczania filmów”, action POST fulfilled 409 + `x-nextjs-action-not-found`, „Zapisz prompt” |
| „Usuń” dialog before the click (focus „Anuluj”) | `skew-sources-dialog-before-*` | `/sources`, „Usuń” on hollow.e2e.invalid |
| Skew inside the „Usuń” dialog (focus „Anuluj” after the fix) | `skew-sources-dialog-*` | same 409, „Usuń bezpowrotnie”; dialog stays open |
| Przegląd with „1 streszczenie nie da się odczytać” | `overview-*` (viewport), `overview-queue-*` (the „Kolejka” card) | `/` on the root above |
| „Wyloguj” reached by keyboard in the 400 px top bar | `overview-logout-focus-400-*` | `/`, Tab until „Wyloguj” |
