---
date: 2026-11-30T21:19:28+0100
researcher: Claude (autonomous run 2026-11-30-s09, research step)
git_commit: a1df4d500a462780495778ac7f9be6346789f489
branch: feat/tester-request-form
repository: ai-digest
topic: "S-09 tester-request-form: a „chcę testować” form on the landing that mails hello@ariom.cloud behind the S-07 public-form guards"
tags: [research, landing, public-form, newsletter-door, mail, journal, proxy-gate, e2e]
status: complete
last_updated: 2026-11-30
last_updated_by: Claude (autonomous run 2026-11-30-s09)
---

# Research: S-09 `tester-request-form`

**Date**: 2026-11-30T21:19:28+0100
**Researcher**: Claude (autonomous run 2026-11-30-s09)
**Git Commit**: `a1df4d5` (branch head; code identical to `9069473`)
**Branch**: `feat/tester-request-form`
**Repository**: ai-digest

## Research Question

From `change.md` (handoff §5 of `/10x-new`): settle the route path, the hourly-window shape in
`src/core/portal/public-form.ts` (`windowAllows`, `CAPS`), the cap value, the journal word and every place that must
learn it, whether the `.beta-contact` block can hold a form at 400 px, and check the change's decisions 1–7 against the
code and PRD v4 (FR-026, FR-027, US-03, Access Control). Lesson file read: one lesson (retry-only passes), applies to
implement/impl-review only.

## Summary

1. **The S-07 mechanism is reusable as is, except the window.** `public-form.ts` exports `readBoundedBody`,
   `originAllowed`, `windowAllows`, `honeypotFilled`, `resetPublicFormWindows`; `windowAllows` uses one fixed
   `WINDOW_MS` (10 min) for both kinds of `WindowKind = "newsletter" | "newsletter_door"` (`CAPS` 10 / 60). FR-026 needs
   „limit zgłoszeń na godzinę” → make the window length per kind (`{ ms, cap }` per kind) and add a `tester` kind with
   60 min. The two newsletter kinds keep 10 min and their caps, so `public-form.test.ts` `windowAllows` cases and
   `door.test.ts` stay green unchanged. Callers of `windowAllows` in `src/` (non-test): only `src/core/newsletter/door.ts`
   (`handleSubscribe`, `handleDoor`).
2. **Route**: `POST /api/tester-request` (`src/app/api/tester-request/route.ts`, a shell like
   `src/app/api/newsletter/subscribe/route.ts`), logic in a door `src/core/tester/door.ts` `handleTesterRequest`
   (injected `env`, `now`, `transport`), mirroring `handleSubscribe`'s order: content type → `readBoundedBody` → JSON
   shape → config (`readSessionConfig`, `readTransportConfig`) → `originAllowed(…, { required: true })` → honeypot (202,
   nothing sent) → consent → `normaliseGuestAddress` → note bound → `windowAllows("tester")` → send.
3. **Recommendation that revises change.md decision 7: send synchronously, not in `after()`.** The newsletter answers
   the same `202` for every address because its store holds per-address state (no oracle). The tester request has a
   fixed recipient and no store, so there is no oracle to protect — while a `202` followed by a failed send in `after()`
   loses the request silently (no store, no retry). The kit's own acceptance rule for the sign-up is „awaria … nie
   pokazuje sukcesu” (`designs/signal/BACKEND-HANDOFF.md` „Kryteria odbioru integracji”). Portal precedents for a
   synchronous SMTP send inside a request: `src/core/share/operations.ts` `sendShare` (with `isCertainlyUndelivered`),
   and bounded timeouts via `createTransport(config, { socketTimeout, … })` (`src/core/portal/readiness.ts`,
   `src/core/run-check-mail.ts`). Proposed answers: `202 {}` sent; `502` certain failure (visitor retries);
   lost reply (`!isCertainlyUndelivered`) → `202` (may have arrived) with journal `tester_request=uncertain`.
4. **SMTP classification**: the recipient is the owner's constant, so a `RCPT TO` refusal is our fault, not the
   visitor's — there is **no `rejected` state** for this word (unlike `newsletter_signup=rejected`). The stage classifier
   `stageOf`/`SmtpStage` is private to `src/core/newsletter/operations.ts`; move it to `src/core/mail/smtp.ts` and import
   it from both (newsletter output byte-identical).
