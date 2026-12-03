# newsletter-delivery Implementation Plan

## Overview

Roadmap slice S-08 `newsletter-delivery` of M-3 (PRD v4 US-03, FR-025; `prd.md` is v1, the current PRD is
`context/foundation/prd-v4.md`). After the owner's edition mail (Tuesday or Friday) goes out, a separate systemd unit
mails that edition to every confirmed subscriber: one mail per address, at most `SUBSCRIBER_CAP` 50, a 5 s pause
between mails (owner input H-327), a per-subscriber unsubscribe link in the footer and an RFC 8058 one-click
`List-Unsubscribe` header that the existing public door learns to honour. A list failure never touches the owner's
mail, the Friday/Tuesday exit or its alarms.

Inputs: `change.md` (scope, claims checked, decisions 1–7), `research.md` (Q1–Q5 with anchors, phase shape, open
questions 1–5), the `/10x-research` handoff, owner inputs H-327 (ceiling 50, pause 5 s), H-222 (first real sign-up
verified), H-221 (people backup, open, a `[human]` row here), H-179 (Tuesday timer, open, unchanged). Lesson
(`lessons.md`, the only entry): „accept a retry-only pass only for a known flaky with an open issue” — binds the full
E2E of phases 3 and 5 and every `(CI at ship)` row. **The run never mails the real list**: tests use the in-process
`smtp-server` and the E2E sink only.

## Current State Analysis

- No delivery code exists. `src/core/db/newsletter.ts` exports `recordSignup`, `confirm`, `unsubscribe`,
  `removeByAddress`, `counts`, `prune`, `withNewsletterRead`, `openNewsletterWriter`; nothing lists confirmed rows with
  their tokens. `subscribers.unsubscribe_token` is stored raw on purpose („the digest mail of a later slice rebuilds its
  link”, `0001_subscribers.sql`); `subscribers.id` has no `AUTOINCREMENT` (reusable after a delete). An unsubscribe
  deletes the row at once.
- Editions: `src/core/db/editions.ts` `EditionStore` (`edition`, `latest`, …) over `withEditionsRead` (read-only,
  `none` for an absent file); `EditionRow` carries `label`, `week`, `slot`, `path`, `sentAt`.
- Mail: `src/core/mail/compose.ts` `composeDigestMail({ week, slot, markdown })` → `{ subject, text, html }` (HTML via
  `htmlShell`, no footer hook); `src/core/mail/smtp.ts` `MailTransport.sendMail` accepts only
  `from, to, replyTo, subject, text, html` (no `headers`); `readTransportConfig` (five names), `isCertainlyUndelivered`,
  `smtpCode`, `smtpStage`. `src/core/run-send.ts` `runSend` mails the owner's list; `run-transcripts.ts` has the
  injected-`sleep` pause pattern.
- Base URL: `PORTAL_PUBLIC_URL` lives only in `portal.env` (runbook § 16); `readSessionConfig`
  (`src/core/portal/config.ts`) needs it plus `AI_DIGEST_ROOT`; `newsletter/operations.ts` `signup` builds
  `${publicUrl}/newsletter/unsubscribe?token=…`.
- Door: `src/core/newsletter/door.ts` `handleDoor` reads the token only from the urlencoded body
  (`FORM_TYPE` refuses `multipart/form-data` with 415), passes an absent/`null` Origin, answers a relative 303. A
  provider's one-click POST to `…?token=…` with body `List-Unsubscribe=One-Click` today unsubscribes nobody (303 `done`
  with an empty token). `src/core/portal/gate.ts` `newsletterOpen` opens exactly five pairs; `GET
  /api/newsletter/unsubscribe` answers 401 (asserted by `tests/e2e/newsletter-door.anon.spec.ts`).
- Wrapper: `deploy/systemd/ai-digest-run.sh` `mode_friday` (both modes) runs `step build-digest`, `step send`, prints
  `run: mode=<m> alert=…` and `finish`; every `step` exit folds into `WORST`, any `RUN_REASONS` raises the exit to 1;
  the units have `OnFailure=ai-digest-alert@%n.service` and no `SuccessExitStatus`. `step` knows only `--env-file
  secrets.env`; `portal.env` is used by `mode_portal` only. `record_run` already returns early for a mode outside
  `daily|friday|tuesday|check|backup`; `runs-migrations` `mode CHECK` has no `newsletter`.

## Desired End State

- `pnpm run newsletter send` mails the newest edition the owner received (`sent_at` set, at most 36 h old) to every
  confirmed subscriber not yet served for that edition, one mail per address, 5 s apart, with a footer link and the
  `List-Unsubscribe` + `List-Unsubscribe-Post` headers; it prints counts and fixed words only, never an address.
- A delivery record in a new `data/newsletter-sends.db` (own track) makes reruns idempotent: `sent`/`rejected`/`started`
  (uncertain) rows are never mailed again; a certain failure is retried by the next trigger.
- `ai-digest-newsletter.service` (static, never enabled) runs `ai-digest-run newsletter` with `portal.env`; `mode_friday`
  starts it with `systemctl start --no-block` after its alert line whenever its `send` step ran. Its failure mails the
  owner through its own `OnFailure`; the Friday/Tuesday exit, reasons and alarm lines are byte-identical.
- One-click: a POST to `/api/newsletter/unsubscribe?token=<t>` with the form field `List-Unsubscribe=One-Click`
  (urlencoded or multipart) unsubscribes and answers 200 (no-store); `GET /api/newsletter/unsubscribe?token=<t>` answers
  a relative 303 to the existing page (GET never mutates).
- Verify: per-phase local gate (contract § Verification), full E2E in phases 3 and 5, the installer container test and
  shellcheck in phase 4, the `[reviewer] (CI at ship)` rows, the post-ship `[human]` rows.

### Key Discoveries:

- `openDatabase` (`src/core/db/open.ts` `migrate`) throws `DB_TOO_NEW` on a newer `user_version`; a `0002` on the
  `newsletter-migrations` or `editions-migrations` track would break the previous image's sign-up, door, counts and
  backup at rollback (research Q1). Hence a separate file and track.
- `deploy/systemd/units.test.ts` `UNITS` and „the directory holds exactly the fourteen units”, `install-ops.sh` `UNITS`,
  `install-ops.test.sh` `UNITS`, `scripts/prod-reinstall-local.sh` `SERVICES`, the `systemctl is-active` list of
  `scripts/prod-deploy-local.sh`, the wrapper's manual refusal loop (`for u in daily friday tuesday check backup`) and
  `deploy/ops/ad-ops-root` `cmd_runs` (`for spec in daily:40 …`) each enumerate units/modes by hand.
- `src/core/run-notify-failure.ts` `UNIT` (`^ai-digest-[a-z]+\.service$`) already accepts `ai-digest-newsletter.service`;
  `INTRO` falls back to „Jednostka … zakończyła się błędem.”.
- `src/app/role-guard-scan.test.ts` lists open route methods; a `GET` export on the unsubscribe route file must be listed.
- CI logs of `fbd0e48ec6d74c658cbd631d2cd4f9809a0d747b` (read in this step through `scripts/ci-local.sh --log`): gate
  `Test Files  246 passed (246)`, ops-check `ALL PASSED`, e2e `140 passed (3.7m)`, image `PASS: editions track in the
  image`.

