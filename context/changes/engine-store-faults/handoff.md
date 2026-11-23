# Handoff — `engine-store-faults` (slice fix:engine-store-faults)

Written by the `/10x-plan-review` step of run `2026-11-23-audit-fixes`. Verdict PROCEED: the plan's claims hold against
the code; one CRITICAL fixed in `plan.md`. The next agent must not get wrong: `ADVISORY_REASONS`, `DAILY_ALERT_LINE_RE`
and `FRIDAY_REASONS_LINE_RE` live in `src/core/run-notify-failure.ts` and `deploy/engine-line-fixtures.ts` only
re-exports them — no non-test `src/core` file may import `deploy/` (the engine image does not ship it; the gates never
build the image). Every tail is ` | <Name>[ <CODE>]` from `describeDbError`, never `fatal.ts` `describeError`.

## 1. State

| | |
|---|---|
| Branch | `feat/engine-store-faults`, cut from `main` at `c37fc20` |
| Commits | 4 on the branch after this step's commit: change identity, research, plan, `docs(engine-store-faults): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 24 (`grep -c '^- \[ \]' plan.md`): 17 automated, 7 manual |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/engine-store-faults/reviews/plan-review.md` | review report: 1 critical (fixed), 1 warning (fixed), 2 observations; ends `VERDICT: PROCEED` |
| `context/changes/engine-store-faults/plan.md` | F1: Critical Implementation Details „Import direction”, Phase 2 § 3 contract, criterion + row 2.3 import guard; F2: criterion + row 3.1 `alert=no reasons=recipients-store`, `FRIDAY_REASONS_LINE_RE` accepts `alert=yes|no` with optional reasons; new `## Known risks` (F2, F3) |
| `context/changes/engine-store-faults/change.md` | frontmatter `status: plan_reviewed` |
| `context/changes/engine-store-faults/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/engine-store-faults` |
| code reads: `describeDbError`/`CODE` (`src/core/portal/log.ts`), `readSettingsState` fault, `coded(…DB_TOO_NEW)` (`src/core/db/open.ts`), `guardStore`, `sendTestMail`, `effectiveRecipients`, `effectiveSummariseConfig`, `sendTestMailAction` + `finish`/`journal`, header and line builders in `run-summarise.ts`/`run-send.ts`/`run-test-mail.ts` | match the plan's Current State |
| wrapper reads: `daily_alerts`, `friday_alerts`, `only_advisory_reasons`, `mode_daily` alert line, `mode_friday`, `finish` order, `mode_alert` `--status` from `MONITOR_EXIT_STATUS`; `ai-digest-friday.service` has no `SuccessExitStatus` | EREs tolerate ` \| Name CODE`; `slice(-2)` Friday rows stay green; advisory = status 2 + advisory tokens only |
| `ad-ops-root` `cmd_runs` portal filter | already passes `test_mail=` and `client_error`; Friday line passes `^run: mode=friday ` |
| `Dockerfile` runtime stage | copies `src/core`, `src/lib`, not `deploy/` → F1 |
| `grep -rln 'from "[./]*deploy/' src \| grep -v '\.test\.ts$'` | `src/core/manual/status.ts`, `src/app/dashboard/manual-copy.ts` (pre-existing, portal-bundled); guard in row 2.3 scoped to `src/core src/lib` lists only `manual/status.ts` |
| `Full e2e` / `Driver` lines | all three `no` and `tdd`, confirmed RIGHT (form state and `/settings` copy unchanged) |
| Progress ↔ phases | one `## Progress`, criteria 1:1, 24 open rows |
| lint / typecheck / unit / build / smoke / e2e | not run: docs step (contract: no builds, servers or suites); baseline inherited, unverified: `c37fc20` unit 183 files / 3331 tests, e2e 109 passed |

## 4. Next command

`/10x-tdd engine-store-faults phase 1`

## 5. Open

- Manual rows (human checklist): 2.6 `[human]` owner accepts the advisory subject/intro and four reason sentences
  (`src/core/run-notify-failure.ts` `INTRO`/subject builder); 3.10 `[human]` post-ship reinstall of `deploy/`
  (orchestrator, runbook § 15) and, after Friday 2026-11-27, `ssh ad-ops runs` shows `run: mode=friday alert=`.
  Reviewer rows 1.7, 2.7, 3.8 (CI at ship), 3.9.
- Known risks (plan `## Known risks`): split `cmd_runs` tail loses cross-group order (F3); an exit-0 Friday with
  `recipients-store` mails nothing (F2, policy unchanged).
- Phase 3 needs Docker with the sandbox disabled (shellcheck, `install-ops.test.sh`).
- Follow-ups to write in Phase 3 (`follow-ups/review-fixes.md`): OB-221 escalation half; `run-settings.ts` `show` tail
  and BUSY `guardStore` → `settings_save=busy`; closed: ob158 #4, portal-backup-watch 1, F4; F5 not fired.
- No `DESIGN-GAP`. No lessons file exists.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Verify claims inline (greps/reads) instead of the skill's sub-agent | one general-purpose sub-agent | the risky claims were 6 concrete reads; inline evidence is quoted in the report | a claim needing a wide caller search |
| 2 | F1 fixed: runtime regexes in `src/core/run-notify-failure.ts`, fixture re-exports, guard grep in row 2.3 (no renumbering) | a new Progress row; an image build in Phase 2 | smallest edit that makes the break visible at the phase gate | the Dockerfile runtime stage starting to copy `deploy/` |
| 3 | F2 fixed by a test row + Known risk, no policy change | making `recipients-store` raise the Friday exit | the Friday alert policy (exit decides) is research decision, out of this change's scope | owner wanting a mail for a fallback send |
| 4 | Triage decided in place (fix CRITICAL/WARNING, record OBSERVATIONs) | interactive triage | unattended run, contract rule 1 | none |
| 5 | Verdict PROCEED, change.md `plan_reviewed` | RETHINK | approach sound; only a placement error | — |
