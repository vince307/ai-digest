# Handoff — `newsletter-signup` (slice S-07)

Written by the `/10x-implement newsletter-signup phase 3` step of run `2026-11-28-m3`: phase 3 (the live landing form) is committed as `5377cf4`, rows 3.1–3.3 ticked. Do not get wrong: the landing is still database-free (one client leaf `newsletter-form.tsx`, `ALLOWED` gained only `@/lib/newsletter-signup`); the submit is disabled until hydration; confirm/unsubscribe accept `Origin: null` (the sign-up refuses it).

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-signup` |
| Commits | 4 planning commits + `38dd17b` (p1) + `edcda694` progress p1 + `dd57dea` (p2) + `11a0ea8` progress p2 + `5377cf4` `feat(newsletter-signup): żywy formularz zapisu na landingu (p3)` + the progress/handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/public-form.ts` (+ test) | `readBoundedBody`, `originAllowed(header, publicUrl, {required})`, `windowAllows` (globalThis slot, 10 / 60 per 10 min), `honeypotFilled`, `resetPublicFormWindows` |
| `src/core/portal/gate.ts` (+ test) | `newsletterOpen(pathname, method)` (five exact pairs), `newsletterPage(pathname)` |
| `src/proxy.ts` (+ `src/app/proxy.test.ts`) | `proxy` wraps `decide`; the two pages get `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer` for every caller; `newsletterOpen` passes next to `clientErrorOpen` |
| `src/core/newsletter/door.ts` (+ test) | `handleSubscribe`, `handleDoor(kind, …)`: all status/journal rules, injected `schedule`/`transport`/`ops` |
| `src/core/newsletter/operations.ts` | `NewsletterDeps.onFault` (sign-up store fault surfaces for `newsletter_db=error | Name CODE`) |
| `src/app/api/newsletter/{subscribe,confirm,unsubscribe}/route.ts`, `routes.test.ts` | POST-only shells (`connection()`, `after()` for the mail) |
| `src/app/newsletter/newsletter-page.tsx`, `{confirm,unsubscribe}/page.tsx`, tests incl. `newsletter-imports.test.ts` | the two public pages (DESIGN-GAP 2/3 copy), no `src/core` in their graph |
| `src/lib/newsletter-signup.ts` (+ test) | client-safe `SIGNUP_COPY`, `signupBody`, `statusFor`, `messageFor` (DESIGN-GAP 1 copy) |
| `src/app/landing/newsletter-form.tsx` | the client leaf (`useSyncExternalStore` hydration flag, JSON `fetch` same-origin), `newsletter.tsx` renders it; `landing.css` gained `.hp`, status colours; `newsletter.test.ts`, `landing-imports.test.ts`, `tests/e2e/signal-landing.anon.spec.ts` rewritten |
| `src/app/role-guard-scan.test.ts` | `OPEN_ROUTES` +3, `OPEN_PAGES` +2 |
| `tests/e2e/newsletter-door.anon.spec.ts` | 4 request-level anon cases on the real server (no write) |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-signup` (observed) |
| Phase 3 unit | `newsletter.test.ts` (6), `newsletter-signup.test.ts` (3), `landing-imports.test.ts`, `landing-css.test.ts` (O2 rows already present from the earlier follow-up), `ui-literals.test.ts` green |
| Deliberate breaks (restored, rerun green) | (1) `@/core/newsletter/operations` imported in `newsletter-form.tsx`: `landing-imports` red (`app/landing/newsletter-form.tsx: @/core/newsletter/operations`, `core/newsletter/operations.ts: reached from the landing`); (2) `method="post"` dropped: `newsletter.test` 1 red; (3) honeypot `aria-hidden` dropped: 1 red; (4) `tabIndex={-1}` dropped: 1 red. Meta-check: 1 proves the transitive graph walk, not that the operation is unsafe; 2 proves the form attribute, not that the browser posts (the E2E reads the request body and the URL); 3 and 4 share one test row, each break alone turns it red (separate asserts) |
| `pnpm lint && pnpm format:check` | pass |
| `next typegen && tsc --noEmit` | pass |
| `vitest run` (sandbox disabled), last run after the final edit | 242 files / 4639 tests passed; baseline after p2 241/4635, delta +1 file / +4 tests |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | pass (landing needle and `private, no-store` unchanged); port 3100 empty |
| Full E2E (`playwright test`, sandbox disabled) | 133 passed (baseline 132, +1: the old disabled case became the live-form case, the F7 case is new), no flaky; ports 3102/3103 empty |

## 4. Next command

`/10x-implement newsletter-signup phase 3`

## 5. Open

- Phases: 4 `/settings` section 07 `impl` (e2e yes); 5 ops, backup opt-in, seam, docs + seam sweep
  `impl` (e2e no); 6 browser proof `e2e` (yes).
- `[human]` rows (checklist): 5.10 copy the Pi pull script; 5.11 create `/opt/ai-digest/backup-people`; 6.4 owner view on
  `/settings`; 6.5 caps; 6.6 raw unsubscribe token; 6.7–6.11 DESIGN-GAP 1–5 copy; 6.12 first real sign-up in production
  (blocks: S-08).
- `[visual]` rows 2.7 (confirm/unsubscribe pages: not captured), 3.4 (landing form states: not captured in this step), 4.5. `[reviewer]` rows 1.6, 5.8, 5.9, 6.3.
- DESIGN-GAP 1 copy (privacy sentence, limit, invalid, noscript) is in `src/lib/newsletter-signup.ts`; 2 and 3 in `src/app/newsletter/newsletter-page.tsx`; 4, 5 are in later phases.
- Journal words implemented (phase 5 must put them into the seam/docs): `newsletter_signup=<accepted|refused|capped|failed|rejected|unavailable>[ reason=<bad_type|too_large|bad_body|origin|consent|invalid|bot|window|global|quiet|store|config>][ smtp=<code>]`
  (reason `pending` is not distinguished: the operation answers one `capped`, logged `reason=global`),
  `newsletter_confirm=<ok|expired|unknown|full|failed|refused[ reason=<bad_type|too_large|config|origin|window>]>`,
  `newsletter_unsubscribe=<ok|expired|unknown|full|failed|refused…>` (the operation returns only ok|unknown|busy|failed), `newsletter_db=error | <Name CODE>`.
- Observed: Next canonicalises `POST /api/newsletter/subscribe/` with a `308` before the proxy; the E2E accepts `308|401`
  (never data). A non-closed ADAPT: the plan's journal reason `pending` is logged as `global`.
- Unverified: Caddy forwards `Origin` unchanged (row 6.12). A live `curl` against a standalone server was denied by the
  permission layer; the real-server behaviour is proven by the new E2E anon spec instead.
- Plan-review Known risks as in plan.md (cap starvation, `+tag` variants, write timing, large phase 5).

## 6. Autonomous decisions


1. **The skill's interview was decided in place** (no AskUserQuestion): complexity HIGH, zero substantive questions,
   because research and change.md settle every solution choice; product choices are `[human-review]` entries. Phase
   structure approved as research proposed (6 phases, docs merged into phase 5), with the two public pages moved into
   phase 2 so the door is a vertical slice before the landing form. Would change: plan-review finding a phase not
   independently green.
2. **Plan decisions 1, 3, 4, 5 are `[human-review]`** (raw unsubscribe token, caps, `/settings` view, backup enable
   file); each has a `[human]` Progress row (6.6, 6.5, 6.4, 5.10/5.11).
3. **Page states collapse** (`invalid` for expired+unknown, `done` for ok+unknown), the journal keeps the detail.
   Would change: the owner wanting distinct copy.
4. **Submit disabled until hydration with a `<noscript>` note** instead of a no-JS path. Would change: the owner wanting
   sign-up without JavaScript.
5. **`ssh ad-ops status` gains `backup_people=`** so the owner can verify the enable file without root. Would change:
   plan-review preferring the backup run line alone.
6. **`newsletter_signup=failed` and `newsletter_db=error` count as daily faults; refusals and caps do not.** Would
   change: evidence of abuse worth alarming on.
7. **The address normaliser is reused** (`src/core/guests/address.ts` `normaliseGuestAddress`), not moved. Would change:
   S-09 needing it too (then a neutral module).
8. **Plan review done inline, no sub-agent** (the skill's Step 3 sub-agent): the step prompt named the exact files and
   checks, so the risky claims were read directly in the code. Triage decided in place (no AskUserQuestion): F1–F5
   fixed in plan.md (one fix each, no real alternative), F6/F7 accepted into `## Known risks`. Would change: impl-review
   finding Chromium sends the real Origin on a no-referrer form POST (then the `null` acceptance is merely harmless).