## What We're NOT Doing

- No change to `runSend`, the owner's mail, any Friday/Tuesday line, ERE, reason or `FRIDAY_SENTENCE`.
- No migration on `ai-digest.db` (track 8), `newsletter-migrations`, `editions-migrations` or `runs-migrations`; no
  `record-run` row for the list unit (journal only).
- No backup of `newsletter-sends.db` (`run-backup.ts` `optional`, `SNAP_FILE_RE`, `SUMS_LINE_RE`, the pull script
  unchanged): losing it risks at most one duplicate of an edition ≤ 36 h old.
- No owner-view line under `/settings` 07 „Subskrybenci” (DESIGN-GAP 2 out of scope; journal and `ssh ad-ops runs` show
  list sends).
- No re-send to the list on the owner's manual `send <label>` (change.md decision 7); no „resend to the list” command.
- No portal read of `newsletter-sends.db` (no `next.config.ts` track entry; the engine image copies `src/core` whole).
- Follow-ups `2026-11-29-newsletter-signup` #1 (`readBoundedBody` copies in four owner routes; same item as
  `tester-request-form` #1 and `audit-s09-fixes` #1) and #4 (quiet window re-arm) stay out; re-armed in this change's
  `follow-ups/review-fixes.md` at slice close. Why: #1's premise („adds another public form”) is false (the one-click
  branch extends the existing door, which already uses the shared helper; no owner route is touched); #4 is a sign-up
  abuse rule bounded by `SIGNUP_LIMITS.global24h` and its fix needs a `newsletter-migrations` `0002`, the rollback trap
  of Key Discoveries. `2026-11-29-newsletter-signup` #2 is already closed (`PORTAL_ERROR_EREs.fault`).
- No timer for the list unit, no change to timer enablement; H-179 (Tuesday timer) stays the owner's.

## Implementation Approach

Five coarse phases, each green alone. Phase 1 is the data layer (new store + readers). Phase 2 is the engine command
over it (mail composition, transport headers, the send loop). Phase 3 is the public door's one-click branch and its GET
redirect (routes → full E2E). Phase 4 is ops (wrapper mode, unit, the Friday trigger, every unit list, failure-mail
intro), the runbook, `AGENTS.md` and the seam sweep — the last `impl`/`tdd` phase. Phase 5 is the browser proof of the
whole chain (`e2e`).

Deploy order at ship: `scripts/prod-deploy-local.sh deploy <sha>`, then `scripts/prod-reinstall-local.sh <sha>`.

| Combination | Effect | Safe? |
|---|---|---|
| new image + old wrapper (between the halves) | no trigger, no list unit: nobody on the list is mailed; one-click works | yes |
| new image + new wrapper | list sent after each owner send | yes |
| previous image + new wrapper (rollback) | the list unit runs `newsletter send` on an image without it; the wrapper sees the old usage line and prints `run: mode=newsletter skipped reason=image_predates`, exit 0 (no alert) | yes |
| previous image + `newsletter-sends.db` present | the previous image never opens it | yes |

## Phase 1: Delivery store and confirmed-subscriber reader

Driver: tdd
Driver why: the store, its idempotency rules and the readers are absent pure data logic that failing store tests can lead.
Full e2e in phase gate: no

### Overview

Research Q1. **Engine image affected: yes** (new track under `src/core`). **`deploy/` affected: no.** New table on a new
file, so no populated-table proof is needed (no existing table altered).

### Changes Required:

#### 1. New store `newsletter-sends.db`

**File**: `src/core/db/newsletter-sends-migrations/0001_deliveries.sql`, `src/core/db/newsletter-sends.ts`,
`src/core/db/newsletter-sends.test.ts`

**Intent**: a per-edition × subscriber delivery record the previous image never opens, so a rerun or retry never mails
anyone twice and a cut run resumes.

**Contract**: `CREATE TABLE IF NOT EXISTS deliveries (edition TEXT NOT NULL, subscriber_key TEXT NOT NULL, state TEXT
NOT NULL CHECK (state IN ('started','sent','rejected')), started_at TEXT NOT NULL, ended_at TEXT, smtp INTEGER, PRIMARY
KEY (edition, subscriber_key))` (header comment: fixed words, ISO UTC, no address, no raw token). Module (the
`editions.ts`/`plan.ts` pattern): `newsletterSendsMigrationsDir`, `newsletterSendsDbPath(root)`,
`openNewsletterSendsWriter(root)` (cached per path, `openDatabase`), `closeNewsletterSendsDbs()`,
`subscriberKey(unsubscribeToken)` = sha256 hex, `createDeliveryStore(db)` with `begin(edition, key, now) →
"begun" | "exists"` (one `INSERT … ON CONFLICT DO NOTHING`; `exists` for any earlier state), `markSent`,
`markRejected(…, smtp)`, `forget(edition, key)` (deletes a `started` row only), `prune(now)` (rows with `started_at`
older than 35 days; called once per writer run). Created by the first writer only.

#### 2. Confirmed-subscriber reader and edition pick

**File**: `src/core/db/newsletter.ts`, `src/core/db/newsletter.test.ts`, `src/core/db/editions.ts`,
`src/core/db/editions.test.ts`

**Intent**: the send reads who to mail and which edition, read-only.

**Contract**: `confirmedSubscribers(db): { address: string; unsubscribeToken: string }[]` — `state = 'confirmed'`,
`ORDER BY confirmed_at, id`, `LIMIT SUBSCRIBER_CAP`; `isConfirmed(db, unsubscribeToken): boolean` (re-checked before each
mail, so an unsubscribe mid-run is honoured). `EditionStore.latestSent(): EditionRow | undefined` — newest by `label`
among rows with `sent_at` not null. Both used through `withNewsletterRead`/`withEditionsRead` (no new writer path).

#### 3. Image smoke

**File**: `scripts/image-smoke.sh`

**Intent**: the new track ships in the engine image.

**Contract**: a block after the editions one, same shape, importing `newsletterSendsMigrationsDir` from
`/app/src/core/db/newsletter-sends.ts`, needle `0001_deliveries.sql`, `ok "newsletter-sends track in the image"`.

### Success Criteria:

#### Automated Verification:

- `newsletter-sends.test.ts`: first `begin` → `begun`, a second `begin` for the same pair (after `started`, `sent` or `rejected`) → `exists`; `forget` deletes only a `started` row; `prune` drops rows older than 35 days and keeps newer ones; the file is created only by the writer; `subscriberKey` is 64 hex and never equals the token; the schema holds no address column.
- `newsletter.test.ts`: `confirmedSubscribers` returns confirmed rows only, ordered by `confirmed_at`, capped at `SUBSCRIBER_CAP` (51 confirmed rows → 50, the newest left out); `isConfirmed` false after `unsubscribe`; `editions.test.ts`: `latestSent` skips a newer unsent label and returns undefined when none is sent.
- Deliberate breaks, each red then restored, meta-check in handoff §3: drop `ON CONFLICT DO NOTHING` from `begin` (the second-`begin` row must go red on the answer, not only on a thrown error); remove the `LIMIT` from `confirmedSubscribers` (the 51-row case must go red).
- Gate: lint, typecheck, Vitest baseline (246 files / 4951 tests) + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [reviewer] (CI at ship) ci-local image: the new track is in the image — regex `^PASS: newsletter-sends track in the image$`; the sibling line `PASS: editions track in the image` was seen in `scripts/ci-local.sh --log fbd0e48ec6d74c658cbd631d2cd4f9809a0d747b image`

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: List send command `newsletter send`

