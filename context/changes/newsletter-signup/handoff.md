# Handoff — `newsletter-signup` (slice S-07)

Written by the `/10x-tdd newsletter-signup phase 1` step of run `2026-11-28-m3`: phase 1 (store, rules, operations, CLI) is
committed as `38dd17b`, rows 1.1–1.5 ticked, no route or UI exists yet. Do not get wrong: the reader state word is `none`
(like `guests.ts`) while the CLI prints `store=absent`; `confirmSubscription`/`unsubscribeSubscription`/`removeSubscriber`/
`pruneNewsletter` never create `newsletter.db`; the unsubscribe token is stored raw and the confirm token hashed.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-signup` |
| Commits | 4 planning commits + `38dd17b` `feat(newsletter-signup): sklep, reguły, operacje i CLI newslettera (p1)` + the progress/handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 40 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/newsletter-migrations/0001_subscribers.sql` | track: `subscribers`, `signup_mails` |
| `src/core/db/newsletter.ts` (+ `.test.ts`) | store: `openNewsletterWriter`, `withNewsletterRead`, `recordSignup`, `confirm`, `unsubscribe`, `removeByAddress`, `counts`, `prune`, constants |
| `src/core/newsletter/operations.ts` (+ test) | `signup`, `confirmSubscription`, `unsubscribeSubscription`, `removeSubscriber`, `subscriberCounts`, `pruneNewsletter` |
| `src/core/mail/newsletter-mail.ts` (+ test) | `composeConfirmMail` (DESIGN-GAP 5 copy) |
| `src/core/run-newsletter.ts` (+ test), `src/core/cli.ts`, `package.json` | `pnpm run newsletter counts|remove|prune` |
| `next.config.ts`, `scripts/image-smoke.sh` | track in the bundle; `PASS: newsletter track in the image` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-signup` (observed) |
| RED (stubs returned wrong values) | observed assertion failures, e.g. `AssertionError: expected { kind: 'quiet' } to deeply equal { kind: 'full_pending' }`, `expected 99 to be +0` (run-newsletter), `expected '' to be 'AI Digest — potwierdź zapis na digest'` (mail), `expected 'unavailable' to be 'accepted'` (operations); 26+17 failures before the implementation |
| GREEN | 51 new tests in 4 files, all pass first run after implementing |
| Deliberate breaks (then restored, 46 pass) | (1) drop `confirm_expires_at > ?` from the confirm UPDATE: red `newsletter.test.ts` "is expired once the seven days…" and `operations.test.ts` "confirm: expired after seven days…"; (2) global cap moved after the lookup: red "the global cap answers capped for everyone, a confirmed address included"; (3) `withNewsletterRead` opened through the writer: 5 red (absent reader creates nothing, `counts` absent in store/CLI/operations). Meta-check: 1 proves the clause itself (the `expired` word is only a fallback when the UPDATE changes 0 rows); 2 proves the order only through the confirmed-address-at-cap row, as the plan intends; 3 proves the existence guard, not a policy |
| `pnpm lint && pnpm format:check` | pass |
| `next typegen && tsc --noEmit` | pass (one TS narrowing fix: `SignupResult` split into three kinds) |
| `vitest run` (sandbox disabled), last run after the final edit | 236 files / 4472 tests passed; baseline 232/4421, delta +4 files / +51 tests |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | pass; port 3100 stopped |
| E2E | skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd newsletter-signup phase 2`

## 5. Open

- Phases: 1 store/rules/ops/CLI `tdd` (e2e no); 2 public door (gate, routes, two pages) `tdd` (e2e yes); 3 landing
  form `impl` (e2e yes); 4 `/settings` section 07 `impl` (e2e yes); 5 ops, backup opt-in, seam, docs + seam sweep
  `impl` (e2e no); 6 browser proof `e2e` (yes).
- `[human]` rows (checklist): 5.10 copy the Pi pull script (`scp deploy/home/ai-digest-pull.sh …`, `install -m 755`);
  5.11 create `/opt/ai-digest/backup-people` (`install -m 600 -o root -g root /dev/null …`) and verify
  `backup_people=enabled`; 6.4 owner view on `/settings`; 6.5 caps; 6.6 raw unsubscribe token; 6.7–6.11 DESIGN-GAP 1–5
  copy; 6.12 first real sign-up in production (blocks: S-08).
- `[visual]` rows 2.7 (confirm/unsubscribe pages), 3.4 (landing form states incl. no-JS), 4.5 (`/settings` section 07).
- `[reviewer]` rows 1.6, 5.8, 5.9 (seam sweep), 6.3.
- DESIGN-GAPs 1–5 (`src/lib/newsletter-signup.ts`, `src/app/newsletter/*/page.tsx`, `src/app/settings/subscribers-section.tsx`,
  `src/core/mail/newsletter-mail.ts`): copy ours, proposed in the plan.
- Follow-ups that fire (handled in the plan): filters-prompts-model #8 (phase 5 `too_new` skip), portal-error-alarms F7
  (phase 3 E2E case), signal-landing O2 (phase 3 `landing-css.test.ts` rows), guest-access #1 / row 7.7 (phase 5).
  New follow-up to write in phase 5: the four duplicated `readBoundedBody` copies.
- Unverified: Caddy forwards `Origin` unchanged (documentation default; row 6.12 proves it).
- Plan-review Known risks (plan.md `## Known risks`): cap starvation by a scripted client, `+tag` variants, write timing,
  large phases 2 and 5 (split at sub-headings with `NEEDS_CONTINUATION`), `withNewsletterRead` state word `absent` vs
  `withGuestsRead` `none` (align with `guests.ts` as an ADAPT).
- Phase 1 done. Row 1.6 `[reviewer]` (image line in the merge sha's CI log) is not mine.
- Phase 2 must call the operations as built: `signup(env,{address},deps)` answers `accepted|capped|unavailable|invalid`
  (`invalid` added to the plan's union; the route validates shape earlier but the operation is defensive) and returns
  `send()` → `{ok:true}|{ok:false,smtp?,rejected?}` (`rejected` = SMTP 550–554, for `newsletter_signup=rejected`);
  `confirmSubscription`/`unsubscribeSubscription` return `ok|expired|unknown|full|busy|failed` (absent store: `unknown`).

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