5. **Journal word** (fixed words, never an address or note text):
   `portal: tester_request=<accepted|refused|capped|failed|uncertain|unavailable>[ reason=<bad_type|too_large|bad_body|origin|consent|invalid|note|bot|window|config>][ smtp=<code>][ stage=<mail|rcpt|data|auth|conn|other> | Name CODE]`.
   It must reach: `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault` (add `tester_request=(failed|uncertain)`),
   the wrapper copy in `deploy/systemd/ai-digest-run.sh` (`faults=` `portal_count` ERE; `ai-digest-run.test.ts` asserts
   the script contains every `PORTAL_ERROR_EREs` value), `src/core/portal/journal-emitters-scan.test.ts` (`TEMPLATES` row
   for the template-built word; `FAILURE_WORD` matches `=failed` and `=uncertain`), `src/core/portal/journal-seam.test.ts`
   (fault and state rows), `deploy/ops/ad-ops-root` `cmd_runs` portal-word ERE (+ a row in `deploy/ops/ad-ops.test.ts`;
   reaches the server by the authorised reinstall), `deploy/README.md` § 16 word list, and `AGENTS.md`.
6. **Cap**: 5 accepted requests per 60 min per process (proposal, `[human-review]` in change.md decision 5 stands). A
   refused call is not counted (`windowAllows` contract). E2E constraint: the whole Playwright run is one server process
   that never resets the window, so the suite may submit at most 4 valid tester requests; the 429 path is proven in
   Vitest with `resetPublicFormWindows`.
7. **No migration, no store.** `ai-digest.db` track untouched; no new `*-migrations/` dir; `next.config.ts`
   `outputFileTracingIncludes` unchanged.
8. **Landing/UI**: the form fits `.beta-contact` (a flex row with `flex-wrap: wrap`) as a full-width child, but four
   newsletter rules are scoped to `.newsletter-form` (`.email-row` flex, `label:not(.consent)`, **`.hp` hiding**,
   `button:disabled`, `.form-note`) and `.form-status` sizing is scoped to `.newsletter-inner` — the tester form needs
   those selectors widened or duplicated, or the honeypot renders visibly. `.beta-contact p` (`grid-column: 2`, 11 px,
   muted) also hits every `<p>` inside the form. The kit binds a status slot (`#contact-status` `.contact-status`,
   `flex-basis: 100%`, peach). No kit style for a `<textarea>` (DESIGN-GAP).
9. **E2E traps**: `tests/e2e/signal-landing.anon.spec.ts` uses an unfiltered `page.getByRole("checkbox")` in two
   cases (the newsletter happy path and the failed-fetch case) — a second checkbox on the page makes it a strict-mode
   violation; the tester field needs a label other than „Twój adres e-mail” (`getByLabel` in
   `newsletter.anon.spec.ts` NS-E1 and `signal-landing.anon.spec.ts`); the tester status copy must not contain
   „Zgłoszenie przyjęte” (filter text of the newsletter cases). The beta case
   „signal-landing: the beta contact is the approved mailto …” (`BETA_MAILTO`) is rewritten; its „Zaloguj is the only
   login link” half stays.

Proposed plan shape: **5 phases**, of which phases 2, 3 and 5 touch routes or rendered UI (detail at the end).

## Detailed Findings

### 1. The shared public-form guard (`src/core/portal/public-form.ts`)

- `readBoundedBody(request, capBytes)` streams and cancels past the cap; `originAllowed(header, publicUrl, { required })`
  — `required: true` is the fetch form (the sign-up); `honeypotFilled(value)` treats any non-blank value as a bot.
- `windowAllows(kind, now)`: hits kept on a `globalThis` slot (`Symbol.for("ai-digest.portal.public-form")`, one per
  process across Next module graphs), pruned by the single `WINDOW_MS = 10 * 60_000`, capped by `CAPS[kind]`; a refused
  call is not pushed. `resetPublicFormWindows()` clears both arrays (tests only: `public-form.test.ts`,
  `door.test.ts`, `journal-seam.test.ts`).
- File header already names S-09: „The shared guard of every logged-out form (newsletter sign-up now, S-09 later)”.
- Change shape (recommended): `const WINDOWS: Record<WindowKind, { ms: number; cap: number }> = { newsletter: { ms: 10 min, cap: 10 }, newsletter_door: { ms: 10 min, cap: 60 }, tester: { ms: 60 min, cap: 5 } }`;
  the slot initialiser and `resetPublicFormWindows` gain `tester`. A slot created by an older module graph in the same
  process cannot exist (one image per process), so no migration of the slot shape is needed.
