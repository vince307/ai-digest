# engine-store-faults — Plan Brief

> Full plan: `context/changes/engine-store-faults/plan.md`
> Research: `context/changes/engine-store-faults/research.md`

## What & Why

Close the remaining findings of the 2026-11-18 23:07 observability audit: engine and portal lines that say a store or
SMTP failed without naming the cause, a CLI test mail that eats the portal's daily cap, a Friday run with no reasons
line, an advisory daily alarm that looks like a failure, a Friday regex that misses one line shape, and `client_error`
bursts crowding the ops view.

## Starting Point

Results drop the thrown object (`effectiveRecipients`, `effectiveSummariseConfig`, `sendTestMail`) or invent one
(`guardStore`); `notify-failure` has one subject per unit; `mode_friday` prints no reasons; `cmd_runs` keeps one
last-20 portal tail.

## Desired End State

Every affected line ends ` | <Name CODE>` (never a message or address); the CLI test mail is uncapped and writes no
`settings.db`; the Friday journal has `run: mode=friday alert=… reasons=…`; an advisory-only daily alarm mails
„AI Digest — ostrzeżenie: … (dzienny run wykonany)”; `ssh ad-ops runs` keeps other portal lines visible under a
`client_error` burst.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Fault description | `describeDbError` tail, `fault?: unknown` in results | privacy rule: name + code only | Research |
| `summarise:` header | tail after `settings=` | wrapper ERE `( \|$)` already tolerates it | Research |
| Action catch line | `test_mail=failed \| <Name CODE>`, no `recipients=` | the count is unknown | Research |
| OB-218 | CLI skips the cap claim | CLI needs a root shell; cap bounds the portal | Research |
| OB-221 escalation | deferred to follow-ups | needs a new wrapper stamp | Research |
| OB-229 | folded in (`daily:30`, `friday:12`) | same `cmd_runs` line as the Friday change | Research |
| Proof device | `deploy/engine-line-fixtures.ts` shared by engine and wrapper tests | one definition, like `READINESS_FIXTURES` | Plan |
| Rollback safety | image × wrapper table as fixture test rows | contract: rows, not prose | Plan |
| E2E | none in phase gates | no rendered UI, copy or route response change | Plan |

## Scope

**In scope:** OB-210, OB-211, OB-212, OB-217, OB-224, OB-166 rest, OB-218, OB-215, OB-221 (mail half), OB-223, F4,
OB-229; docs and follow-ups file.

**Out of scope:** OB-213, OB-214, OB-216 (fixed), OB-219, OB-220, OB-222, OB-225..OB-228, OB-230, § 7 carry-overs,
OB-221 escalation, any migration, any UI change.

## Architecture / Approach

Image first (Phase 1 lines, Phase 2 mail), ops last (Phase 3 wrapper and `ad-ops-root`). Each side is proven against
the same fixture EREs and sample lines, so the new image works under the installed wrapper and the previous image under
the reinstalled one.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Fault tails + CLI cap (tdd) | ` \| Name CODE` on send, summarise, test-mail, settings_save; CLI uncapped | a tail breaking a wrapper grep (fixture rows) |
| 2. Reason-aware mail (tdd) | advisory daily subject/intro, Friday reason sentences | advisory set drift bash vs TS (sync row) |
| 3. Wrapper, ops view, seam sweep (tdd) | Friday reasons line, regex, split `client_error` tail, docs | reaches the server only after the reinstall |

**Prerequisites:** branch `feat/engine-store-faults` at `ceda813`; Docker for Phase 3 checks.
**Estimated effort:** ~3 implement sessions.

## Open Risks & Assumptions

- Advisory detection needs the daily alert line in the alert unit's journal window; absent → error subject (safe).
- Until the reinstall the OB-223 miss and `cmd_runs` crowding persist.
- New mail copy has no kit source → `[human]` acceptance row.

## Success Criteria (Summary)

- A store/SMTP fault in any of these paths is named (name and code) on its line.
- Owner reads why a Friday or advisory alarm fired from the mail and from `ssh ad-ops runs`.
- Local gate green per phase; CI ops-check `ALL PASSED` at ship.