Driver: tdd
Driver why: the send loop, its stop rules, the footer and the headers are absent and a fake transport or the in-process smtp-server can fail first.
Full e2e in phase gate: no

### Overview

Research Q2, Q5, „Which edition the list sends”, the pause. **Engine image affected: yes. `deploy/` affected: no.**

### Changes Required:

#### 1. Transport headers and the list mail

**File**: `src/core/mail/smtp.ts` `MailTransport`, `src/core/mail/compose.ts` `composeDigestMail`,
`src/core/mail/list-mail.ts` (new), `src/core/mail/list-mail.test.ts`, `src/core/mail/compose.test.ts`

**Intent**: a subscriber gets the owner's edition body plus a footer that says why it came and how to leave, and the
one-click headers.

**Contract**: `MailTransport.sendMail` message gains optional `headers?: Record<string, string>` (nodemailer passes it
through). `composeDigestMail` gains an optional `footer?: { text: string; html: string }` appended inside `htmlShell`
and after the text body; without it the output is byte-identical (a test compares). `composeListMail({ week, slot,
markdown, publicUrl, unsubscribeToken })` → `{ subject, text, html, headers }`: subject = the owner's subject; footer
link = `${publicUrl}/newsletter/unsubscribe?token=<encoded>` (the page, same URL shape as the confirmation mail);
`headers` = `List-Unsubscribe: <${publicUrl}/api/newsletter/unsubscribe?token=<encoded>>` and `List-Unsubscribe-Post:
List-Unsubscribe=One-Click`. Footer copy (DESIGN-GAP 1, comment `// DESIGN-GAP: subscriber footer proposed by the plan
(owner accepts it in a [human] row).`): text „Dostajesz ten mail, bo ten adres zapisano na newsletter AI Digest i
zapis potwierdzono. Wypisz się jednym kliknięciem: <link>”; HTML the same sentence with the link text „Wypisz się”.

#### 2. The send operation

**File**: `src/core/newsletter/deliver.ts` (new), `src/core/newsletter/deliver.test.ts`

**Intent**: one engine operation the CLI runs (FR-015 pattern), idempotent, bounded, never printing an address.

**Contract**: `deliverEdition(deps)` with injected `env`, `root`, `now`, `sleep`, `readFile`, `transport` factory, `out`.
Order: (1) `withEditionsRead` → `latestSent()`; none → `skipped reason=no_edition`; `sentAt` older than 36 h →
`skipped reason=stale edition=<label>`; (2) `withNewsletterRead` → `confirmedSubscribers`; absent store →
`skipped reason=no_store`; zero rows → `skipped reason=no_subscribers`; a read fault → exit 2 `store=<busy|unavailable>`;
(3) only now config: `readTransportConfig` + `readSessionConfig` (`PORTAL_PUBLIC_URL`); missing → `refused reason=config
missing=<NAMES>` exit 2; (4) compose once from `join(root, edition.path)`; `transport.verify()` once (a failure stops
before any row: `stopped=auth|conn`); (5) per subscriber, in this order (plan-review F3): the deadline check (below); `isConfirmed`
false → counted `gone=`, no row written; `begin` says `exists` → counted `held=`, no pause, next; `sleep(LIST_PAUSE_MS)`
(5000, exported) only when a mail was already sent in this run; one `sendMail` with `to` = that one address (a stop
between `begin` and the send leaves a `started` row = uncertain, the safe side); success → `markSent`; RCPT TO 550–554 (`smtpStage` `rcpt` +
`smtpCode`) → `markRejected`, continue; any other certain failure (`isCertainlyUndelivered`) → `forget`, stop
(`stopped=throttle` for 4xx, `refused` for 5xx, `auth` for the auth stage); a fault with no reply → the row stays
`started` (uncertain, never re-sent), stop `stopped=conn`; elapsed over `LIST_DEADLINE_MS` (15 min) before the next
mail → stop `stopped=deadline`; a delivery-store fault → stop `stopped=store` exit 2. `prune` once per run. Summary line
`newsletter: send edition=<label> subscribers=<n> sent=<n> rejected=<n> uncertain=<n> held=<n> gone=<n> left=<n>[
stopped=<word>[ smtp=<code>]]`. Exit 0 finished or skipped (rejected rows do not raise it), 1 stopped or `uncertain>0`,
2 config, store fault. Every transport and store throw is caught inside `deliverEdition` and mapped to these words, a
3-digit `smtp=` and at most ` | Name CODE`; no error `message` or `response` text is ever printed (nodemailer puts the
recipient address into both, plan-review F4), so nothing reaches `fatal.ts`.

#### 3. CLI

**File**: `src/core/run-newsletter.ts` (`send`, `USAGE`), `src/core/run-newsletter.test.ts`

**Intent**: `pnpm run newsletter send` is the wrapper's and the owner's entry.

**Contract**: `send` takes no argument (usage exit 2 otherwise); real transport through `createTransport`, real
`setTimeout` sleep; `USAGE` becomes `usage: newsletter counts | remove <address> | prune | send`. The old usage text
`usage: newsletter counts | remove <address> | prune` is frozen as a constant in `deploy/engine-line-fixtures.ts`
(`NEWSLETTER_USAGE_PREDATES`) for phase 4's wrapper; a test asserts the new `USAGE` differs from it.

### Success Criteria:

#### Automated Verification:

