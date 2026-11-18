# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the `/10x-tdd` Phase 2 step of run `2026-11-18-silent-fallbacks-s09`. Phase 2 is committed (`f259e8e`) and green;
rows 2.1–2.4 ticked, 2.5 is `[reviewer]`. The next agent must not get wrong: the portal entry calls
`sendTestMail(env, { fallback: "none", source: "portal" })` and never falls back to `MAIL_TO`; the operation logs nothing
(Phase 3's action journals fixed words); it returns `rejected` addresses for the owner's screen only.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail` |
| Commits | 4 docs commits + `a59a22f` (Phase 1) + handoff + `f259e8e` (Phase 2) + this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 26 (Phase 1: 1.5 `[reviewer]`; Phase 2: 2.5 `[reviewer]`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/mail/day.ts` | `warsawDayStart` (moved from `share/operations.ts`, which now imports it) |
| `src/core/mail/smtp.ts` | `smtpCode`, `smtpWord` (moved/added; share imports `smtpWord`) |
| `src/core/mail/test-mail.ts` | `composeTestMail(source)` with the DESIGN-GAP G3 copy |
| `src/core/db/settings.ts` | `claimTestMailSlot(env, day, cap, now)` over key `test_mail_day` (`<YYYY-MM-DD> <count>`) |
| `src/core/settings/test-mail.ts` | `sendTestMail`, `TEST_MAILS_PER_DAY` = 5, `TestMailResult` (every variant carries `count` and `source`), process-local in-flight guard |
| `src/core/run-test-mail.ts`, `cli.ts`, `package.json` | `pnpm run test-mail`: `test-mail: <word> recipients=<n> source=<data\|env\|none>[ reason=][ rejected=][ smtp=]`, exit 0 sent, 1 else, 2 usage |
| tests | `mail/day.test.ts`, `mail/test-mail.test.ts`, `settings/test-mail.test.ts` (in-process `smtp-server`), `run-test-mail.test.ts`, `claimTestMailSlot` rows in `db/settings.test.ts` |

## 3. Verification

| Command | Result |
|---|---|
| first RED | stub `claimTestMailSlot`: `AssertionError: expected 'ok' to be 'cap'`; stub `sendTestMail`: `expected { result: 'refused', …(3) } to deeply equal { result: 'sent', count: 2, …(1) }`; compose: `expected '' to be 'AI Digest — mail testowy'`; CLI: `expected 2 to be +0` (27 rows red, all assertion failures) |
| lint + format | green |
| typecheck | `next typegen` + `tsc --noEmit` clean |
| unit (sandbox disabled) | 164 files / 3152 tests green = after phase 1 (160 / 3119) + 4 files / 33 tests (baseline 158 / 3084 + 6 files / 68 tests) |
| build, smoke 3100 | green; port 3100 free after |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Deliberate breaks | (a) slot claimed before the refusals: 4 rows red (refusal-not-counted, 6th-call, failed-counts, concurrent); (b) `fallback: "none"` using `MAIL_TO`: the portal no_list row red; (c) cap 6: the 6th-call row and the constant row red; all restored, 16 rows green |
| Meta-check | (b) is the row that makes the E2E env (which sets `MAIL_TO`) behave like production: the test env sets `MAIL_TO` and still expects `no_list`. (a) also broke the success-path counts because the break claims on every call, so it proves ordering together with the count; the dedicated row is „a refusal never consumes the cap”. (c) reds the constant row by value, but the 6th-call row is the behavioural proof |

## 4. Next command

`/10x-implement digest-recipients-test-mail phase 3`

## 5. Open

- 2.5 `[reviewer]` pending (test mail Polish, names source, no server value; `rejected` never logged — the operation has no log call).
- Phase 1 row 1.5 `[reviewer]` still pending.
- Phase 3 needs: journal words for the test mail (`settings_save=… kind=test_mail` or a new word) are the action's job; the plan's `deps.log` was not added to `sendTestMail` (nothing to log there).
- Remaining human rows and DESIGN-GAPs G1–G3 as in the plan-review handoff (3.5, 3.6, 3.7, 4.8–4.11).
- Known risks unchanged (`plan.md` `## Known risks`).

## 6. Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill's manual gate, next-phase, commit-message and dirty-path prompts | committed the planned set only, proposed message, stopped after Phase 2 | AskUserQuestion | contract rule 1; step prompt | none |
| 2 | RED with a missing module | inert stubs first so reds are assertion failures | missing-import reds | step prompt | none |
| 3 | `smtpWord` location | `src/core/mail/smtp.ts` (with the new `smtpCode`), `warsawDayStart` in `mail/day.ts` | one `day.ts` for both | smtp helper belongs to the SMTP module | none |
| 4 | `TestMailResult` shape | every variant carries `count` and `source`; `accepted` is a number | plan's per-variant `count` | the CLI line needs `source=` on every word | the portal card needing `accepted` as a list |
| 5 | No `log` dep | operation logs nothing | `deps.log` as in the plan | no line belongs here; the action journals | Phase 3 wanting an engine-level line |
| 6 | Driver | stays `tdd` (no test-mail code existed) | `tdd → impl` | gate check found none | none |
