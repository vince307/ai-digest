---
change_id: newsletter-signup
title: Zapis na digest ze strony startowej, z potwierdzeniem mailem i wypisem jednym linkiem
status: archived
created: 2026-11-29
updated: 2026-11-29
archived_at: 2026-11-29T09:39:11Z
---

## Notes

Roadmap slice S-07 of milestone M-3 „Otwarcie na ludzi z zewnątrz” (`context/foundation/roadmap.md` `### S-07`),
PRD v4 US-03, FR-025 (the sign-up half), FR-028 (`context/foundation/prd-v4.md`; `prd.md` is v1, not the current PRD).
Outcome: a logged-out visitor signs up on the landing, confirms by a mailed link and leaves by one link; the form has
bot protection and caps; the owner sees the confirmed and pending counts and removes one typed address. **Sending
editions to subscribers is S-08** (`newsletter-delivery`, needs S-06 + S-07); this slice only builds the list, the
confirm/unsubscribe door and the owner's counts. S-09 (`tester-request-form`) reuses this slice's public-form mechanism
(PRD FR-026 „wspólny mechanizm z zapisem na newsletter”), so the mechanism is built to be shared.

Run `2026-11-28-m3`, branch `feat/newsletter-signup` cut from `main` at `77c14f9` (merge of #139, S-06
`two-weekly-editions`). HOW FAR: full ship (profile § 5). A portal + store + ops (backup) slice. **Slice-id trap:**
M-1's S-07 was the scheduled server run and M-2's S-07 was `filters-prompts-model`; dozens of older follow-ups say
„Trigger: S-07” and mean those (table under „Triggered follow-ups”). No `lessons.md` in the foundation folder (nothing
to apply).

## Source

- PRD v4 US-03: Given a visitor on the landing without login, When they type an address in the newsletter field and
  confirm by the mailed link, Then they get the nearest edition (Tuesday or Friday) and every next one, and the
  unsubscribe link in every mail ends the sending. („Wcześniej: pole newslettera było wyłączone z dopiskiem „wkrótce”.”)