- **Follow-up trigger fires** (`2026-11-29-newsletter-signup` follow-up #1 = `audit-m3-fixes` „readBoundedBody
  follow-up”): private copies of a bounded reader in four owner routes. Out of this slice's files; re-arm, as change.md
  says. The new route uses the shared helper.

### 2. The door pattern to mirror (`src/core/newsletter/door.ts` `handleSubscribe`)

- Constants: `BODY_CAP = 1024`, `NO_STORE = "private, no-store"`, `JSON_TYPE`; answers `415 / 413 / 400 / 503 / 403 /
  202 (bot) / 400 consent / 400 invalid / 429 window`. Every answer carries `Cache-Control: private, no-store`.
- Configuration is checked before the origin check (plan-review F2 of S-07) — keep that order.
- The journal helper `signupLog(word, detail?, error?)` calls `portalLog(\`newsletter_signup=${word}\`, { dedup: false, … })`;
  the tester door mirrors it with `tester_request=${word}` (template-built → a `TEMPLATES` row in the emitters scan).
- Body cap for the tester route: the address (≤ `ADDRESS_MAX`, `src/core/guests/address.ts`) plus a ≤ 500-character
  note (up to 4 bytes per char in UTF-8 → ~2 KB) plus JSON keys: **`BODY_CAP` 4096** for the tester door (newsletter
  stays 1024). The note bound is checked in characters after parse (`reason=note`, 400).

### 3. The mail (`src/core/mail/`)

- Template to mirror: `src/core/mail/newsletter-mail.ts` `composeConfirmMail` (fixed Polish subject/text, HTML through
  `compose.ts` `htmlShell`, local `escapeHtml`, refuses CR/LF/NUL in links). New `src/core/mail/tester-mail.ts`
  `composeTesterMail({ address, note })`: subject from the kit's old mailto subject „Chcę przetestować AI Digest”
  (e.g. „AI Digest — zgłoszenie do testów”), body states the address and the note as plain text (HTML-escaped), and
  that a reply goes to the visitor. DESIGN-GAP 3 (copy ours).
- Recipient: the constant `hello@ariom.cloud` moves from `src/app/landing/newsletter.tsx` `BETA_HREF` to the mail
  module (e.g. `TESTER_INBOX`); the repo names it in exactly two files today (`newsletter.tsx`,
  `tests/e2e/signal-landing.anon.spec.ts` `BETA_MAILTO`; checked with `grep -rln "hello@ariom\|mailto" src tests scripts deploy`).
  Decision 4 (constant, not an env variable) holds: PRD v4 FR-026 names the address literally.
- `From` = `MAIL_FROM` (BACKEND-HANDOFF: hello@ariom.cloud is a receiving address, not a verified sender).
  **Reply-To**: `MailTransport.sendMail` in `src/core/mail/smtp.ts` types only `{ from, to, subject, text, html }`;
  `replyTo` must be added as an optional field (nodemailer accepts it). No existing mail sets a Reply-To (grep of
  `replyTo` in `src/` finds only the unrelated chat `replyTo` field). The address passed is the normalised single
  address from `normaliseGuestAddress` (it goes through `parseRecipients`, so it carries no CR/LF).
- PRD v4 guardrail (§ guardrails: „Adres subskrybenta lub gościa nigdy nie trafia do dziennika ani do maila innej
  osoby”): the tester address goes only to the owner's own contact inbox and never into a journal line — consistent.
- Synchronous send with bounded timeouts (Summary 3): `createTransport(config, { connectionTimeout: 10_000,
  greetingTimeout: 10_000, socketTimeout: 20_000 })` (values a proposal; `readiness.ts` uses `socketTimeout: 20_000`).
  Outcome classification: success → `accepted`; `isCertainlyUndelivered(e)` → `failed` + 502 with `smtp=` and
  `stage=` (classifier moved to `smtp.ts`); otherwise → `uncertain` + 202.

### 4. Gate, proxy and the role scan

- `src/core/portal/gate.ts`: `clientErrorOpen(pathname, method)`, `newsletterOpen` over `NEWSLETTER_ROUTES` /
  `NEWSLETTER_PAGES` (exact pairs). Add `testerRequestOpen(pathname, method)`: exactly `POST /api/tester-request`.
  `gate.test.ts` `describe("newsletterOpen")` is the row pattern (other methods, neighbours, trailing slash).
