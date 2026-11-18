<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: digest-recipients-test-mail Implementation Plan

- **Plan**: context/changes/digest-recipients-test-mail/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-18
- **Verdict**: APPROVED (after triage: both warnings fixed in e4b885b)
- **Findings**: 0 critical, 2 warnings, 4 observations

Reviewed by one autonomous step of run `2026-11-18-silent-fallbacks-s09` (no human in the loop; triage taken in place,
contract rule 1). Base `main` at `ff14951`; diff `git diff ff14951...HEAD` (the first commit `eb72da0` only ticks rows of
the archived silent-fallback-alarms plan). No `context/foundation/lessons.md` exists, so no lesson applied.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | WARNING (F1, fixed) |
| Success Criteria | PASS (F2 fixed the seam-sweep row 4.7) |

## Evidence (observed in this step)

| Check | Result |
|---|---|
| `pnpm lint && pnpm format:check` | green (before and after the fixes) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | green (before and after) |
| Vitest full (sandbox disabled) | 164 files / 3168 tests passed = baseline 158 / 3084 at `ff14951` + 6 files / +84 tests; re-run after the fixes: see handoff § 3 |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | green; port 3100 free after |
| `pnpm exec playwright test` (full) | 80 passed = baseline 75 + 5 (4 `digest-recipients (risk #1)` + 1 `settings-gate`); ports 3102/3103 free after; re-run after the fixes: see handoff § 3 |
| shellcheck v0.11.0 over the tracked shell files | clean (exit 0, no output) |
| `install-ops.test.sh` in `ubuntu:24.04` | `ALL PASSED` (the first attempt failed in `apt` with „repository is not signed” at 10 GiB free Docker space; `scripts/docker-space.sh` pruned build cache, rerun green — environment, not the slice) |
| Deliberate break, tdd Phase 1 (a): `runSend` `sendOneWeek` `to: config.to` | 3 rows red in `run-send.test.ts` (`two stored addresses get one message with both in the envelope and To…`: `expected [ 'zzto-8842@reader.invalid' ] to deeply equal [ 'zza-1111@list.invalid', …(1) ]`; the partial and F3 rows too); restored (`git checkout`) |
| Deliberate break, e2e Phase 5 (a): `sendTestMail` `to: list[0]` | `settings.spec.ts` „the test mail reaches every saved address…” red (`Expected substring: "e2e-owner-b@e2e.invalid"`), the dependent restore test did not run; restored |
| Hook bypass | none: `.claude/settings.json` mtime 2026-10-10, the three hooks present and unchanged (2026-11-06/07); no `--no-verify` trace |
| Rollback (no migration) | the previous image's `src/core/db/settings.ts` at `ff14951`: `readSettingsState` reads `SELECT key, value FROM settings` into a map and uses only `model`, `active_summarise`, `active_summarise_post`; `readPoolRows` reads `WHERE key IN ('pool_thread', 'pool_day')`; nothing enumerates keys, so `digest_recipients` and `test_mail_day` are invisible to it; its `run-send.ts` mails `config.to` (`MAIL_TO`), still required by `readMailConfig` (unchanged). Pinned by the Phase 1 rollback-proof row in `src/core/db/settings.test.ts` |
| Server formats (read-only `ssh ad-ops runs`) | real Friday lines are `run: mode=friday step=send exit=0 seconds=1` and `run: mode=friday exit=0`; the slice changes neither (`friday_alerts` only adds to `RUN_REASONS`, which reaches the runs.db record through `--reasons`, not a journal line) — matches the stubs of `ai-digest-run.test.ts` „friday: recipients reasons” and the `[human]` row 4.10 wording. `portal:` lines on the server match the filter's shape (`portal: start …`, `portal: login_link result=sent`) |

Mail safety (the core risk), read in code: `runSend` prints `send: recipients=<data|env> count=<n>[ store=…]` once
after the config check; the list falls back to `[config.to]` only when empty; `redactor` gets `MAIL_TO` plus every stored
address; a store fault never stops a send and floors the exit at 1 (also on the older-week stop path); a partial RCPT
rejection is marked sent (never resent) with ` rejected=<n>` last on the line and `{ code: 1, stop: false }`; all refused →
`EENVELOPE` → certain → marker cleared (retry is safe: nobody got it); `send_started_at`/`uncertain` logic untouched.
`notify-failure` and `check-mail` sources are unchanged in the diff (only tests added). Test mail: refusals decided before
the in-flight guard and the cap; portal passes `fallback: "none"`; rejected addresses go only to the owner's screen; the
action journals counts and fixed words. Server Actions: `requireSession` first in all three, input parsed by the core
operation, no redirect, same Next.js Server Action origin posture as the other settings actions; the anon spec proves the
proxy answers a 3xx to `/login?next=` and the sink stays empty. No address, host name or IP in the diff outside
`.invalid`/`example.org` placeholders and loopback in in-process SMTP tests.

## Findings

