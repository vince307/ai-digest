# Handoff — `newsletter-signup` (slice S-07)

Written by the `/10x-e2e newsletter-signup phase 6` step of run `2026-11-28-m3`: the last impl phase (browser proof) is committed as `7819c9e`, rows 6.1 and 6.2 ticked. Do not get wrong: no test-plan risk id exists for this slice, so the specs use `NS-E1…NS-E4` (like `GA-E*`); rows 6.3–6.12 are not this step's.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-signup` |
| Commits | 4 planning commits + p1 `38dd17b`, p2 `dd57dea`, p3 `5377cf4`, p4 `a2b6859`, p5 `8a3eca9`, p6 `7819c9e` `test(newsletter-signup): dowód w przeglądarce … (p6)` + the progress/handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 18 (`grep -c '^- \[ \]' plan.md`): all `[reviewer]`/`[visual]`/`[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/newsletter.anon.spec.ts` | project `anon`, serial: NS-E1 landing sign-up, sent line, mail with confirm and unsubscribe links, repeat sign-up sends no second mail (a marker sign-up of another address proves the mail would have arrived); NS-E2 GET of the confirm link (and a reload) changes nothing, the button confirms, headers `private, no-store` + `no-referrer`, unknown token is invalid; NS-E3 unsubscribe link needs its button, the used link ends on the same done page |
| `tests/e2e/subscribers.spec.ts` | new project `subscribers` (after `feedback` and `anon`, in `chromium`'s `testIgnore`): NS-E4 sign-up by `page.request.post` with `Origin`, confirm by mail link, `/settings` „Potwierdzeni” +1, removal by typed address through the dialog, counts back, second removal shows the inline `role=alert` „Nie ma takiego subskrybenta.” |
| `playwright.config.ts` | project `subscribers`; `chromium` ignores the spec (webServer untouched) |
| `tests/e2e/support/mailbox.ts` | `waitForLinkTo(address, count, timeout, path = "/login/verify")`: existing callers unchanged |
| `tests/e2e/support/engine-seed.ts`, `seed-constants.ts` | seed deletes `newsletter.db*`; `SUBSCRIBER_FLOW_ADDRESS`, `SUBSCRIBER_OWNER_ADDRESS`, `SUBSCRIBER_SENTINEL_ADDRESS` (`example.org`) |
| `context/changes/newsletter-signup/plan.md` | rows 6.1, 6.2 ticked |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-signup` (observed) |
| Full E2E (`playwright test --reporter=list`, sandbox disabled, ports free first) | 137 passed (2.2m), no flaky; baseline 133, +4 (3 anon, 1 subscribers). Any single-spec run also runs the dependencies, so it equals the suite |
| Deliberate breaks (each restored by `git checkout src/core`, final run green) | (1) `src/core/db/newsletter.ts` `signup`: the per-address quiet-window condition removed: NS-E1 red on `expect(mailsTo(…)).toHaveLength(1)` (received 2). First version of the assertion was `expect.poll(...).toBe(1)` and STAYED GREEN under this break (reads before the mail leaves after the answer): rewritten with the marker sign-up. (2) `src/core/newsletter/door.ts` `STATE.confirm.unknown` `invalid`→`ok`: NS-E2 red (unknown token page does not say „wygasł albo jest nieznany”; the phase-2 door spec red too). (3) `STATE.unsubscribe.unknown` `done`→`invalid`: NS-E3 red on the used link („Adres usunięty” expected). (4) `removeByAddress` always `ok`: NS-E4 red on the inline refusal. Meta-check: the breaks are rules (quiet window, token result mapping, not-found), not copy; „GET changes nothing” is guarded by the page being a pure frame (no `src/core` import, `newsletter-imports.test.ts`), not by a break here: the spec shows the button after a GET and a reload, and a confirm on GET would need a different route |
| `pnpm lint`, `pnpm format:check`, `tsc --noEmit` | pass |
| `vitest run` | 242 files / 4666 tests passed; baseline 242/4666, delta 0 (test-only phase) |
| `pnpm build` (by the E2E webServer), `scripts/portal-local.sh smoke 3100` | pass; ports 3100–3103 empty |
| Cleanup | the sink root is a per-run temp dir reseeded by `engine-seed` (`newsletter.db*` deleted), the flow subscriber is removed by its own unsubscribe, the owner one by NS-E4; the marker address stays pending in that disposable store (a sign-up cannot be undone without its mail link) |

## 4. Next command

`/10x-impl-review newsletter-signup`

## 5. Open

- `[human]` rows (checklist): 5.10 copy the Pi pull script (runbook § 17 „Kopia ludzi”, step 2); 5.11 create `/opt/ai-digest/backup-people` after it; 6.4 owner view on `/settings`; 6.5 caps; 6.6 raw unsubscribe token; 6.7–6.11 DESIGN-GAP 1–5 copy; 6.12 first real sign-up in production (blocks: S-08). Ship reinstall of `deploy/` (`scripts/prod-reinstall-local.sh <sha>`) is needed for the wrapper step, `ad-ops-root` words and `backup_people=`.
- `[visual]` rows 2.7, 3.4, 4.5 (not captured). `[reviewer]` rows 1.6, 5.8, 5.9, 6.3 (6.3 expects baseline + the new cases of phases 3 and 6; the full suite is now 137 locally).
- DESIGN-GAP of phase 5: the `newsletter-prune` advisory sentence in `ADVISORY_SENTENCE`.
- Plan vs code (phase 4 decision 16): the plan said the removal shows a toast; the dialog closes without one, so NS-E4 asserts the dialog closing and the counts (plan-wording drift for impl-review).
- Follow-ups: `follow-ups/review-fixes.md` (four `readBoundedBody` route copies; `newsletter_confirm=failed` / `newsletter_admin result=failed` not in the fault ERE).
- Unverified: Caddy forwards `Origin` unchanged (row 6.12); the real-root ownership check of `backup-people`.
- Plan-review Known risks as in plan.md (cap starvation, `+tag` variants, write timing).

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

16. **Phase 4 decisions (in place, no AskUserQuestion).** Commit set = the section files only; stop after the phase. The removal
    uses `ConfirmDelete` directly (the `RemoveSource` pattern) instead of a `useActionState` form, so there is no
    `guardAction(` literal in the leaf: `ConfirmDelete` classifies throws and starts the message rule itself. A success
    therefore has no toast sentence (the plan said toast; `ConfirmDelete` settles `null`): the dialog closes, the counts
    revalidate and the focus goes to the section heading (`Card focusableHeading`). Refusals (`not_found`, `invalid`,
    `busy`, `failed`) show inside the open dialog. A busy or faulty read is „niedostępne” with one `newsletter_db=<word>`
    line (no fault name: the reader gives none). Would change: the owner wanting a toast „Usunięto” (then a
    `useActionState` form with the dialog as confirmation).


17. **Phase 5 decisions (in place, no AskUserQuestion).** Commit set = ops, backup, seam, docs and the follow-ups file; stop after the phase. The too_new skip covers every optional store (chat, share, settings, usage, guests, newsletter), as the plan's „one row per optional file” says, so the earlier „newer than the code: exit 1” rows for chat/share/settings/usage became skip rows (the new word is the plan's). The stub of the wrapper test names a step by the engine command, so the daily step list reads `newsletter` while the wrapper step and container are `newsletter-prune`. `people_word` is a byte-identical copy in `ad-ops-root` (test), like `read_proxy_file`. No live backup demo (permission denied); the unit rows are the evidence. `newsletter_confirm=failed` and `newsletter_admin result=failed` stay out of the fault ERE (plan names two words; follow-up 2). Would change: the owner wanting the people flag controlled by something other than an enable file, or failures of confirm/removal counted on their own.

18. **Phase 6 decisions (in place, no AskUserQuestion).** No test-plan risk id: titles use `NS-E1…NS-E4`. Commit set = both specs, config project, support changes. ADAPT: the plan says removal shows a toast → `ConfirmDelete` settles no sentence (decision 16), so the spec asserts the closed dialog and the counts; the second removal asserts the dialog's `role=alert`. A third address `SUBSCRIBER_SENTINEL_ADDRESS` (not in the plan) is the marker that makes the „no second mail” check deterministic. The `subscribers` project depends on `feedback` and `anon`. The public sign-ups of the suite are 4 of the 10 per 10 minutes. Would change: the owner wanting a removal toast (then the spec asserts it).