- `src/proxy.ts`: after `newsletterOpen` → `pass(request)`; one more line. `landingRewrite` stays untouched, so the
  `2026-11-24-landing-gates` F3 follow-up does not fire. Proxy tests live in `src/app/proxy.test.ts`.
- `src/app/role-guard-scan.test.ts` `OPEN_ROUTES` gains `api/tester-request/route.ts`; no page, no Server Action.
- Rollback: the previous image's proxy answers the new path with 401 (falls through to `pathname.startsWith("/api/")`),
  and its landing is the mailto again; nothing persists.

### 5. The landing form

- Today `src/app/landing/newsletter.tsx` `Newsletter` renders `<NewsletterForm />` and the `.beta-contact` block with an
  `<a className="button secondary" href={BETA_HREF}>Napisz w sprawie testów ↗</a>`. The kit
  (`designs/signal/dist/index.html`) has the same block with the link text „Napisz do hello@ariom.cloud ↗” and a hidden
  `<p id="contact-status" class="contact-status" role="status">`; kit CSS `.beta-contact .contact-status{flex-basis:100%;color:var(--peach);font-size:12px}`.
- Client leaf to mirror: `src/app/landing/newsletter-form.tsx` `NewsletterForm` (`useSyncExternalStore` hydration flag,
  submit disabled until hydrated, `<noscript>` note, `fetch` same-origin JSON, `form.reset()` on sent, honeypot `.hp`
  `aria-hidden` with `tabIndex={-1}`), over the client-safe copy module `src/lib/newsletter-signup.ts`
  (`SIGNUP_ENDPOINT`, `SIGNUP_COPY`, `signupBody`, `statusFor`, `messageFor`). New: `src/app/landing/tester-form.tsx`
  over `src/lib/tester-request.ts` (endpoint, copy, body builder, status mapping incl. `502 → error`).
- Import guard: `src/app/landing/landing-imports.test.ts` `ALLOWED = next/link, next, react, @/lib/client-error,
  @/lib/newsletter-signup` → add `@/lib/tester-request`.
- Unit test: `src/app/landing/newsletter.test.ts` matches the **first** `<form>`, `.hp`, `type="submit"` in the
  section's markup (`tag(re)` = first match); a second form after the first keeps those green, and the plan adds
  tester-specific assertions (post to `/api/tester-request`, consent required, honeypot hidden, disabled submit,
  `<noscript>`, no `mailto:` left).