### F1 — Recipients card re-implemented the settings status line instead of reusing `FormMessage`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/settings/recipients-form.tsx `RecipientsForm`; src/app/settings/form-message.tsx `FormMessage`
- **Detail**: Plan Phase 3 § 3 says „Reuse `Card`, `Input`, `Button`, `FormMessage`”, and `[reviewer]` row 3.8 checks it. The leaf copied `FormMessage`'s `TONE` map and live region twice (save and test status) because `FormMessage` could only render `formText(code)`.
- **Fix**: `FormMessage` takes an optional `text` (overrides the code's sentence) and passes other props to the live region; `RecipientsForm` uses it for both status lines (`data-test-mail-status` kept, so the E2E locators are unchanged).
- **Decision**: FIXED — e4b885b

### F2 — Stale journal words in AGENTS.md and the runbook after follow-up 13

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria (row 4.7 seam sweep)
- **Location**: AGENTS.md Settings bullet (props sentence and „Journal words”); deploy/README.md § 15 S-07 paragraph
- **Detail**: Phase 3 renamed `settings_db=sources|default_prompt` to `sources=<word>` and `prompt_image=missing` (`settings-props.ts` `filtersView`, `promptView`), but AGENTS.md still listed `settings_db=<too_new|unreadable|sources|default_prompt>` and `…|sources|default_prompt|recipients|error>`, and the runbook's S-07 paragraph still listed them as `settings_db=` values.
- **Fix**: AGENTS.md now names `settings_db=<too_new|unreadable|recipients>`, `sources=<word>`, `prompt_image=missing`; the runbook paragraph points to the new words.
- **Decision**: FIXED — e4b885b

### F3 — Client-side `normalise` duplicates the parser's split/lower-case/dedupe

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/settings/recipients-form.tsx `normalise` vs src/core/mail/recipients.ts `parseRecipients`
- **Detail**: The client leaf cannot import `src/core/mail/recipients.ts` (it imports `smtp.ts` → nodemailer). The copy only decides whether the test button is enabled; a drift would at worst disable the button until a save. `BUSY_RETRIES = 2` is likewise duplicated in `settings/effective.ts` and `settings/recipients.ts`.
- **Fix**: none now; if the parser's split rule changes, move the pure split into `src/lib/` and use it in both.
- **Decision**: ACCEPTED (recorded)

### F4 — CLI `test-mail` on the `MAIL_TO` fallback creates `settings.db`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/settings/test-mail.ts `sendTestMail` → src/core/db/settings.ts `claimTestMailSlot` (`writeHandle`)
- **Detail**: With no stored list and no `settings.db`, the CLI path (fallback `env`) claims the cap through the normal writer and creates the file (track `0001`, same as any first settings write). Plan Phase 2 § 3 accepted this; the previous image reads the file fine and the backup includes it since S-07.
- **Fix**: none.
- **Decision**: ACCEPTED (recorded)

### F5 — Friday reasons reach the run record, not the journal

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: deploy/systemd/ai-digest-run.sh `friday_alerts`, `mode_friday`
- **Detail**: Unlike `daily_alerts` (journal line `run: mode=daily alert=… reasons=…`), the Friday mode prints no reasons line; `recipients-store`/`recipients-rejected` live only in `runs.db` (dashboard „Przebiegi”). `ssh ad-ops runs` therefore cannot show them; the alert mail (non-zero exit) still fires. Matches the plan (§ Phase 4 § 1, row 4.10).
- **Fix**: none in this slice; a `run: mode=friday reasons=` line would be a wrapper grammar change for a later ops slice.
- **Decision**: ACCEPTED (recorded)

### F6 — Serial E2E group leaves a stored list behind when test 3 fails mid-way

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: tests/e2e/settings.spec.ts `digest-recipients (risk #1)` group
- **Detail**: Seen in this step's break run: when „the test mail reaches every saved address…” fails, the restore test does not run, so later specs of the same run see a stored list. `engine-seed` wipes the root per run, so nothing crosses runs; no other spec reads the recipients card. Together with the known CI-retry-vs-cap-5 risk (plan „Known risks”) this matters only once E2E becomes a `ci-local` job.
- **Fix**: none now.
- **Decision**: ACCEPTED (recorded)

## Reviewer rows

- 1.5, 2.5, 3.8 (after F1), 4.7 (after F2), 5.5: performed, pass, ticked in `plan.md` Progress.
- 4.8 `[reviewer] (CI at ship)`: left open. It names the `ci-local` job `ops-check` and the log lines `::: shellcheck (<n> files)` and `ALL PASSED`; both are present in the earlier log `.ci-local/9a9db14cc8321d4fefb1330972a8c84357088cb8/ops-check.log` (`::: shellcheck (21 files)`, `ALL PASSED`).

MERGE: CLEAR — no open CRITICAL, both warnings fixed, every automated criterion re-run green; open rows are `[human]`, `[visual]` and the ship-time CI row.
