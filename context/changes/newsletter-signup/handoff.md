# Handoff — `newsletter-signup` (slice S-07)

Written by the `/10x-impl-review newsletter-signup` step of run `2026-11-28-m3`: full-plan review done, two HIGH findings fixed in code (`9074221` door window, `5e15e66` backup skip alarm), report `reviews/impl-review.md` ends `MERGE: CLEAR`, `change.md` is `impl_reviewed`. Do not get wrong: `5e15e66` changes `deploy/systemd/ai-digest-run.sh`, so the ship needs the reinstall of `deploy/` in the same sitting as the deploy (follow-up 5).

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-signup`, cut from `main` at `77c14f9` |
| Commits | planning + p1 `38dd17b` … p6 `7819c9e`, progress/handoff commits, impl-review fixes `9074221`, `5e15e66`, then the `docs(newsletter-signup): impl review` commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 19 (`grep -c '^- \[ \]' plan.md`): `[reviewer]` 1.6, 5.8, 6.3 (CI at ship); `[visual]` 2.7, 3.4, 4.5; `[human]` 5.10, 5.11, 6.4–6.14 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-signup/reviews/impl-review.md` | the review: checks (a)–(h), F1–F8, suites, `MERGE: CLEAR` |
| `src/core/newsletter/door.ts`, `door.test.ts` | F1: `handleDoor` counts only `unknown`/`expired` tokens in the door window, after the store answered; new row „a junk-token flood never blocks a valid link” |
| `src/core/run-backup.ts`, `run-backup.test.ts` | F2: `backup: skipped=<names> reason=too_new` line; rows for chat, guests, newsletter and the clean one-line case |
| `deploy/systemd/ai-digest-run.sh`, `ai-digest-run.test.ts` | F2: `BACKUP_SKIPPED` read in `step` for `MODE=backup`; `mode_backup` publishes, stamps, then `run: mode=backup skipped=<names> reason=too_new alert=yes`, `RUN_REASONS=backup-too-new`, exit 2; two wrapper rows |
| `AGENTS.md`, `deploy/README.md` (§ 16 newsletter, § 17) | PRD refs (US-03, FR-025, FR-028), door window wording, meta wording, backup skip line |
| `context/changes/newsletter-signup/plan.md` | 5.9 ticked; `[human]` rows 6.13 (prune sentence), 6.14 (no removal toast) added |
| `context/changes/newsletter-signup/follow-ups/review-fixes.md` | §§ 4 (quiet window re-armed by „usuń”, Trigger: S-08), 5 (reinstall with the ship) |
| `context/changes/newsletter-signup/change.md` | `status: impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-signup` |
| Vitest full (sandbox disabled) | before fixes 242 files / 4666 tests (= previous handoff); after 242 / 4670 passed (+4 rows) |
| `pnpm lint`, `pnpm format:check`, typegen + `tsc --noEmit` | pass |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | pass, `portal-local: ok` |
| `pnpm exec playwright test --reporter=list` (ports 3102/3103 free first) | 137 passed (2.2m), no flaky (baseline 128 on main, +9 of this slice; previous handoff 137) |
| shellcheck (CI job command), `docker run … ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | clean; `ALL PASSED` |
| Scratch run: standalone on 3100, temporary `AI_DIGEST_ROOT`, SMTP on a closed port | gate: 5 pairs open, every other method/case/encoding/neighbour 401 or `/login`, trailing slash = Next 308 to canonical; page headers `private, no-store` + `no-referrer` on GET and HEAD; sign-up Origin missing/`null`/foreign/slash 403, 415, 413, honeypot 202, consent 400, same `202 {}` for new/repeat/case variant, 11th counted sign-up 429; door foreign Origin 403, `null` accepted, 303 relative; journal grep for the probe addresses: 0 lines |
| Deliberate break F1 (window counts every result) | door row red, restored (`git diff` empty after restore); meta-check: the break keeps the window but restores the denial, so the row proves the counting rule, not the window's existence |
| Deliberate break F2 (alarm branch disabled) | wrapper row red, restored; meta-check: the engine row proves the line, the wrapper row proves the alarm from it |
| Cleanup | servers stopped; ports 3100–3103 empty; scratch root under the session scratchpad only; `data/` untouched |

## 4. Next command

`visual gate newsletter-signup` (the [visual] rows 2.7, 3.4, 4.5)

## 5. Open

- `[visual]` rows 2.7 (confirm/unsubscribe pages), 3.4 (landing form states), 4.5 (`/settings` section 07): not captured.
- `[reviewer]` rows 1.6, 5.8, 6.3: CI at ship (6.3 expects 137 locally).
- `[human]` checklist: 5.10 copy the Pi pull script (runbook § 17 „Kopia ludzi”); 5.11 create `/opt/ai-digest/backup-people` after it; 6.4 owner view on `/settings`; 6.5 caps (door window now counts only unknown/expired tokens); 6.6 raw unsubscribe token (a snapshot or Pi copy reader could unsubscribe anyone); 6.7–6.11 DESIGN-GAP 1–5 copy; 6.12 first real sign-up in production (blocks: S-08); 6.13 `newsletter-prune` advisory sentence in `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE`; 6.14 removal without a success toast (`src/app/settings/remove-subscriber.tsx` `RemoveSubscriber`).
- Ship: reinstall of `deploy/` (`scripts/prod-reinstall-local.sh <sha>`) for the wrapper step `newsletter-prune`, the backup skip alarm, `ad-ops-root` words and `backup_people=` (follow-up 5).
- Follow-ups `follow-ups/review-fixes.md`: 1 four `readBoundedBody` copies; 2 `newsletter_confirm=failed`/`newsletter_admin result=failed` not in the fault ERE; 3 plan wording `pending`; 4 quiet window re-armed by „usuń” (Trigger: S-08); 5 reinstall with the ship.
- Unverified: Caddy forwards `Origin` unchanged (row 6.12); the real-root ownership check of `backup-people`.
- Plan-review Known risks unchanged (cap starvation, `+tag` variants, write timing).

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

19. **Impl-review done inline, no sub-agents** (the skill's Step 2 drift and safety agents): the step prompt fixed the checks (a)–(h) and asked for scratch runs, so the code was read and probed directly; triage decided in place (no AskUserQuestion). Would change: a review scope too large for one context.
20. **F1 fix: the door window counts only `unknown`/`expired` results, after the store answered** (`src/core/newsletter/door.ts` `handleDoor`). Rejected: a larger cap (still a denial), dropping the window (no throttle on junk at all). Why: PRD v4 „wypis zawsze działa”; 256-bit tokens make the window useless against guessing, so its only effect was blocking real links. Cost: a junk POST now costs one indexed lookup in an immediate transaction. Would change: load from junk POSTs measurable on the server.
21. **F2 fix: a `too_new` skip publishes and stamps, then alarms with exit 2** (record reason `backup-too-new`). Rejected: failing the whole snapshot again (loses the rest, the reason for filters-prompts-model #8), a check reason (only after 7–30 days of rotation). Would change: the owner preferring a daily advisory word instead of the backup unit's own alert mail.
22. **F3: no removal toast kept** `[human-review]` (`[human]` row 6.14): `ConfirmDelete` settles `null` by design and `RemoveSource` does the same; the action-message rule is satisfied. Would change: the owner wanting „Usunięto” (then an optional success sentence on `ConfirmDelete` for both removals).
23. **Severity mapping**: F1 and F2 are the run's HIGH class (guardrail break, silent backup loss) and were fixed in code; F5 is MEDIUM but not small (needs a migration) → follow-up with `Trigger: S-08`; F4, F6–F8 LOW, recorded or fixed in docs/rows.
