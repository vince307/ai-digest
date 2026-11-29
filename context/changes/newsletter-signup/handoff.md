# Handoff — `newsletter-signup` (slice S-07)

Written by the `/10x-implement newsletter-signup phase 5` step of run `2026-11-28-m3`: phase 5 (ops, backup opt-in, journal seam, docs, seam sweep) is committed as `8a3eca9`, rows 5.1–5.7 ticked. Do not get wrong: tonight's backup and the home pull are unchanged until the owner copies the pull script and creates `/opt/ai-digest/backup-people` (rows 5.10, 5.11); never ssh or copy to the Pi from a run.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-signup` |
| Commits | 4 planning commits + p1 `38dd17b`, p2 `dd57dea`, p3 `5377cf4`, p4 `a2b6859`, p5 `8a3eca9` `feat(newsletter-signup): ops — czyszczenie zapisów, kopia ludzi opt-in, szew dziennika, dokumentacja (p5)` + the progress/handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 20 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-backup.ts`, `src/core/db/backup.ts` (`sourceUserVersion`), `src/core/run-backup.test.ts` | table-driven optional stores (chat, share, settings, usage, guests, newsletter); `guests`/`newsletter` only with `AI_DIGEST_BACKUP_PEOPLE=1`; a store above its track is skipped with `<name>_db=too_new` (the old „exit 1” rows for chat/share/settings/usage became the skip rows: the plan names the word); frozen `USAGE_*` regexes prove an un-flagged snapshot passes the old scripts |
| `deploy/systemd/ai-digest-run.sh` (+ test) | daily `step newsletter-prune no no 120 newsletter prune` after `summarise` (any rc ≠ 0 = advisory `newsletter-prune`, never `-exit<rc>`); `people_word`, `run: mode=backup people=<w>`, flag only for `enabled`; `SNAP_FILE_RE`/`SUMS_LINE_RE` and the fault ERE copy extended |
| `src/core/run-notify-failure.ts` | `ADVISORY_REASONS` + `ADVISORY_SENTENCE` gain `newsletter-prune` (DESIGN-GAP sentence) |
| `deploy/home/ai-digest-pull.sh` (+ test) | `SUMS_LINE_RE` accepts `guests|newsletter` (copying it is the owner's step) |
| `deploy/ops/ad-ops-root` (+ `ad-ops.test.ts`, `install-ops.test.sh`) | `people_word` (byte-identical copy, tested), `backup_people=` after `backup_timer=`, the five `newsletter_*` words in `cmd_runs`, help text |
| `deploy/engine-line-fixtures.ts`, `src/core/portal/journal-seam.test.ts` | `PORTAL_ERROR_EREs.fault` gains `newsletter_db=error` and `newsletter_signup=failed`; rows incl. real `handleSubscribe` lines (`rejected` not counted, `failed` counted) |
| `AGENTS.md`, `deploy/README.md` (§ 15 step, § 16 „Zapis na newsletter”, § 17 backup + owner steps) | docs for the routes, the command, tokens, flag, enable file |
| `context/changes/newsletter-signup/follow-ups/review-fixes.md` | four `readBoundedBody` copies, fault-ERE gap note |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-signup` (observed) |
| Phase 5 unit | run-backup 29 (flag + files; no flag vs frozen regexes; absent; too_new per file incl. guests/newsletter), ai-digest-run 493 (steps, advisory + stamp, people enabled/disabled/invalid, regexes, `people_word` copy equal), pull 22, ad-ops, journal-seam 15: green |
| `docker run … ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | `ALL PASSED` (observed, sandbox disabled) |
| shellcheck (AGENTS.md command, v0.11.0) | clean, rc 0 |
| Deliberate breaks (restored, rerun green) | (1) wrapper sets the flag without `people_word`: 5 people rows red (disabled, group bit, other bit, symlink, directory); (2) `newsletter` dropped from the pull regex: the `newsletter.db` pull row red, `guests.db` row stays green (rows are per name); (3) `newsletter-prune` dropped from `ADVISORY_REASONS`: 3 wrapper equality rows plus the `run-notify-failure` bash-set row red. Meta-check: 1 proves the gate, not that the enable file's owner is root (that is the `find -user` text, asserted by a source row only; the real root check cannot run in a test); 2 proves the regex, the real script's other behaviour is unchanged; 3 proves list equality, not the stamp (the stamp is a separate row) |
| Seam sweep greps (5.5) | one normaliser (`normaliseGuestAddress` only); one `newsletterDbPath` (`src/core/db/newsletter.ts`; `run-backup.ts` names the file as a store entry, not a path builder); `newsletter counts\|remove\|prune` in `cli.ts` usage = AGENTS.md; every `newsletter_*` word found in code is in AGENTS.md and in `cmd_runs`; `AI_DIGEST_BACKUP_PEOPLE` only in the wrapper, `run-backup.ts`, runbook, AGENTS.md and tests; stale copy fixed (landing „wkrótce”, 6-entry index, „not backed up until S-07”); 4 duplicated `readBoundedBody` routes recorded in follow-ups |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | pass |
| `vitest run` (sandbox disabled), last run after the final edit | 242 files / 4666 tests passed; baseline 242/4644, delta +0 files / +22 tests |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | pass; port 3100 empty |
| Full E2E | skipped (`Full e2e in phase gate: no`; phase 6 and CI run it) |
| Backup output with / without the flag | not run live (the permission layer denied a throwaway tsx script); proven by `run-backup.test.ts`: without the flag `meta` has `guests_db=not_requested` and `newsletter_db=not_requested`, `files=` and `SHA256SUMS` unchanged; with it `guests_user_version=1 guests_guests=1 newsletter_user_version=1 newsletter_subscribers=1` and two more sums lines |

## 4. Next command

`/10x-e2e newsletter-signup phase 6`

## 5. Open

- Phases: 6 browser proof `e2e` (yes) is the last impl phase.
- `[human]` rows (checklist): 5.10 copy the Pi pull script (runbook § 17 „Kopia ludzi”, step 2); 5.11 create `/opt/ai-digest/backup-people` after it; 6.4 owner view on `/settings`; 6.5 caps; 6.6 raw unsubscribe token; 6.7–6.11 DESIGN-GAP 1–5 copy; 6.12 first real sign-up in production (blocks: S-08). Ship reinstall of `deploy/` (`scripts/prod-reinstall-local.sh <sha>`) is needed for the wrapper step, `ad-ops-root` words and `backup_people=`.
- `[visual]` rows 2.7, 3.4, 4.5 (not captured). `[reviewer]` rows 1.6, 5.8, 5.9, 6.3.
- DESIGN-GAP added in phase 5: the `newsletter-prune` advisory sentence in `ADVISORY_SENTENCE` (owner accepts with the 6.x copy rows).
- Follow-ups: `follow-ups/review-fixes.md` (four `readBoundedBody` route copies; `newsletter_confirm=failed`/`newsletter_admin result=failed` not in the fault ERE).
- Ordering risk (documented, owner): an image deployed before the reinstall is harmless (no flag); the enable file before the Pi copy would make the 04:15 pull reject the snapshot (backup alarm, no data loss).
- Unverified: Caddy forwards `Origin` unchanged (row 6.12). Real-root ownership check of `backup-people` is only covered by the installer/`find -user` text, not a test as root.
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
