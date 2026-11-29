# Screenshots — `portal-feedback-overview` visual gate (rows 1.7, 3.7, 4.7, 2026-11-29)

Captured with Claude-in-Chrome (the browser selected at preflight) against the standalone build of the branch
(`pnpm build`, `scripts/portal-local.sh serve 3101`; rebuilt once after the fix `a004af5`). Three engine roots under the
session scratchpad, never `data/`, each seeded by `tests/e2e/support/engine-seed.ts`:

- **r1** — the E2E seed as is (sources steady ok, failing `failed`, hollow `empty`, fresh and gone-soon never fetched).
- **r2** — the same seed with four more never-fetched blog feeds in the root `sources.yaml` (the seed's fixture config
  file, not a database): seven problem sources.
- **r3** — the seed's `sources.yaml` and an empty `data/`, no engine database: the engine state „unavailable”.

Portal env as `playwright.config.ts` sets it (SMTP to the test sink `tests/e2e/support/smtp-sink.ts` on 3103,
`PORTAL_LOGIN_EMAIL=owner@e2e.invalid`, the chat fake). Every login went through the product („Wyślij link logowania”,
the link from the sink's mail file, „Zaloguj”); guest addresses are `*@e2e.invalid` fixtures.

Method (as in the `guest-access` gate): the Chrome viewport is 1512×773 and cannot be resized, so each frame is a
same-origin `<iframe>` of the exact width (1280, 1000 or 400) and 760 px high; desktop frames are cropped from the
screenshot, 400 px frames are the extension's zoom capture of the iframe. Theme from `localStorage` `ai-digest-theme`
before the iframe loads; `scrollWidth` equalled the frame width on every frame. Clicks were scripted inside the iframe
(`pointerdown` + `focus` + `click`, React-compatible value setter). Each toast frame was taken while the toast was
visible (well inside its 5 s).

| state | 1280 | 1000 | 400 | how reached |
|---|---|---|---|---|
| `/` problem sources (4) | `overview-problems-1280-{dark,light}`, `overview-problems-top-1280-dark` | `overview-problems-1000-{dark,light}` | `overview-problems-400-{dark,light}` | r1 as seeded |
| `/` more than 5 (7: 5 shown + „i 2 więcej”) | `overview-more-than-5-1280-{dark,light}` | `overview-more-than-5-1000-light` | `overview-more-than-5-400-{dark,light}` | r2 |
| `/` all OK („Wszystkie działają poprawnie”) | `overview-allok-1280-{dark,light}` | `overview-allok-1000-dark` | `overview-allok-400-{dark,light}` | r1 after removing the four problem sources on `/sources` |
| `/` engine unavailable (no card, no gap) | `overview-unavailable-1280-{dark,light}` | `overview-unavailable-1000-{dark,light}` | `overview-unavailable-400-{dark,light}` | r3 |
| `/settings` success toast „Zapisano filtry. …” | `settings-toast-1280-{dark,light}` | `settings-toast-1000-{dark,light}` | `settings-toast-400-{dark,light}` | „Zapisz filtry” with the shown values, button centred |
| `/settings` toast with the button at the viewport bottom | — | — | `before-fix-settings-toast-covers-button-400-dark` (evidence), `settings-toast-flipped-top-400-dark` (after `a004af5`) | button scrolled to the bottom edge, then pressed |
| `/settings` inline refusal „Wartość poza dozwolonym zakresem.” | `settings-refusal-1280-{dark,light}` | `settings-refusal-1000-dark` | `settings-refusal-400-{dark,light}` | min length 99999, form `noValidate` (the server's refusal) |
| `/settings` stale notice „Portal został zaktualizowany. …” | `settings-stale-1280-{dark,light}` | — | `settings-stale-400-{dark,light}` | the iframe's `fetch` answered the action POST with Next's skew reply (409, `x-nextjs-action-not-found`), as `action-skew.spec.ts` does |
| `/settings` recipients refusal list | `settings-recipients-refusal-1280-{dark,light}` | — | `settings-recipients-refusal-400-{dark,light}` | „dobry@e2e.invalid, nie-adres, zly@” |
| `/sources` add refusal | `sources-add-refusal-1280-{dark,light}` | — | `sources-add-refusal-400-{dark,light}` | „nie-url” |
| `/sources` after a confirmed removal (no toast by design) | `sources-removed-1280-{dark,light}` | — | `sources-removed-400-{dark,light}` | „Usuń” → „Usuń bezpowrotnie”; focus on the „Źródła” heading |
| `/guests` invite toast „Zaproszenie wysłane.” | `guests-invite-toast-1280-{dark,light}` | — | `guests-invite-toast-400-{dark,light}` | anna, bartek, celina, darek through the sink |
| `/guests` row toast „Gość wyłączony.” | — | — | `guests-disable-toast-400-dark` | „Wyłącz” on bartek |
| `/guests` inline refusals | `guests-refusal-invalid-1280-dark`, `guests-refusal-owner-1280-light` | — | `guests-refusal-exists-400-dark`, `guests-refusal-invalid-400-light` | „nie-adres”, the owner address, anna again |
| share page copy toast „Skopiowano Markdown.” | `share-copy-toast-1280-{dark,light}` | — | `share-copy-toast-400-light`, `share-copy-toast-flipped-top-400-dark` (button at the bottom edge) | a fake-chat thread on `e2eVidClaim01`, its draft; `navigator.clipboard.writeText` stubbed to resolve (the real one waited on a browser permission) |
| share page copy failure (inline) | `share-copy-failure-1280-dark` | — | `share-copy-failure-400-light` | `writeText` stubbed to reject |
| share page send refusal | `share-send-refusal-1280-dark` | — | `share-send-refusal-400-light` | recipients „nie-adres”, „Wyślij” |
