# tester-request-form Implementation Plan

## Overview

Slice S-09 of M-3 (PRD v4 FR-026; FR-027 is already done by PR #133). A logged-out visitor sends a „chcę testować”
request from the landing's `.beta-contact` block; the portal mails it in a fixed Polish template to the owner's
contact inbox hello@ariom.cloud (`From: MAIL_FROM`, `Reply-To:` the visitor), behind the same guards as the S-07
newsletter sign-up: JSON only, body cap, `Origin` equal to `PORTAL_PUBLIC_URL`, honeypot `website`, required consent,
and a per-process limit of 5 accepted requests per hour on the shared window module. No store, no migration, no portal
view. The `mailto:` link the block carries today is removed.

Inputs: `research.md` (summary 1–9, proposed phases), `change.md` (decisions 1–7, DESIGN-GAPs 1–3, triggered
follow-ups), handoff §5/§6 of the research step, PRD v4 FR-026, the step prompt. Lessons file read: one lesson
(„Accept a retry-only pass only for a known flaky with an open issue”), named in every phase gate below.

## Current State Analysis

- `src/core/portal/public-form.ts`: `readBoundedBody`, `originAllowed`, `honeypotFilled`, `windowAllows(kind, now)`
  with one fixed `WINDOW_MS` (10 min) and `CAPS` for `WindowKind = "newsletter" | "newsletter_door"`; state on a
  `globalThis` slot; `resetPublicFormWindows()` for tests. The only non-test caller is `src/core/newsletter/door.ts`.
- `src/core/newsletter/door.ts` `handleSubscribe` is the door pattern: content type → `readBoundedBody(1024)` → JSON
  shape → config (`readSessionConfig`, `readTransportConfig`; 503 before the origin check, plan-review F2 of S-07) →
  `originAllowed(required)` → honeypot (202, nothing done) → consent → `normaliseGuestAddress` → `windowAllows` →
  operation; journal through `signupLog` → `portalLog("newsletter_signup=<word>", { dedup: false, … })`; the mail goes
  in `after()` via `deps.schedule`. The route `src/app/api/newsletter/subscribe/route.ts` is a two-line shell.
- `src/core/newsletter/operations.ts` holds a private SMTP stage classifier `stageOf` and the exported `SmtpStage`.
- `src/core/mail/smtp.ts`: `MailTransport.sendMail` types `{ from, to, subject, text, html }` only (no `replyTo`);
  `createTransport(config, { connectionTimeout, greetingTimeout, socketTimeout })`; `isCertainlyUndelivered`,
  `smtpCode`. Fixed-template model: `src/core/mail/newsletter-mail.ts` `composeConfirmMail` over `compose.ts` `htmlShell`.
- `src/app/landing/newsletter.tsx` `Newsletter`: `<NewsletterForm />` plus the `.beta-contact` block with
  `<a className="button secondary" href={BETA_HREF}>` (`mailto:hello@ariom.cloud?subject=…`). The landing graph is
  import-guarded (`landing-imports.test.ts` `ALLOWED`); `newsletter-form.tsx` over `src/lib/newsletter-signup.ts` is the
  client-leaf model.
- `src/proxy.ts` passes `newsletterOpen` and `clientErrorOpen` pairs (`src/core/portal/gate.ts`); any other logged-out
  `/api/*` gets 401. `src/app/role-guard-scan.test.ts` `OPEN_ROUTES` lists open routes.
- Journal seam: `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault` and its byte copy in
  `deploy/systemd/ai-digest-run.sh` (`ai-digest-run.test.ts` enforces equality), `journal-emitters-scan.test.ts`
  (`TEMPLATES`, `STATE_WORDS`), `journal-seam.test.ts`, `deploy/ops/ad-ops-root` `cmd_runs` word ERE.
- E2E: `tests/e2e/signal-landing.anon.spec.ts` asserts the mailto (`BETA_MAILTO`) and uses an unfiltered
  `page.getByRole("checkbox")` in two cases; the sink (`tests/e2e/support/smtp-sink.ts`) accepts any recipient but
  `SINK_REJECT_ADDRESS`, so a mail to hello@ariom.cloud lands in the sink.

## Desired End State

- The landing's „Chcesz przetestować AI Digest?” block shows a form: address, optional note (≤ 500 characters),
  consent checkbox (the address is used only to reply about testing; not newsletter consent), hidden honeypot, submit
  disabled until hydration, `<noscript>` note naming hello@ariom.cloud as plain text. No `mailto:` left on the landing.
- `POST /api/tester-request` (the only new open pair) answers: `415/413/400` malformed, `503` config missing, `403`
  wrong origin, `202 {}` honeypot (nothing sent), `400` consent/invalid address/note too long, `429` over 5 accepted
  per 60 min per process, then sends synchronously: `202 {}` sent, `502` certain SMTP failure, `202 {}` lost reply.
  Every answer carries `Cache-Control: private, no-store`.
- The mail: `To: hello@ariom.cloud`, `From: MAIL_FROM`, `Reply-To: <normalised visitor address>`, fixed subject
  „AI Digest — zgłoszenie do testów”, body with the address and the note as plain text (HTML-escaped in the HTML part).
- One journal word, never an address or note text:
  `portal: tester_request=<accepted|refused|capped|failed|uncertain|unavailable>[ reason=<bad_type|too_large|bad_body|origin|consent|invalid|note|bot|window|config>][ smtp=<code>][ stage=<mail|rcpt|data|auth|conn|other> | Name CODE]`;
  `failed` and `uncertain` count in the daily `faults=`; `ssh ad-ops runs` keeps the word after the reinstall.
- Newsletter behaviour byte-identical (its tests unchanged and green).

Verify: the local gate per phase, the full E2E suite in phases 2 and 4 (baseline + the rewritten beta case + the new
spec), shellcheck/ops tests in phases 1 and 3, the `[reviewer] (CI at ship)` rows.

### Key Discoveries:

- `windowAllows` pushes the hit when it allows, so a slot is spent before the send; a failed send still counts toward
  the hour (bounds retries of a broken relay too). A refused call is not counted.
- Per-kind window length needs only the table and the slot initialiser to change. In production a slot of an older
  shape cannot exist in one process (one image per process), but under `next dev` the `globalThis` slot survives a hot
  reload with only the newsletter keys, so the initialiser fills every missing kind (plan-review F4).
- No existing mail sets `Reply-To`; nodemailer accepts `replyTo`, the `MailTransport` type does not yet.
- The tester recipient is fixed, so the newsletter's no-oracle reason for `after()` does not apply; a `202` followed by
  a failed `after()` send would lose the request (no store). Precedent for a synchronous send in a request:
  `src/core/share/operations.ts` `sendShare` with `isCertainlyUndelivered`.
- `scripts/ci-local.sh --log 38f29e7f1c4ba76cbefd760bc68ac3cfbf7a65b4 e2e` shows `  137 passed (3.0m)`;
  `scripts/ci-local.sh --log a2257af53c4c98ff50053f86a398a7acc72dc3cd ops-check` shows `ALL PASSED` and
  `PASS: systemd units installed and verified`; the gate log of `a2257af…` shows `Test Files  243 passed (243)`
  (read in this step).

## What We're NOT Doing

- No store, table or migration; no request history; no portal (owner) view of requests.
- No automatic guest invite (PRD: no self-registration; the owner invites through `/guests`), no newsletter opt-in in
  this form (the kit separates the two consents).
- No `mailto:` fallback link (decision 3 of change.md); hello@ariom.cloud appears only as plain text in the noscript,
  limit and error lines.
- No new environment variable for the recipient (decision 4 of change.md); no readiness line for the tester route.
- No refactor of the four private `readBoundedBody` copies in owner routes (follow-up re-armed, Trigger S-08).
- No change to `landingRewrite` (follow-up `2026-11-24-landing-gates` F3 stays unfired), no CAPTCHA, no IP-keyed limit.
- No change to FR-027's footer.

## Implementation Approach

Core first (the guard's hour window, the mail, the door with its journal seam) so the rules are unit-proven without
Next; then the open route, the gate and the landing form in one vertical step (the route has no caller before the
form, and the form needs the route); then the server-side journal reader, docs and the seam sweep; then the browser
proof against the test SMTP sink.

## Critical Implementation Details

- **Door order** (mirrors `handleSubscribe`): content type → `readBoundedBody(request, 4096)` → JSON object with string
  `email` (`note` absent or string) → config (session + transport; 503 before the origin check) → `originAllowed(…,
  { required: true })` → honeypot (202, nothing sent, no window hit) → `consent === true` → `normaliseGuestAddress` →
  note: trimmed, CR/LF and lone CR normalised to `\n`; NUL or any other C0 control except `\n`/`\t` (and DEL) is
  refused with 400 `reason=note` (never stripped, plan-review F3); ≤ 500 characters after trim else 400 `reason=note` → `windowAllows("tester")` → send.
- **Synchronous send** with bounded timeouts `createTransport(config, { connectionTimeout: 10_000, greetingTimeout:
  10_000, socketTimeout: 20_000 })`; the transport is closed in `finally`. Outcome: resolved → `accepted` 202;
  `isCertainlyUndelivered(e)` → `failed smtp=<code> stage=<w> | Name CODE` 502; otherwise → `uncertain[ stage=<w>] |
  Name CODE` 202. A `RCPT TO` refusal is `failed` (the recipient is ours), never a separate word.
- **Nothing visitor-supplied in a header but `Reply-To`**, and that value is the output of `normaliseGuestAddress`
  (single address, no CR/LF). The subject is a constant.
- **The route stays a shell**: `await connection(); return handleTesterRequest(request);` — no `after()`.
- **Landing CSS**: the newsletter-only selectors the tester form needs (`.hp` hiding, `.email-row`, `button:disabled`,
  `.form-note`, `.form-status` sizing) are widened or mirrored under `.signal-landing`; `.beta-contact p`
  (`grid-column: 2`, 11 px, muted) must not restyle the form's status/note lines. Colours only from `--landing-*`
  tokens (`landing-css.test.ts`, `scripts/ui-literals.test.ts`). Read `node_modules/next/dist/docs/01-app/` route
  handler pages before writing the route (AGENTS.md rule).

## Phase 1: Core — hour window, tester mail, door and journal seam

Driver: tdd
Driver why: the per-kind window, the mail composer and the door are absent and their status/journal contracts can fail first in Vitest.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (portal code only; no CLI change). **`deploy/` affected: yes** (the wrapper's fault ERE
copy). No route, no UI: nothing calls the door yet. Lesson „retry-only pass” applies to this phase's gate.

### Changes Required:

#### 1. Per-kind window

**File**: `src/core/portal/public-form.ts`, `src/core/portal/public-form.test.ts`

**Intent**: FR-026's hourly limit on the shared mechanism, newsletter kinds unchanged.

**Contract**: `WindowKind = "newsletter" | "newsletter_door" | "tester"`; one table `{ ms, cap }` per kind
(`newsletter` 10 min / 10, `newsletter_door` 10 min / 60, `tester` 60 min / 5); the slot initialiser fills each
missing kind with `[]` (an existing slot without `tester` after a dev hot reload, plan-review F4) and
`resetPublicFormWindows` covers `tester`; header comment updated (S-09 now present). Existing test rows unchanged.

#### 2. SMTP stage classifier and Reply-To

**File**: `src/core/mail/smtp.ts`, `src/core/newsletter/operations.ts`, their tests

**Intent**: one SMTP stage classifier for both public doors; a typed `replyTo`.

**Contract**: `smtpStage(e): SmtpStage` and `type SmtpStage` exported from `smtp.ts` (moved verbatim from
`operations.ts` `stageOf`; `operations.ts` re-exports or imports the type so its callers compile unchanged; newsletter
lines byte-identical). `MailTransport.sendMail` message gains optional `replyTo?: string`.

#### 3. Tester mail

**File**: `src/core/mail/tester-mail.ts` (new), `src/core/mail/tester-mail.test.ts` (new)

**Intent**: the fixed template to the owner's contact inbox (DESIGN-GAP 3, copy ours, `// DESIGN-GAP` comment).

**Contract**: `TESTER_INBOX = "hello@ariom.cloud"`; `composeTesterMail({ address, note }): { subject, text, html }`;
subject constant „AI Digest — zgłoszenie do testów”; text names the address, the note or „(brak notatki)”, that a reply
goes to the visitor, and that the request is not newsletter consent and grants no access (invite via `/guests`); HTML
through `htmlShell`, every visitor string escaped.

#### 4. The door

**File**: `src/core/tester/door.ts` (new), `src/core/tester/door.test.ts` (new)

**Intent**: every status, guard and journal rule of `POST /api/tester-request` in one testable function.

**Contract**: `handleTesterRequest(request: Request, deps?: { env?, now?, transport? }): Promise<Response>`; constants
`BODY_CAP = 4096`, `NOTE_MAX = 500`; order and outcomes per Critical Implementation Details; journal via one helper
`testerLog(word, detail?, error?)` → `portalLog(\`tester_request=${word}\`, { dedup: false, … })`; the message sent is
`{ from: MAIL_FROM, to: TESTER_INBOX, replyTo: address, ...composeTesterMail(...) }`. Tests: one row per answer,
config-before-origin order, honeypot sends nothing and spends no window slot, 6th accepted request in an hour → 429 and
the window reopens after 60 min (injected `now`, `resetPublicFormWindows`), refused calls do not spend the window,
502/uncertain classification with fake transport errors (`responseCode` 550 on `RCPT TO` → 502 `failed`;
`ETIMEDOUT` without reply → 202 `uncertain`), timeouts passed to `createTransport` when no transport is injected, and an
address-and-note leak row: no captured journal line contains the address, its local part or any note text (test-plan
risk #7 by analogy: nothing private in logs).

#### 5. Journal seam

**File**: `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh`, `src/core/portal/journal-emitters-scan.test.ts`, `src/core/portal/journal-seam.test.ts`

**Intent**: the failure words are counted by the daily alarm from day one (OB-346 emitter rule).

**Contract**: `PORTAL_ERROR_EREs.fault` and the wrapper's `faults=` copy gain `tester_request=(failed|uncertain)`;
emitters scan `TEMPLATES` row(s) for `tester_request=${word}` (`failed`, `uncertain` counted); seam rows: fault
`tester_request=failed smtp=550 stage=rcpt | Error EENVELOPE`, `tester_request=uncertain stage=conn | Error ETIMEDOUT`;
state `accepted`, `refused reason=bot`, `capped reason=window`, `unavailable reason=config` (not counted).

### Success Criteria:

#### Automated Verification:

- `public-form.test.ts`: tester 5 per 60 min, refused not counted, reset clears tester; existing newsletter rows unchanged and green
- `smtp.test.ts`/`operations.test.ts`: `smtpStage` rows; newsletter journal lines byte-identical
- `tester-mail.test.ts`: subject constant, address and note in text, HTML escaping of `<script>` and `&`, no visitor text in the subject
- `door.test.ts` (tester): every answer and its journal word, order, honeypot, window, 502/uncertain, timeouts, no address or note in any journal line
- Journal seam: `ai-digest-run.test.ts`, `journal-emitters-scan.test.ts`, `journal-seam.test.ts` green with the new rows
- Deliberate breaks, each red then restored, meta-check in handoff §3: tester cap 6 instead of 5 (window row red); `detail` carrying the address (leak row red); `uncertain` answered as 502 (classification row red); fault ERE without `uncertain` (seam row red)
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`); shellcheck: `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root deploy/ops/ad-backup | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` (sandbox disabled); no retry-only pass accepted (lesson)

#### Manual Verification:

- [reviewer] (CI at ship) ci-local ops-check: the shellcheck and installer jobs green — line `ALL PASSED` seen in `scripts/ci-local.sh --log a2257af53c4c98ff50053f86a398a7acc72dc3cd ops-check`, regex `^ALL PASSED$` in the merge sha's ops-check log

---

## Phase 2: Open route, gate and the landing form

Driver: impl
Driver why: glue (a two-line route, one gate predicate) plus a client form leaf and CSS, whose rules were already led by phase 1's door tests.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes.** **`deploy/` affected: no.** The mailto leaves the landing; the form posts to the new
route. Existing E2E cases that the second checkbox or the removed mailto would break are fixed here, so the full suite
is green at this phase's commit. Lesson „retry-only pass” applies to this phase's gate.

### Changes Required:

#### 1. Route, gate, proxy, role scan

**File**: `src/app/api/tester-request/route.ts` (new), `src/core/portal/gate.ts`, `src/core/portal/gate.test.ts`, `src/proxy.ts`, `src/app/proxy.test.ts`, `src/app/role-guard-scan.test.ts`

**Intent**: exactly one new logged-out pair.

**Contract**: `POST` only, shell over `handleTesterRequest` after `connection()`; `testerRequestOpen(pathname,
method)` true only for exactly `POST /api/tester-request`; the proxy passes it beside `newsletterOpen`; gate rows for
`GET|PUT|DELETE`, trailing slash, `/api/tester-request/x`, `/api/tester-requests`; proxy rows: logged-out POST passes,
logged-out GET → 401; `OPEN_ROUTES` gains `api/tester-request/route.ts`. Follow-up
`2026-11-17-portal-landing-page` #4 fires (Trigger: the next change that edits `gate.ts`): format `gate.ts` with the
repo Prettier config (`pnpm exec prettier --write src/core/portal/gate.ts`, printWidth 120 joins the wrapped
`landingRewrite` signature); behaviour unchanged (plan-review F1).

#### 2. Client copy and body builder

**File**: `src/lib/tester-request.ts` (new), `src/lib/tester-request.test.ts` (new)

**Intent**: client-safe copy and status mapping (DESIGN-GAP 1 and 2, copy ours, `// DESIGN-GAP` comments).

**Contract**: `TESTER_ENDPOINT = "/api/tester-request"`, `TESTER_COPY` (address label distinct from „Twój adres
e-mail”, note label, consent sentence stating the address is used only to reply about testing and is not a newsletter
sign-up, submit label, noscript line, status lines sending/sent/invalid/limit/error — none containing „Zgłoszenie
przyjęte”; the existing landing specs locate the newsletter form by substring (`getByLabel("Twój adres e-mail")` is a
case-insensitive substring match, `getByRole("button", { name: /Zapisz mnie/ })`), so the tester address label must not
contain „Twój adres e-mail” and the submit label must not match /Zapisz mnie/ (plan-review F2); limit and error lines name hello@ariom.cloud as plain text), `testerBody(form)`, `statusFor(httpStatus)`
(`202` sent, `400` invalid, `429` limit, anything else and network error → error), `NOTE_MAX` 500 mirrored for the
`maxLength` attribute.

#### 3. Form leaf and landing block

**File**: `src/app/landing/tester-form.tsx` (new), `src/app/landing/newsletter.tsx`, `src/app/landing/landing.css`, `src/app/landing/landing-imports.test.ts`, `src/app/landing/newsletter.test.ts`

**Intent**: the `.beta-contact` block hosts the form; kit heading, eyebrow and text unchanged.

**Contract**: `TesterForm` mirrors `NewsletterForm` (hydration flag by `useSyncExternalStore`, submit disabled until
hydrated, `<noscript>`, same-origin JSON `fetch`, `form.reset()` on sent, honeypot `website` hidden with
`aria-hidden`/`tabIndex={-1}`, status line `role="status"` in the kit's `.contact-status` slot, failure reported through
`@/lib/client-error` like the newsletter form); `BETA_HREF` and the mailto removed, header comment updated; `ALLOWED`
gains `@/lib/tester-request`; `newsletter.test.ts` gains tester rows (posts to `/api/tester-request`, consent
`required`, honeypot hidden, submit disabled in server markup, `<noscript>`, no `mailto:` in the section) while the
newsletter rows still match the first form; CSS per Critical Implementation Details, folding at ≤ 540 px like the
newsletter row; a `<textarea>` rule from existing `--landing-*` tokens.

#### 4. Existing E2E cases

**File**: `tests/e2e/signal-landing.anon.spec.ts`

**Intent**: keep the suite green with a second form on the page.

**Contract**: the two unfiltered `getByRole("checkbox")` locators scoped to the newsletter checkbox (by its accessible
name or the newsletter form); the beta case rewritten: the block shows the tester form, no `mailto:` link on the page,
„Zaloguj” is still the only login link (`BETA_MAILTO` removed).

### Success Criteria:

#### Automated Verification:

- `gate.test.ts`, `proxy.test.ts`, `role-guard-scan.test.ts`: the pair open, every neighbour and method closed
- `tester-request.test.ts`, `newsletter.test.ts`, `landing-imports.test.ts`, `landing-css.test.ts`, `scripts/ui-literals.test.ts` green
- Deliberate breaks, each red then restored, meta-check in handoff §3: prefix match in `testerRequestOpen` (neighbour row red); `@/lib/tester-request` replaced by a `src/core` import in the leaf (import guard red); honeypot `aria-hidden` dropped (markup row red)
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 (the beta case rewritten in place), no flaky and no retry-only pass accepted (lesson)

#### Manual Verification:

- [visual] Landing `.beta-contact` block in states idle, sending, sent, invalid (bad address), limit (429), error (502 or network), and with JavaScript disabled (submit disabled, noscript note); 1280 px and ~400 px; dark (the landing has no theme switch), against `designs/signal/screenshots/landing-desktop.jpg` / `landing-mobile.jpg` and the newsletter form's accepted shots

---

## Phase 3: Ops reader, docs and the seam sweep

Driver: impl
Driver why: a word-list edit in a shell script, runbook and guideline text and a sweep, with no new logic to lead by a failing test beyond one ops row.
Full e2e in phase gate: no

### Overview

**Engine image affected: no.** **`deploy/` affected: yes** (`ad-ops-root`; reaches the server only by the authorised
reinstall at ship, `scripts/prod-reinstall-local.sh <sha>`). Last impl phase: carries the seam sweep. Lesson
„retry-only pass” applies to this phase's gate.

### Changes Required:

#### 1. Ops journal reader

**File**: `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts`

**Intent**: `ssh ad-ops runs` keeps the new word.

**Contract**: the `cmd_runs` portal-word ERE gains `tester_request=`; an `ad-ops.test.ts` row modelled on the
`newsletter_signup` block (a `tester_request=failed smtp=550 stage=rcpt | Error EENVELOPE` line kept, its tail trimmed
to name and code).

#### 2. Docs

**File**: `deploy/README.md` (§ 16 word list), `AGENTS.md`

**Intent**: the runbook and guidelines describe the form, the route, the word and the cap.

**Contract**: § 16 gains the `tester_request=` paragraph (words, which count in `faults=`, cap 5/h per process, the
fixed recipient, no address in any line); AGENTS.md replaces „the beta contact is one public `mailto:`” with the tester
form (`tester-form.tsx`, `src/lib/tester-request.ts`), adds `POST /api/tester-request` to the open pairs of `src/proxy.ts`
and `gate.ts` `testerRequestOpen`, `src/core/tester/door.ts`, `src/core/mail/tester-mail.ts`, the per-kind windows of
`public-form.ts`, `smtpStage` in `smtp.ts`, and the word in the `ssh ad-ops runs` word list.

#### 3. Seam sweep and follow-ups

**File**: any file touched by phases 1–3; `context/changes/tester-request-form/follow-ups/review-fixes.md` (new)

**Intent**: no duplicate helper, stale comment or kit row left behind.

**Contract**: grep for a second stage classifier, a second copy of the note/address bounds, stale „S-09 later” or
`mailto`/`BETA_HREF` mentions in `src/`, `tests/`, `deploy/`, AGENTS.md; the follow-ups file re-arms
`2026-11-29-newsletter-signup` #1 (`readBoundedBody` copies in four owner routes) with `Trigger: S-08 or an edit of
api/client-error, api/settings/preview, api/items/[id]/chat or api/items/[id]/share route`.

### Success Criteria:

#### Automated Verification:

- `deploy/ops/ad-ops.test.ts` green with the new row
- Seam sweep greps (listed in handoff §3) return no stale hit
- Deliberate break, red then restored, meta-check in handoff §3: `tester_request=` removed from `cmd_runs` (the new ops row red)
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`); shellcheck (phase 1 command) and the installer container test `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` (sandbox disabled); no retry-only pass accepted (lesson)

#### Manual Verification:

- [reviewer] (CI at ship) ci-local ops-check: line `PASS: systemd units installed and verified` seen in `scripts/ci-local.sh --log a2257af53c4c98ff50053f86a398a7acc72dc3cd ops-check`, regex `^PASS: systemd units installed and verified$` in the merge sha's ops-check log

---

## Phase 4: Browser proof of the tester request

Driver: e2e
Driver why: landing form → open route → SMTP sink crosses the gate, the route and the rendered leaf, built in phases 1–2; the contract has E2E=on (no test-plan risk id: the risk map predates the portal; spec ids TR-E1…TR-E3).
Full e2e in phase gate: yes

### Overview

**Engine image affected: no.** **`deploy/` affected: no.** Test code only. The whole run is one server process with
the 5/h window: the suite submits at most 4 valid tester requests. Lesson „retry-only pass” applies to this phase's gate.

### Changes Required:

#### 1. Spec

**File**: `tests/e2e/tester-request.anon.spec.ts` (new); `tests/e2e/support/mailbox.ts` only if a header reader is missing

**Intent**: one case per risk, risk id in the title, modelled on `newsletter.anon.spec.ts`.

**Contract**:
- TR-E1: fill address, note and consent on the landing, submit → the sent line; the sink's raw mail has
  `To: hello@ariom.cloud`, `Reply-To: <the address>`, the fixed subject and the note text (one valid submit).
- TR-E2: the route answering 502 (page route fulfils) and a network abort → the error line naming hello@ariom.cloud,
  no `landing/error.tsx` boundary (follow-up `2026-11-23-portal-error-alarms` F7), no new sink mail.
- TR-E3: `page.request.post` with the right `Origin` and a filled `website` → 202 and no new sink mail; logged-out
  `GET /api/tester-request` → 401; a wrong `Origin` → 403.
- Distinct `example.org` addresses; imports from `support/test.ts`.

### Success Criteria:

#### Automated Verification:

- `tester-request.anon.spec.ts` green; turned red first by a deliberate break (the door sending `to: address` instead of `TESTER_INBOX`, TR-E1 red), quoted in handoff §3, then restored
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 3 (the new cases), no flaky and no retry-only pass accepted (lesson)

#### Manual Verification:

- [reviewer] (CI at ship) ci-local e2e: the whole suite green — line `  137 passed (3.0m)` seen in `scripts/ci-local.sh --log 38f29e7f1c4ba76cbefd760bc68ac3cfbf7a65b4 e2e`, regex `^\s+[0-9]+ passed` in the merge sha's e2e log, expected baseline + 3
- [human] Owner accepts DESIGN-GAP 1 and 2 copy in `src/lib/tester-request.ts`: field and note labels, consent sentence, submit label, noscript, sending/sent/invalid/limit/error lines
- [human] Owner accepts DESIGN-GAP 3: the mail subject „AI Digest — zgłoszenie do testów” and body in `src/core/mail/tester-mail.ts`
- [human] Owner confirms the cap of 5 accepted tester requests per 60 minutes per process (decision `[human-review]` 2)
- [human] Owner confirms the synchronous send: 502 with the error line on a certain SMTP failure, 202 on a lost reply (decision `[human-review]` 1, revising change.md decision 7)
- [human] Owner confirms the `mailto:` link is gone with no fallback link, hello@ariom.cloud only as plain text (change.md decision 3 `[human-review]`)
- [human] First real tester request in production after the ship: the mail reaches hello@ariom.cloud with `Reply-To` the sender, and `ssh ad-ops runs` shows `tester_request=accepted` with no address

---

## Testing Strategy

### Unit Tests:

- Window table per kind; mail composer; the door (every status, order, journal word, no leak); gate predicate; client
  status mapping; landing markup and import guard.

### Integration Tests:

- Door with a fake `MailTransport` throwing nodemailer-shaped errors; journal seam tests over the real fixture EREs and
  the wrapper script; ops reader test over `ad-ops-root`.

### Manual Testing Steps:

1. Visual gate of the landing block (phase 2 `[visual]` row).
2. After the ship: one real request from the public landing (phase 4 `[human]` row).

## Performance Considerations

At most 5 mails an hour through the shared mailbox; one synchronous SMTP exchange per accepted request, bounded to
about 40 s worst case by the timeouts. No measurable load.

## Migration Notes

- No migration, no new store; `ai-digest.db` track stays 8; `next.config.ts` unchanged.
- Rollback: the previous image's landing shows the mailto again and its proxy answers the new path with 401; nothing
  persists. The reinstalled `ad-ops-root` on an old image only keeps a word that no longer appears.
- Roll-forward needs nothing.
- Both `deploy/` edits reach the server only by the authorised reinstall at ship (`scripts/prod-reinstall-local.sh
  <sha>`): `deploy/ops/ad-ops-root` `cmd_runs` (phase 3) and the wrapper's `faults=` ERE copy in
  `deploy/systemd/ai-digest-run.sh` (phase 1). Until then the server's daily `faults=` does not count
  `tester_request=failed|uncertain` (plan-review F5).

## References

- `context/changes/tester-request-form/research.md`, `change.md`
- `context/archive/2026-11-29-newsletter-signup/plan.md` (door pattern, E2E shape)
- PRD v4 FR-026 (`context/foundation/prd-v4.md`); `designs/signal/BACKEND-HANDOFF.md` „Kontakt do testów”

## Open Risks & Assumptions

- The per-process window resets on a portal restart; restarts are rare and not triggerable from outside (hourly start
  limit). A bot passing the Origin check can spend the 5 slots and block real visitors for an hour; visible as
  `tester_request=capped` lines. Accepted at hobby scale.
- A lost reply after DATA answers 202 though the mail may not have arrived; counted in `faults=` as `uncertain`.
- The visitor's address reaches only the owner's own inbox (`Reply-To` and body), never a journal line (PRD v4
  guardrail).

## Known risks

- Visual gate (row 2.5): `scripts/portal-local.sh serve 3101` removes the repo `.env` from the standalone tree, so the
  visual server has no SMTP and the door answers 503 (error line). The sent, limit and error states are captured by
  fulfilling `POST /api/tester-request` on the page (202 / 429 / 502), never by a real SMTP host; the invalid state by a
  real 400 needs no SMTP only if config is present, so fulfil it too (plan-review F6).
- Every refused or capped call logs one `tester_request=` line with `dedup: false`, like `newsletter_signup=`; a bot
  flood is visible but unbounded in the journal (plan-review F7, accepted as for S-07).

## Autonomous decisions

1. **Synchronous send** `[human-review]` (revises change.md decision 7, per research summary 3). Chosen: the door awaits
   the send with bounded timeouts; certain failure → 502 + `failed`, lost reply → 202 + `uncertain`. Rejected:
   `202` + `after()` (a failed send loses the request silently: no store, no retry; the no-oracle reason does not apply
   to a fixed recipient). Would change: the owner preferring an instant answer over that risk, or a store being added.
   `[human]` row 4.7.
2. **Cap 5 accepted per 60 minutes per process** `[human-review]` (change.md decision 5). Rejected: a persistent cap
   on the newsletter track (stores addresses for no product use). Would change: real abuse in the journal or the owner's
   number. `[human]` row 4.6.
3. **No `rejected` word**: a `RCPT TO` refusal of the owner's own inbox is `failed`. Would change: a visitor-chosen
   recipient.
4. **Per-kind `{ ms, cap }` table** in `public-form.ts`, not a second module (FR-026 „wspólny mechanizm”). Would change:
   S-08 needing other window semantics.
5. **Body cap 4096 bytes, note ≤ 500 characters** (newsletter stays 1024). Would change: the owner dropping the note.
6. **Four phases instead of research's five**: research phases 2 (route/gate) and 3 (landing form) merged into phase 2,
   because the route has no caller before the form and each alone pays a full E2E gate; driver `impl` (glue + UI; the
   door rules are already led by phase 1's tests). Phase 3 keeps the server-side `ad-ops-root` change apart and carries
   the seam sweep; E2E comes last. Would change: an implementer near the context limit in phase 2 (then split at its
   sub-headings and return `NEEDS_CONTINUATION`).
7. **Fault ERE in phase 1** (not with the ops phase): the emitters scan fails as soon as the door emits `=failed`, so
   the fixture and the wrapper copy move with the door.
8. **Mailto removed, recipient a server constant, fields address + note + consent** — change.md decisions 3, 4, 6 kept
   as decided there (3 and 6 `[human-review]`; 3 → `[human]` row 4.8, 6 → covered by the copy row 4.4).
9. **Roadmap**: S-09 `Status: proposed → planning` (At a glance row and the `### S-09` block), committed with this plan.
10. **The skill's interview** (complexity, questions, phase approval) decided in place: MEDIUM complexity, zero
    questions — research and change.md settle every solution choice; product choices are the `[human-review]` rows
    above.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Core — hour window, tester mail, door and journal seam

#### Automated

- [x] 1.1 public-form.test.ts: tester 5 per 60 min, refused not counted, reset clears tester; existing newsletter rows unchanged and green — 0699b06
- [x] 1.2 smtp.test.ts/operations.test.ts: smtpStage rows; newsletter journal lines byte-identical — 0699b06
- [x] 1.3 tester-mail.test.ts: subject constant, address and note in text, HTML escaping, no visitor text in the subject — 0699b06
- [x] 1.4 door.test.ts (tester): every answer and its journal word, order, honeypot, window, 502/uncertain, timeouts, no address or note in any journal line — 0699b06
- [x] 1.5 Journal seam: ai-digest-run.test.ts, journal-emitters-scan.test.ts, journal-seam.test.ts green with the new rows — 0699b06
- [x] 1.6 Deliberate breaks (cap 6, address in detail, uncertain as 502, ERE without uncertain) red then restored, meta-check recorded — 0699b06
- [x] 1.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, shellcheck; E2E skipped; no retry-only pass — 0699b06

#### Manual

- [x] 1.8 [reviewer] (CI at ship) ci-local ops-check: the shellcheck and installer jobs green — line `ALL PASSED` seen in `scripts/ci-local.sh --log a2257af53c4c98ff50053f86a398a7acc72dc3cd ops-check`, regex `^ALL PASSED$` in the merge sha's ops-check log — CI ci-local@9cf14d8

### Phase 2: Open route, gate and the landing form

#### Automated

- [x] 2.1 gate.test.ts, proxy.test.ts, role-guard-scan.test.ts: the pair open, every neighbour and method closed — 4c5b064
- [x] 2.2 tester-request.test.ts, newsletter.test.ts, landing-imports.test.ts, landing-css.test.ts, ui-literals.test.ts green — 4c5b064
- [x] 2.3 Deliberate breaks (prefix match, core import in the leaf, honeypot aria-hidden dropped) red then restored, meta-check recorded — 4c5b064
- [x] 2.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0, no flaky and no retry-only pass — 4c5b064

#### Manual

- [x] 2.5 [visual] Landing `.beta-contact` block in states idle, sending, sent, invalid (bad address), limit (429), error (502 or network), and with JavaScript disabled (submit disabled, noscript note); 1280 px and ~400 px; dark (the landing has no theme switch), against `designs/signal/screenshots/landing-desktop.jpg` / `landing-mobile.jpg` and the newsletter form's accepted shots — fa29bab (visual gate: reviews/visual-review.md, 17 frames)

### Phase 3: Ops reader, docs and the seam sweep

#### Automated

- [x] 3.1 deploy/ops/ad-ops.test.ts green with the new row — 0cc625c
- [x] 3.2 Seam sweep greps (listed in handoff §3) return no stale hit — 0cc625c
- [x] 3.3 Deliberate break (tester_request= removed from cmd_runs) red then restored, meta-check recorded
- [x] 3.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, shellcheck, installer container test; E2E skipped; no retry-only pass — 0cc625c

#### Manual

- [x] 3.5 [reviewer] (CI at ship) ci-local ops-check: line `PASS: systemd units installed and verified` seen in `scripts/ci-local.sh --log a2257af53c4c98ff50053f86a398a7acc72dc3cd ops-check`, regex `^PASS: systemd units installed and verified$` in the merge sha's ops-check log — CI ci-local@9cf14d8

### Phase 4: Browser proof of the tester request

#### Automated

- [x] 4.1 tester-request.anon.spec.ts green; red first by the deliberate break (to: address instead of TESTER_INBOX), quoted, restored — b4f11d4
- [x] 4.2 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 3, no flaky and no retry-only pass — b4f11d4

#### Manual

- [x] 4.3 [reviewer] (CI at ship) ci-local e2e: the whole suite green — line `  137 passed (3.0m)` seen in `scripts/ci-local.sh --log 38f29e7f1c4ba76cbefd760bc68ac3cfbf7a65b4 e2e`, regex `^\s+[0-9]+ passed` in the merge sha's e2e log, expected baseline + 3 — CI ci-local@9cf14d8
- [x] 4.4 [human] Owner accepts DESIGN-GAP 1 and 2 copy in `src/lib/tester-request.ts`: field and note labels, consent sentence, submit label, noscript, sending/sent/invalid/limit/error lines — decyzja właściciela 2026-12-01: tekst formularza przyjęty bez zmian, pierwsza osoba (H-251)
- [x] 4.5 [human] Owner accepts DESIGN-GAP 3: the mail subject „AI Digest — zgłoszenie do testów” and body in `src/core/mail/tester-mail.ts` — decyzja właściciela 2026-12-01: temat i treść maila przyjęte bez zmian (H-252)
- [x] 4.6 [human] Owner confirms the cap of 5 accepted tester requests per 60 minutes per process (decision `[human-review]` 2) — decyzja właściciela 2026-12-01: limit 5 na 60 min na proces zostaje (H-253)
- [x] 4.7 [human] Owner confirms the synchronous send: 502 with the error line on a certain SMTP failure, 202 on a lost reply (decision `[human-review]` 1, revising change.md decision 7) — decyzja właściciela 2026-12-01: wysyłka synchroniczna zostaje; zgubiona odpowiedź = „wysłana” + alarm faults=, bez magazynu adresów (H-254)
- [x] 4.8 [human] Owner confirms the `mailto:` link is gone with no fallback link, hello@ariom.cloud only as plain text (change.md decision 3 `[human-review]`) — decyzja właściciela 2026-12-01: bez linku mailto, adres tylko tekstem (H-255)
- [ ] 4.9 [human] First real tester request in production after the ship: the mail reaches hello@ariom.cloud with `Reply-To` the sender, and `ssh ad-ops runs` shows `tester_request=accepted` with no address