- CSS (`src/app/landing/landing.css`, all scoped under `.signal-landing`): `.newsletter-form .email-row` (flex),
  `.newsletter-form label:not(.consent)`, `.newsletter-form .hp` (off-screen), `.newsletter-form button:disabled`,
  `.newsletter-form .form-note`, `.newsletter-inner .form-status` — scoped to the newsletter. Unscoped and reusable:
  `.email-row > input`, `.email-row .button`, `.consent`, `.form-status[data-state=…]`, the ≤ 1100 / ≤ 800 / ≤ 540 px
  `.email-row` folds and `.beta-contact .button { width: 100% }` at ≤ 540 px. `.beta-contact p` sets
  `grid-column: 2; font-size: 11px; color: muted; margin-top: 3px` on every descendant `<p>` (harmless outside a grid,
  but it restyles the form's status and note lines). 400 px answer: fits once the form is a `flex-basis: 100%` child
  with the honeypot rule widened (e.g. `.signal-landing .hp`) and the email row reused; the note `<textarea>` has no kit
  or landing rule (needs tokens already in `globals.css` `--landing-*`; `landing-css.test.ts` and
  `scripts/ui-literals.test.ts` forbid literal colours).
- Copy: kit strings kept (eyebrow „EARLY ACCESS”, „Chcesz przetestować AI Digest?”, „Pomóż dopracować narzędzie, z
  którego sam chcesz korzystać.”). Gaps: field labels, the note label, consent sentence (must not read as newsletter
  consent — BACKEND-HANDOFF „Kontakt do testów”), the button label, four status lines, noscript (DESIGN-GAP 1, 2). A
  useful property for decision 3: the limit/error/noscript lines may name hello@ariom.cloud as plain text (the
  owner-approved public address), giving a person a way out without keeping the mailto link.

### 6. Journal plumbing (exact places)

| Place | What it holds today | Change |
|---|---|---|
| `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault` | `…newsletter_signup=failed|newsletter_(confirm|unsubscribe)=failed|…` | add `tester_request=(failed|uncertain)` |
| `deploy/systemd/ai-digest-run.sh` `faults=` `portal_count` | byte copy of the fault ERE | same edit; `ai-digest-run.test.ts` (`for (const re of Object.values(PORTAL_ERROR_EREs)) expect(sh).toContain(re)`) enforces equality |
| `src/core/portal/journal-emitters-scan.test.ts` | `STATE_WORDS`, `TEMPLATES` (`newsletter_signup=${word}` row) | `TEMPLATES` rows for `tester_request=${word}` (`failed` and `uncertain` counted) |
| `src/core/portal/journal-seam.test.ts` | `FAULT` list (newsletter rows), `STATE` list | fault rows `tester_request=failed smtp=… stage=… | Error CODE`, `=uncertain`; state rows `accepted`, `refused reason=…`, `capped reason=window`, `unavailable reason=config` |
| `deploy/ops/ad-ops-root` `cmd_runs` portal-word ERE | `…|newsletter_admin=|newsletter_db=|request_error|…` | add `tester_request=`; row in `deploy/ops/ad-ops.test.ts` (the `newsletter_signup` block is the model); server needs the reinstall (authorised, profile § 5) |
| `deploy/README.md` § 16 | newsletter word paragraph | add the tester word paragraph |
| `AGENTS.md` | „the beta contact is one public `mailto:`” | replace with the tester form + route + word |

`unavailable reason=config` (503) stays out of `fault`, like `newsletter_signup=unavailable` (the readiness check
already reports missing SMTP/`PORTAL_PUBLIC_URL` names).

### 7. E2E

- Projects: `*.anon.spec.ts` run in project `anon` (`playwright.config.ts`), one server process for the whole run.
  The test-only sink (`tests/e2e/support/smtp-sink.ts`) accepts every recipient except `SINK_REJECT_ADDRESS`, so a
  mail `To: hello@ariom.cloud` lands in the sink and is readable through `tests/e2e/support/mailbox.ts`
  (`mailCount`, `waitForRawMailAfter`, `headers`, `subjectOf`, `mailsTo`). No real SMTP host is reached.
- New spec `tests/e2e/tester-request.anon.spec.ts`: send → status line; the raw mail has `To: hello@ariom.cloud`,
  `Reply-To: <visitor>`, the fixed subject and the note; a routed failing fetch shows the error line and no
  `landing/error.tsx` boundary (follow-up `2026-11-23-portal-error-alarms` F7 fires again: second client leaf). At most
  4 valid submits per run (cap 5/h per process, Summary 6).
- Existing specs to adjust in the landing phase: `signal-landing.anon.spec.ts` unfiltered `getByRole("checkbox")`
  (two cases) → scope to the newsletter checkbox name; the beta case rewritten.

## Code References

- `src/core/portal/public-form.ts` — `readBoundedBody`, `originAllowed`, `WindowKind`, `WINDOW_MS`, `CAPS`, `windowAllows`, `resetPublicFormWindows`, `honeypotFilled`
- `src/core/newsletter/door.ts` — `handleSubscribe`, `signupLog`, `BODY_CAP`, `JSON_TYPE`
- `src/core/newsletter/operations.ts` — `signup` (send closure), private `stageOf`, `SmtpStage`, `SendResult`
- `src/core/mail/smtp.ts` — `MailTransport`, `createTransport`, `isCertainlyUndelivered`, `smtpCode`, `readTransportConfig`
- `src/core/mail/newsletter-mail.ts` — `composeConfirmMail`; `src/core/mail/compose.ts` — `htmlShell`
- `src/core/share/operations.ts` — `sendShare` (synchronous send + `isCertainlyUndelivered` precedent)
- `src/core/guests/address.ts` — `normaliseGuestAddress`
- `src/app/api/newsletter/subscribe/route.ts` — `POST` shell (`connection()`, `after()`)
- `src/core/portal/gate.ts` — `clientErrorOpen`, `newsletterOpen`; `src/proxy.ts` — `proxy` pass order; `src/app/proxy.test.ts`
- `src/app/role-guard-scan.test.ts` — `OPEN_ROUTES`
- `src/app/landing/newsletter.tsx` — `Newsletter`, `BETA_HREF`; `newsletter-form.tsx` — `NewsletterForm`; `src/lib/newsletter-signup.ts`
- `src/app/landing/landing-imports.test.ts` — `ALLOWED`; `newsletter.test.ts`; `landing.css` `.beta-contact`, `.newsletter-form .hp`
- `deploy/engine-line-fixtures.ts` — `PORTAL_ERROR_EREs.fault`; `deploy/systemd/ai-digest-run.sh` `faults=`; `deploy/ops/ad-ops-root` `cmd_runs`
- `src/core/portal/journal-emitters-scan.test.ts` — `STATE_WORDS`, `TEMPLATES`; `journal-seam.test.ts`
- `tests/e2e/signal-landing.anon.spec.ts` — `BETA_MAILTO`, the beta case, unfiltered `getByRole("checkbox")`; `tests/e2e/newsletter.anon.spec.ts` NS-E1

## Architecture Insights

- Public writes are `Request → Response` door functions in `src/core/<domain>/door.ts` with injected clock/transport, so
  the route is a two-line shell and the rules are unit-tested without Next (S-07 pattern).
- Rate state is per process on a `globalThis` slot; nothing persistent unless a store already exists for the domain.
- Every portal failure word is either counted by the daily `faults=` ERE or listed as a state with a reason; the
  emitters scan reads the real sources and fails otherwise (OB-346).
- The landing graph is import-guarded: only `src/lib/*` client-safe modules named in `ALLOWED`.

## Historical Context (from prior changes)

- `context/archive/2026-11-29-newsletter-signup/research.md`, `plan.md` — the mechanism (phases: store → door → landing
  form → owner view → ops → E2E); its follow-ups file names `Trigger: … S-08 (which adds another public form)` for the
  `readBoundedBody` copies — S-09 is that second public form; re-armed, not taken (change.md).
- `context/archive/2026-11-22-signal-landing` — the mailto „decision 2026-11-22” recorded in `newsletter.tsx`'s header
  comment; superseded by PRD v4 FR-026 („Było: zwykły link mailowy”).
- Slice-id trap: older „Trigger: S-09” rows are M-1/M-2 slices (change.md table) — not this slice.

## Related Research

- `context/archive/2026-11-29-newsletter-signup/research.md`

## Proposed phase shape (for `/10x-plan`)

| # | Phase | Driver | Touches routes / rendered UI | Full e2e in gate |
|---|---|---|---|---|
| 1 | Core: per-kind window + `tester` kind in `public-form.ts`; `stageOf` moved to `smtp.ts`; `replyTo` on `MailTransport`; `tester-mail.ts` `composeTesterMail`; `core/tester/door.ts` `handleTesterRequest` (sync send, bounded timeouts, all answers); journal word in fault ERE (fixtures + wrapper copy), emitters scan, seam rows | tdd | no | no |
| 2 | Public route + gate: `api/tester-request/route.ts`, `gate.ts` `testerRequestOpen` + `gate.test.ts`, `proxy.ts` + `proxy.test.ts`, `role-guard-scan` `OPEN_ROUTES` | tdd | **route** | yes |
| 3 | Landing form: `src/lib/tester-request.ts`, `tester-form.tsx`, `newsletter.tsx` (mailto out), `landing.css` (widened `.hp`/row/status selectors, textarea), `landing-imports` `ALLOWED`, `newsletter.test.ts`, existing E2E locator fixes + rewritten beta case; DESIGN-GAP comments | impl | **UI** | yes |
| 4 | Ops and docs: `ad-ops-root` `cmd_runs` + `ad-ops.test.ts`, `deploy/README.md` § 16, `AGENTS.md` | impl | no | no |
| 5 | Browser proof: `tests/e2e/tester-request.anon.spec.ts` (send → sink mail with `Reply-To`; failing fetch → error line, no boundary; honeypot) | e2e | **UI + route** | yes |

Phases 1 and 4 could merge if the planner prefers fewer; 4 is kept apart because it is the only server-side
(reinstall) change. No migration in any phase.

## Open Questions

- Decision 7 of change.md (`202` + `after()`) vs the recommended synchronous send (Summary 3) — the plan should adopt
  the synchronous send and record the reversal in change.md; `[human-review]` only on the visitor-facing copy of the 502.
- Cap value 5 / 60 min per process — owner's `[human-review]` (change.md decision 5) stands.
- Copy for DESIGN-GAP 1–3 (form labels, consent sentence, status lines, mail template) — `[human]` copy row.
