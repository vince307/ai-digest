# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the `/10x-tdd` Phase 1 step of run `2026-11-18-silent-fallbacks-s09`. Phase 1 is committed (`a59a22f`) and green;
rows 1.1–1.4 ticked, 1.5 is `[reviewer]`. The next agent must not get wrong: `send` and the CLI read the list with
`{ AI_DIGEST_ROOT: root, MAIL_TO }`, never the raw process env; the portal test mail (Phase 2) never falls back to `MAIL_TO`.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail` |
| Commits | 4 docs commits + `a59a22f` (Phase 1) + this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 30 (Phase 1: only 1.5 `[reviewer]`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/mail/recipients.ts` | `parseRecipients`, `RECIPIENTS_MAX`, `formatRecipients` (moved; `share/rules.ts` re-exports) |
| `src/core/db/settings.ts` | `readRecipientsRow`, `setRecipientsRow`, `deleteRecipientsRow`, `isBusyFault`, `commitPromptVersion` |
| `src/core/settings/recipients.ts` | `effectiveRecipients` (never throws; data/env/none + store word) |
| `src/core/settings/operations.ts` | `setRecipients` (refused result carries `invalid?`), `resetRecipients`; prompt save/restore through one transaction |
| `src/core/run-send.ts`, `src/core/mail/smtp.ts` | list send, `send: recipients=<data\|env> count=<n>[ store=<w>]`, ` rejected=<n>`, store-fallback exit floor 1; `redactor` takes a list |
| `src/core/run-settings.ts` | `set-recipients`, `default-recipients`, `show` line `recipients=<src> count=<n>`; deps gain `mailTo?` |
| tests | `mail/recipients.test.ts`, `settings/recipients.test.ts`, rows in `db/settings`, `settings/operations`, `run-send`, `run-settings`, `mail/smtp`, `portal/login`, `run-notify-failure` tests |
| `context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md` | item 11 `Closed by …` line |

## 3. Verification

| Command | Result |
|---|---|
| first RED (store) | `AssertionError: expected undefined to be 'a@x.invalid'` (stub accessors); run-send: `expected [ 'zzto-8842@reader.invalid' ] to deeply equal [ 'zza-1111@list.invalid', … ]`; CLI: `expected 2 to be +0` (six rows red); follow-up 11: `expected [ … ] to have a length of 20 but got 21` |
| lint + format | green (0 warnings) |
| typecheck | `next typegen` + `tsc --noEmit` clean |
| unit (sandbox disabled) | 160 files / 3119 tests green = baseline 158 files / 3084 tests + 2 files / 35 tests |
| build, smoke 3100 | green; port 3100 free after |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Deliberate breaks | (a) `to: config.to` red (3 send rows); (b) no `store=` exit floor red (1 row); (c) redactor masks first address only red in `smtp.test.ts` only; (d) three-transaction save red (follow-up 11 row); all restored |
| Meta-check | (a)(b) go through a real in-process `smtp-server`. (c): the `run-send` „no address in any line” rows stayed green under the break, because no line echoes an address; the proof is the `redactor` unit row, not the send row |

## 4. Next command

`/10x-tdd digest-recipients-test-mail phase 2`

## 5. Open

- 1.5 `[reviewer]` pending (no address in output/snapshots; `MAIL_TO` still required; `notify-failure`/`check-mail` unchanged — diff shows them untouched).
- The existing `settings show` row in `run-settings.test.ts` gained the line `recipients=none count=0` (deliberate extension).
- Remaining human rows and DESIGN-GAPs G1–G3 as in the plan-review handoff (3.5, 3.6, 3.7, 4.8–4.11).
- Known risks unchanged (`plan.md` `## Known risks`); Phase 1 fit in one session, CLI included.

## 6. Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill's manual gate, next-phase, commit-message and dirty-path prompts | committed the planned set only, proposed message, stopped after Phase 1 | AskUserQuestion | contract rule 1; step prompt | none |
| 2 | RED with a missing module | inert stubs first (accessors, operations, `effectiveRecipients`, `formatRecipients`) so reds are assertion failures | missing-import reds | step prompt | none |
| 3 | CLI/redactor reds | observed for the CLI by restoring the original `run-settings.ts`; the redactor row via break (c) | reordering tests-before-code retroactively | tests were written before the impl but run only after | none |
| 4 | `show` MAIL_TO fallback | optional `deps.mailTo` (default `process.env.MAIL_TO`), root still never from env | reading `process.env` in the command body | testable, keeps the F2 rule | none |
| 5 | `resetRecipients` signature | no `now` parameter (nothing to stamp) | plan's `now?` | unused-var lint | a later audit row needing a timestamp |
| 6 | Driver | stays `tdd` (no implementation existed) | `tdd → impl` | gate check found no recipients code | none |