9. **F4 adds the journal word `newsletter_signup=rejected`** (recipient refused by SMTP, not a fault) so a visitor cannot
   raise the `portal-errors` advisory. Would change: the owner wanting recipient refusals counted.

10. **Phase 1 decisions (in place, no AskUserQuestion).** Commit set = the planned files only; stop after the phase. ADAPT:
    plan says `withNewsletterRead` state `absent` → `none` (aligned with `guests.ts`, Known risks); `composeConfirmMail`
    takes `{confirmUrl, unsubscribeUrl}` only (the `to` is the sender's, so no CR/LF path through it); `signup` also
    answers `invalid` for an unusable address; `pruneNewsletter` on an absent store answers `absent` and creates nothing.
    `SIGNUP_LIMITS.perAddress24h` is used as a day multiplier of the per-address quiet window. Mixed-phase question did
    not arise (all testable). Would change: Phase 2 wanting the route to read `rejected` differently.
11. **Commit message typo.** `38dd17b`'s body says „newsledger” for „newsletter.db”; not amended (contract: no amend).

12. **Phase 2 decisions (in place, no AskUserQuestion).** Commit set = the planned files plus the E2E anon spec and
    `NewsletterDeps.onFault`; stop after the phase; the mixed-phase question did not arise (all testable; the pages are a
    pure frame tested with `renderToStaticMarkup`). ADAPT: the plan says route tests beside the routes → the rules live in
    `src/core/newsletter/door.ts` (`handleSubscribe`, `handleDoor`, injectable clock/transport/schedule) so they run in
    Vitest without Next's request scope; the route files stay shells with a small `routes.test.ts`. ADAPT: the plan's
    journal reason `pending` → the operation's single `capped` answer is logged `reason=global`. ADAPT: the E2E row says
    „baseline + 0”; one anon spec file (+4 cases, no writes) was added to prove the gate on a real server. Order of checks
    in `handleSubscribe`: type, size, JSON shape, configuration (503), Origin (403), honeypot (202), consent, address,
    process window (429), operation. Would change: plan-review wanting the window before the Origin check.
13. **Unsubscribe page `?state=full`** is the invalid text (a state word valid on the other page is not echoed). Would
    change: the owner wanting distinct states.
14. **A missing `PORTAL_PUBLIC_URL`/`AI_DIGEST_ROOT` on confirm/unsubscribe** answers `303 …?state=error` (a browser
    navigation) rather than `503`; on the sign-up it is `503`. Would change: a preference for one status.

15. **Phase 3 decisions (in place, no AskUserQuestion).** Commit set = the planned files; stop after the phase. The hydration
    flag is `useSyncExternalStore` (server false, client true), not an effect, to keep the lint rule quiet. Error/invalid/limit
    lines use the portal token `--destructive`, sent uses `--success` (no new token). The privacy sentence and the noscript
    note are `form-note` paragraphs; the status line is always rendered (`role="status"`, idle text = kit sentence). No client
    error reporting from the leaf (a failed post shows the kit error line). Honeypot is hidden by `left: -10000px`, not
    `display:none`. The E2E routes the API (`202`/`500`), so it writes nothing; the real route is covered by the p2 anon spec.
    Would change: the owner wanting the privacy sentence above the field, or a `kind=stream`-style error report.