- `list-mail.test.ts` / `compose.test.ts`: the owner's `composeDigestMail` without `footer` is byte-identical to a snapshot taken before the change; the list mail carries the owner's subject, the footer in text and HTML with the page URL, both headers with the API URL and the encoded token.
- `deliver.test.ts` (fake transport, injected `sleep` recording calls): 3 subscribers → 3 mails, each `to` one address, `sleep(5000)` twice; a rerun sends 0 (`held=3`); RCPT 550 on the second → `rejected=1`, the third still mailed; a 421 on the second → `forget`, `stopped=throttle smtp=421`, `left=2`, rerun mails the second and third; a socket error without a reply on the second → `uncertain=1`, rerun never mails it; an unsubscribe between mails → `gone=1`; stale (37 h), no edition, unsent newest, absent store, zero subscribers → the `skipped` words, no transport created; missing `PORTAL_PUBLIC_URL` with subscribers → exit 2 `missing=PORTAL_PUBLIC_URL`, with none → skipped exit 0; the deadline stop; no output line contains `@` or a token, with every fake transport error carrying the recipient address in its `message` and `response` (plan-review F4).
- One integration row with the in-process `smtp-server` (the `run-send.test.ts` pattern): the received message has `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers and one recipient.
- Deliberate breaks, each red then restored, meta-check in handoff §3: send to the whole list in one `to` (the one-address row must go red); treat a no-reply fault like a certain failure (the uncertain-never-resent row must go red on the second run's mail count, not only on the word); drop the `isConfirmed` re-check (the `gone` row goes red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped.

#### Manual Verification:

- [human] Owner accepts the DESIGN-GAP 1 subscriber footer copy in `src/core/mail/list-mail.ts` `composeListMail` and the subject equal to the owner's; and the edition body sent unchanged, including the owner-facing sections „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami” (plan-review F7); and confirms decisions 3, 5 and 6 (`[human-review]`: `portal.env` for the list unit, an alert mail on a non-zero list exit, an uncertain mail never re-sent)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: One-click unsubscribe door

Driver: tdd
Driver why: the one-click branch and the GET redirect are absent and door and gate test rows can fail first.
Full e2e in phase gate: yes

### Overview

Research Q3. **Engine image affected: yes** (portal). **`deploy/` affected: no.**

### Changes Required:

#### 1. One-click branch in `handleDoor`

**File**: `src/core/newsletter/door.ts` `handleDoor`, `src/core/newsletter/door.test.ts`

**Intent**: a mail provider's RFC 8058 POST to the header URI ends the subscription without a login, a page or an
Origin (PRD v4 „wypis zawsze działa”).

**Contract**: for `kind === "unsubscribe"` only, when the request URL carries `token` and the bounded body, parsed as a
form (urlencoded, or `multipart/form-data` for this branch only), has the field `List-Unsubscribe` equal to `One-Click`:
the token comes from the query, the same operation, window and journal rules run (`newsletter_unsubscribe=<word>`),
and the answer is `200` with an empty body and `Cache-Control: no-store` (unknown token included; the window's 429
unchanged). The form branch (body token, 303) is unchanged; `multipart` without the one-click field keeps the 415. Size,
config and Origin checks run first as today.

#### 2. GET redirect and the gate

**File**: `src/app/api/newsletter/unsubscribe/route.ts` (new `GET`), `src/core/newsletter/door.ts` (`unsubscribeGet` or
similar shell-free helper), `src/core/portal/gate.ts` `newsletterOpen`, `src/core/portal/gate.test.ts`,
`src/app/role-guard-scan.test.ts`, `tests/e2e/newsletter-door.anon.spec.ts`

**Intent**: a mail client without one-click opens the header URI with GET and lands on the existing confirm-by-button
page; GET never mutates.

**Contract**: `GET /api/newsletter/unsubscribe?token=<t>` → relative 303 `Location: /newsletter/unsubscribe?token=<t>`
(re-encoded; no token → `/newsletter/unsubscribe`), `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, no store
opened, no journal line. `newsletterOpen` adds exactly `GET|HEAD /api/newsletter/unsubscribe` (six pairs; `PUT`,
`DELETE` and neighbours stay gated). `role-guard-scan` lists the GET as open. In the door spec the row `["GET",
"/api/newsletter/unsubscribe"]` → 401 becomes `["PUT", "/api/newsletter/unsubscribe"]` and a new row asserts the GET
303 with its `Location`.

### Success Criteria:

#### Automated Verification:

- `door.test.ts`: one-click urlencoded and multipart with a valid token → 200 empty, no-store, the subscriber row gone, one `newsletter_unsubscribe=ok` line; unknown token → 200 and `=unknown`; body token + one-click field without a query token → the form branch (303); a foreign Origin → 403 as before; `multipart` without the field → 415; confirm never takes the one-click branch; the GET helper → 303 with the re-encoded token, no store touched.
- `gate.test.ts`: `GET` and `HEAD /api/newsletter/unsubscribe` open, `PUT`/`DELETE` and `GET /api/newsletter/confirm` closed; `role-guard-scan.test.ts` green with the new open GET.
- `journal-emitters-scan.test.ts` green (no new failure word).
- Deliberate breaks, each red then restored, meta-check in handoff §3: read the one-click token from the body instead of the query (the valid-token row must go red on the row still present, not only on the status); drop the `GET` pair from `newsletterOpen` (the E2E GET row must go red with 401 in the full suite, proving the proxy and not only the unit row).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (140) + delta, no retry-only pass (lesson).

#### Manual Verification:

- [reviewer] `tests/e2e/newsletter-door.anon.spec.ts` keeps every other 401 row and the 303/403 rows of the form POST unchanged; the only edits are the GET row and its replacement

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 4: List unit, Friday trigger, ops lists, failure mail, docs and seam sweep

Driver: impl
Driver why: ops glue mirroring `mode_manual`/`mode_backup` and the manual unit, with wrapper and unit tests written alongside, plus docs.
Full e2e in phase gate: no

### Overview

Research Q4. Last `impl`/`tdd` phase: the seam sweep. **Engine image affected: yes** (`notify-failure` intro).
**`deploy/` affected: yes** (reaches the server only through `scripts/prod-reinstall-local.sh <sha>` after the deploy).

### Changes Required:

#### 1. Wrapper mode `newsletter` and the trigger

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_newsletter`, `step`, `mode_friday`, the dispatch `case`, the
manual refusal loop, header comment), `deploy/systemd/ai-digest-run.test.ts`, `deploy/engine-line-fixtures.ts`

**Intent**: the list runs on its own track after the owner's mail, with its own lock wait, timeout and alert, and the
Friday/Tuesday run is unchanged apart from one informational line.

**Contract**: `step`'s second argument accepts `portal` → `--env-file "$APP_DIR/portal.env"` (never `secrets.env`).
`mode_newsletter`: no `portal.env` → `run: mode=newsletter skipped reason=no_portal_env`, exit 0; `resolve_tag`;
`lock 600`; `run: mode=newsletter app_tag=<tag> start`; `step newsletter-send portal no 1200 newsletter send`; when the
step output holds `NEWSLETTER_USAGE_PREDATES` (fixture copy, a test keeps the wrapper literal equal) →
`run: mode=newsletter skipped reason=image_predates`, exit 0; else `finish "$WORST"` (no `record_run`: it already
returns for this mode). `mode_friday`: after the alert line, when the `send` step ran (not skipped), `run systemctl
start --no-block ai-digest-newsletter.service` → `run: mode=<m> newsletter=started|start_failed`; neither changes
`WORST`, `RUN_REASONS` or the alert line. The manual refusal loop adds `newsletter`. Dispatch `newsletter)` with no
argument. `step` captures, for `MODE == newsletter` only, the old usage line and the summary line from its `OUT_FILE`
before it deletes it (the `BACKUP_SKIPPED` pattern); `mode_newsletter` then prints `run: mode=newsletter edition=<label>
sent=<n> rejected=<n> uncertain=<n> left=<n>[ stopped=<word>]` (integers and fixed words matched by `NEWSLETTER_SEND_ERE`
in `deploy/engine-line-fixtures.ts`, a wrapper copy kept equal by a test; nothing else copied), because `ssh ad-ops runs`
prints only `run: mode=` lines and never an engine line (plan-review F2).

#### 2. Unit

**File**: `deploy/systemd/ai-digest-newsletter.service` (new), `deploy/systemd/units.test.ts`

**Intent**: a static oneshot the wrapper starts; never enabled, no timer.

**Contract**: `Description=AI Digest newsletter run (the edition to confirmed subscribers)`, `Wants`/`After`
`network-online.target docker.service`, `OnFailure=ai-digest-alert@%n.service`, `Type=oneshot`,
`ExecStart=/usr/local/sbin/ai-digest-run newsletter`, `SyslogIdentifier=ai-digest-run`, `TimeoutStartSec=40min`
(lock 600 + container 1200 + kill 30 + slack), no `[Install]`. `units.test.ts` „exactly the fifteen units”.

#### 3. Every hand-kept unit and mode list

**File**: `deploy/ops/install-ops.sh` `UNITS` (+ header „fourteen”), `deploy/ops/install-ops.test.sh` `UNITS`,
`scripts/prod-reinstall-local.sh` `SERVICES`, `scripts/prod-deploy-local.sh` `systemctl is-active` list,
`deploy/ops/ad-ops-root` `cmd_runs` (`newsletter:12` tail, the mode list in its comment), `deploy/systemd/ai-digest-run.sh`
`mode_alert` unit `case` (today it answers `run: mode=alert unknown unit`, exit 2, and mails nothing for an unlisted unit;
plan-review F1), `src/core/status/run-active.ts` `STALE_AGE_MS` (`newsletter: 45 * MIN`; `lock` writes `mode=newsletter`
into `run-active`, which pauses chat for the list run and would otherwise count as a 4 h unknown mode, plan-review F5) and
their tests

**Intent**: install, reinstall, deploy refusal and `ssh ad-ops runs` know the new unit.

**Contract**: the unit name joins each list; `prod-*` refuse while it is active, as for the other services;
`ad-ops runs` prints the `run: mode=newsletter` tail.

#### 4. Failure-mail intro

**File**: `src/core/run-notify-failure.ts` `INTRO`, `src/core/run-notify-failure.test.ts`

**Intent**: a list failure mail says the owner's edition already went out (DESIGN-GAP 3).

**Contract**: `"ai-digest-newsletter.service"`: „Wysyłka wydania do subskrybentów zakończyła się błędem. Twój mail
wydania wyszedł wcześniej i nie jest tym dotknięty; linia `newsletter: send` poniżej mówi, ile adresów zostało —
następne uruchomienie (ponowienie 07:30 albo `systemctl start ai-digest-newsletter.service`) wznowi wysyłkę.” under
`// DESIGN-GAP: sentence proposed by the plan (owner accepts it in a [human] row).`; other units byte-identical.

#### 5. Runbook and AGENTS.md

**File**: `deploy/README.md` §§ 7, 15, 16, 17; `AGENTS.md` (newsletter bullet, `deploy/` bullet, Commands)

**Intent**: the operator and the agent guide state the list track exactly as the code does.

**Contract**: § 15 fifteen units, the static list unit started by the wrapper, rollback effect (`image_predates`); § 16
`portal.env` also read by the list unit, the one-click/GET pairs (six `newsletterOpen` pairs); § 17
`newsletter-sends.db` not backed up and why; § 7 the list after the owner's mail, a manual restart within 36 h.
`AGENTS.md`: `pnpm run newsletter … | send` with its line and exits, the store, the six pairs, fifteen units.

#### 6. Seam sweep

**File**: touched modules' comments, `context/changes/newsletter-delivery/follow-ups/review-fixes.md`

**Intent**: no stale „five pairs”, „fourteen units”, old usage text outside the fixture, duplicated SMTP stage
classifier or second pause/cap constant left by phases 1–4.

**Contract**: greps recorded in handoff §3 over `src/`, `deploy/`, `scripts/`, `AGENTS.md`; follow-ups #1 and #4 of
`2026-11-29-newsletter-signup` re-armed with their triggers.

### Success Criteria:

#### Automated Verification:

- `ai-digest-run.test.ts` (fake docker/systemctl): `newsletter` with no `portal.env` → skipped exit 0; with it → one container with `--env-file …/portal.env` and no `secrets.env`, `lock 600`; the old usage line → `skipped reason=image_predates` exit 0; step exit 1 → `exit=1`; no `record-run` container; a Friday and a Tuesday run with `send` → `systemctl start --no-block ai-digest-newsletter.service` after the alert line, the alert line and exit byte-identical to today; `send` skipped → no start; `start_failed` keeps the exit; the manual run refuses while the newsletter unit is active; `alert ai-digest-newsletter.service` runs `notify-failure` (not `unknown unit`); a summary line → one `run: mode=newsletter edition=… sent=…` line with integers only.
- `units.test.ts` fifteen units and the new unit's fields; `run-notify-failure.test.ts` the new intro, other units unchanged; `run-active.test.ts` `newsletter` stale age; the `prod-*` and `ad-ops-root` tests with the new unit.
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean.
- Seam-sweep greps recorded in handoff §3.
- Deliberate breaks, each red then restored, meta-check in handoff §3: let the trigger's failure set `WORST=1` (the byte-identical Friday row must go red); pass `secrets.env` to the newsletter step (the env-file row must go red); drop the unit from `install-ops.sh` `UNITS` (the container test must go red, not only `units.test.ts`); drop it from `mode_alert`'s `case` (the alert row must go red on `unknown unit`).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped.

#### Manual Verification:

- [human] Owner accepts the DESIGN-GAP 3 intro in `src/core/run-notify-failure.ts` `INTRO["ai-digest-newsletter.service"]` and decisions 1 and 2 (`[human-review]`: a separate wrapper-started unit, journal-only)
- [human] Before the first real list send (a confirmed subscriber exists): the owner creates `/opt/ai-digest/backup-people` after copying the pull script (runbook § 17, ledger H-221) or accepts the send without it — blocks: none
- [human] Post-ship: after the first Friday or Tuesday run with a confirmed subscriber, `ssh ad-ops runs` shows `run: mode=<friday|tuesday> newsletter=started` and a `run: mode=newsletter` tail with a `run: mode=newsletter edition=… sent=…` count line and no address; the mail arrives with the footer, and both the footer link and the provider's „Anuluj subskrypcję” remove the address — blocks: none
- [reviewer] Seam sweep: duplicated helpers, stale comments, stale kit/fixture rows, `AGENTS.md` and `deploy/README.md` match the code for the store, the command, the six pairs and the fifteen units
- [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test green — regex `^ALL PASSED$`, line `ALL PASSED` seen in `scripts/ci-local.sh --log fbd0e48ec6d74c658cbd631d2cd4f9809a0d747b ops-check`
- [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  246 passed (246)` seen in `scripts/ci-local.sh --log fbd0e48ec6d74c658cbd631d2cd4f9809a0d747b gate`, expected baseline + the new files of this change

**Implementation Note**: phase commit only on the local gate.

---

## Phase 5: E2E — a subscriber gets the list mail and leaves by one click

Driver: e2e
Driver why: the risk crosses the public proxy gate, the door route, the newsletter store and a real mail; the feature is built by phases 2–3 and the contract says E2E=on (no test-plan risk id; nearest test-plan risk 6 „powtórzony run wysyła drugi raz”).
Full e2e in phase gate: yes

### Overview

The browser-level proof of US-03's „link wypisu w każdym mailu kończy wysyłkę”. **Engine image affected: no.
`deploy/` affected: no.**

### Changes Required:

#### 1. Spec and support

**File**: `tests/e2e/newsletter-delivery.anon.spec.ts` (new), `tests/e2e/support/list-send.ts` (new),
`tests/e2e/support/seed-constants.ts`, `tests/e2e/support/mailbox.ts` (only if a header reader is missing)

**Intent**: drive the real chain: sign up and confirm on the landing (sink), run the engine's owner build/send and
`newsletter send` against a scratch root, read the list mail in the sink, then end the subscription with the header's
one-click POST and prove it ended.

**Contract**: one serial chain, project `anon`, modelled on `tests/e2e/newsletter.anon.spec.ts` (sink-only address
`zzlist-…@reader.invalid` in `seed-constants.ts`). `list-send.ts` runs the engine CLI through tsx (the
`support/engine-seed.ts` pattern) on a fresh scratch root under `$AI_DIGEST_E2E_DIR` (refuses an empty, relative or repo
path; never `data/`): `build-digest`, `send` (`MAIL_TO` a sink address), a read-only `VACUUM INTO` copy of the E2E
root's `newsletter.db`, then `newsletter send`, with the SMTP values `playwright.config.ts` gives the portal and
`PORTAL_PUBLIC_URL` = the base URL. Assertions: exactly one list mail to the address, `List-Unsubscribe` and
`List-Unsubscribe-Post` headers, the footer link; a second `newsletter send` adds no mail (`held=1`); the one-click POST
(no Origin, body `List-Unsubscribe=One-Click`) to the header URI → 200; the confirm link from the sign-up mail then
lands on `?state=invalid` (the row is gone).

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/newsletter-delivery.anon.spec.ts` green from a cold server.
- Deliberate breaks, each red then restored before the spec is committed, quoted in handoff §3: remove the `List-Unsubscribe` header in `composeListMail` (red on the header assertion); make the one-click branch read the body token (red on the 200 or the `state=invalid` assertion); meta-check that the second break fails on the row-gone proof, not only on the status.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (140) + the new spec's tests, no retry-only pass (lesson).

#### Manual Verification:

- [reviewer] The spec writes nothing under `data/`, the scratch root lives under `$AI_DIGEST_E2E_DIR`, no address but sink-only ones appears, and no other spec's state (editions, digests) changes
- [reviewer] (CI at ship) ci-local e2e: the whole suite green — regex `^\s+[0-9]+ passed`, line `140 passed (3.7m)` seen in `scripts/ci-local.sh --log fbd0e48ec6d74c658cbd631d2cd4f9809a0d747b e2e`, expected 140 + this change's E2E delta, no flaky (lesson)

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Testing Strategy

### Unit Tests:

- Store: idempotent `begin`, `forget` of `started` only, prune at 35 days, no address column.
- Readers: confirmed only, cap 50, order, `isConfirmed`, `latestSent`.
- Send: one address per mail, pause count, rerun idempotency, rejected vs throttle vs uncertain, `gone`, deadline,
  skips, config order, no address or token in output; owner compose byte-identical.
- Door: one-click urlencoded/multipart, unknown token, form branch unchanged, GET redirect; gate pairs.
- Wrapper: env file, skip words, `image_predates`, trigger outside `WORST`, manual refusal.

### Integration Tests:

- In-process `smtp-server`: headers and single recipient on the wire.
- Playwright: the full suite in phases 3 and 5; the chain spec in phase 5.

### Manual Testing Steps:

1. Owner reads the footer (row 2.6) and the failure intro (row 4.7).
2. Owner's backup step before the first real subscriber (row 4.8).
3. After the first real list send: journal and inbox (row 4.9).

## Performance Considerations

50 subscribers × 5 s ≈ 4 min plus SMTP; the command stops itself at 15 min (`LIST_DEADLINE_MS`) before the 1200 s
container timeout, so a cut never lands mid-mail; the unit's 40 min covers the 600 s lock wait.

## Migration Notes

New file `data/newsletter-sends.db`, own forward-only track `newsletter-sends-migrations` (`0001_deliveries.sql`,
`IF NOT EXISTS`), created by the first list send only; no existing table altered, so no populated-table proof. Profile
§ 2 has no post-migration command. `deploy/` reaches the server only through `scripts/prod-reinstall-local.sh <sha>`.

## References

- Research: `context/changes/newsletter-delivery/research.md`
- Change identity and scope: `context/changes/newsletter-delivery/change.md`
- PRD: `context/foundation/prd-v4.md` US-03, FR-025; roadmap `### S-08`
- Owner inputs: `context/foundation/human-ledger.md` H-327, H-222, H-221, H-179
- Precedents: `context/archive/2026-11-29-newsletter-signup/plan.md`, `context/archive/2026-11-29-two-weekly-editions/plan.md`,
  format `context/archive/2026-12-02-origin-mismatch-threshold/plan.md`
- Code: `src/core/db/editions.ts`, `src/core/db/plan.ts`, `src/core/run-send.ts`, `src/core/run-transcripts.ts`,
  `src/core/newsletter/door.ts`, `deploy/systemd/ai-digest-run.sh` `mode_friday`, `deploy/systemd/ai-digest-manual.service`

## Known risks

- Provider behaviour on a 200 for one-click and on Origin is unverified; covered by the post-ship `[human]` row 4.9.
- Until H-179 (Tuesday timer) is enabled, subscribers get Friday only, while the confirm page promises „wtorek albo
  piątek”.
- A throttle on both Friday runs (06:00, 07:30) leaves the rest unsent; after 36 h the edition is `stale` and those
  subscribers miss it (the alert mail tells the owner to restart the unit in time).
- One SMTP account carries the digest, alarms, sign-up, tester, share and the list; a 4xx stops the list, never retries
  in a loop.
- The wrapper now starts a unit (`systemctl start --no-block`) — new behaviour for the wrapper, not for the run.
- RFC 8058 one-click needs both headers covered by the relay's DKIM signature; not verifiable in the repo (row 4.9).
- An address that unsubscribes and signs up again within 36 h gets a new token, so a new key, and may get the same
  edition twice (plan-review F10; the person asked again, accepted).
- The list run holds the wrapper lock (≤ 10 min wait + ≤ 20 min run) and writes `run-active` (chat paused meanwhile);
  an owner's manual `systemctl start ai-digest-newsletter.service` just before 09:15 can make the check (`lock 300`)
  answer lock-busy. The scheduled trigger runs after 06:00/07:30 only, far from 03:30, 05:00 and 09:15.

## Autonomous decisions

1. **Separate static unit `ai-digest-newsletter.service`, started `--no-block` by `mode_friday` after its alert line**
   (research Q4, refines change.md decision 2) `[human-review]`. Rejected: an in-unit step (delays the Friday
   `OnFailure` mail by the list's runtime against PRD v4 „alarmy nigdy nie są opóźnione”; `mode_friday` has no advisory
   path). Not against the PRD's text. Would change: the owner rejecting a wrapper-started unit (fallback: an in-unit
   step after the alert line kept out of `WORST`). Row 4.7.
2. **Journal-only list unit, no `record-run`** `[human-review]`. Rejected: a `runs-migrations` change for
   `mode='newsletter'` (previous image's `record-run` → `DB_TOO_NEW` → `record-failed` for 7 days). Would change: the
   dashboard needing a list-run tile. Row 4.7.
3. **The list unit reads `portal.env`** (research Q2; reverses change.md decision 5's bias) `[human-review]`. Why: no
   owner step, one source of `PORTAL_PUBLIC_URL` (the value that built the confirmation link), precedent `pnpm run
   guests`. Rejected: a new `secrets.env` line (an owner step, a second copy of the URL). Would change: the owner wanting
   engine containers never to see `portal.env`. Row 2.6.
4. **Delivery record in `data/newsletter-sends.db` keyed by `sha256(unsubscribe_token)`, not backed up** (research Q1).
   Rejected: `newsletter-migrations/0002` or `editions-migrations/0002` (rollback trap); `subscribers.id` (reusable).
   Would change: a reason to back the record up (then a flag-gated backup and regex rollout first).
5. **Any non-zero list exit mails the owner through the unit's `OnFailure`** (research open question 3)
   `[human-review]`. Rejected: `SuccessExitStatus=1` (journal-only throttles). Why: a stopped list leaves subscribers
   unserved and only the owner can restart within 36 h. Would change: the owner finding throttle mails noisy. Row 2.6.
6. **Uncertain = never re-sent; certain failure = retried by the next trigger; 4xx, other 5xx, auth and no-reply faults
   stop the run; RCPT 550–554 marks one subscriber `rejected` and continues** (research Q5) `[human-review]`. Why: a
   duplicate to a stranger is worse than a missed edition; the 07:30 retry is the natural resume. Would change: the
   owner preferring at-least-once. Row 2.6.
7. **Edition pick: newest `label` with owner `sent_at`, at most 36 h old.** Rejected: `latest()` regardless of send (a
   Wednesday manual build of the Friday edition would hide a sent Tuesday one); a slot flag on the unit (the command
   needs none). Would change: a need to mail an older edition by hand (then an explicit label argument).
8. **One-click on the existing route: query token + one-click field, 200; GET → 303 to the page; multipart accepted on
   that branch only** (research Q3). Rejected: a new route (a second door to keep in sync); 303 for one-click
   (providers need not follow it). Would change: E2E or a provider showing a different status is required.
9. **People backup (H-221) is a `[human]` row, not a code gate** (change.md decision 4). Row 4.8, `blocks: none`.
10. **Old-image guard by the frozen usage line** (`image_predates`, exit 0). Rejected: an alert mail per edition after a
    rollback. Would change: the CLI gaining a version probe.
11. **Five phases** (research's four plus a separate `e2e` phase, as the contract requires one driver per phase). Phase
    3 and 5 run the full E2E; 1, 2, 4 do not. Owner-view line out of scope (research open question 4).
12. **The skill's interview** (complexity, questions, phase approval) decided in place: MEDIUM complexity, zero
    questions (owner inputs, change.md and research settle every choice; product questions decided with
    `[human-review]` tags above). Roadmap row S-08 → `planning`, committed with the plan (contract: clean tree).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Delivery store and confirmed-subscriber reader

#### Automated

- [x] 1.1 `newsletter-sends.test.ts`: first `begin` → `begun`, a second `begin` for the same pair (after `started`, `sent` or `rejected`) → `exists`; `forget` deletes only a `started` row; `prune` drops rows older than 35 days and keeps newer ones; the file is created only by the writer; `subscriberKey` is 64 hex and never equals the token; the schema holds no address column. — bed5984
- [x] 1.2 `newsletter.test.ts`: `confirmedSubscribers` returns confirmed rows only, ordered by `confirmed_at`, capped at `SUBSCRIBER_CAP` (51 confirmed rows → 50, the newest left out); `isConfirmed` false after `unsubscribe`; `editions.test.ts`: `latestSent` skips a newer unsent label and returns undefined when none is sent. — bed5984
- [x] 1.3 Deliberate breaks, each red then restored, meta-check in handoff §3: drop `ON CONFLICT DO NOTHING` from `begin` (the second-`begin` row must go red on the answer, not only on a thrown error); remove the `LIMIT` from `confirmedSubscribers` (the 51-row case must go red). — bed5984
- [x] 1.4 Gate: lint, typecheck, Vitest baseline (246 files / 4951 tests) + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`). — bed5984

#### Manual

- [x] 1.5 [reviewer] (CI at ship) ci-local image: the new track is in the image — regex `^PASS: newsletter-sends track in the image$`; the sibling line `PASS: editions track in the image` was seen in `scripts/ci-local.sh --log fbd0e48ec6d74c658cbd631d2cd4f9809a0d747b image` — CI: line `PASS: newsletter-sends track in the image` in `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 image` — CI ci-local@38dac1b

### Phase 2: List send command `newsletter send`

#### Automated

- [x] 2.1 `list-mail.test.ts` / `compose.test.ts`: the owner's `composeDigestMail` without `footer` is byte-identical to a snapshot taken before the change; the list mail carries the owner's subject, the footer in text and HTML with the page URL, both headers with the API URL and the encoded token. — 99e7c9e
- [x] 2.2 `deliver.test.ts` (fake transport, injected `sleep` recording calls): 3 subscribers → 3 mails, each `to` one address, `sleep(5000)` twice; a rerun sends 0 (`held=3`); RCPT 550 on the second → `rejected=1`, the third still mailed; a 421 on the second → `forget`, `stopped=throttle smtp=421`, `left=2`, rerun mails the second and third; a socket error without a reply on the second → `uncertain=1`, rerun never mails it; an unsubscribe between mails → `gone=1`; stale (37 h), no edition, unsent newest, absent store, zero subscribers → the `skipped` words, no transport created; missing `PORTAL_PUBLIC_URL` with subscribers → exit 2 `missing=PORTAL_PUBLIC_URL`, with none → skipped exit 0; the deadline stop; no output line contains `@` or a token, with every fake transport error carrying the recipient address in its `message` and `response` (plan-review F4). — 99e7c9e
- [x] 2.3 One integration row with the in-process `smtp-server` (the `run-send.test.ts` pattern): the received message has `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers and one recipient. — 99e7c9e
- [x] 2.4 Deliberate breaks, each red then restored, meta-check in handoff §3: send to the whole list in one `to` (the one-address row must go red); treat a no-reply fault like a certain failure (the uncertain-never-resent row must go red on the second run's mail count, not only on the word); drop the `isConfirmed` re-check (the `gone` row goes red). — 99e7c9e
- [x] 2.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped. — 99e7c9e

#### Manual

- [x] 2.6 [human] Owner accepts the DESIGN-GAP 1 subscriber footer copy in `src/core/mail/list-mail.ts` `composeListMail` and the subject equal to the owner's; and the edition body sent unchanged, including the owner-facing sections „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami” (plan-review F7); and confirms decisions 3, 5 and 6 (`[human-review]`: `portal.env` for the list unit, an alert mail on a non-zero list exit, an uncertain mail never re-sent) — decyzja właściciela 2026-12-03: stopka i temat przyjęte bez zmian, decyzje 3, 5, 6 przyjęte; treść wydania dla listy ZMIENIONA — subskrybenci nie dostają sekcji „⚠️ Bez transkryptu” ani „⚠️ Źródła z błędami” (follow-up 5)

### Phase 3: One-click unsubscribe door

#### Automated

- [x] 3.1 `door.test.ts`: one-click urlencoded and multipart with a valid token → 200 empty, no-store, the subscriber row gone, one `newsletter_unsubscribe=ok` line; unknown token → 200 and `=unknown`; body token + one-click field without a query token → the form branch (303); a foreign Origin → 403 as before; `multipart` without the field → 415; confirm never takes the one-click branch; the GET helper → 303 with the re-encoded token, no store touched. — edd8b70
- [x] 3.2 `gate.test.ts`: `GET` and `HEAD /api/newsletter/unsubscribe` open, `PUT`/`DELETE` and `GET /api/newsletter/confirm` closed; `role-guard-scan.test.ts` green with the new open GET. — edd8b70
- [x] 3.3 `journal-emitters-scan.test.ts` green (no new failure word). — edd8b70
- [x] 3.4 Deliberate breaks, each red then restored, meta-check in handoff §3: read the one-click token from the body instead of the query (the valid-token row must go red on the row still present, not only on the status); drop the `GET` pair from `newsletterOpen` (the E2E GET row must go red with 401 in the full suite, proving the proxy and not only the unit row). — edd8b70
- [x] 3.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (140) + delta, no retry-only pass (lesson). — edd8b70

#### Manual

- [x] 3.6 [reviewer] `tests/e2e/newsletter-door.anon.spec.ts` keeps every other 401 row and the 303/403 rows of the form POST unchanged; the only edits are the GET row and its replacement — impl-review: only the GET row became PUT and one GET 303 test was added; every other row unchanged (git diff main...HEAD)

### Phase 4: List unit, Friday trigger, ops lists, failure mail, docs and seam sweep

#### Automated

- [x] 4.1 `ai-digest-run.test.ts` (fake docker/systemctl): `newsletter` with no `portal.env` → skipped exit 0; with it → one container with `--env-file …/portal.env` and no `secrets.env`, `lock 600`; the old usage line → `skipped reason=image_predates` exit 0; step exit 1 → `exit=1`; no `record-run` container; a Friday and a Tuesday run with `send` → `systemctl start --no-block ai-digest-newsletter.service` after the alert line, the alert line and exit byte-identical to today; `send` skipped → no start; `start_failed` keeps the exit; the manual run refuses while the newsletter unit is active; `alert ai-digest-newsletter.service` runs `notify-failure` (not `unknown unit`); a summary line → one `run: mode=newsletter edition=… sent=…` line with integers only. — 6d4be31
- [x] 4.2 `units.test.ts` fifteen units and the new unit's fields; `run-notify-failure.test.ts` the new intro, other units unchanged; `run-active.test.ts` `newsletter` stale age; the `prod-*` and `ad-ops-root` tests with the new unit. — 6d4be31
- [x] 4.3 `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean. — 6d4be31
- [x] 4.4 Seam-sweep greps recorded in handoff §3. — 6d4be31
- [x] 4.5 Deliberate breaks, each red then restored, meta-check in handoff §3: let the trigger's failure set `WORST=1` (the byte-identical Friday row must go red); pass `secrets.env` to the newsletter step (the env-file row must go red); drop the unit from `install-ops.sh` `UNITS` (the container test must go red, not only `units.test.ts`); drop it from `mode_alert`'s `case` (the alert row must go red on `unknown unit`). — 6d4be31
- [x] 4.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped. — 6d4be31

#### Manual

- [x] 4.7 [human] Owner accepts the DESIGN-GAP 3 intro in `src/core/run-notify-failure.ts` `INTRO["ai-digest-newsletter.service"]` and decisions 1 and 2 (`[human-review]`: a separate wrapper-started unit, journal-only) — decyzja właściciela 2026-12-03: wstęp przyjęty bez zmian, decyzje 1 i 2 przyjęte
- [ ] 4.8 [human] Before the first real list send (a confirmed subscriber exists): the owner creates `/opt/ai-digest/backup-people` after copying the pull script (runbook § 17, ledger H-221) or accepts the send without it — blocks: none
- [ ] 4.9 [human] Post-ship: after the first Friday or Tuesday run with a confirmed subscriber, `ssh ad-ops runs` shows `run: mode=<friday|tuesday> newsletter=started` and a `run: mode=newsletter` tail with a `run: mode=newsletter edition=… sent=…` count line and no address; the mail arrives with the footer, and both the footer link and the provider's „Anuluj subskrypcję” remove the address — blocks: none
- [x] 4.10 [reviewer] Seam sweep: duplicated helpers, stale comments, stale kit/fixture rows, `AGENTS.md` and `deploy/README.md` match the code for the store, the command, the six pairs and the fifteen units — impl-review: two stale „five pairs” comments fixed (src/proxy.ts, newsletter-door spec header); README and AGENTS.md match
- [x] 4.11 [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test green — regex `^ALL PASSED$`, line `ALL PASSED` seen in `scripts/ci-local.sh --log fbd0e48ec6d74c658cbd631d2cd4f9809a0d747b ops-check` — CI: line `ALL PASSED` in `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 ops-check` — CI ci-local@38dac1b
- [x] 4.12 [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  246 passed (246)` seen in `scripts/ci-local.sh --log fbd0e48ec6d74c658cbd631d2cd4f9809a0d747b gate`, expected baseline + the new files of this change — CI: line `Test Files  250 passed (250)` (baseline 246 + 4) in `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 gate` — CI ci-local@38dac1b

### Phase 5: E2E — a subscriber gets the list mail and leaves by one click

#### Automated

- [x] 5.1 `pnpm exec playwright test tests/e2e/newsletter-delivery.anon.spec.ts` green from a cold server. — 2c4e67c
- [x] 5.2 Deliberate breaks, each red then restored before the spec is committed, quoted in handoff §3: remove the `List-Unsubscribe` header in `composeListMail` (red on the header assertion); make the one-click branch read the body token (red on the 200 or the `state=invalid` assertion); meta-check that the second break fails on the row-gone proof, not only on the status. — 2c4e67c
- [x] 5.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (140) + the new spec's tests, no retry-only pass (lesson). — 2c4e67c

#### Manual

- [x] 5.4 [reviewer] The spec writes nothing under `data/`, the scratch root lives under `$AI_DIGEST_E2E_DIR`, no address but sink-only ones appears, and no other spec's state (editions, digests) changes — impl-review: scratch root `$AI_DIGEST_E2E_DIR/list-send-root` (guard in `scratchRoot`), only example.org/e2e.invalid sink addresses, the portal root read by `VACUUM INTO` only, the sign-up row removed by the one-click POST
- [x] 5.5 [reviewer] (CI at ship) ci-local e2e: the whole suite green — regex `^\s+[0-9]+ passed`, line `140 passed (3.7m)` seen in `scripts/ci-local.sh --log fbd0e48ec6d74c658cbd631d2cd4f9809a0d747b e2e`, expected 140 + this change's E2E delta, no flaky (lesson) — CI: line `142 passed (3.0m)` (140 + 2, no flaky, no retry) in `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 e2e` — CI ci-local@38dac1b
