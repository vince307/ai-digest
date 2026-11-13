# Visual review — `owner-login-link` (S-01), 2026-11-13

Step: visual gate of run 2026-11-13-obsfix-s01, per `.claude/skills/10x-autonomous-run/references/visual-gate.md`.
Scope: plan row 3.7 — every login state at 1280 px and 400 px (profile § 9), the login mail, kit frames from profile § 6.
Screenshots and the state → file → width table: `../screenshots/README.md`.

## Setup

- Portal: `pnpm build` + `scripts/portal-local.sh serve 3101` with explicit `AI_DIGEST_ROOT` (scratchpad, a fresh root
  per server start), `PORTAL_PUBLIC_URL=http://127.0.0.1:3101`, `PORTAL_LOGIN_EMAIL` and the five SMTP names pointing at
  the test-only sink `tests/e2e/support/smtp-sink.ts` on 3104 (`NODE_TLS_REJECT_UNAUTHORIZED=0` for its self-signed
  certificate, as in `playwright.config.ts`). „Not configured” = a second start on 3101 with the SMTP names and
  `PORTAL_LOGIN_EMAIL` unset. No real SMTP, no `data/`, no `.env` value read or printed.
- Kit: a scratchpad copy of `designs/` (`npm ci`, `npm run dev -- -p 3102`), so `designs/` itself got no `node_modules`.
- Tools: Claude-in-Chrome (the preselected browser, own tab, closed at the end) for the live judgement — keyboard focus
  and computed styles on `/login` and on the kit sketch; Playwright for the PNG files at the exact widths (decision 1).

## Findings

| # | What | Where | Severity | Outcome |
|---|---|---|---|---|
| V1 | No visible keyboard focus on any `Button`: Tab reaches „Wyślij link logowania” (`:focus-visible` true) but computed `outline-style: none`. Tailwind 4 `outline-none` sets `--tw-outline-style: none`, which `focus-visible:outline-2` reads. The kit sketch has the same defect (`kit-login-focus-*.png`, no ring). Breaks `designs/DESIGN.md` „Focus: 2px accent outline, 3px offset” and SCREENS.md „visible focus” | `src/components/ui/button.tsx` `buttonVariants` | real | fixed `456b286`: `focus-visible:outline-solid` |
| V2 | After V1, the ring faded in from `currentColor` (the dark button text, `rgb(28,26,23)`) to the accent over 120 ms: `transition-colors` includes `outline-color`. A shot right after Tab showed a dark ring; 600 ms later the accent. DESIGN.md: focus outlines must not animate | same | real | fixed `456b286`: `focus-visible:transition-none`; the re-captured `02-`, `07-`, `09-*` shots, taken right after Tab, show the accent ring |
| V3 | A used link showed „Potwierdź logowanie do AI Digest.” and an active „Zaloguj” above „Ten link jest nieważny…”, while a link without token showed only the message; row 3.7 asks for one shared invalid state, and the button cannot succeed | `src/app/login/verify/confirm-form.tsx` `ConfirmForm` | real (minor) | fixed `456b286`: `confirmable` hides the confirm text and button when `reason === "invalid"`; `10-` and `11-*` now match |
| V4 | After the confirm action's client-side redirect to `/`, the first Tab lands on `<body>` (the focused button is gone) and the second on „Wyloguj”; a fresh load of `/` focuses „Wyloguj” on the first Tab | `src/app/page.tsx` | observation | not changed: normal browser focus behaviour after a soft navigation, one extra Tab; `09-*` taken after a fresh load |

The kit is left untouched (read-only); V1/V2 are noted in `change.md` § Design kit binding as a kit deviation.

## Judgement against the kit and the plan

- **Layout**: matches `LoginSketch` — one column `max-w-sm` (384 px at 1280, full width minus 16 px gutters at 400),
  `border-y py-8`, mark, „Wróć do czytelni” in the display face, „AI Digest · dostęp prywatny” muted. The kit's password
  label and field are absent by the PRD decision (change.md, conflict resolved). Messages sit below the control, as the
  kit's error does (below its only control; ours has no field, so below the button). Centred vertically; the kit frame
  sits in a gallery section, so its vertical position differs by design.
- **Copy** (Polish, as chosen in plan decision 9 / Phase 3 contract): „Wyślij link logowania”, pending „Wysyłanie…”
  (disabled, `isDisabled()` true at both widths), sent „Jeśli logowanie jest dozwolone, link jest już w drodze. Sprawdź
  skrzynkę — link działa 15 minut i tylko raz.”, throttled „Zbyt wiele próśb o link. Spróbuj ponownie za kilka minut.”,
  not configured „Logowanie nie jest skonfigurowane na serwerze.”, confirm „Potwierdź logowanie do AI Digest.” +
  „Zaloguj”, invalid „Ten link jest nieważny, wygasł albo został już użyty.” + „Poproś o nowy link”, shell „Wyloguj”
  top-right (ghost). Kit copy kept: „Wróć do czytelni”, „AI Digest · dostęp prywatny”. Each string read from the DOM
  (`#login-error`, `p[role=status]`, `#confirm-error`), not only from the image.
- **Login mail**: subject `=?UTF-8?Q?AI_Digest_=E2=80=94_link_logowania?=` = „AI Digest — link logowania”; HTML part:
  „Kliknij link, aby zalogować się do AI Digest:”, the link, „Link działa 15 minut i tylko raz. Jeśli to nie Ty
  prosiłeś o link, zignoruj tę wiadomość.” in the 640 px column (wraps cleanly at 400 px). Matches the P2 contract.
- **Tokens**: accent button, muted secondary text, destructive-coloured errors, accent ring — all from
  `src/app/globals.css` (`--ring: var(--accent)`); no raw colour seen.
- **Focus / keyboard**: after `456b286` every button shows the 2 px accent outline at 3 px offset instantly on Tab
  (`02-`, `07-`, `09-*`; Chrome check on `/login`: `rgb(213,172,115) solid 2px`). Initial focus is never on a
  destructive action (there is none; „Wyloguj” is not focused on load).
- **400 px**: no horizontal scroll on any state (`scrollWidth=400`), messages wrap inside the column, buttons full width.
- **Dark mode**: the portal is dark-only (`<html class="dark">`, same as F-01); the kit defines a light theme only as
  a gallery toggle, and the portal has no theme switch in this slice — no light capture.
- **Behaviour seen on the way**: a new link request retires the older unused link (`issueLoginToken`), the throttle
  answers the 4th request, „not configured” sends nothing (sink count unchanged), logout lands on `/login` and `/` then
  redirects there.
- **Numbers**: none in these views (no computed value to hand-check).

## Verification after the fix (`456b286`, observed in this step)

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 62 files / 1442 tests (baseline `bd96735` 58 / 1364: +4 / +78, unchanged by the fix) |
| `pnpm build` | exit 0 |
| `scripts/portal-local.sh smoke 3100` | 4 PASS + `portal-local: ok` |
| `pnpm exec playwright test` | 5 passed (baseline 1, +4) |
| Screenshots | all 33 PNG re-captured from the fixed build |

VISUAL: PASS — all eight row-3.7 states plus focus, after-logout and the login mail captured at 1280 and 400 px against the kit frames; three real discrepancies (invisible and animated focus ring from the kit Button, dead-link state showing a useless „Zaloguj”) fixed in `456b286`; copy acceptance stays with the owner (row 3.8)