- FR-025 (must-have, new): sign-up with mail confirmation, unsubscribe by one link; list cap (e.g. 50); the list send
  goes after the owner's digest with pauses (S-08). FR-028 (must-have, new): the owner sees the number of confirmed
  and pending subscribers and removes one address by typing it (on the person's request); **the portal shows no list
  of addresses**.
- FR-026 (S-09, not here): „ukryte pole na boty, limit na godzinę, stały szablon; ten sam mechanizm co zapis” — the
  Socrates resolution names the bot protection this slice must build: a hidden field and an hourly limit.
- PRD v4 Access Control: subscribers have no account; the landing gets public forms without login. Guardrail: „Adres
  subskrybenta lub gościa nigdy nie trafia do dziennika ani do maila innej osoby; wypis zawsze działa.”
- PRD v4 Quality at the product boundary: the form says why the address is stored and how to remove it; unconfirmed
  sign-up disappears after 7 days; an unsubscribed address is deleted at once; a deleted address leaves the home
  device's copies within their 30-day rotation; unsubscribe works from every list mail by one link without login.
- PRD v4 Data compatibility: forward-only, tolerated by the previous image; „Adresy subskrybentów i gości trafiają do
  kopii zapasowej na urządzeniu domowym jak reszta bazy (właściciel 2026-11-28).”
- Shape notes `gray_areas_resolved` „newsletter”: „a real subscriber list (sign-up, confirmation, unsubscribe), not
  only a notification”; „subscribers vs guests”: two groups, a guest may also subscribe.
- `context/ideas/m3-scope.md` `### M3-06` (owner 2026-11-26): an open endpoint like `POST /api/client-error`, limit per
  process and window, honeypot, address validation, no CR/LF injection, fixed template, one `portal:` line with fixed
  words (no address), a counter; RODO note at the form; double opt-in.
- Design kit `designs/signal/BACKEND-HANDOFF.md` (read-only, local): proposed contract `POST /api/newsletter/subscribe`
  `{ email, consent: true }`, `202` for every accepted request **including a repeat of an existing address** (no
  status oracle), `400`/`429`/`5xx`, „Błąd zapisu nie może zwracać 2xx”; proposed table `newsletter_subscribers`
  (status pending/active/unsubscribed, `consent_version`, `consent_at`, `source`, hashed confirmation token with expiry,
  `confirmed_at`, `unsubscribed_at`); idempotent confirm and unsubscribe; „Ponowny zapis nie aktywuje automatycznie
  wypisanego adresu”. `designs/signal/dist/app.js` holds the form's status copy: „Potwierdzenie zapisu otrzymasz
  e-mailem.”, „Wysyłanie zgłoszenia…”, „Zgłoszenie przyjęte. Sprawdź skrzynkę i potwierdź zapis.”, „Nie udało się
  wysłać zgłoszenia. Spróbuj ponownie za chwilę.”

## Claims checked against the repo (2026-11-29, branch at `77c14f9`)

| Roadmap / PRD claim (plan-time) | Repo now | Correction |
|---|---|---|
| „odwiedzający zapisuje się na stronie startowej” | `src/app/landing/newsletter.tsx` `Newsletter`: `<fieldset disabled>`, no `<form>`, no `name=`, a `type="button"`, the „Wkrótce — …” note under a `DESIGN-GAP` comment; `src/app/landing/newsletter.test.ts` (OB-217) **asserts** no `<form`, no ` name=`, no `type="submit"` and the disabled fieldset | Those four tests are the old decision and must be rewritten in the same phase (not deleted silently): the new invariant is „the address leaves only by the same-origin JSON POST, never in a URL” (OB-217's real point). The kept test: the space before `<br/>`. |
| Landing is public and static | `src/app/landing/landing-imports.test.ts` `violations`: the landing graph may import only `ALLOWED` = `next/link`, `next`, `react`, `@/lib/client-error`; anything under `src/core/` or `src/app/` outside `landing/` is a hit. The page is served by `src/proxy.ts` rewrite with `Cache-Control: private, no-store` (`landingRewrite`, `LANDING_HEADER`) | The form becomes a client leaf inside `landing/` that `fetch`es a route; the route (under `src/app/api/`) is outside the landing graph and may import `src/core`. A client-safe copy/validation module in `src/lib/` must be added to `ALLOWED` by name (reviewed list, like `@/lib/client-error`). The landing still reads no database. |
| „formularz ma ochronę przed botami i limit” | One precedent of an open logged-out write: `src/core/portal/gate.ts` `clientErrorOpen` (exact path + `POST`) and `src/core/portal/client-error.ts` (`CAPS` anon 20 / 10 min per process on a `globalThis` slot, fixed words, body ≤ 1 KiB read by `readBoundedBody` in the route, JSON content type required). A persistent cap precedent: `src/core/db/guests.ts` `GUEST_LINK_LIMITS = { per15min: 3, per24h: 10, global24h: 30 }` counted in `guest_link_requests`; the owner link throttle in `src/core/portal/login.ts` (`recordLinkRequest` → `throttled`) | No bot protection exists anywhere (no honeypot, no CAPTCHA). Both cap shapes are reusable; the mail cap must be persistent (a process restart must not reset it), so it lives in the new store, not only on `globalThis`. |
| „potwierdza zapis linkiem z maila” | Mail through the portal's transport: `src/core/mail/smtp.ts` `readTransportConfig`/`createTransport`, used by `login-mail.ts`, `invite-mail.ts`, `share-mail.ts`; variables `SMTP_*`/`MAIL_FROM` and `PORTAL_PUBLIC_URL` from `portal.env`. The login door's no-oracle shape: `src/app/login/actions.ts` answers `sent` at once and runs `requestLinkForAddress` in `after()` | Reuse as is. The confirm link is built from `PORTAL_PUBLIC_URL`; `PORTAL_LOGIN_EMAIL` is not needed. A missing transport makes the route answer `503`, never `202` (kit: „awaria … nie pokazuje sukcesu”). |
| „wypisuje się jednym linkiem” | Nothing in S-07 sends list mail (S-08). The only mail this slice sends is the confirmation | The unsubscribe door (page + write) is built here and proved by E2E with a token from the seed/confirm flow; S-08 puts the link (and `List-Unsubscribe` headers) into edition mails. The confirmation mail itself carries no unsubscribe link (an unconfirmed row dies in 7 days). |
| „właściciel widzi liczby … i usuwa konkretny adres” | Owner pages: `/settings` (Signal section index of 6 in `src/app/settings/settings-sections.tsx` `SECTIONS`: recipients 01, filters 02, model 03, pool 04, prompts 05–06), `/guests` (invite list with addresses), dashboard `/` | No owner view exists. Decision 4 below picks `/settings`. |
| „Prerequisites: —” | S-01, S-02, S-04, S-05, S-06 shipped. S-06 put editions in `editions.db`; S-08 reads subscribers from this slice's store | Confirmed. |
| „Unknowns: —” | PRD Open Question 4 (list cap „proponowane 50”, owner) is listed under S-08, but a cap on **confirmed** subscribers is a sign-up rule | The cap constant lives here (`SUBSCRIBER_CAP` 50, decision 6, `[human-review]`); the send pauses stay S-08's. |
| Roadmap Backlog Handoff: triggers „kopia zapasowa `guests.db`” (guest-access #1, `[human]` row 7.7) and two-weekly-editions #5 | `src/core/run-backup.ts` `runBackup` snapshots `ai-digest.db`, optional `chat.db`, `share.db`, `settings.db`, opt-in `usage.db` (`AI_DIGEST_BACKUP_USAGE=1`); `guests.db`, `plan.db`, `editions.db`, `runs.db`, `portal.db` are out. `deploy/systemd/ai-digest-run.sh` `SNAP_FILE_RE`/`SUMS_LINE_RE` and `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` list `(ai-digest|chat|share|settings|usage)` | Confirmed. Row 7.7 (owner confirms the deferral) is still open; this slice resolves it by doing the backup now (decision 8), so 7.7 needs no answer to unblock. |

## UI this slice touches, and the design source

| Surface | Kit view in `designs/signal/` | Status |
|---|---|---|
| Landing newsletter section (`src/app/landing/newsletter.tsx`), the form becomes live: email, consent checkbox, submit, status line | `screenshots/landing-desktop.jpg`, `landing-mobile.jpg`, `dist/index.html` (same markup as today), status copy in `dist/app.js` | Layout and four status strings exist. **DESIGN-GAP 1:** the privacy sentence the PRD requires („po co adres jest przechowywany i jak go usunąć”) and the refusal/limit copy (`429`, invalid address, missing consent) have no kit text. |
| Confirm page (new, public, e.g. `/newsletter/confirm`) | none | **DESIGN-GAP 2:** no screen, no copy (states: ready to confirm, confirmed, expired/unknown link, list full). Built from landing tokens and the `/login/verify` confirm pattern, copy marked ours. |
| Unsubscribe page (new, public, e.g. `/newsletter/unsubscribe`) | none | **DESIGN-GAP 3:** no screen, no copy (states: ready, done, unknown link — the same answer for „already gone”). Same base as the confirm page. |
| Owner's counts + remove-by-typed-address (new `/settings` section „Subskrybenci”, 07) | `screenshots/settings-dark.jpg`, `settings-mobile.jpg` (section/Card pattern only) | **DESIGN-GAP 4:** no section for subscribers; built from `Card` `kicker`, `StatTile` (counts), `Input` + `Button` and the `ConfirmDelete` pattern; copy ours. |
| Confirmation mail (text + HTML) | none (the kit has no mail) | **DESIGN-GAP 5:** subject and body copy ours, Polish, fixed template, modelled on `src/core/mail/invite-mail.ts`. |

Every gap is a `DESIGN-GAP` comment in code plus a `[human]` copy row in the plan; nothing is invented beyond the
states a working flow needs.

## Store, migration and rollback

- **New separate store** `root/data/newsletter.db` (`src/core/db/newsletter.ts`, own forward-only track
  `src/core/db/newsletter-migrations/0001_subscribers.sql`), the `guests.db` pattern: created by the first write
  (a sign-up), readers answer „absent” through a `withNewsletterRead` handle and create nothing; fixed words and ISO UTC
  text times; `IF NOT EXISTS` so two first writers can both apply the file. `ai-digest.db` gets **no migration** (its
  track stays 8, so the previous image's CLI keeps opening it). `next.config.ts` `outputFileTracingIncludes` gains
  `newsletter-migrations`; `scripts/image-smoke.sh` gains `PASS: newsletter track in the image`.
- Proposed shape (research/plan confirm): `subscribers` (id, `address` as typed-and-trimmed, `address_norm` UNIQUE via
  the one normaliser — reuse or generalise `src/core/guests/address.ts` `normaliseGuestAddress`, `state`
  `pending|confirmed`, `consent_version`, `created_at`, `confirm_expires_at`, `confirmed_at`), `subscriber_tokens`
  (`token_hash`, `kind` `confirm|unsubscribe`, …; confirm tokens stored hashed only), `signup_mails` (one row per sent
  confirmation, for the persistent per-address and global caps, pruned after 24 h). No `unsubscribed` state: an
  unsubscribe **deletes** the row (PRD „usuwany od razu”), which supersedes the kit's „re-sign-up does not reactivate”
  (a re-sign-up is a fresh double opt-in anyway).
- **Rollback:** the previous image never opens `newsletter.db` (it does not know the file); its landing is the disabled
  form again, its proxy refuses the new paths (redirect/401), so a pending visitor's confirm link fails until the
  re-deploy — tokens stay valid for their 7 days and work again after it. Roll-forward needs nothing. The only shared
  file changed is the backup file set (below), designed so an old wrapper and an old Pi script keep accepting snapshots.

## Proxy gate and the role-guard scan

Today a logged-out request reaches only `OPEN_PATHS` (`/login`, `/login/verify`, `/api/health`, `/api/health/ready`),
the landing rewrite of `GET|HEAD /`, the marked `/landing`, and `POST /api/client-error` (`clientErrorOpen`). Plan
shape (one predicate beside `clientErrorOpen` in `src/core/portal/gate.ts`, e.g. `newsletterOpen(pathname, method)`,
exact paths and methods, with `gate.test.ts` rows for every other method and every neighbouring path):

- `POST /api/newsletter/subscribe` — the sign-up (JSON only, bounded body like the client-error route, `202`/`400`/
  `415`/`413`/`429`/`503`).
- `GET|HEAD /newsletter/confirm` and `GET|HEAD /newsletter/unsubscribe` — public pages that **read no database and
  change nothing on GET** (mail link scanners prefetch GETs: a GET that confirms or unsubscribes would let a scanner do
  it). Each renders a form holding the token from the query and a button.
- `POST /api/newsletter/confirm` and `POST /api/newsletter/unsubscribe` — the writes, from those forms (plain HTML form
  POST works without JS, answered by a `303` back to the page with a fixed state word). S-08's RFC 8058 one-click
  (`List-Unsubscribe-Post`) can target the same unsubscribe POST.
- Everything else under `/newsletter/*` and `/api/newsletter/*` keeps the redirect/401. A signed-in owner or guest
  reaches the pages normally (the signed-in branch passes; `guestRedirect` must not match them — row in `gate.test.ts`).
- Response headers on the two pages and three routes: `Cache-Control: private, no-store`; the pages also
  `Referrer-Policy: no-referrer` (the token is in the URL).
- `src/app/role-guard-scan.test.ts`: the three `route.ts` files join `OPEN_ROUTES`
  (`api/newsletter/subscribe/route.ts`, `api/newsletter/confirm/route.ts`, `api/newsletter/unsubscribe/route.ts`), the
  two pages join `OPEN_PAGES` (`newsletter/confirm/page.tsx`, `newsletter/unsubscribe/page.tsx`); no Server Action on
  the public side (so `OPEN_ACTIONS` is unchanged). The owner side is ordinary: the `/settings` section's Server
  Actions start with `requireOwner()` and are counted by the scan as owner actions. The two pages need no
  `landing-imports` rule (they are outside `landing/`) but get their own import guard in the same spirit if they must
  stay free of `src/core` (they do: GET touches no store).

## Privacy and abuse (no third-party service)

- **Bot protection, no CAPTCHA vendor:** a honeypot field (named innocuously, visually hidden, `tabindex=-1`,
  `autocomplete=off`; a filled one answers `202` and does nothing, word `reason=bot`); the required consent checkbox
  (`consent: true` in the body); JSON-only body (`Content-Type: application/json` forces a CORS preflight, so a
  cross-site HTML form cannot post); an `Origin` check against `PORTAL_PUBLIC_URL` (a mismatch is `403`, word
  `reason=origin`); and double opt-in itself — nothing joins the list without the mailbox owner's click.
- **Caps** (proposed values, `[human-review]` in the plan): per process (`globalThis` window like `client-error.ts`)
  e.g. 10 sign-up requests / 10 min; persistent in `newsletter.db`: at most 1 confirmation mail per address per 24 h
  (a repeat inside the window answers `202` and sends nothing — this also bounds mailing a victim's address), a
  **global outbound cap** of e.g. 20 confirmation mails per 24 h (beyond it: `429`, word `result=capped`), pending rows
  capped (e.g. ≤ 50) and confirmed capped at `SUBSCRIBER_CAP` 50 (checked at confirm; the confirm page then says the
  list is full). All through the one SMTP mailbox that also carries the digest and alarms — so the global cap is the
  guard that keeps the mailbox's own sending limit away from them.
- **Same answer:** a new, repeated, already-confirmed or capped-per-address sign-up all answer the same `202` and the
  same text (kit contract), and the mail goes in `after()` so timing does not tell either (the login door's shape).
- **Retention:** unconfirmed rows and their tokens are deleted 7 days after the sign-up: pruned on every write, and by
  a daily engine step (CLI `pnpm run newsletter prune`, called by the daily wrapper) so the bound holds without
  visitors; an unsubscribe and the owner's removal delete the row at once.
- **No address in any log line:** journal words are fixed (`portal: newsletter_signup=<accepted|refused|capped|failed>
  [ reason=<word>][ smtp=<code>]`, `newsletter_confirm=<ok|expired|unknown|full|failed>`,
  `newsletter_unsubscribe=<ok|unknown|failed>`, `newsletter_admin=<remove> result=<ok|not_found|failed>`), counts only;
  the CLI twin prints counts and fixed words, never an address (the removal takes the address as an argument and echoes
  only the result). Tests use example.com/example.org addresses only; no production address ever enters a fixture or
  commit.
- **Backup (trigger #5 + guest-access #1):** both `newsletter.db` and `guests.db` enter the snapshot now (PRD
  Compatibility), opt-in like `usage.db` so an old wrapper and an old Pi script keep accepting snapshots (decision 8).

## Triggered follow-ups (open, with `Trigger:` naming this slice or its surfaces)

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-28-guest-access` #1 „Back up `guests.db`” (+ `[human]` row 7.7) | S-07 (`newsletter-signup`) | **In scope** (decision 8): `guests.db` and `newsletter.db` join the snapshot together, opt-in. Row 7.7 is answered by doing it. |
| `2026-11-29-two-weekly-editions` #5 (`db-offsite-backup` #1, „backup timer never enabled stays silent”) | S-07 planning or any change to the backup set | **In scope as a check only:** the backup set changes here; `backup=not-enabled after-setup` already alarms once § 17 was started, so no new alarm. Plan re-checks runbook § 17's file list and states that `editions.db` stays out by design. |
| `2026-11-17-filters-prompts-model` #8: `runBackup` fails the whole snapshot on a newer optional database | `settings-migrations/0002` or any later optional-database track | **Fires** (two new optional tracks in the snapshot). In scope: an optional store whose `user_version` is above the image's track is left out with a `meta` word (e.g. `newsletter_db=too_new`) instead of failing the snapshot; one test row per file. |
| `2026-11-22-signal-landing` „Newsletter backend” | later slice (`BACKEND-HANDOFF.md`) | **This slice.** Closed by it. |
| `2026-11-22-signal-landing` „CSS scoping guard gaps (impl-review O2)” | the next change that edits `src/app/landing/landing.css` | **Fires if** the form's status/honeypot styles land in `landing.css` (likely). In scope then: `landing-css.test.ts` `unscopedSelectors` refuses `.signal-landing ~`/`+` and `@font-face`/`@property`, with rows. |
| `2026-11-23-portal-error-alarms` F7 (landing boundary in a browser) | a landing module runs client code beyond `product-preview.tsx` | **Fires** (the form leaf). In scope: an `anon` E2E case that the landing with the live form renders and does not hit `src/app/landing/error.tsx`, and the form's fetch failure shows the kit's error line, not a crash. |
| `2026-11-17-portal-landing-page` #2 (`LANDING_HEADER` is a forgeable mark) | any change that adds data to the landing page | **Not fired:** the landing still renders no data; the form posts to a separate route. Recorded so impl-review can re-check. |
| `2026-11-17-portal-landing-page` #4 (`gate.ts` not Prettier-formatted) | the next change that edits `gate.ts` | Fires again; already closed by decision in guest-access (`src/core` outside `format:check`). No action. |
| `2026-11-24-landing-gates` F3 (`Cache-Control` of the landing rewrite differs host vs image) | the next change to `landingRewrite` handling | **Not fired** if `landingRewrite` is untouched (planned); the new pages set their own header and their smoke/E2E use the same token rule. |
| `2026-11-29-portal-feedback-overview` #2 / roadmap note „nowy formularz z przyciskiem blokowanym w trakcie używa `useRestoreFocus` i `useActionMessage`” | a new form with a disabled-while-pending button | **In scope for the owner's `/settings` section** (toast on success, refusal inline). Not for the landing form: the landing graph cannot import `src/components/reading-desk/` (`ALLOWED`), so it keeps its own status line like the kit (out of the rule, recorded). |
| `2026-11-29-portal-feedback-overview` #9 (next change of the „Adresy digestu” card) | edit of the recipients card | Not fired: the new section is a separate card. |
| Older „Trigger: S-07” rows (M-1 `first-video-fetch`, `video-transcripts`, `observability-fixes`, …; M-2 `portal-sources` #12) | M-1/M-2 S-07 | **Not this slice** (slice-id trap). |

## Autonomous decisions

1. **Next step after `/10x-new`: `/10x-research`**, not the skill's default `/10x-plan`. Chosen because the step prompt
   and the orchestrator fix `/10x-research newsletter-signup`, and the slice crosses proxy, a new store, mail, backup
   wrapper and Pi script. Would change: nothing (prompt-fixed).
2. **Title and scope:** S-07 builds sign-up, confirm, unsubscribe door, owner counts/removal, retention and backup;
   no edition mail to subscribers (S-08) and no tester form (S-09), but the public-form guard (honeypot, origin, caps,
   bounded JSON route) is a shared module so S-09 reuses it. Rejected: building the S-09 form now (separate roadmap
   slice with its own outcome). Would change: the owner merging S-07 and S-09.
3. **GET never mutates** (confirm and unsubscribe are a page + a POST). Rejected: a one-click GET confirm/unsubscribe
   (simplest, but link scanners prefetch GETs and would confirm or unsubscribe people). Would change: evidence that a
   one-click GET is required by a mail client (S-08 adds RFC 8058 POST, which needs no GET mutation).
4. **Owner view on `/settings`, new section „Subskrybenci” as 07** (after the two prompts), not on `/guests` or the
   dashboard. Why: it is about mail recipients (next to „Adresy digestu”), `/settings` already holds owner-only mail
   settings, and appending keeps the existing kickers 01–06 that E2E reads. Rejected: `/guests` (portal access, a
   different group per shape notes „subscribers vs guests”); dashboard (read-only overview). Would change: the owner
   preferring the people view `/guests`. `[human-review]`
5. **Unsubscribe deletes the row; no `unsubscribed` state.** PRD Quality „wypisany adres jest usuwany od razu” wins over
   the kit's table. Consequence: a re-sign-up is a fresh double opt-in (the kit's „no auto-reactivation” still holds,
   because nothing reactivates without a new click). Would change: the owner wanting a suppression list (then a hashed
   address only, never the plaintext).
6. **`SUBSCRIBER_CAP` = 50 confirmed, checked at confirm**, pending capped too; the number is PRD Open Question 4's
   proposal. `[human-review]` Would change: the owner's answer to OQ4.
7. **Confirm tokens hashed; the unsubscribe token per subscriber stored so S-08 can put it in every mail** (no server
   secret exists for an HMAC: `src/core/portal/config.ts` reads none). Research decides between a stored random token
   (capability only to delete that one row) and introducing a secret. Would change: a secret becoming available in
   `portal.env` and the engine env.
8. **Backup now, opt-in by a root-owned stamp:** `guests.db` and `newsletter.db` enter the snapshot only when they
   exist and the wrapper passes an opt-in flag (the `AI_DIGEST_BACKUP_USAGE` shape), and the reinstalled wrapper passes
   it only when the owner has created a root-owned enable file after copying the new `ai-digest-pull.sh` to the home
   device (the owner's step, a `[human]` row). Why: PRD Compatibility puts both stores in the backup, and the stamp
   avoids the usage.db sequence where the reinstall starts snapshots the old Pi script rejects (nightly `pull-stamp`
   alarm until the owner acts). Rejected: deferring again (PRD says back up; guest-access deferred exactly to this
   slice); unconditional inclusion (alarms between reinstall and the Pi copy). Would change: the owner preferring the
   usage.db sequence („one sitting”) or no backup of addresses. `[human-review]`
9. **Retention by a daily engine step plus prune-on-write.** Rejected: prune-on-write only (a quiet landing keeps
   expired addresses for weeks, against PRD's 7 days). The daily wrapper change reaches the server by the authorised
   reinstall. Would change: research finding a portal-side periodic hook that is reliable without visitors.
10. **No readiness line `newsletter_db=`** (the `guests.db`/`editions.db` precedent: none); faults show as journal words.
    Would change: a store fault seen in the portal journal (as for editions follow-up #6).
