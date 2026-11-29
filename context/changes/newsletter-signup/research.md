---
date: 2026-11-29T08:30:56+0100
researcher: Claude (autonomous run 2026-11-28-m3, /10x-research step)
git_commit: 5dddbc160b20a820bc09b214abc12035c847ff8d
branch: feat/newsletter-signup
repository: ai-digest
topic: "S-07 newsletter-signup: token design, open paths, landing form, caps, retention, backup, owner view, E2E"
tags: [research, newsletter, proxy, landing, backup, settings, e2e]
status: complete
last_updated: 2026-11-29
last_updated_by: Claude (autonomous run 2026-11-28-m3)
---

# Research: S-07 `newsletter-signup`

**Date**: 2026-11-29T08:30:56+0100
**Researcher**: Claude (autonomous run 2026-11-28-m3)
**Git Commit**: 5dddbc1 (branch head, `main` at 77c14f9 + the change-identity commit)
**Branch**: feat/newsletter-signup
**Repository**: ai-digest

## Research Question

From `change.md` (decisions 1–10, DESIGN-GAPs 1–5, triggered follow-ups) and the step prompt, settle with source
evidence: (1) confirm/unsubscribe tokens without a server secret, and how the 202-for-all sign-up handles enumeration
and timing; (2) the exact proxy predicate for the new open paths and how it meets `landingRewrite`, `clientErrorOpen`,
`LANDING_HEADER`, plus Origin checking behind Caddy; (3) how the landing gets a working form while reading no database;
(4) where each cap lives and the outbound-mail cap beside the other SMTP senders; (5) retention (prune on write + a
daily CLI step) and its wrapper/ops changes; (6) the opt-in backup of `guests.db` + `newsletter.db` and an order that
never breaks the nightly pull; (7) the owner view on `/settings`; (8) E2E. Then propose the phase shape.

Anchors are file + symbol. Line numbers are deliberately left out (contract rule: symbols, not lines). No `lessons.md`
exists in `context/foundation/` (checked), so no lesson applies.

## Summary

- **Tokens.** Every token in the repo is `randomBytes(32).toString("base64url")`, stored as a SHA-256 hex hash and found
  by that hash (`src/core/db/portal-auth.ts` `issueLoginToken`/`consumeLoginToken`, `src/core/db/guests.ts`
  `newToken`/`hash`). No HMAC or server secret exists (grep of `createHmac`, `SECRET`, `timingSafeEqual` in `src/`: only
  the redaction list `SECRET_ENV` in `src/core/run-notify-failure.ts`). Recommendation: the **confirm token** is hashed,
  one per subscriber row, valid 7 days (equal to the pending retention), spent by the atomic
  `UPDATE … WHERE hash=? AND … expires_at > ?` of `consumeLoginToken`; a repeat confirm of an already confirmed row
  answers `ok` (idempotent). The **unsubscribe token** is a per-subscriber random token stored **raw**, created at
  sign-up, long-lived (it dies with the row), because S-08 must put it into every edition mail and without a secret
  a hash-only token cannot be re-derived at send time; it is a delete-only capability for one row in a file that holds
  the address in plaintext anyway. The confirmation mail carries both links („Potwierdź” and „To nie ja — usuń”), which
  also gives E2E an unsubscribe link from the mailbox.
- **Enumeration/timing.** The synchronous part of the sign-up (validation, Origin, honeypot, process window, one store
  transaction) is the same for a new, repeated, pending or confirmed address; only the mail goes into `after()`, the
  login door's shape (`src/app/login/actions.ts` `requestLink` → `after(() => requestLinkForAddress(...))`). A store
  fault or a missing transport answers `503` (not address-dependent, so no oracle), as the kit requires („Błąd zapisu nie
  może zwracać 2xx”).
- **Proxy.** One predicate `newsletterOpen(pathname, method)` beside `clientErrorOpen` in `src/core/portal/gate.ts`:
  `POST` of exactly `/api/newsletter/subscribe|confirm|unsubscribe`, `GET|HEAD` of exactly
  `/newsletter/confirm|unsubscribe`. It is checked in `src/proxy.ts` `proxy` in the logged-out branch next to
  `clientErrorOpen`; it cannot meet `landingRewrite` (exact `/`) or the `LANDING_HEADER` pass (exact `/landing`), and a
  signed-in guest is not redirected (`guestRedirect` matches neither prefix).
