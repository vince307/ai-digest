---
change_id: tester-request-form
title: Zgłoszenie „chcę testować” ze strony startowej, wysyłane formularzem na adres właściciela
status: archived
created: 2026-11-30
updated: 2026-11-30
archived_at: 2026-11-30T21:47:03Z
---

## Notes

Roadmap slice S-09 of milestone M-3 „Otwarcie na ludzi z zewnątrz” (`context/foundation/roadmap.md` `### S-09`),
PRD v4 FR-026 (and FR-027, already done) (`context/foundation/prd-v4.md`; `prd.md` is v1, not the current PRD).
Outcome: a logged-out visitor sends a „chcę testować” request from the landing; it reaches hello@ariom.cloud in a fixed
template, behind the same protection as the newsletter sign-up (honeypot, hourly limit, shared mechanism of S-07).

Run `2026-11-30-s09`, branch `feat/tester-request-form` cut from `main` at `a2257af` (docs-only merges #142 #145 over
`9069473`, the code of #144 `audit-m3-fixes`). HOW FAR: full ship (profile § 5). A landing + public route + mail slice.
**Slice-id trap:** M-1's S-09 was `blog-post-summaries` and M-2's S-09 was the settings/default-recipients work; older
follow-ups that say „Trigger: S-09” mean those (table under „Triggered follow-ups”). Lessons file read
(`context/foundation/lessons.md`: one lesson, retry-only passes; applies to implement/impl-review, not to this step).

## Source

- PRD v4 FR-026 (must-have, new): „Odwiedzający może wysłać zgłoszenie „chcę testować”; trafia ono na hello@ariom.cloud
  w stałym szablonie; formularz ma ochronę przed botami i limit zgłoszeń na godzinę, wspólny mechanizm z zapisem na
  newsletter. Było: zwykły link mailowy otwierający program pocztowy odwiedzającego.” Socrates: „ukryte pole na boty,
  limit na godzinę, stały szablon; ten sam mechanizm co zapis.”
- PRD v4 FR-027 (modified): footer „ARIOM / 2026” — **already done** (PR #133, `1eecf49`); no work here.
- PRD v4 Access Control: the landing gets public forms without login (FR-025, FR-026); no self-registration — a tester
  request grants nothing, the owner still invites through `/guests` (S-02).
- PRD v4 guardrail: „Adres subskrybenta lub gościa nigdy nie trafia do dziennika ani do maila innej osoby”. The tester's
  address goes only into the one mail to the owner's contact address, never into a journal line.
- Design kit `designs/signal/BACKEND-HANDOFF.md` § „Kontakt do testów”: today a `mailto:hello@ariom.cloud` with subject
  „Chcę przetestować AI Digest”; „To oddzielna akcja od zapisu na newsletter; zgłoszenie do testów nie oznacza zgody na
  newsletter.” Same file, last paragraph: hello@ariom.cloud is a contact/receiving address, not assumed to be a
  verified SMTP sender (so it is the `To`, never the `From`).

## Claims checked against the repo (2026-11-30, branch at `a2257af`)

| Roadmap / PRD claim (plan-time) | Repo now | Correction |
|---|---|---|
| „Prerequisites: S-07” | S-07 `newsletter-signup` shipped (archived `2026-11-29-newsletter-signup`, prod `9069473` includes it). The shared mechanism exists: `src/core/portal/public-form.ts` (`readBoundedBody`, `originAllowed`, `windowAllows`, `honeypotFilled`), the door `src/core/newsletter/door.ts` `handleSubscribe` (status/journal rules with injected clock/transport/`schedule`), the client leaf `src/app/landing/newsletter-form.tsx` over the client-safe `src/lib/newsletter-signup.ts` | Confirmed. But `windowAllows` is **10-minute windows only** (`WINDOW_MS` fixed, `WindowKind = "newsletter" \| "newsletter_door"`, `CAPS` per kind): FR-026's „limit na godzinę” needs either a per-kind window length or a new kind with a 60-minute window. `public-form.ts` will change (fires the `readBoundedBody` follow-up, below). |
| „wysłać ze strony startowej zgłoszenie” (the form) | `src/app/landing/newsletter.tsx` `Newsletter`: the `.beta-contact` block is a plain `<a className="button secondary" href={BETA_HREF}>` „Napisz w sprawie testów ↗”, `BETA_HREF = mailto:hello@ariom.cloud?subject=…`; the file header comment calls the mailto „the owner-approved public address (decision 2026-11-22)”. E2E `tests/e2e/signal-landing.anon.spec.ts` `BETA_MAILTO` and the case „signal-landing: the beta contact is the approved mailto and Zaloguj is the only login link” **assert** that href | The link becomes a form (a second client leaf in `landing/`). The E2E case must be rewritten in the same phase (its second half, „Zaloguj is the only login link”, stays). The AGENTS.md sentence „the beta contact is one public `mailto:`” goes stale and is updated with the change. Decision 3: keep the mailto as a no-JS fallback or drop it. |
| „trafia na hello@ariom.cloud” | The address lives in the repo only in `newsletter.tsx` `BETA_HREF` (and the E2E constant). The portal's mail goes through `src/core/mail/smtp.ts` (`readTransportConfig`, `createTransport`), sender `MAIL_FROM`; config `src/core/portal/config.ts` reads `PORTAL_LOGIN_EMAIL` (the owner's login address) and no contact-address variable | Recipient source is a decision (decision 4). The mail is `From: MAIL_FROM`, `To: hello@ariom.cloud`, `Reply-To:` the visitor's normalised address (header injection refused like `src/core/share/rules.ts`: CR/LF/NUL). |
| „w stałym szablonie” | Mail modules to mirror: `src/core/mail/newsletter-mail.ts` (confirmation, fixed template), `invite-mail.ts`, `share-mail.ts` | New `src/core/mail/tester-mail.ts` (name for research), fixed Polish subject and body; any visitor text is plain text only, bounded. |
| „ta sama ochrona co zapis” | Newsletter route: JSON only, body cap, `Origin` must equal `PORTAL_PUBLIC_URL`, honeypot `website` answers 202 and writes nothing, consent required, 10 sign-ups / 10 min per process, persistent caps in `newsletter.db` (`SIGNUP_LIMITS` 1 per address / 24 h, 20 global / 24 h) | Reuse every guard. The persistent caps are newsletter-store rows; whether the tester request needs a persistent cap is decision 5 (drives the migration answer). |
| Gate: only listed open paths pass | `src/core/portal/gate.ts` `clientErrorOpen`, `newsletterOpen` (`NEWSLETTER_ROUTES`, `NEWSLETTER_PAGES`, exact pairs); `src/proxy.ts`; `src/app/role-guard-scan.test.ts` `OPEN_ROUTES` | A new exact pair `POST /api/tester-request` (path name for research) beside them, `gate.test.ts` rows for other methods and neighbours, an `OPEN_ROUTES` entry. No page, no Server Action on the public side. |
| Landing stays static, no `src/core` | `src/app/landing/landing-imports.test.ts` `ALLOWED = next/link, next, react, @/lib/client-error, @/lib/newsletter-signup` | A client-safe copy/validation module in `src/lib/` (e.g. `tester-request.ts`) joins `ALLOWED` by name; the landing still reads no database. |
| Journal words | Daily fault ERE `PORTAL_ERROR_EREs.fault` in `deploy/engine-line-fixtures.ts` (and the wrapper's copy), `src/core/portal/journal-emitters-scan.test.ts` (every `=failed` word must be counted or listed), `deploy/ops/ad-ops-root` `cmd_runs` word list (`newsletter_signup=` …) | A new word (e.g. `portal: tester_request=<accepted\|refused\|capped\|failed\|rejected>[ reason=…][ smtp=…][ stage=… \| Name CODE]`, never an address) must join the fault ERE (`failed` only), the emitters scan and `cmd_runs` — the last reaches the server by the authorised reinstall. |
| „FR-027 (stopka) jest już zrobiony (PR #133)” | `src/app/landing/landing-footer.tsx` renders `ARIOM / 2026` | Confirmed; nothing to do. |
| „Unknowns: —”, „Blockers: —” | PRD Open Questions 1–5 do not touch FR-026 | Confirmed. New small unknowns are decided below (fields, recipient source, cap persistence). |
| „Parallel with: S-03, S-08” | S-03 and S-08 are `proposed`; neither is on a branch. S-08 will also touch `public-form.ts`/the newsletter door | No conflict now; this slice keeps newsletter behaviour byte-identical (its tests stay green unchanged). |

## UI this slice touches, and the design source (profile § 6)

| Surface | Kit view in `designs/signal/` | Status |
|---|---|---|
| Landing `.beta-contact` block in `src/app/landing/newsletter.tsx` (eyebrow „EARLY ACCESS”, „Chcesz przetestować AI Digest?”, „Pomóż dopracować narzędzie, z którego sam chcesz korzystać.”) | `screenshots/landing-desktop.jpg`, `landing-mobile.jpg`; `dist/index.html` `.beta-contact` (a mailto link + a hidden `#contact-status` `role="status"` line); `dist/style.css` `.beta-contact`, `.contact-status` | Heading, text, button style and the status-line slot are bound to the kit and stay. **DESIGN-GAP 1:** the kit has **no form** for the tester request (it is a mailto by design, BACKEND-HANDOFF „Kontakt do testów”): the address field, the optional note, the consent/privacy sentence and the submit label have no kit copy. Built from the newsletter form's own pieces (`.email-row`, `.consent`, `.form-status`, the honeypot) inside `.beta-contact`; copy ours, marked `DESIGN-GAP` in code, `[human]` copy row in the plan. |
| Status lines (sending, accepted, refused/limit, failure) | `dist/app.js` holds only the newsletter's four strings and the mailto preview note | **DESIGN-GAP 2:** no tester-request status copy. Mirror the newsletter's four strings in tester wording; marked ours. |
| The mail to hello@ariom.cloud (subject + body) | none (the kit has no mail; BACKEND-HANDOFF names the old mailto subject „Chcę przetestować AI Digest”) | **DESIGN-GAP 3:** fixed template ours, Polish; subject starts from the kit's „Chcę przetestować AI Digest”. |

No portal (owner) view: requests are mails, nothing is listed in the portal.

## Store and migration (profile § 4)

**No migration expected.** `ai-digest.db` is untouched (track stays 8) and no new store is planned: the request is a
mail, not a row (decision 5). If research finds the hourly cap must survive a portal restart, the place is a new
table on the **newsletter track** (`src/core/db/newsletter-migrations/0002_…`, forward-only, the previous image never
opens `newsletter.db`), never `ai-digest.db` — and then the plan carries the proof test on a populated table.

Rollback: the previous image's landing is the mailto again and its proxy refuses the new path (401); nothing persists,
so roll-forward needs nothing. The only server-side file change is the `cmd_runs` word list (reinstall).

## Triggered follow-ups (open, `Trigger:` naming this slice or its surfaces)

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-29-audit-m3-fixes` „`readBoundedBody` follow-up (public-form)” = `2026-11-29-newsletter-signup` #1 (four private copies of `readBoundedBody` in `api/client-error`, `api/settings/preview`, `api/items/[id]/chat`, `api/items/[id]/share`) | the next change to `src/core/portal/public-form.ts` (and newsletter-signup #1: „S-08, which adds another public form”) | **Fires** (`windowAllows` gains the tester kind/hour window). **Out of scope, re-armed:** the four owner routes are outside this slice's files; the new tester route uses the shared helper from the start. Re-armed with Trigger S-08 or an edit of one of the four routes. |
| `2026-11-23-portal-error-alarms` F7 (landing boundary in a browser) | a landing module runs client code beyond `product-preview.tsx` | **Fires again** (second form leaf). In scope: the anon E2E case that the landing with the tester form renders without hitting `src/app/landing/error.tsx`, and a failed fetch shows the error line, not a crash (mirror of S-07's case). |
| `2026-11-22-signal-landing` O2 „CSS scoping guard gaps” (`landing-css.test.ts` `unscopedSelectors`: refuse `.signal-landing ~`/`+` and `@font-face`/`@property`) | the next change that edits `src/app/landing/landing.css` | **Already closed** (by S-07): `landing-css.test.ts` has `SIBLING` and refuses `@font-face`/`@property` with rows. The tester form's CSS in `landing.css` is covered by the existing guard; no action. |
| `2026-11-29-portal-feedback-overview` „a new form with a disabled-while-pending submit button (use the hook)” | a new form with a disabled-while-pending button | **Not applicable:** the landing graph cannot import `src/components/reading-desk/` (`ALLOWED`); the tester form keeps its own status line like the newsletter form (S-07 recorded the same exception). |
| `2026-11-17-portal-landing-page` #4 (`gate.ts` not Prettier-formatted, `landingRewrite` signature) | the next change that edits `src/core/portal/gate.ts` | **Fires** (added by the plan review, F1): phase 2 formats `gate.ts`; behaviour unchanged. |
| `2026-11-17-portal-landing-page` #2 (`LANDING_HEADER` forgeable mark) | any change that adds data to the landing page | **Not fired:** the landing still renders no data; the form posts to a separate route. |
| `2026-11-24-landing-gates` F3 (`Cache-Control` of the landing rewrite) | the next change to `src/proxy.ts` `landingRewrite` | **Not fired** if `landingRewrite` stays untouched (planned: only the gate predicate changes). |
| `2026-11-29-newsletter-signup` #2 (`newsletter_confirm=failed` … not in the fault ERE) | first nightly `faults=` after real sign-ups, or S-08 | Not fired (closed in practice by `audit-m3-fixes`, which added both words to the ERE); the tester word follows the same rule from day one. |
| `2026-11-29-newsletter-signup` #4 (quiet window re-armed by „To nie ja — usuń”) | S-08 or a sign-up burst | Not this slice. |
| `2026-11-22-signal-landing` „Newsletter text runs together at ≤540 px” | next edit of `newsletter.tsx` | Already closed (`developera. <br />` carries the space; `newsletter.test.ts` keeps it). No action. |
| Older „Trigger: S-09” rows: `2026-11-07-add-source-command` (feed autodiscovery), `2026-11-11-observability-fixes` #9, `2026-11-11-audit-fixes-batch` #11 (M-1 S-09 blog summaries); `2026-11-16-team-summary-share` „S-09 (settings, default recipients)” (M-2) | M-1/M-2 S-09 | **Not this slice** (slice-id trap). |

## Autonomous decisions

1. **Next step `/10x-research`**, not the skill's default `/10x-plan`. Chosen because the step prompt fixes it and the
   slice crosses the gate, the landing import guard, the public-form module, a new mail template, the journal ERE and
   `ad-ops-root`. Would change: nothing (prompt-fixed).
2. **Scope:** the tester request form, its open route, its mail and journal word only. No store, no portal view, no
   newsletter consent (kit: a tester request is not newsletter consent), no automatic guest invite (PRD: no
   self-registration; the owner invites through `/guests`). FR-027 is done. Rejected: a checkbox „zapisz mnie też na
   newsletter” (mixes the two consents the kit separates). Would change: the owner asking for a combined form.
3. **The mailto goes; no no-JS fallback link** (the newsletter form precedent: submit disabled until hydrated with a
   `<noscript>` note). Rejected: keeping the mailto beside the form (two doors, and FR-026 says „Było: zwykły link
   mailowy”, i.e. replaced). The `<noscript>` note may name hello@ariom.cloud as plain text (the owner-approved public
   address). Would change: the owner wanting the mailto kept as a fallback. `[human-review]`
4. **Recipient = the owner-approved public constant hello@ariom.cloud in server code** (moved out of the landing into
   the mail module), not a new `portal.env` variable and not `PORTAL_LOGIN_EMAIL`. Why: the PRD names the address
   literally, it is already the one approved address in the repo, and a new variable would need a `portal.env` edit
   (an owner-only root step) before the feature works. E2E is safe: every mail goes to the test-only SMTP sink whatever
   the `To`. Rejected: env variable (config step, readiness name); `PORTAL_LOGIN_EMAIL` (a private login address, not
   the contact one). Would change: the owner wanting the contact address configurable per environment.
5. **No store, so no migration; the hourly limit is a per-process window** (`public-form.ts` gains a 60-minute window
   for a tester kind; proposed caps for research/plan: e.g. 5 accepted requests per hour per process, plus the
   honeypot, `Origin`, JSON-only and body-cap guards of the sign-up). Why: the mail goes to the owner's own inbox, so the
   abuse is noise in that inbox and spend of the shared SMTP mailbox, both bounded by a small global hourly cap; a
   restart that resets the window is rare (the unit has an hourly start limit) and cannot be triggered from outside.
   Storing tester addresses would add retention and backup questions the PRD does not ask for. Rejected: a table on the
   newsletter track (persistent, but stores addresses or hashes for no product use). Would change: research finding a
   restart path an attacker controls, or the owner wanting a request history → table on the newsletter track, never
   `ai-digest.db`. `[human-review]` (the cap value)
6. **Fields: the visitor's address (required) and an optional short note (plain text, bounded, e.g. ≤ 500
   characters)**, plus the honeypot and a required consent checkbox stating the address is used only to reply about
   testing. Rejected: address only (the owner gets no context); name/company fields (not in the PRD). Would change: the
   owner's copy decision on DESIGN-GAP 1. `[human-review]`
7. **Same-answer rule**: every accepted request answers `202 {}` and the mail goes in `after()` (the sign-up's shape);
   refusals keep the sign-up's status codes (`400/403/413/415/429/503`). Would change: nothing short of a different
   S-07 contract.
   **Revised by the plan** (`plan.md` Autonomous decision 1, `[human-review]`): the send is synchronous (502 on a
   certain SMTP failure, 202 on a lost reply), because a failed `after()` send would lose the request with no store.
