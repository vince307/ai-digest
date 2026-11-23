# Handoff — `engine-store-faults` (slice fix:engine-store-faults)

Written by the `/10x-new` step of run `2026-11-23-audit-fixes`. The change folder and `change.md` exist; nothing is
researched or planned yet. The next agent must not get wrong: every new line tail is ` | Name CODE` via
`describeDbError` (`src/core/portal/log.ts`), never `fatal.ts` `describeError` (it prints messages, which can carry
addresses), and every id carries its report date (OB-210 (2026-11-18) is not OB-210 (2026-11-23)).

## 1. State

| | |
|---|---|
| Branch | `feat/engine-store-faults`, cut from `main` at `c37fc20` |
| Commits | 1 on the branch: `docs(engine-store-faults): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/engine-store-faults/change.md` | identity: source (audit 2026-11-18 23:07, PR #101), finding table „finding \| repo now \| scope” (10 in scope, OB-216 (2026-11-18) dropped as fixed by PR #109), deferred list, migration (none), `deploy/` (yes, reinstall), triggered follow-ups, target, phase cut, `## Autonomous decisions` |
| `context/changes/engine-store-faults/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/engine-store-faults` |
| grep/read of each named symbol (`sendTestMail`, `sendTestMailAction`, `runTestMail`, `effectiveRecipients`, `runSend`, `effectiveSummariseConfig`, run-summarise header, `guardStore`, `recipientsView`, `claimTestMailSlot` call, `mode_friday`/`finish`, `friday_alerts`, `daily_alerts` grep, `run-notify-failure.ts` `INTRO`/subject, `ad-ops-root` `cmd_runs`/`cmd_status`) | each finding's state recorded in `change.md` |
| lint / typecheck / unit / build / smoke / e2e | not run: docs step (contract: no builds, servers or suites); baseline inherited, unverified: `c37fc20` lint OK, typecheck OK, unit 183 files / 3331 tests, build OK, smoke OK, e2e 109 passed |

## 4. Next command

`/10x-research engine-store-faults`

## 5. Open

- Research items named in `change.md`: the new tails against the wrapper greps (`friday_alerts`
  `^send: recipients=env .*store=(…)( |$)`, `daily_alerts` `^summarise: .* settings=(too_new|unreadable)( |$)`) and
  the `cmd_runs` filters (`deploy/ops/ad-ops-root`); where the `summarise:` header puts the fault; whether
  `settings-props.test.ts` covers the `recipientsView` throw (OB-216 regression test only).
- OB-221 escalation half (Friday check counting a repeated advisory token) — decision 4, research decides in/out.
- Follow-up F4 (`2026-11-23-portal-client-errors` item 7) in scope; F5 (item 8) fires only if a test-mail result word
  is added; ob158 „backup keys in `cmd_status`” and portal-backup-watch 1 (check intro) already met — plan records
  them closed in `follow-ups/review-fixes.md`.
- `deploy/` changes → the orchestrator reinstalls `deploy/` after the verified deploy (runbook § 15).
- No `DESIGN-GAP` (no UI change expected).

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | next step `/10x-research` | `/10x-plan` (skill default), `/10x-frame` | fixed by the step prompt; regexes and filters need proof first | none |
| 2 | roadmap lookup skipped | lookup | non-roadmap fix | owner making it a roadmap slice |
| 3 | OB-218: CLI exempt from the test-mail cap | count only sends that left the client | the cap bounds portal mail; the CLI needs a server shell and is the SMTP diagnosis tool | CLI reachable without a shell, or owner preference |
| 4 | OB-221 escalation half left to research | dropping it | may need a new `runs.db` reader | a cheap existing reader |
| 5 | `describeDbError` for every tail | `describeError` (audit's CLI suggestion) | privacy rule: no messages or addresses | none in this run |
| 6 | OB-216 (2026-11-18) dropped | re-fix | already logs `{ error: e }` since PR #109 | a missing regression test → test only |
| 7 | OB-229 (2026-11-18, `daily:20`) stays deferred though F4 edits the same function | folding it in now | the run contract defers it | research showing the F4 edit rewrites that same line |