- **Origin.** No Host/Origin/X-Forwarded check exists in the portal today; the JSON routes rely on the content type
  forcing a CORS preflight (`src/app/api/settings/preview/route.ts` comment). Caddy passes the browser's `Origin`
  untouched (`deploy/caddy/sites/ai-digest-portal.caddy` has no `header_up`), and `PORTAL_PUBLIC_URL` is parsed to an
  exact origin (`src/core/portal/config.ts` `parsePublicUrl`), so `Origin === publicUrl` is a sound check for the
  sign-up (missing or foreign → `403`). For the confirm/unsubscribe POSTs a **foreign** Origin is refused but a missing
  one is accepted (S-08's RFC 8058 one-click POST comes from mail providers without one; the token is the capability).
- **Landing.** A `"use client"` leaf inside `src/app/landing/` posting JSON with `fetch`, importing only `react` and a
  new client-safe `@/lib/newsletter-signup` (copy, body builder) that joins `ALLOWED` in
  `src/app/landing/landing-imports.test.ts`. The form is `method="post" action="/api/newsletter/subscribe"`, so a
  no-JS submit posts (and gets `415`) and the address never lands in a URL (OB-217's real point).
- **Caps.** Per process: a `globalThis` `Symbol.for(...)` window like `src/core/portal/client-error.ts` (survives every
  Next module graph). Persistent in `newsletter.db`: 1 confirmation mail per address per 24 h, 20 confirmation mails per
  24 h globally, ≤ 50 pending, `SUBSCRIBER_CAP` 50 confirmed (checked at confirm). No cross-sender SMTP cap exists
  today; the caps of the other senders are listed below.
- **Retention.** Prune on every write (the `pruneGuests` pattern) plus a daily wrapper step
  `step newsletter-prune no no 120 newsletter prune` in `deploy/systemd/ai-digest-run.sh` `mode_daily`; a failure is a
  new advisory reason `newsletter-prune` (both lists plus `ADVISORY_SENTENCE`), line `newsletter: prune …`. Reaches the
  server by the authorised reinstall; `ad-ops-root` `cmd_runs` portal allow-list gains the `newsletter_*` words.
- **Backup.** Opt-in by a root-owned enable file the owner creates after copying the new Pi pull script; the wrapper
  then passes `AI_DIGEST_BACKUP_PEOPLE=1` on the backup step only. Regexes in the wrapper and the pull script gain
  `guests|newsletter`; without the flag `meta` says `guests_db=not_requested|absent`, `newsletter_db=not_requested|absent`
  and the snapshot passes the old scripts. Follow-up filters-prompts-model #8 fires: an optional store above the image
  track is left out with `<name>_db=too_new` instead of failing the snapshot.
- **Owner view.** `/settings` section 07 „Subskrybenci”: two `StatTile`s, the typed-address removal through
  `ConfirmDelete`, a `requireOwner`-first Server Action calling the same core operation as the CLI, toast on success and
  inline refusal (`useActionMessage`, `useRestoreFocus`), journal word `newsletter_admin=remove result=<w>`.
- **E2E.** A new `*.anon.spec.ts` (picked up by the `anon` project) drives sign-up → mailbox → confirm → unsubscribe;
  the owner removal runs in its own serial project. `tests/e2e/support/mailbox.ts` link helpers hard-code the
  `/login/verify` pattern and need a path parameter. The newsletter case of `tests/e2e/signal-landing.anon.spec.ts` is the
  old decision and is rewritten in the landing phase.

## Detailed Findings

### 1. Tokens and the no-oracle sign-up

Observed:
- Owner login tokens (`src/core/db/portal-auth.ts`): `issueLoginToken` makes a 32-byte base64url token, stores
  `createHash("sha256")…digest("hex")` in `login_tokens`, voids unused tokens in the same `.immediate()` transaction;
  `consumeLoginToken` spends it with one `UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL
  AND expires_at > ?` and checks `changes !== 1`. Constants `LOGIN_TOKEN_TTL_MIN` 15, `SESSION_DAYS` 30.
- Guest tokens (`src/core/db/guests.ts`, `guest_tokens` in `src/core/db/guests-migrations/0001_guests.sql`): same helpers;
  `INVITE_TTL_DAYS` 7; `consumeGuestToken` SELECTs then UPDATEs inside `.immediate()` (safe only under the write lock;
  the owner's single-statement form is the cleaner model).
- Token length guard `MAX_TOKEN_LENGTH` 200 in `src/core/portal/login.ts`.
- Lookups are by hash; no `timingSafeEqual` anywhere (lookup by hash removes the comparison timing question).

Recommendation (a plan choice, `[human-review]` for the raw unsubscribe token):
- Columns on one `subscribers` row (no separate token table needed): `confirm_hash`, `confirm_expires_at`,
  `unsubscribe_token` (UNIQUE, raw), `state` `pending|confirmed`, `address` (normalised), `consent_version`,
  `created_at`, `confirmed_at`. A re-sign-up of a pending address replaces `confirm_hash`/`confirm_expires_at` and keeps
  `unsubscribe_token`; of a confirmed address changes nothing and sends nothing.
- Confirm: `UPDATE subscribers SET state='confirmed', confirmed_at=? WHERE confirm_hash=? AND state='pending' AND
  confirm_expires_at > ?` plus the `SUBSCRIBER_CAP` count in the same `.immediate()` transaction; `changes=0` then
  distinguishes `ok` (row already confirmed with that hash: idempotent), `expired` (pending, past expiry) and `unknown`
  (no row). Keep `confirm_hash` after confirm so the repeat is idempotent.
- Unsubscribe: `DELETE FROM subscribers WHERE unsubscribe_token = ?`; `ok` and „already gone” give the same page
  (change.md DESIGN-GAP 3 states).
- Rejected alternatives: (a) hash-only unsubscribe token — S-08 could not build the link without either a secret or a
  fresh hashed token per mail (many rows, more S-08 logic); (b) introducing a secret in `portal.env` and the engine env —
  a new secret the owner must provision on two sides (profile § 5: secrets stay with the owner). What would change it:
  a secret becoming available, or S-08 preferring per-mail tokens.
- Normaliser: `src/core/guests/address.ts` `normaliseGuestAddress` wraps `src/core/mail/recipients.ts`
  `parseRecipients` (refuses CR/LF/NUL, splits on `[,;\s]+`, trims, lowercases, de-duplicates, `isSingleAddress` plus a
  shape regex, exactly one, `ADDRESS_MAX` 254). Nothing in it is guest-specific; reuse it (or re-export it under a neutral
  name) for both stores. Quirk: `"a@b.pl a@b.pl"` de-duplicates to one address and is accepted (harmless).

Timing posture: the response is decided before `after()` by work that does not depend on whether the address exists
(one transaction either way); the SMTP send is the only slow, address-dependent step and runs in `after()`. Next 16
documents `after` in Route Handlers (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`). A
mail failure after the `202` is visible only as `portal: newsletter_signup=failed[ smtp=<code>]`.

### 2. Proxy predicate, open paths and Origin

Observed (`src/proxy.ts` `proxy`, `src/core/portal/gate.ts`):
- Logged-out order: `/login` special case → (signed-in branch) → `landingRewrite` (`!signedIn && pathname === "/" &&
  GET|HEAD`, sets `LANDING_HEADER` and `Cache-Control: private, no-store`) → `pathname === LANDING_PATH &&
  LANDING_HEADER === "1"` → `OPEN_PATHS` (`/login`, `/login/verify`, `/api/health`, `/api/health/ready`) →
  `clientErrorOpen` (exact `/api/client-error` + `POST`) → `/api*` 401, else redirect to `/login?next=…`.
- `guestRedirect` matches `/`, `/(sources|settings|guests)(/|$)` and `/items/<id>/share`; neither `/newsletter/*` nor
  `/api/newsletter/*` match, so a signed-in guest reaches the new pages.
- Caddy (`deploy/caddy/sites/ai-digest-portal.caddy`): `respond 404` for `/api/health*`, a `header` block with
  `Referrer-Policy no-referrer` (already covers the token-in-URL pages in production), `reverse_proxy 127.0.0.1:3100`,
  no `header_up`. Caddy's documented default passes the request headers (including `Origin` and `Host`) and adds
  `X-Forwarded-*` (documentation default, not re-verified here).
- `next.config.ts` has no `serverActions.allowedOrigins`; the chat/share/preview routes justify their CSRF posture by
  the JSON content type only.

Recommendation:
- `newsletterOpen(pathname, method)` in `gate.ts`, a `Set` of the three API paths for `POST` and of the two page paths
  for `GET|HEAD`, exact match. `gate.test.ts` rows: every other method on each path, neighbours (`/newsletter`,
  `/newsletter/confirm/x`, `/api/newsletter`, `/api/newsletter/other`), and the signed-in guest rows.
- Route handlers, not Server Actions, for confirm/unsubscribe: a plain HTML form POST works without JS and answers
  `303` to `/newsletter/<page>?state=<word>`; S-08's `List-Unsubscribe-Post: List-Unsubscribe=One-Click` needs a route
  that accepts `application/x-www-form-urlencoded`, which a Server Action is not. `OPEN_ACTIONS` therefore stays
  unchanged.
- Origin: `src/core/portal/public-form.ts` (new, shared with S-09) `originAllowed(header, publicUrl, { required })`
  with `publicUrl` from `readSessionConfig(process.env)`; E2E passes because `playwright.config.ts` sets
  `PORTAL_PUBLIC_URL: baseURL` and the browser is on that same `baseURL`.
- Headers: the two pages and three routes answer `Cache-Control: private, no-store` (dynamic pages; assert it in E2E).
  The pages read only `searchParams`; a GET changes nothing (change.md decision 3).
- `src/app/role-guard-scan.test.ts`: add `api/newsletter/{subscribe,confirm,unsubscribe}/route.ts` to `OPEN_ROUTES` and
  `newsletter/{confirm,unsubscribe}/page.tsx` to `OPEN_PAGES`.

### 3. The landing form

Observed:
- `src/app/landing/newsletter.tsx` `Newsletter`: `<fieldset disabled>`, input `#newsletter-email` without `name`, a
  `type="button"` „Zapisz mnie”, an unnamed consent checkbox, the „Wkrótce…” note, `BETA_HREF` mailto after it.
- `src/app/landing/newsletter.test.ts` asserts no `<form`, no ` name=`, no `type="submit"`, the disabled fieldset, and the
  `developera. <br/>` spacing.
- `src/app/landing/landing-imports.test.ts` `ALLOWED` = `next/link`, `next`, `react`, `@/lib/client-error`; `violations`
  follows local imports transitively and flags any file under `core/` or `app/` outside `landing/`.
- `src/app/landing/landing-css.test.ts` `unscopedSelectors`: selectors under `SCOPES` (`.signal-landing`,
  `html:has(.signal-landing)`), sibling combinators on the scope, `@keyframes`, `@font-face`, `@property` flagged.

Recommendation:
- `src/app/landing/newsletter-form.tsx` (`"use client"`), the only new client leaf beside `product-preview.tsx`; it
  imports `react` and `@/lib/newsletter-signup` (client-safe: the kit's four status strings from
  `designs/signal/dist/app.js`, the ours-copy for refusals under `DESIGN-GAP 1`, `signupBody(email, consent, honeypot)`).
  Add `@/lib/newsletter-signup` to `ALLOWED` by name; `@/lib/client-error` may report a crash, as today.
- Honeypot: one visually hidden text input with an innocuous `name`, `tabIndex={-1}`, `autoComplete="off"`,
  `aria-hidden`; filled → `202`, nothing stored, `reason=bot`.
- Rewrite `newsletter.test.ts` in the same phase: assert `method="post"`, `action="/api/newsletter/subscribe"`, no
  `method="get"`, the consent checkbox `required`, the honeypot attributes; keep the spacing case.
- The kit status line stays outside the action-message rule (the landing cannot import
  `src/components/reading-desk/`), as change.md records.
- The landing page stays static and reads no database; the `landingRewrite` code path is untouched, so
  `2026-11-24-landing-gates` F3 does not fire.

### 4. Caps

Observed caps of the existing SMTP senders:

| Sender | Cap | Stored in | Symbol |
|---|---|---|---|
| Owner login link | 3 / 15 min, 10 / 24 h | `portal.db` `login_requests` | `LINK_LIMITS`, `recordLinkRequest` |
| Guest login link | 3 / 15 min, 10 / 24 h per guest, 30 / 24 h global | `guests.db` `guest_link_requests` | `GUEST_LINK_LIMITS`, `guestLinkAllowed` |
| Guest invitation | none on mails; `GUEST_CAP` 10 guests | `guests.db` | `inviteGuest` |
| Team summary | 10 per Warsaw day | `share.db` `shares` | `SENDS_PER_DAY`, `beginSend` |
| Test mail | 5 per day | `settings.db` key `test_mail_day` | `TEST_MAILS_PER_DAY`, `claimTestMailSlot` |
| Client error (not mail) | anon 20 / owner 60 / guest 30 per 10 min per process | `globalThis[Symbol.for("ai-digest.portal.client-error")]` | `CAPS`, `acceptClientError` |

No cap spans all senders (no shared counter in the stores above). The digest and alarms go through the same mailbox.

Recommendation (numbers `[human-review]`):
- Process window in `public-form.ts`, slot `Symbol.for("ai-digest.portal.public-form")`, keyed by form kind
  (`newsletter`, later `tester`): 10 requests / 10 min. `Symbol.for` is the process-wide registry, so every Next module
  graph sees one copy (the `client-error.ts` and `portal/log.ts` pattern). It counts all requests that pass the body
  checks, so a bot can close it for everyone for 10 minutes (accepted at hobby scale; IP-based keying has no precedent
  and `X-Forwarded-For` is client-settable at the edge). Beyond it: `429`.
- Persistent in `newsletter.db` table `signup_mails` (one row per confirmation mail, pruned after 24 h): per address 1 /
  24 h (a repeat answers `202` and sends nothing), global 20 / 24 h (beyond: `429`, `result=capped`). The persistent cap
  is what survives a restart.
- Pending ≤ 50 (`202`, no row, no mail beyond it: an address-independent answer would be `429`; pick `429` because the
  condition does not depend on the typed address) and `SUBSCRIBER_CAP` 50 confirmed, checked at confirm (`state=full`).
- E2E: one portal process serves the whole suite (`playwright.config.ts` `webServer`), so the suite must stay under 10
  sign-ups; the root is a fresh `mkdtemp` per run, so the persistent caps start empty.

### 5. Retention and ops

Observed (`deploy/systemd/ai-digest-run.sh`):
- `mode_daily` runs `step check-mail`, `fetch`, `transcripts`, `summarise`, then stamps, `timer_line`,
  `portal_errors_line`, the `run: mode=daily alert=…` line, `only_advisory_reasons`, `finish`.
- `step <name> <secrets> <proxy> <timeout> <args…>` runs the image with the root mounted at `/srv/ai-digest`, prints
  `run: mode=$MODE step=$name exit=$rc seconds=N`, appends to `RUN_STEPS` (record-run names `^[a-z0-9-]{1,40}$`,
  `src/core/run-record-run.ts`).
- `daily_alerts`: `check-mail` exit 1 → `check-mail`; any step rc ≥ 2 → `<name>-exit<rc>`; rc 1 is classified only for
  fetch/transcripts/summarise (else silent, `SuccessExitStatus=1` in `ai-digest-daily.service`).
- `only_advisory_reasons` case list must equal `ADVISORY_REASONS` in `src/core/run-notify-failure.ts`, and each needs an
  `ADVISORY_SENTENCE` entry (`ADVISORY_SENTENCE[t]!`, no fallback); tests in `deploy/systemd/ai-digest-run.test.ts` pin
  the equality, the daily step list and step timeouts and the secrets list.
- `deploy/ops/ad-ops-root` `cmd_runs` tails `run: mode=<m>` lines without a word filter (daily 40) and keeps portal lines
  through one allow-list ERE (`portal: (start|…|guest_admin=|request_error|client_error|session_check|logout)`).
- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs` `fault` covers `(chat|share|settings|usage|engine)_db=error`;
  `src/core/portal/journal-seam.test.ts` checks real lines against it.

Recommendation:
- CLI `pnpm run newsletter counts | remove <address> | prune` (`src/core/run-newsletter.ts`, lazy-imported by
  `src/core/cli.ts` like `guests`); `prune` deletes pending rows past `confirm_expires_at` and `signup_mails` older than
  24 h, prints `newsletter: prune deleted=<n> pending=<n> confirmed=<n>` or `newsletter: prune store=absent` (exit 0, the
  file is never created), exit 2 on a store fault. `remove` prints only `result=<w>`.
- Wrapper: `step newsletter-prune no no 120 newsletter prune` after `summarise` (no secrets, no proxy); in `daily_alerts`
  any rc ≠ 0 of this step adds the **advisory** `newsletter-prune` (stamp still written, „ostrzeżenie” mail), because the
  portal also prunes on every write and one missed night does not break the 7-day bound by more than a day; add it to
  both advisory lists and `ADVISORY_SENTENCE`. Update the pinned step list/timeouts in `ai-digest-run.test.ts`.
  An image rollback below this slice with the new wrapper answers `Unknown command` exit 2 → the same advisory reason.
- `ad-ops-root` portal allow-list: add `newsletter_signup=|newsletter_confirm=|newsletter_unsubscribe=|newsletter_admin=|
  newsletter_db=`. `fault` ERE: add `newsletter` to the `_db=error` group, with seam rows. Reinstall at ship through
  `scripts/prod-reinstall-local.sh <sha>` (profile § 5 `DEPLOY_CMD`).
- `next.config.ts` `outputFileTracingIncludes` gains `newsletter-migrations`; `scripts/image-smoke.sh` gains
  `PASS: newsletter track in the image`.

### 6. Backup

Observed:
- `mode_backup` sets `STEP_EXTRA_ENV=(-e AI_DIGEST_BACKUP_USAGE=1)` around `step backup` only.
- `publish_backup`: `SNAP_FILE_RE='^(data/(ai-digest|chat|share|settings|usage)\.db|sources\.yaml|meta|SHA256SUMS|digest/[0-9]{4}-W[0-9]{2}\.md)$'`,
  `SUMS_LINE_RE` the same set; any refusal → `publish_fail` (exit 3, no stamp).
- `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` identical; `verify_snapshot` rejects an unknown line
  (`pull: name=… rejected | SHA256SUMS line is not in the fixed shape`, exit 1, no ack) → daily advisory `pull-stamp`
  after 30 h; no data loss.
- `src/core/run-backup.ts` `runBackup`: chat/share/settings when the file exists, usage only with the flag; `meta`
  words `<name>_db=absent`, `usage_db=not_requested`; `src/core/db/backup.ts` `verifyCopy` throws `SnapshotVerifyError`
  when `user_version` exceeds `migrationCount(migrationsDir)`, and that fails the whole snapshot
  (follow-up `2026-11-17-filters-prompts-model` #8, origin `2026-11-16-team-summary-share`).
- `src/core/run-backup.test.ts` freezes `OLD_SNAP_FILE_RE`/`OLD_SUMS_LINE_RE` to prove an un-flagged snapshot passes the
  old scripts.
- Root-owned file precedent: `read_proxy_file` for `$APP_DIR/transcript-proxy` (root-owned, no group/other bits, one
  line, not a symlink); the installer creates no such file (`install-ops.test.sh` asserts it).
- Guest-access research proposed `AI_DIGEST_BACKUP_GUESTS=1` with `guests_db=absent|not_requested`
  (`context/archive/2026-11-28-guest-access/research.md`).

Recommendation and order (never breaks the nightly pull):
1. Image: `runBackup` snapshots `data/guests.db` and `data/newsletter.db` only when the file exists and
   `AI_DIGEST_BACKUP_PEOPLE=1`; otherwise `guests_db=not_requested|absent`, `newsletter_db=not_requested|absent`.
   An optional store above its track is skipped with `<name>_db=too_new` (follow-up #8; rows for every optional file).
   Extend the frozen-old-regex test: an un-flagged snapshot still passes the old scripts.
2. Wrapper (reinstall): regexes gain `guests|newsletter`; the backup step gets `AI_DIGEST_BACKUP_PEOPLE=1` only when a
   root-owned enable file (e.g. `$APP_DIR/backup-people`, `read_proxy_file`-style checks) exists; a line
   `run: mode=backup people=<enabled|disabled|invalid>`.
3. `deploy/home/ai-digest-pull.sh` regex gains `guests|newsletter` (accepts old and new snapshots).
4. Owner (`[human]`): copy the pull script to the home device, then create the enable file. Until then nothing changes
   on the Pi. Runbook § 17: file list, steps, restore note; `editions.db`, `runs.db`, `portal.db`, `plan.db` stay out by
   design (two-weekly-editions #5 re-check). Answers guest-access `[human]` row 7.7 by doing the backup.

### 7. Owner view (`/settings` section 07)

Observed:
- `src/app/settings/settings-sections.tsx` `SECTIONS` (6 `{id,label}` entries, comment „numbered 01-06”); kickers are
  literals in `SettingsSections` (`"01"`…`"04"`, prompts `` `0${5 + i}` ``).
- `src/app/settings/settings-sections.test.ts` counts `Niedostępne</` and `UNAVAILABLE_TEXT` (6 all-unavailable, 4 in
  the ok case); no E2E reads the kickers or the count (`tests/e2e/signal-portal-settings.spec.ts` checks `> 1` links;
  `settings.spec.ts` finds regions by name).
- `src/app/settings/page.tsx` `Settings`: `connection()`, `requireOwner()`, `settingsProps(process.env)`;
  `settings-props.ts` builds one view per section, each catching its own fault with one `portalLog` line.
- Form model: `src/app/settings/pool-form.tsx` `PoolForm` (`useActionMessage("settings:pool")`,
  `useActionState(guardAction(settled(msg, …), settledFail(msg, settingsFail)), null)`, `useRestoreFocus`,
  `onSubmit={msg.start}`, `FormFooter`/`FormMessage`).
- `src/components/reading-desk/confirm-delete.tsx` `ConfirmDelete` (`name`, `source`, `onConfirm` → `null|string`,
  `eyebrow`, `afterDelete`); used by `src/app/guests/guest-actions.tsx` `RemoveGuest` and
  `src/app/sources/remove-source.tsx` `RemoveSource`. `src/app/guests/actions.ts` `removeGuestAction` → `requireOwner`,
  core op, `logEvent` → `portalLog("guest_admin=remove", { detail: "result=<w>" })`, no address or id.
- `src/components/reading-desk/primitives.tsx` `StatTile` (`label`, `value`, `detail`, `muted`, `variant`), `Card`
  (`kicker`, `aside`, `focusableHeading`).

Recommendation: append `{ id: "subscribers", label: "Subskrybenci" }` and a `<Card kicker="07">` after the prompts;
`subscribersView` in `settings-props.ts` over a read-only `withNewsletterRead` (absent store → zeros, fault →
„niedostępne” + one `newsletter_db=<word>` line); two `StatTile`s „Potwierdzeni”/„Oczekujący” with `aside` naming the cap;
an `Input` for the address plus `ConfirmDelete` (`name` = the typed address, shown only back to the owner who typed
it; no list ever rendered, FR-028); `removeSubscriberAction` in `src/app/settings/actions.ts` (`requireOwner` first)
calling `removeSubscriber(env, address)` of `src/core/newsletter/operations.ts`, result `ok|not_found|invalid|busy|failed`;
toast on `ok`, inline otherwise; `portal: newsletter_admin=remove result=<w>`. Update `settings-sections.test.ts` counts
(7 / 5) and the fixture. `src/app/settings/settings-imports.test.ts` stays green (the new op is not one of its four
forbidden modules).

### 8. E2E

Observed:
- `playwright.config.ts`: `engine-seed` → `setup` → `plan-reading` → `chromium` → serial chain `chat-below`, `share`,
  `settings` (`/settings\.spec\.ts/`, also matching `signal-portal-settings.spec.ts`), `usage`, `manual`, `guests`,
  `feedback`; `anon` (`/.*\.anon\.spec\.ts/`, depends on `setup`, no storage state). `webServer` env: `PORTAL_PUBLIC_URL:
  baseURL` (`http://127.0.0.1:3102`), SMTP to the sink on `PORT+1`.
- `tests/e2e/support/mailbox.ts`: `mailCount`, `waitForLinkAfter`, `waitForMailAfter`, `mailsTo`, `waitForLinkTo`; the
  link helpers hard-code `/login/verify\?…`.
- `tests/e2e/support/engine-seed.ts` `seedEngineRoot` deletes each store trio (`share`, `settings`, `usage`, `plan`,
  `guests`, `editions`); `support/seed-constants.ts` holds shared addresses.
- `tests/e2e/signal-landing.anon.spec.ts` „the newsletter form is disabled, says wkrótce and sends nothing” is the old
  decision; `portal-landing.anon.spec.ts` (POST / redirects, `/landing` gated) stays.

Recommendation:
- Landing phase: rewrite the signal-landing newsletter case (form enabled, consent required, honeypot hidden).
- E2E phase: `newsletter.anon.spec.ts` — sign-up on the landing shows „Zgłoszenie przyjęte…”; the mail to an
  `example.org` seed address carries the confirm and unsubscribe links (parameterise the mailbox link helper by path);
  GET of the confirm page changes nothing (counts unchanged via the owner view in the owner spec, or a second POST
  answering `ok`); confirm button → confirmed state; a repeat sign-up answers the same text; unsubscribe → done; an
  unknown token → the same unknown state; `Cache-Control` on the pages. Owner case in a new serial project
  (`subscribers.spec.ts`, added to `testIgnore` of `chromium`, after `feedback`): sign-up via `page.request.post` with the
  `Origin` header, confirm from the mailbox, counts on section 07, removal by typed address with the toast. Add
  `newsletter.db*` to `seedEngineRoot` and the addresses to `seed-constants.ts`.
- Selectors: roles and the visible names above; the section by its region name „Subskrybenci”.

## Code References

- `src/core/portal/gate.ts` `landingRewrite`, `clientErrorOpen`, `guestRedirect`, `LANDING_HEADER` — where `newsletterOpen` goes
- `src/proxy.ts` `proxy`, `OPEN_PATHS` — logged-out branch order
- `src/core/portal/config.ts` `parsePublicUrl`, `readSessionConfig` — exact public origin, no SMTP names
- `src/core/db/portal-auth.ts` `issueLoginToken`, `consumeLoginToken` — token and atomic spend model
- `src/core/db/guests.ts` `newToken`, `hash`, `pruneGuests`, `withGuestsRead`, `openGuestsWriter` — store model
- `src/core/guests/address.ts` `normaliseGuestAddress`; `src/core/mail/recipients.ts` `parseRecipients`
- `src/core/guests/operations.ts` `sendInvite`, `inviteGuest` — mail through `readSessionConfig` + `readTransportConfig`
- `src/core/mail/invite-mail.ts` `composeInviteMail` — fixed-template model for the confirmation mail
- `src/core/portal/client-error.ts` `CAPS`, `SLOT`, `acceptClientError`; `src/app/api/client-error/route.ts` `readBoundedBody`, `POST`
- `src/app/login/actions.ts` `requestLink` — `after()` no-oracle shape
- `src/app/landing/newsletter.tsx` `Newsletter`; `newsletter.test.ts`; `landing-imports.test.ts` `ALLOWED`, `violations`; `landing-css.test.ts` `unscopedSelectors`
- `src/app/role-guard-scan.test.ts` `OPEN_ROUTES`, `OPEN_PAGES`, `OPEN_ACTIONS`
- `src/app/settings/settings-sections.tsx` `SECTIONS`, `SettingsSections`; `settings-sections.test.ts`; `settings-props.ts`; `pool-form.tsx` `PoolForm`
- `src/components/reading-desk/confirm-delete.tsx` `ConfirmDelete`; `src/app/guests/actions.ts` `removeGuestAction`, `logEvent`
- `deploy/systemd/ai-digest-run.sh` `mode_daily`, `step`, `daily_alerts`, `only_advisory_reasons`, `mode_backup`, `publish_backup`, `read_proxy_file`
- `src/core/run-notify-failure.ts` `ADVISORY_REASONS`, `ADVISORY_SENTENCE`
- `src/core/run-backup.ts` `runBackup`; `src/core/db/backup.ts` `verifyCopy`, `SnapshotVerifyError`; `src/core/run-backup.test.ts` `OLD_SNAP_FILE_RE`
- `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`, `verify_snapshot`
- `deploy/ops/ad-ops-root` `cmd_runs`; `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`; `src/core/portal/journal-seam.test.ts`
- `deploy/caddy/sites/ai-digest-portal.caddy` — headers, no `header_up`
- `playwright.config.ts` projects and `webServer`; `tests/e2e/support/mailbox.ts` `waitForLinkTo`; `support/engine-seed.ts` `seedEngineRoot`; `tests/e2e/signal-landing.anon.spec.ts`

## Architecture Insights

- Separate-store pattern (guests, settings, usage, plan, editions): own file and forward-only track, created by the first
  writer, readers answer „absent” and create nothing; the previous image never opens the file. `newsletter.db` follows it.
- Every logged-out write is an exact path + method predicate in `gate.ts`, a bounded JSON route, fixed journal words and
  a `globalThis` window. The shared `public-form.ts` turns that into one module S-09 reuses.
- Same operation for portal and CLI (PRD FR-015): `src/core/newsletter/operations.ts` behind both `/settings` and
  `pnpm run newsletter`.
- Ops changes reach the server only through the reinstall; regex sets are duplicated in the wrapper and the Pi script,
  and an opt-in flag decouples the image from the owner's Pi copy (the usage.db lesson: „one sitting” caused a window).

## Historical Context (from prior changes)

- `context/archive/2026-11-28-guest-access/research.md` + `plan.md` — closest worked example (store, operations, door,
  role gate, owner view, ops sweep, browser proof in 7 phases); proposed `AI_DIGEST_BACKUP_GUESTS` and deferred the guest
  backup to S-07 (follow-up #1, `[human]` row 7.7). Supported: this slice takes it.
- `context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md` #8 — „an optional store should be skipped
  with a `meta` word, not fail the snapshot”. Fires now.
- `context/archive/2026-11-17-portal-landing-page` #2 (forgeable `LANDING_HEADER`) — not fired: the landing renders no
  data and the form posts elsewhere.
- `context/archive/2026-11-23-portal-error-alarms` F7 — fires (new landing client code): an anon case that the live form
  renders without the landing error boundary and a fetch failure shows the kit's error line.
- `context/archive/2026-11-22-signal-landing` CSS guard gaps O2 — fires if form styles land in `landing.css`.
- usage.db backup sequence (`deploy/README.md` § 17.2 „w jednym posiedzeniu”) — the window this slice avoids with the
  enable file.

## Related Research

- `context/archive/2026-11-28-guest-access/research.md`

## Proposed phase shape (for `/10x-plan`)

1. **Newsletter store, rules, operations and CLI** — `Driver: tdd`, `Full e2e in phase gate: no`. Track
   `newsletter-migrations/0001`, `src/core/db/newsletter.ts`, tokens, caps, prune-on-write, `src/core/newsletter/operations.ts`
   (`signup`, `confirm`, `unsubscribe`, `counts`, `removeSubscriber`, `prune`), confirmation mail (`DESIGN-GAP 5`),
   `pnpm run newsletter`, `next.config.ts` track, image-smoke line.
2. **Public routes and the proxy gate** — `Driver: tdd`, `Full e2e in phase gate: yes` (proxy). `public-form.ts`
   (honeypot, Origin, process window, bounded body), `newsletterOpen`, three routes with `after()`, journal words,
   `role-guard-scan` `OPEN_ROUTES`.
3. **Landing form and the confirm/unsubscribe pages** — `Driver: impl`, `Full e2e in phase gate: yes` (UI). Client leaf,
   `@/lib/newsletter-signup`, `ALLOWED`, `newsletter.test.ts` rewrite, landing CSS scope rows, two pages + an import
   guard, `OPEN_PAGES`, signal-landing spec rewrite, DESIGN-GAPs 1–3.
4. **Owner section „Subskrybenci” (07)** — `Driver: impl`, `Full e2e in phase gate: yes` (UI). View, action, counts test.
5. **Ops: retention step, backup opt-in, journal seam, docs** — `Driver: impl`, `Full e2e in phase gate: no`. Wrapper
   step + advisory reason, backup flag + enable file + regexes + Pi script + too_new skip, `ad-ops-root` words, fault ERE
   + seam rows, runbook §§ 15–17, `AGENTS.md`; owner `[human]` rows (Pi copy, enable file, copy rows 1–5, caps).
6. **Browser proof of the public flow and the owner removal** — `Driver: e2e`, `Full e2e in phase gate: yes`.

## Open Questions

- Cap numbers (process 10/10 min, 1 per address/24 h, 20 global/24 h, pending 50, `SUBSCRIBER_CAP` 50) — owner,
  PRD Open Question 4; not blocking (`[human-review]`).
- Raw unsubscribe token vs a secret — owner confirms; not blocking.
- Copy for DESIGN-GAPs 1–5 — owner, `[human]` rows.
- Not verified here: Caddy's default header forwarding (documentation default) and the Next 16 Server Actions origin
  internals (not used by this design).
