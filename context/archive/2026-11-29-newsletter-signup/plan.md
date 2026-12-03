# newsletter-signup Implementation Plan

## Overview

Slice S-07 of M-3 (PRD v4 US-03, FR-025 sign-up half, FR-028). A logged-out visitor signs up on the landing, confirms
by a mailed link and leaves by one link; the form has bot protection and caps; the owner sees the confirmed and
pending counts on `/settings` and removes one typed address. The list lives in a new separate store
`root/data/newsletter.db`. Unconfirmed sign-ups vanish after 7 days (prune on write plus a daily engine step). The
nightly backup gains `guests.db` and `newsletter.db`, opt-in behind a root-owned enable file, so the home device's pull
never breaks before the owner copies the new pull script. **Sending editions to subscribers is S-08**; this slice builds
the list, the door and the counts, and a public-form guard module that S-09 reuses.

Inputs: `research.md` (8 areas, proposed phases), `change.md` (decisions 1–10, DESIGN-GAPs 1–5, triggered
follow-ups), PRD v4, the step prompt. No `lessons.md` exists in the foundation folder (checked), so no lesson applies.

## Current State Analysis

- The landing newsletter block (`src/app/landing/newsletter.tsx` `Newsletter`) is a `<fieldset disabled>` with no
  `<form>`, no `name=`, a `type="button"` and a „Wkrótce” note; `src/app/landing/newsletter.test.ts` asserts that
  decision (OB-217) and `tests/e2e/signal-landing.anon.spec.ts` checks it in a browser.
- The landing graph may import only `ALLOWED` = `next/link`, `next`, `react`, `@/lib/client-error`
  (`src/app/landing/landing-imports.test.ts` `violations`); the page is static and reads no database.
- Logged-out reach (`src/proxy.ts` `proxy`): `OPEN_PATHS`, the `landingRewrite` of `GET|HEAD /`, the marked
  `/landing`, and `clientErrorOpen` (`POST /api/client-error`, `src/core/portal/gate.ts`). Everything else is a
  redirect or 401. `src/app/role-guard-scan.test.ts` keeps `OPEN_ROUTES`, `OPEN_PAGES`, `OPEN_ACTIONS` lists.
- Token model: 32-byte base64url, SHA-256 hex stored, spent by one atomic UPDATE (`src/core/db/portal-auth.ts`
  `issueLoginToken`/`consumeLoginToken`). No server secret exists.
- Separate-store pattern: `src/core/db/guests.ts` (`openGuestsWriter`, `withGuestsRead`, `pruneGuests`), own
  forward-only track, created by the first write, readers answer „absent” and create nothing.
- Caps: per-process `globalThis[Symbol.for(...)]` windows (`src/core/portal/client-error.ts` `CAPS`), persistent
  per-address/global counters (`src/core/db/guests.ts` `GUEST_LINK_LIMITS`). `readBoundedBody` is duplicated in four
  route files (`api/client-error`, `api/settings/preview`, `api/items/[id]/chat`, `api/items/[id]/share`).
- Mail: `src/core/mail/smtp.ts` `readTransportConfig`/`createTransport`; fixed-template model
  `src/core/mail/invite-mail.ts`; link origin `src/core/portal/config.ts` `readSessionConfig` (`PORTAL_PUBLIC_URL`).
  No-oracle door shape: `src/app/login/actions.ts` answers at once and mails in `after()`.
- Backup: `src/core/run-backup.ts` `runBackup` snapshots `ai-digest.db`, optional `chat|share|settings`, opt-in
  `usage` (`AI_DIGEST_BACKUP_USAGE=1`); `guests.db` is out (guest-access follow-up #1, `[human]` row 7.7). A newer
  optional store fails the whole snapshot (`src/core/db/backup.ts` `verifyCopy`, follow-up filters-prompts-model #8).
  The file sets are pinned twice: `deploy/systemd/ai-digest-run.sh` `SNAP_FILE_RE`/`SUMS_LINE_RE` and
  `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`.
- `/settings` has a 6-entry index (`src/app/settings/settings-sections.tsx` `SECTIONS`, kickers 01–06).

## Desired End State

- A visitor types an address on the landing, ticks consent and submits; the page says „Zgłoszenie przyjęte. Sprawdź
  skrzynkę i potwierdź zapis.” whatever the address's state. A mail „Potwierdź zapis” carries the confirm link and a
  „To nie ja — usuń” link. The confirm page shows a button; only its POST confirms. The unsubscribe page shows a
  button; only its POST deletes the row.
- Nothing joins the list without the mailbox's click; a GET of either page changes nothing.
- Every new open path is exact (path + method); every other method or neighbour path stays redirect/401.
- No address appears in any journal line or CLI line except the owner's own typed input echoed back to him in the
  removal dialog; tests prove it.
- `/settings` shows section 07 „Subskrybenci” with two counts and a removal by typed address (toast on success).
- `pnpm run newsletter counts|remove <address>|prune` is the CLI twin; the daily wrapper runs `newsletter prune`.
- `guests.db` and `newsletter.db` enter the nightly snapshot only after the owner creates `/opt/ai-digest/backup-people`
  (after copying the new pull script); until then snapshots are byte-for-byte the old file set.

Verify: the local gate per phase, the full E2E suite in phases 2, 3, 4 and 6 (baseline 128 + the new cases), the
installer container test and shellcheck in phase 5, and the `[reviewer] (CI at ship)` rows.

### Key Discoveries:

- `src/core/portal/gate.ts` `clientErrorOpen` is the one precedent of a logged-out write: exact path and method,
  checked in `src/proxy.ts` after `OPEN_PATHS`. The new predicate sits beside it.
- `next.config.ts` cannot set `Cache-Control` on a page (Next overrides it in production); the landing sets it in the
  proxy (`landingRewrite` branch). The two new pages take the same route: the proxy sets their headers.
- `guestRedirect` matches neither `/newsletter/*` nor `/api/newsletter/*`, so a signed-in guest reaches the pages.
- `deploy/systemd/ai-digest-run.sh` `read_proxy_file` is the root-owned-file check to copy (owner `root:root`, no
  group/other bits, regular file, not a symlink).
- `tests/e2e/support/mailbox.ts` link helpers hard-code `/login/verify\?…`; they need a path parameter.
- `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 <job>` (read in this step, sandbox disabled)
  shows `PASS: guests track in the image`, `PASS: editions track in the image` (image), `ALL PASSED`,
  `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer` (ops-check),
  `128 passed (2.8m)` (e2e) and `Test Files 232 passed (232)` (gate).

## What We're NOT Doing

- Sending editions to subscribers, `List-Unsubscribe`/RFC 8058 one-click headers, pauses between list mails (S-08).
  The unsubscribe route accepts the token only from its form field; a query-token one-click branch is S-08's.
- The „chcę testować” form (S-09). Only the shared guard module `src/core/portal/public-form.ts` is built for it.
- A CAPTCHA vendor, IP-keyed limits (`X-Forwarded-For` is client-settable), or a suppression list of unsubscribed
  addresses (an unsubscribe deletes the row, PRD „usuwany od razu”).
- A list of addresses in the portal (FR-028), a readiness line `newsletter_db=` (decision 10 of change.md), a new
  server secret, or a migration of `ai-digest.db` (its track stays 8).
- Backing up `editions.db`, `runs.db`, `portal.db`, `plan.db` (out by design; two-weekly-editions follow-up #5 re-check
  is recorded in runbook § 17).
- Refactoring the four existing `readBoundedBody` copies; the new routes use the shared one and the old copies become a
  follow-up (seam sweep).
- Enabling anything on the server: the enable file and the Pi copy are `[human]` rows.

## Implementation Approach

Store first (pure rules and temp-file rows lead), then the public door (gate predicate, routes, the two pages), then
the landing form, then the owner section, then ops/backup/docs with the seam sweep, then the browser proof. Each phase
is green on its own: the store and CLI work before any route exists; the door works by direct POST before the landing
form exists; the landing form only adds a client leaf posting to the existing route.

## Critical Implementation Details

- **Address-independent checks first.** In the sign-up the order is: content type, body size, JSON shape, config
  (transport variables and `PORTAL_PUBLIC_URL` read once; missing → `503 reason=config` for every address, before any
  store access — plan-review F2), Origin,
  honeypot, consent, address validity, process window, then in one store transaction: global mail cap (20/24 h) and
  pending cap (50) — both answer `429` for everyone — and only then the address lookup (new → insert + mail; pending
  under 24 h since its last mail → nothing; pending older → new confirm hash + mail; confirmed → nothing). The `202`
  is returned before `after()` sends the mail. Any reordering that puts a cap after the lookup is an oracle.
- **GET never mutates.** The two pages read only `searchParams` and render a form with a hidden `token` and a
  button; they import no `src/core` store module (an import guard test pins it). The POST routes answer `303` to
  `/newsletter/<page>?state=<word>` (no token in the redirect URL).
- **Headers.** The proxy sets `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer` on both page paths
  for every caller (logged-out and signed-in); the three routes set `Cache-Control: private, no-store` themselves.
- **Cache Components.** The pages read `searchParams` under `cacheComponents: true`; read
  `node_modules/next/dist/docs/01-app/` on dynamic `searchParams` and Suspense before writing them (the login verify
  page `src/app/login/verify/page.tsx` is the in-repo model). `after()` in a Route Handler:
  `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`.
- **Backup order.** The image change is harmless alone (no flag → old file set). The reinstalled wrapper passes the
  flag only when the enable file passes the root-owned checks, so the owner controls the moment the Pi must accept the
  new names.

## Phase 1: Newsletter store, rules, operations and CLI

Driver: tdd
Driver why: the store, the token/cap rules and the operations are absent, and temp-file and pure rows can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (new track, new CLI command). **`deploy/` affected: no.** No route, no UI. Nothing in the
portal calls the code yet.

### Changes Required:

#### 1. The track

**File**: `src/core/db/newsletter-migrations/0001_subscribers.sql` (new)

**Intent**: an optional database the previous image never names, created only by the first write.

**Contract**:
- `subscribers(id INTEGER PRIMARY KEY, address TEXT NOT NULL UNIQUE, state TEXT NOT NULL CHECK (state IN
  ('pending','confirmed')), consent_version TEXT NOT NULL, created_at TEXT NOT NULL, confirm_hash TEXT NOT NULL UNIQUE,
  confirm_expires_at TEXT NOT NULL, confirmed_at TEXT, unsubscribe_token TEXT NOT NULL UNIQUE, last_mail_at TEXT)`.
  `address` is the normalised form (`normaliseGuestAddress`).
- `signup_mails(id INTEGER PRIMARY KEY, subscriber_id INTEGER, sent_at TEXT NOT NULL)` (no address column; the
  per-address cap reads `subscribers.last_mail_at`, the global cap counts this table).
- `IF NOT EXISTS` throughout; a header comment as in `guests-migrations/0001`: ISO UTC text, fixed words, the address
  is the only personal datum and never leaves this file except in the confirmation mail to that address.

#### 2. The store

**File**: `src/core/db/newsletter.ts` (new), test `src/core/db/newsletter.test.ts` (new)

**Intent**: write and read the list with the `guests.ts` handle discipline.

**Contract**:
- `newsletterMigrationsDir`, `newsletterDbPath(root)` (`<root>/data/newsletter.db`), `openNewsletterWriter(root)`
  (creates the file), `withNewsletterRead(env, fn)` → `{ok:true,value} | {ok:false, state:"absent"|"busy"|"unavailable"}`
  (read-only, never creates or migrates), `closeNewsletterDbs()`.
- Constants: `CONFIRM_TTL_DAYS` 7, `SIGNUP_LIMITS = { perAddress24h: 1, global24h: 20 }`, `PENDING_CAP` 50,
  `SUBSCRIBER_CAP` 50, `NEWSLETTER_CONSENT_VERSION` (a date string, changes with the privacy sentence).
- `recordSignup(db, address, now)` → `capped | full_pending | quiet | mail { confirmToken, unsubscribeToken }` inside one
  `.immediate()` transaction, caps checked before the address lookup (Critical Implementation Details); prune first.
- `confirm(db, token, now)` → `ok | expired | unknown | full`: one `UPDATE … WHERE confirm_hash=? AND state='pending'
  AND confirm_expires_at > ?` with the `SUBSCRIBER_CAP` count in the same transaction; a second POST of a used token
  answers `ok` and changes nothing (the hash is kept after confirm).
- `unsubscribe(db, token)` → `ok | unknown` (`DELETE … WHERE unsubscribe_token = ?`).
- `removeByAddress(db, address)` → `ok | not_found`; `counts(db, now)` → `{confirmed, pending}` (pending counts only
  unexpired rows); `prune(db, now)` → `{deleted}` (pending past expiry, `signup_mails` older than 24 h).

#### 3. Operations and the confirmation mail

**File**: `src/core/newsletter/operations.ts` (new), `src/core/mail/newsletter-mail.ts` (new), tests beside them

**Intent**: the one entry for the routes, the owner action and the CLI (PRD FR-015), and a fixed-template mail.

**Contract**:
- `signup(env, input, deps)` → `{answer: "accepted"|"capped"|"unavailable", send?: () => Promise<SendResult>}`; the
  route returns `answer` at once and runs `send` in `after()`. `confirmSubscription(env, token)`,
  `unsubscribeSubscription(env, token)`, `removeSubscriber(env, typed)` → `ok|not_found|invalid|busy|failed`,
  `subscriberCounts(env)`, `pruneNewsletter(env)`. No operation logs or returns an address; tokens are length-guarded
  like `MAX_TOKEN_LENGTH` in `src/core/portal/login.ts`.
- `composeConfirmMail({to, confirmUrl, unsubscribeUrl})`: subject „AI Digest — potwierdź zapis na digest”, text + HTML,
  links `<PORTAL_PUBLIC_URL>/newsletter/confirm?token=…` and `/newsletter/unsubscribe?token=…`, CR/LF refused; the
  transport is `readTransportConfig` + `createTransport` like `src/core/guests/operations.ts` `sendInvite`.
  `DESIGN-GAP 5` comment (copy ours).
- The address normaliser is `src/core/guests/address.ts` `normaliseGuestAddress` (reused, not copied).

#### 4. CLI

**File**: `src/core/run-newsletter.ts` (new), `src/core/cli.ts`, `package.json`, test `src/core/run-newsletter.test.ts`

**Intent**: the emergency twin and the daily prune step's entry.

**Contract**:
- `pnpm run newsletter counts | remove <address> | prune`, lazy-imported like `guests`.
- Lines: `newsletter: counts confirmed=<n> pending=<n>` or `newsletter: counts store=absent`;
  `newsletter: remove result=<ok|not_found|invalid>`; `newsletter: prune deleted=<n> pending=<n> confirmed=<n>` or
  `newsletter: prune store=absent` (never creates the file). Store faults print `newsletter: <cmd> store=<busy|
  unavailable>[ | Name CODE]`.
- Exit 0 ok; 1 `remove` not_found/invalid; 2 usage, busy or a store fault. Same root rules as `fetch`.

#### 5. Image

**File**: `next.config.ts`, `scripts/image-smoke.sh`

**Intent**: ship the track in the portal bundle and the image.

**Contract**: `"src/core/db/newsletter-migrations/*.sql"` in `outputFileTracingIncludes["/*"]`; an image-smoke twin of
the guests check printing `PASS: newsletter track in the image`.

### Success Criteria:

#### Automated Verification:

- `newsletter.test.ts`: absent file → `absent` and the reader creates nothing; the first write creates the file and
  re-applying 0001 is a no-op; a newer `user_version` → `unavailable`; caps (per address 1/24 h quiet, global 20/24 h
  `capped`, pending 50 `full_pending`) are decided before the lookup (a confirmed address at the global cap is
  `capped` too); confirm `ok`, `expired` after 7 days, `unknown`, `full` at 50, repeat `ok` with no change;
  unsubscribe `ok` then `unknown`; prune deletes expired pending rows and old `signup_mails` only; a re-sign-up of a
  pending address after 24 h replaces the confirm hash (the old link answers `unknown`) and keeps the unsubscribe token.
- `operations.test.ts` and `newsletter-mail.test.ts`: answers per state, `send` absent when nothing is mailed, links
  built from `PORTAL_PUBLIC_URL`, CR/LF refused, missing transport → `unavailable`; an address-leak row runs every
  operation with `leak-probe@example.org` and asserts no returned field or captured log contains it.
- `run-newsletter.test.ts`: each subcommand's line and exit code, `store=absent` creates nothing, `remove` echoes no
  address (stdout and stderr grepped).
- Deliberate breaks, each turning a named row red and then restored, with the meta-check recorded in handoff §3: drop
  `confirm_expires_at > ?` from the confirm UPDATE; move the global cap check after the address lookup; let
  `withNewsletterRead` open through the writer.
- Gate: lint, typecheck, Vitest baseline (232 files / 4421 tests) + delta, build, smoke 3100; E2E skipped
  (`Full e2e in phase gate: no`).

#### Manual Verification:

- [reviewer] (CI at ship) ci-local image: `scripts/image-smoke.sh` prints the newsletter track line, twin of the line `PASS: guests track in the image` seen in `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 image` — regex `^PASS: newsletter track in the image$` in the merge sha's image log

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Public door — gate predicate, routes and the confirm/unsubscribe pages

Driver: tdd
Driver why: the open-path predicate, the shared guard and the route answers are absent, and gate/route rows can fail first.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (portal routes and pages). **`deploy/` affected: no.** A direct POST signs up; the mailed
links open working pages. The landing form is still the disabled one.

### Changes Required:

#### 1. The shared guard

**File**: `src/core/portal/public-form.ts` (new), test beside it

**Intent**: one module for every logged-out form (S-07 now, S-09 later).

**Contract**: `readBoundedBody(request, capBytes)`; `originAllowed(header, publicUrl, {required})`, compared with
`new URL(publicUrl).origin` (sign-up: required and equal, `null` refused — a same-origin `fetch()` is `cors` mode and
always sends the real origin; confirm/unsubscribe: a foreign origin refused, a missing one **or the literal `null`**
accepted, because the pages and Caddy's site header send `Referrer-Policy: no-referrer`, under which a browser's
native form POST carries `Origin: null` by the Fetch spec, so refusing `null` would break every real confirm and
unsubscribe — plan-review F1; the token is the capability there); `windowAllows(kind, now)` on the slot
`Symbol.for("ai-digest.portal.public-form")`, caps `{ newsletter: 10, newsletter_door: 60 }` per 10 minutes;
`honeypotFilled(value)`.

#### 2. Gate and proxy

**File**: `src/core/portal/gate.ts`, `src/proxy.ts`, `src/core/portal/gate.test.ts`, the proxy's test

**Intent**: open exactly five path/method pairs and nothing beside them.

**Contract**: `newsletterOpen(pathname, method)`: `POST` of exactly `/api/newsletter/subscribe`,
`/api/newsletter/confirm`, `/api/newsletter/unsubscribe`; `GET|HEAD` of exactly `/newsletter/confirm`,
`/newsletter/unsubscribe`. Checked in the logged-out branch next to `clientErrorOpen`. The proxy sets
`Cache-Control: private, no-store` and `Referrer-Policy: no-referrer` on both page paths for every caller.

#### 3. Routes

**File**: `src/app/api/newsletter/{subscribe,confirm,unsubscribe}/route.ts` (new), tests beside them

**Intent**: the three writes, each a thin shell over `src/core/newsletter/operations.ts`.

**Contract**:
- `subscribe` `POST`: `application/json` only (`415`), body ≤ 1 KiB (`413`), `{email, consent: true, website}`
  (`website` is the honeypot; filled → `202`, nothing stored, `reason=bot`), Origin (`403`), bad shape/consent/address
  (`400`), window or store cap (`429`), store fault or missing transport/`PORTAL_PUBLIC_URL` (`503`), else `202 {}`; the
  mail in `after()`. `Cache-Control: private, no-store`.
- `confirm` / `unsubscribe` `POST`: `application/x-www-form-urlencoded`, field `token`, body ≤ 1 KiB, foreign Origin
  refused (missing or `null` accepted, F1); answer `303` with a **relative** `Location` header set directly
(`new Response(null, {status: 303, headers: {location: "/newsletter/…"}})`, never `new URL(…, request.url)`: the
standalone server's loopback origin must not leak, plan-review F3) to `/newsletter/confirm?state=<ok|invalid|full|error>` /
  `/newsletter/unsubscribe?state=<done|error>` (`expired` and `unknown` both show `invalid`; `ok` and `unknown`
  unsubscribe both show `done`).
- Journal words (fixed, counts only; `rejected` = the SMTP server refused the recipient (nodemailer `rejected`/
  `EENVELOPE`), an outcome a visitor can choose and therefore never a fault; `failed` = transport, auth or connection,
  plan-review F4): `portal: newsletter_signup=<accepted|refused|capped|failed|rejected|unavailable>[ reason=
  <bad_type|too_large|bad_body|origin|consent|invalid|bot|window|global|pending|quiet|store|config>][ smtp=<code>]`,
  `newsletter_confirm=<ok|expired|unknown|full|failed|refused>`, `newsletter_unsubscribe=<ok|unknown|failed|refused>`,
  `newsletter_db=error | <Name CODE>`.

#### 4. Pages

**File**: `src/app/newsletter/{confirm,unsubscribe}/page.tsx` (new), `src/app/newsletter/newsletter-page.tsx` (new,
shared frame), `src/app/newsletter/newsletter-imports.test.ts` (new)

**Intent**: public pages that change nothing on GET.

**Contract**: with `?token=` a form `method="post" action="/api/newsletter/<kind>"` holding a hidden `token` and one
button („Potwierdź zapis” / „Wypisz mnie”); with `?state=` the state text; with neither the `invalid` text. Built from
the landing tokens and the `/login/verify` pattern; `DESIGN-GAP 2` / `DESIGN-GAP 3` comments (copy ours, proposed:
confirm ok „Zapis potwierdzony. Najbliższe wydanie przyjdzie we wtorek albo w piątek.”, invalid „Ten link wygasł albo
jest nieznany. Zapisz się ponownie na stronie startowej.”, full „Lista jest pełna. Spróbuj później.”, error „Nie udało
się. Spróbuj ponownie za chwilę.”; unsubscribe done „Adres usunięty. Nie dostaniesz więcej maili.”). The import guard
keeps `src/core/**` out of both pages' module graphs.

#### 5. Role-guard scan

**File**: `src/app/role-guard-scan.test.ts`

**Intent**: the scan knows the new public entry points by name.

**Contract**: `OPEN_ROUTES` gains the three `api/newsletter/*/route.ts`; `OPEN_PAGES` gains
`newsletter/confirm/page.tsx`, `newsletter/unsubscribe/page.tsx`; `OPEN_ACTIONS` unchanged.

### Success Criteria:

#### Automated Verification:

- `gate.test.ts`: the five pairs open; every other method on each of the five paths is closed; neighbours
  (`/newsletter`, `/newsletter/confirm/x`, `/newsletter/confirmx`, `/api/newsletter`, `/api/newsletter/other`,
  `/api/newsletter/subscribe/`) closed; `guestRedirect` returns null for the page paths. Proxy rows: logged-out GET of a
  page passes with both headers; `PUT /api/newsletter/subscribe` → 401; `GET /api/newsletter/subscribe` → 401.
- Route rows: every status of the subscribe contract; the same `202` body for new, pending, quiet and confirmed
  addresses; a missing transport or `PORTAL_PUBLIC_URL` answers `503` for a new and a confirmed address alike, with no
  store opened (F2); confirm/unsubscribe `303` with a relative `Location` (F3); a foreign Origin refused and a missing
  one and `Origin: null` accepted on the door, `Origin: null` refused on the sign-up (F1); `Cache-Control` on every
  answer.
- Address-leak row: every route and every journal word is driven with `leak-probe@example.org`; captured `portalLog`
  output never contains the address, its local part or its domain; a static grep of the new `portalLog` calls finds no
  `address`/`email` interpolation.
- `role-guard-scan.test.ts` and `newsletter-imports.test.ts` green.
- Deliberate breaks, red then restored, meta-check recorded: make `newsletterOpen` a prefix match; put the address
  into the `newsletter_signup` detail; answer `400` for a confirmed address.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (128) + 0.

#### Manual Verification:

- [visual] Confirm page in states ready (token present), ok, invalid (expired and unknown look the same), full, error; unsubscribe page in states ready, done, error; both themes, 1280 and 400 px, against the landing tokens and the accepted `2026-11-22-signal-landing` gate shots

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 3: The live landing form

Driver: impl
Driver why: a client leaf and copy over a finished route, with test rewrites around a known shape, not test-led logic.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (landing bundle). **`deploy/` affected: no.** The disabled block becomes a working form;
the landing still reads no database.

### Changes Required:

#### 1. Client copy and body builder

**File**: `src/lib/newsletter-signup.ts` (new), test beside it

**Intent**: the client-safe words the landing may import.

**Contract**: the kit strings from `designs/signal/dist/app.js` („Potwierdzenie zapisu otrzymasz e-mailem.”,
„Wysyłanie zgłoszenia…”, „Zgłoszenie przyjęte. Sprawdź skrzynkę i potwierdź zapis.”, „Nie udało się wysłać
zgłoszenia. Spróbuj ponownie za chwilę.”), ours under `DESIGN-GAP 1` (privacy sentence, proposed „Adres zapisuję
tylko po to, żeby wysyłać digest. Wypiszesz się jednym linkiem z każdego maila; niepotwierdzony zapis znika po 7
dniach.”; limit „Za dużo zgłoszeń. Spróbuj ponownie później.”; invalid „Sprawdź adres e-mail.”; noscript „Zapis
wymaga włączonego JavaScriptu.”), `signupBody(email, consent, website)`, `statusFor(httpStatus)`. Never imports
`src/core`.

#### 2. Form leaf

**File**: `src/app/landing/newsletter-form.tsx` (new, `"use client"`), `src/app/landing/newsletter.tsx`,
`src/app/landing/landing.css`

**Intent**: the only new client leaf beside `product-preview.tsx`.

**Contract**: `<form method="post" action="/api/newsletter/subscribe">` (the address never lands in a URL), named
email input (`required`, `type="email"`), required consent checkbox, honeypot `website` (visually hidden,
`tabIndex={-1}`, `autoComplete="off"`, `aria-hidden`), submit disabled in the server HTML and enabled on hydration,
`<noscript>` note; on submit `fetch` JSON with `credentials: "same-origin"`, status line `role="status"` with the four
states (idle note, sending, sent, refused/error), button disabled while sending. The „Wkrótce” note and its
`DESIGN-GAP` go. Styles scoped under `.signal-landing` with `--landing-*` tokens.

#### 3. Guards and tests

**File**: `src/app/landing/landing-imports.test.ts`, `src/app/landing/newsletter.test.ts`,
`src/app/landing/landing-css.test.ts`, `tests/e2e/signal-landing.anon.spec.ts`

**Intent**: replace the old OB-217 decision with its real point and keep the landing database-free.

**Contract**: `ALLOWED` gains `@/lib/newsletter-signup` by name. `newsletter.test.ts` asserts `method="post"`,
`action="/api/newsletter/subscribe"`, no `method="get"`, the required consent, the honeypot attributes, the disabled
server-rendered submit; keeps the `developera. <br/>` spacing case. `landing-css.test.ts` `unscopedSelectors` also
refuses `.signal-landing ~`/`+` and `@font-face`/`@property` (follow-up signal-landing O2), with rows. The
signal-landing newsletter case is rewritten (form enabled after hydration, consent required, honeypot not visible),
plus the F7 case (portal-error-alarms): the landing with the live form renders without `src/app/landing/error.tsx`, and
a routed `500` from the API shows the kit's error line.

### Success Criteria:

#### Automated Verification:

- `newsletter.test.ts`, `newsletter-signup.test.ts`, `landing-imports.test.ts`, `landing-css.test.ts` (new O2 rows),
  `scripts/ui-literals.test.ts` green.
- Deliberate breaks, red then restored, meta-check recorded: import `@/core/newsletter/operations` from the form leaf
  (landing-imports red); drop `method="post"` (newsletter.test red); drop `aria-hidden`/`tabIndex` from the honeypot.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 (the landing needle unchanged), full E2E baseline
  + 1 (the F7 case; the rewritten case replaces the old one).

#### Manual Verification:

- [visual] Landing newsletter section in states idle, sending, sent, refused (invalid address, limit), error, and with JavaScript disabled (button disabled, noscript note); both themes, 1280 and 400 px, against `designs/signal/screenshots/landing-desktop.jpg` / `landing-mobile.jpg`

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 4: Owner section „Subskrybenci” on /settings

Driver: impl
Driver why: a server-rendered section and one Server Action over a finished operation, following the pool-form pattern.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (portal). **`deploy/` affected: no.**

### Changes Required:

#### 1. View and props

**File**: `src/app/settings/settings-sections.tsx`, `src/app/settings/settings-props.ts`,
`src/app/settings/subscribers-section.tsx` (new), `src/app/settings/remove-subscriber.tsx` (new client leaf)

**Intent**: counts and removal by typed address; no address list (FR-028).

**Contract**: `SECTIONS` gains `{ id: "subscribers", label: "Subskrybenci" }`; `<Card kicker="07">` after the prompts.
`subscribersView` over `subscriberCounts` (absent store → zeros; fault → „niedostępne” plus one `newsletter_db=<word>`
line). Two `StatTile`s „Potwierdzeni” / „Oczekujący”, `aside` „limit 50”; an `Input` „Adres do usunięcia” and
`ConfirmDelete` (`name` = the typed address, shown only back to the owner), `useActionMessage("settings:subscribers")`,
`useRestoreFocus`, `guardAction(` literal first argument, toast on `ok`, inline refusal for `not_found`/`invalid`/
`busy`/`failed`. `DESIGN-GAP 4` comment (copy ours).

#### 2. Server Action

**File**: `src/app/settings/actions.ts`

**Intent**: the owner's removal through the same operation as the CLI.

**Contract**: `removeSubscriberAction` — `requireOwner()` first, then `removeSubscriber(process.env, typed)`, one
`portal: newsletter_admin=remove result=<ok|not_found|invalid|busy|failed>` line (no address).

#### 3. Tests

**File**: `src/app/settings/settings-sections.test.ts`, `settings-props.test.ts`, `settings-imports.test.ts`

**Intent**: counts of unavailable sections and the new view.

**Contract**: the all-unavailable count becomes 7, the ok-case count adjusts by the same rule; the props rows: absent →
zeros, busy → „niedostępne”, the line carries no address.

### Success Criteria:

#### Automated Verification:

- `settings-sections.test.ts`, `settings-props.test.ts`, `settings-imports.test.ts`, `role-guard-scan.test.ts` (the new
  action is guarded) and `scripts/ui-literals.test.ts` green.
- Action rows: guest and visitor refused before the operation; the journal line has fixed words only.
- Deliberate breaks, red then restored, meta-check recorded: drop `requireOwner()` from the action (role-guard-scan red);
  render the address in the result line.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0.

#### Manual Verification:

- [visual] `/settings` section 07 „Subskrybenci” empty (store absent, zeros), with counts, store unavailable („niedostępne”), the removal dialog, the toast and an inline refusal; the 7-entry index horizontal below 800 px; both themes, 1280 and 400 px (plus 1000 px), against the accepted `2026-11-22-signal-portal-settings` gate shots

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 5: Ops — retention step, backup opt-in, journal seam, docs and the seam sweep

Driver: impl
Driver why: shell, pinned ops lists and docs across many files whose tests are list updates around a known shape.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`runBackup`). **`deploy/` affected: yes** (wrapper, `ad-ops-root`, pull script);
reaches the server only by the ship's reinstall (`scripts/prod-reinstall-local.sh`).

### Changes Required:

#### 1. Backup in the image

**File**: `src/core/run-backup.ts`, `src/core/db/backup.ts`, `src/core/run-backup.test.ts`

**Intent**: include both people stores on request, and stop one newer optional store from failing the snapshot.

**Contract**: `data/guests.db` and `data/newsletter.db` are snapshotted only when the file exists and
`AI_DIGEST_BACKUP_PEOPLE=1`; `meta` `guests_user_version=<n> guests_guests=<n>` / `newsletter_user_version=<n>
newsletter_subscribers=<n>` (counts only), else `<name>_db=not_requested|absent`. Any optional store above its image
track is left out with `<name>_db=too_new` (follow-up filters-prompts-model #8; one row per optional file). The frozen
`OLD_SNAP_FILE_RE`/`OLD_SUMS_LINE_RE` rows prove an un-flagged snapshot still passes the old scripts.

#### 2. Wrapper

**File**: `deploy/systemd/ai-digest-run.sh`, `deploy/systemd/ai-digest-run.test.ts`, `src/core/run-notify-failure.ts`

**Intent**: the daily prune and the owner-gated backup flag.

**Contract**:
- `mode_daily`: `step newsletter-prune no no 120 newsletter prune` after `summarise`; any rc ≠ 0 of this step adds the
  advisory reason `newsletter-prune` (not the generic `<name>-exit<rc>`); `only_advisory_reasons` and
  `ADVISORY_REASONS` + `ADVISORY_SENTENCE` gain it together.
- `mode_backup`: `people_word` checks `$APP_DIR/backup-people` like `read_proxy_file` (root-owned, no group/other bits,
  regular file, not a symlink; content ignored) → `enabled|disabled|invalid`; prints `run: mode=backup people=<w>`;
  `STEP_EXTRA_ENV` gains `-e AI_DIGEST_BACKUP_PEOPLE=1` only for `enabled`.
- `SNAP_FILE_RE`/`SUMS_LINE_RE` gain `guests|newsletter`.

#### 3. Pull script, ops account and seam

**File**: `deploy/home/ai-digest-pull.sh` + test, `deploy/ops/ad-ops-root` + `ad-ops.test.ts`,
`deploy/engine-line-fixtures.ts`, `src/core/portal/journal-seam.test.ts`

**Intent**: accept the new names at home, show the words to the run, count real faults.

**Contract**: the pull `SUMS_LINE_RE` gains `guests|newsletter` (old and new snapshots pass). `ad-ops-root` `cmd_runs`
portal allow-list gains `newsletter_signup=|newsletter_confirm=|newsletter_unsubscribe=|newsletter_admin=|newsletter_db=`;
`cmd_status` prints `backup_people=<enabled|disabled|invalid>` after `backup_timer=` (the stub status string in
`ad-ops.test.ts` and the key loop of `deploy/ops/install-ops.test.sh` gain the key, plan-review F5).
`PORTAL_ERROR_EREs.fault` and the wrapper's copy of the fault ERE gain `newsletter_db=error` and
`newsletter_signup=failed` (never `rejected`, F4) with seam rows from real line builders, one row proving a `rejected`
line is not counted.

#### 4. Docs and the seam sweep

**File**: `AGENTS.md`, `deploy/README.md` §§ 15–17, `context/changes/newsletter-signup/follow-ups/review-fixes.md`

**Intent**: every new command word, route, line token and flag documented where the code is.

**Contract**: AGENTS.md: the store, the open paths, the landing form and `ALLOWED`, section 07 (index of 7), the CLI
`pnpm run newsletter`, the journal words, `AI_DIGEST_BACKUP_PEOPLE`, the normaliser shared by guests and newsletter.
Runbook § 15 (daily step, advisory reason), § 16 (journal words, open paths, headers), § 17 (people backup: copy the
pull script first, then the enable file; file list; restore of both files; `editions.db`, `runs.db`, `portal.db`,
`plan.db` stay out by design). Follow-ups file: the four duplicated `readBoundedBody` copies, any gap found.

### Success Criteria:

#### Automated Verification:

- `run-backup.test.ts`: flag + files → both in the snapshot and `meta`; no flag → `not_requested`, file set and
  `SHA256SUMS` match the frozen old regexes; absent → `absent`; a `too_new` optional store skipped (one row per file).
- `ai-digest-run.test.ts`: the daily step list and timeouts with `newsletter-prune`; its failure → advisory, stamp still
  written; the advisory lists equal; `people` enabled/disabled/invalid (symlink, group bit, wrong owner) and the flag
  only for `enabled`; the extended regexes accept both stores.
- `ai-digest-pull.test.ts`: old and new snapshots verified. `ad-ops.test.ts`: `backup_people=` words and the
  newsletter words kept by `runs`. `journal-seam.test.ts`: the new fault rows.
- Docker installer test `ALL PASSED` and shellcheck clean (sandbox disabled).
- Seam sweep greps recorded in handoff §3: one normaliser, one `newsletterDbPath`, the CLI usage in `cli.ts` matches
  AGENTS.md, every journal word in the code is in AGENTS.md and the `ad-ops-root` allow-list, `AI_DIGEST_BACKUP_PEOPLE`
  named in the wrapper, `run-backup.ts` and the runbook only.
- Deliberate breaks, red then restored, meta-check recorded: pass the flag without checking the enable file; leave
  `newsletter` out of the pull regex; leave `newsletter-prune` out of `ADVISORY_REASONS`.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [reviewer] (CI at ship) ci-local ops-check: shellcheck, `systemd-analyze verify` and the installer container test stay green — line `ALL PASSED` seen in `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 ops-check` (regex `^ALL PASSED$`), together with `PASS: systemd units installed and verified` and `PASS: timers not enabled by the installer`
- [reviewer] Seam sweep: duplicated helpers, AGENTS.md and `deploy/README.md` match the code for every new command word (`newsletter counts|remove|prune`), route (`/api/newsletter/{subscribe,confirm,unsubscribe}`, `/newsletter/{confirm,unsubscribe}`), line token (`newsletter_signup=`, `newsletter_confirm=`, `newsletter_unsubscribe=`, `newsletter_admin=`, `newsletter_db=`, `run: mode=backup people=`, `backup_people=`, `newsletter: …`) and env flag (`AI_DIGEST_BACKUP_PEOPLE`); follow-ups file written
- [human] Owner copies the new pull script to the home device before enabling the people backup (runbook § 17): on the Mac `scp deploy/home/ai-digest-pull.sh <użytkownik>@<urządzenie domowe>:` then on the home device `install -m 755 ai-digest-pull.sh ~/ai-digest-pull.sh`, and the next `~/ai-digest-pull.sh` prints `pull: name=<nazwa> verified`
- [human] Owner enables the people backup after the Pi copy: on the server as root `install -m 600 -o root -g root /dev/null /opt/ai-digest/backup-people`; then `ssh ad-ops status` shows `backup_people=enabled`, the next 03:30 run prints `run: mode=backup people=enabled`, the snapshot `meta` has `guests_user_version=` / `newsletter_user_version=` (or `_db=absent`), and the 04:15 pull verifies it (this also answers guest-access `[human]` row 7.7)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 6: Browser proof of the public flow and the owner removal

Driver: e2e
Driver why: sign-up → mailbox → confirm → unsubscribe and the owner's removal cross the landing, the mail sink and two pages, which only a browser proves.
Full e2e in phase gate: yes

### Overview

**Engine image affected: no.** **`deploy/` affected: no.** Test code only.

### Changes Required:

#### 1. Support

**File**: `tests/e2e/support/mailbox.ts`, `tests/e2e/support/engine-seed.ts`, `tests/e2e/support/seed-constants.ts`

**Intent**: read newsletter links from the sink and start from an empty store.

**Contract**: the link helpers take a path pattern (default `/login/verify`, existing callers unchanged);
`seedEngineRoot` deletes `newsletter.db*`; addresses `SUBSCRIBER_FLOW_ADDRESS`, `SUBSCRIBER_OWNER_ADDRESS`
(`example.org`).

#### 2. Specs and project

**File**: `tests/e2e/newsletter.anon.spec.ts` (new), `tests/e2e/subscribers.spec.ts` (new), `playwright.config.ts`

**Intent**: one spec per risk, risk id in the title.

**Contract**:
- `newsletter.anon.spec.ts`: sign-up on the landing shows the sent line; the mail carries both links; GET of the
  confirm page shows the button and a reload still shows it (nothing changed); the button → confirmed state; a repeat
  sign-up shows the same sent line and no new mail; the unsubscribe link → button → done; the used unsubscribe link →
  the same done page; an unknown confirm token → invalid; both pages answer `Cache-Control: private, no-store` and
  `Referrer-Policy: no-referrer`; `GET /api/newsletter/subscribe` → 401.
- `subscribers.spec.ts` (new serial project `subscribers`, `dependencies: ["feedback", "anon"]`, in `chromium`'s
  `testIgnore`): sign-up via `page.request.post` with the `Origin` header, confirm from the mailbox, section 07 counts
  grow by one confirmed, removal by typed address shows the toast, a second removal shows the inline „nie znaleziono”
  refusal, counts drop by one.
- The suite stays under the process window (10 sign-ups per 10 minutes) and uses distinct addresses.

### Success Criteria:

#### Automated Verification:

- Both specs green; each turned red by a deliberate break first (confirm route answering `303 state=invalid` for a good
  token; the removal action skipping the operation), quoted in handoff §3, then restored.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + the new cases, no flaky.

#### Manual Verification:

- [reviewer] (CI at ship) ci-local e2e: the whole suite green — line `128 passed (2.8m)` seen in `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 e2e` (regex `^\s+[0-9]+ passed`), expected baseline + the new cases of phases 3 and 6
- [human] Owner confirms the owner view on `/settings` section 07 „Subskrybenci” rather than `/guests` (decision `[human-review]` 4)
- [human] Owner confirms the caps: `SUBSCRIBER_CAP` 50 confirmed, pending 50, 1 confirmation mail per address per 24 h, 20 per 24 h globally, 10 sign-ups per 10 minutes per process (PRD v4 Open Question 4, decision `[human-review]` 3)
- [human] Owner confirms the raw unsubscribe token stored per subscriber (no server secret; S-08 puts it into every mail) and the confirm token stored hashed (decision `[human-review]` 1)
- [human] Owner accepts DESIGN-GAP 1 copy (landing): the privacy sentence, the limit, invalid-address and noscript lines in `src/lib/newsletter-signup.ts`
- [human] Owner accepts DESIGN-GAP 2 copy (confirm page): ready, ok, invalid, full, error texts
- [human] Owner accepts DESIGN-GAP 3 copy (unsubscribe page): ready, done, error texts
- [human] Owner accepts DESIGN-GAP 4 copy (`/settings` „Subskrybenci”): tile labels, the cap aside, the removal field, dialog and results
- [human] Owner accepts DESIGN-GAP 5 copy (confirmation mail): subject „AI Digest — potwierdź zapis na digest” and body
- [human] First real sign-up checked in production after the ship: a sign-up from the public landing gets the mail, the confirm button confirms, `/settings` shows 1 confirmed, `ssh ad-ops runs` shows `newsletter_signup=accepted` and `newsletter_confirm=ok` with no address, and the unsubscribe link removes it — blocks: S-08

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Testing Strategy

### Unit Tests:

- Store and rules on temp files: caps before lookup, token expiry and one-use, prune, reader creates nothing.
- Routes: every status, the same `202` for every address state, headers, Origin rules, the address-leak rows.
- Gate: exact pairs open, every other method and neighbour closed.
- Ops: wrapper step list, advisory reason, enable-file checks, regex sets old/new, pull script, `ad-ops-root` words.

### Integration Tests:

- E2E: the public flow in `anon`, the owner removal in its own project; the landing F7 case in phase 3.

### Manual Testing Steps:

1. Visual rows of phases 2, 3 and 4 (both themes, 1280 and 400 px).
2. After the ship: the first real sign-up (Phase 6 `[human]` row).
3. After the Pi copy: the enable file and the next snapshot (Phase 5 `[human]` rows).

## Performance Considerations

At most 20 confirmation mails a day through the shared mailbox; one small SQLite file; the prune step is bounded at
120 s. No measurable load.

## Migration Notes

- New file `newsletter.db`; `ai-digest.db` unchanged (track 8), so the previous image's CLI and portal are unaffected.
- Rollback: the previous image never opens `newsletter.db`; its landing shows the disabled form again; its proxy
  closes the new paths, so a pending visitor's links fail until the re-deploy (tokens stay valid for 7 days). The new
  wrapper on an old image: `newsletter prune` is `Unknown command` → advisory `newsletter-prune`; the backup flag is
  ignored by the old `runBackup` (old file set).
- Roll-forward needs nothing.

## References

- Research: `context/changes/newsletter-signup/research.md`
- Format examples: `context/archive/2026-11-28-guest-access/plan.md`, `context/archive/2026-11-29-two-weekly-editions/plan.md`
- Store model: `src/core/db/guests.ts`; token model: `src/core/db/portal-auth.ts` `consumeLoginToken`
- Open-path precedent: `src/core/portal/gate.ts` `clientErrorOpen`; cap precedent: `src/core/portal/client-error.ts` `CAPS`
- Backup: `src/core/run-backup.ts` `runBackup`, `deploy/systemd/ai-digest-run.sh` `mode_backup`, `deploy/home/ai-digest-pull.sh`

## Open Risks & Assumptions

- Caddy passes the browser's `Origin` unchanged (documentation default, `deploy/caddy/sites/ai-digest-portal.caddy`
  has no `header_up`); the first real sign-up row proves it in production.
- The process window can be closed by a bot for everyone for 10 minutes (accepted at hobby scale).
- A confirmation mail that fails after the `202` blocks a retry for that address for 24 h; visible only as
  `newsletter_signup=failed smtp=<code>` (counted by the daily `portal_errors` fault ERE).

## Known risks

From the plan review (`reviews/plan-review.md`), accepted at hobby scale and recorded for impl-review:

- **Cap starvation (F6).** A bot passing the Origin check (a script can set any `Origin`) can spend the global 20
  mails / 24 h and, over three days, fill the pending cap of 50, so every real visitor gets `429` until rows expire
  (7 days). Bounded harm: no mail beyond 20 a day leaves the shared mailbox. Visible only as `newsletter_signup=capped`
  lines in `ssh ad-ops runs`; no alarm (decision 10). Would change: real abuse seen in the journal.
- **Plus-address variants (F6).** `normaliseGuestAddress` lowercases and trims but keeps `+tag`, so one victim mailbox
  can receive up to the global 20 confirmation mails a day through distinct tags. Bounded by the global cap.
- **Write timing (F6).** `recordSignup` runs before the `202` (an INSERT for a new address, nothing for a quiet one);
  the difference is one small SQLite write, far below network jitter. The mail itself is in `after()`.
- **Large phases (F7).** Phases 2 and 5 each touch many files; each stays one vertical concern (the public door; the ops
  seam) and is green alone. An implementer near the context limit splits at the sub-headings and returns
  `NEEDS_CONTINUATION`, not a half-green commit.

## Autonomous decisions

1. **Unsubscribe token stored raw, confirm token hashed** `[human-review]` (research decision 1). Rejected: hash-only
   unsubscribe (S-08 could not rebuild the link), a new secret (owner-provisioned on two sides). Would change: a secret
   in `portal.env` and the engine env, or S-08 preferring per-mail tokens. `[human]` row 6.6.
2. **Page states collapse** `expired`/`unknown` into `invalid` (confirm) and `ok`/`unknown` into `done` (unsubscribe);
   the journal keeps the distinction. Why: no oracle on token existence. Would change: the owner wanting distinct copy.
3. **Caps** `[human-review]`: process 10/10 min (door 60/10 min), per address 1/24 h, global 20/24 h, pending 50 →
   `429`, `SUBSCRIBER_CAP` 50 at confirm. Address-independent caps are checked before the lookup. Would change: the
   owner's answer to PRD Open Question 4. `[human]` row 6.5.
4. **Owner view on `/settings` section 07** `[human-review]` (change.md decision 4). Rejected: `/guests`, the dashboard.
   Would change: the owner preferring `/guests`. `[human]` row 6.4.
5. **Backup opt-in by the root-owned file `/opt/ai-digest/backup-people`** `[human-review]`, flag
   `AI_DIGEST_BACKUP_PEOPLE=1` on the backup step only, `ssh ad-ops status` `backup_people=` so the owner can check.
   Rejected: the usage.db „one sitting” sequence (a `pull-stamp` window), deferring again. Would change: the owner
   preferring the usage sequence or no backup of addresses. `[human]` rows 5.10, 5.11.
6. **Pages and routes, not Server Actions, for confirm/unsubscribe**; the proxy sets the page headers. Why: no-JS form
   POST with `303`, and `next.config.ts` cannot set a page's `Cache-Control`. Would change: nothing in S-07.
7. **Submit disabled until hydration, `<noscript>` note.** Rejected: letting a no-JS submit hit the JSON route (a raw
   `415` page). Would change: the owner wanting a no-JS path (then a form-encoded variant of the route).
8. **One process window module `public-form.ts`, persistent caps in the store**; the four existing `readBoundedBody`
   copies are a follow-up, not refactored here. Why: scope; the new routes use the shared one.
9. **Retention failure is advisory `newsletter-prune`** (research). Would change: the owner wanting a hard alarm.
10. **`newsletter_signup=failed` and `newsletter_db=error` count as faults** in the daily `portal_errors` line; refusals
    (`refused`, `capped`) and recipient refusals (`rejected`, plan-review F4) do not, so bots cannot raise the alarm. Would change: evidence of abuse worth alarming on.
11. **Six phases** as research proposed, with the docs and seam sweep merged into the last impl phase (5); phase 2
    carries the two pages so the door is a vertical slice before the landing form.
12. **Roadmap**: S-07 `Status: ready → planning` (At a glance row and the `### S-07` block), committed with this plan.
13. **The skill's interview** (complexity confirmation, questions, phase approval) was decided in place: HIGH
    complexity, zero questions (research and change.md settle every solution choice; product choices are
    `[human-review]` rows above).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Newsletter store, rules, operations and CLI

#### Automated

- [x] 1.1 newsletter.test.ts: absent/none, lazy create, idempotent 0001, too-new reader, caps before lookup, confirm ok/expired/unknown/full/repeat, unsubscribe ok/unknown, prune, re-sign-up hash swap — 38dd17b
- [x] 1.2 operations.test.ts and newsletter-mail.test.ts: answers per state, links, CR/LF, missing transport, address-leak row — 38dd17b
- [x] 1.3 run-newsletter.test.ts: lines and exits, store=absent creates nothing, no address echoed — 38dd17b
- [x] 1.4 Deliberate breaks (expiry clause, cap after lookup, reader opener) red then restored, meta-check recorded — 38dd17b
- [x] 1.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 38dd17b

#### Manual

- [x] 1.6 [reviewer] (CI at ship) ci-local image: `scripts/image-smoke.sh` prints the newsletter track line, twin of the line `PASS: guests track in the image` seen in `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 image` — regex `^PASS: newsletter track in the image$` in the merge sha's image log — `PASS: newsletter track in the image` seen — CI ci-local@c7f764a

### Phase 2: Public door — gate predicate, routes and the confirm/unsubscribe pages

#### Automated

- [x] 2.1 gate.test.ts and proxy rows: five pairs open, other methods and neighbours closed, guestRedirect null, page headers — dd57dea
- [x] 2.2 Route rows: subscribe statuses, same 202 for every address state, door 303 locations, Origin rules, Cache-Control — dd57dea
- [x] 2.3 Address-leak rows over routes and journal words, static grep of the new portalLog calls — dd57dea
- [x] 2.4 role-guard-scan.test.ts and newsletter-imports.test.ts green — dd57dea
- [x] 2.5 Deliberate breaks (prefix match, address in detail, 400 for a confirmed address) red then restored, meta-check recorded — dd57dea
- [x] 2.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 — dd57dea

#### Manual

- [x] 2.7 [visual] Confirm page in states ready (token present), ok, invalid (expired and unknown look the same), full, error; unsubscribe page in states ready, done, error; both themes, 1280 and 400 px, against the landing tokens and the accepted `2026-11-22-signal-landing` gate shots — 2c9b06c, `reviews/visual-review.md` (VISUAL: PASS)

### Phase 3: The live landing form

#### Automated

- [x] 3.1 newsletter.test.ts, newsletter-signup.test.ts, landing-imports.test.ts, landing-css.test.ts O2 rows, ui-literals.test.ts green — 5377cf4
- [x] 3.2 Deliberate breaks (core import in the leaf, method=post dropped, honeypot attributes dropped) red then restored, meta-check recorded — 5377cf4
- [x] 3.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 1 — 5377cf4

#### Manual

- [x] 3.4 [visual] Landing newsletter section in states idle, sending, sent, refused (invalid address, limit), error, and with JavaScript disabled (button disabled, noscript note); both themes, 1280 and 400 px, against `designs/signal/screenshots/landing-desktop.jpg` / `landing-mobile.jpg` — 2c9b06c, `reviews/visual-review.md` (VISUAL: PASS; landing dark-only, no theme switch)

### Phase 4: Owner section „Subskrybenci” on /settings

#### Automated

- [x] 4.1 settings-sections, settings-props, settings-imports, role-guard-scan, ui-literals tests green — a2b6859
- [x] 4.2 Action rows: guest and visitor refused before the operation, fixed-word journal line — a2b6859
- [x] 4.3 Deliberate breaks (requireOwner dropped, address in the result line) red then restored, meta-check recorded — a2b6859
- [x] 4.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 — a2b6859

#### Manual

- [x] 4.5 [visual] `/settings` section 07 „Subskrybenci” empty (store absent, zeros), with counts, store unavailable („niedostępne”), the removal dialog, the toast and an inline refusal; the 7-entry index horizontal below 800 px; both themes, 1280 and 400 px (plus 1000 px), against the accepted `2026-11-22-signal-portal-settings` gate shots — 2c9b06c, `reviews/visual-review.md` (VISUAL: PASS; no removal toast, `[human]` 6.14)

### Phase 5: Ops — retention step, backup opt-in, journal seam, docs and the seam sweep

#### Automated

- [x] 5.1 run-backup.test.ts: flag + files, no flag matches the frozen old regexes, absent, too_new skip per optional file — 8a3eca9
- [x] 5.2 ai-digest-run.test.ts: daily step list with newsletter-prune, advisory reason and stamp, equal advisory lists, people enabled/disabled/invalid, regexes — 8a3eca9
- [x] 5.3 ai-digest-pull.test.ts, ad-ops.test.ts, journal-seam.test.ts rows — 8a3eca9
- [x] 5.4 Docker installer test ALL PASSED and shellcheck clean — 8a3eca9
- [x] 5.5 Seam sweep greps recorded in handoff §3 — 8a3eca9
- [x] 5.6 Deliberate breaks (flag without the enable file, newsletter missing from the pull regex, newsletter-prune missing from ADVISORY_REASONS) red then restored, meta-check recorded — 8a3eca9
- [x] 5.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 8a3eca9

#### Manual

- [x] 5.8 [reviewer] (CI at ship) ci-local ops-check: shellcheck, `systemd-analyze verify` and the installer container test stay green — line `ALL PASSED` seen in `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 ops-check` (regex `^ALL PASSED$`), together with `PASS: systemd units installed and verified` and `PASS: timers not enabled by the installer` — `ALL PASSED`, `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer` seen — CI ci-local@c7f764a
- [x] 5.9 [reviewer] Seam sweep: duplicated helpers, AGENTS.md and `deploy/README.md` match the code for every new command word (`newsletter counts|remove|prune`), route (`/api/newsletter/{subscribe,confirm,unsubscribe}`, `/newsletter/{confirm,unsubscribe}`), line token (`newsletter_signup=`, `newsletter_confirm=`, `newsletter_unsubscribe=`, `newsletter_admin=`, `newsletter_db=`, `run: mode=backup people=`, `backup_people=`, `newsletter: …`) and env flag (`AI_DIGEST_BACKUP_PEOPLE`); follow-ups file written — impl-review 5e15e66
- [x] 5.10 [human] Owner copies the new pull script to the home device before enabling the people backup (runbook § 17): on the Mac `scp deploy/home/ai-digest-pull.sh <użytkownik>@<urządzenie domowe>:` then on the home device `install -m 755 ai-digest-pull.sh ~/ai-digest-pull.sh`, and the next `~/ai-digest-pull.sh` prints `pull: name=<nazwa> verified` — zweryfikowane 2026-12-03: skrypt skopiowany na urządzenie domowe 2026-12-02 (stara kopia `.bak`), ręczne uruchomienie exit 0; pobranie 2026-12-03 04:15 `pull: get name=ai-digest-20261203T023006Z rc=0` + `ack` (H-220)
- [ ] 5.11 [human] Owner enables the people backup after the Pi copy: on the server as root `install -m 600 -o root -g root /dev/null /opt/ai-digest/backup-people`; then `ssh ad-ops status` shows `backup_people=enabled`, the next 03:30 run prints `run: mode=backup people=enabled`, the snapshot `meta` has `guests_user_version=` / `newsletter_user_version=` (or `_db=absent`), and the 04:15 pull verifies it (this also answers guest-access `[human]` row 7.7)

### Phase 6: Browser proof of the public flow and the owner removal

#### Automated

- [x] 6.1 newsletter.anon.spec.ts and subscribers.spec.ts green, each red first by a deliberate break quoted in handoff §3 — 7819c9e
- [x] 6.2 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + the new cases, no flaky — 7819c9e

#### Manual

- [x] 6.3 [reviewer] (CI at ship) ci-local e2e: the whole suite green — line `128 passed (2.8m)` seen in `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 e2e` (regex `^\s+[0-9]+ passed`), expected baseline + the new cases of phases 3 and 6 — `137 passed (2.9m)`, no flaky — CI ci-local@c7f764a
- [x] 6.4 [human] Owner confirms the owner view on `/settings` section 07 „Subskrybenci” rather than `/guests` (decision `[human-review]` 4) — decyzja właściciela 2026-11-29: widok w `/settings`, sekcja 07 „Subskrybenci”, przyjęty (H-181)
- [x] 6.5 [human] Owner confirms the caps: `SUBSCRIBER_CAP` 50 confirmed, pending 50, 1 confirmation mail per address per 24 h, 20 per 24 h globally, 10 sign-ups per 10 minutes per process (PRD v4 Open Question 4, decision `[human-review]` 3) — decyzja właściciela 2026-11-29: limity przyjęte: 50 potwierdzonych, 50 oczekujących, 1 mail na adres na 24 h, 20 na 24 h globalnie, 10 na 10 min (H-190)
- [x] 6.6 [human] Owner confirms the raw unsubscribe token stored per subscriber (no server secret; S-08 puts it into every mail) and the confirm token stored hashed (decision `[human-review]` 1) — decyzja właściciela 2026-11-29: surowy token wypisu i haszowany token potwierdzenia przyjęte (H-201)
- [x] 6.7 [human] Owner accepts DESIGN-GAP 1 copy (landing): the privacy sentence, the limit, invalid-address and noscript lines in `src/lib/newsletter-signup.ts` — decyzja właściciela 2026-11-29: teksty przyjęte bez zmian (H-207)
- [x] 6.8 [human] Owner accepts DESIGN-GAP 2 copy (confirm page): ready, ok, invalid, full, error texts — decyzja właściciela 2026-11-29: teksty przyjęte bez zmian (H-208)
- [x] 6.9 [human] Owner accepts DESIGN-GAP 3 copy (unsubscribe page): ready, done, error texts — decyzja właściciela 2026-11-29: teksty przyjęte bez zmian (H-209)
- [x] 6.10 [human] Owner accepts DESIGN-GAP 4 copy (`/settings` „Subskrybenci”): tile labels, the cap aside, the removal field, dialog and results — decyzja właściciela 2026-11-29: teksty przyjęte bez zmian (H-210)
- [x] 6.11 [human] Owner accepts DESIGN-GAP 5 copy (confirmation mail): subject „AI Digest — potwierdź zapis na digest” and body — decyzja właściciela 2026-11-29: teksty przyjęte bez zmian (H-211)
- [x] 6.12 [human] First real sign-up checked in production after the ship: a sign-up from the public landing gets the mail, the confirm button confirms, `/settings` shows 1 confirmed, `ssh ad-ops runs` shows `newsletter_signup=accepted` and `newsletter_confirm=ok` with no address, and the unsubscribe link removes it — blocks: S-08 — zweryfikowane 2026-12-02: `newsletter_signup=accepted`, `newsletter_confirm=ok`, `newsletter_unsubscribe=ok` bez adresu; `/settings` 1 → 0 (H-222)
- [x] 6.13 [human] Owner accepts the DESIGN-GAP advisory sentence for `newsletter-prune` in `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE` (impl-review F6) — decyzja właściciela 2026-11-29: zdanie ostrzeżenia `newsletter-prune` przyjęte bez zmian (H-212)
- [x] 6.14 [human] Owner confirms the subscriber removal closes the dialog with no success toast (counts revalidate, focus to the heading, the `RemoveSource` precedent), instead of the plan's toast (impl-review F3, `[human-review]`) — decyzja właściciela 2026-11-29: usunięcie subskrybenta bez komunikatu sukcesu przyjęte (H-213)
