<!-- PLAN-REVIEW-REPORT -->
# Plan Review: engine-store-faults Implementation Plan

- **Plan**: context/changes/engine-store-faults/plan.md
- **Mode**: Deep (code checked inline by the reviewer; no sub-agent)
- **Date**: 2026-11-23
- **Verdict**: SOUND after fixes (REVISE before triage: 1 critical)
- **Findings**: 1 critical, 1 warning, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | FAIL → PASS after F1 fix |
| Blind Spots | WARNING (F2, F3 → Known risks) |
| Plan Completeness | PASS |

## Grounding

Grounding: 10/10 paths ✓ (`src/core/settings/{test-mail,recipients,effective,operations}.ts`, `src/core/run-{send,summarise,test-mail,notify-failure}.ts`, `src/app/settings/actions.ts`, `deploy/systemd/ai-digest-run.sh`, `deploy/ops/ad-ops-root`), 12/12 symbols ✓ (`sendTestMail`, `claimTestMailSlot`, `effectiveRecipients`, `effectiveSummariseConfig`, `guardStore`, `readSettingsState` `fault`, `describeDbError`, `portalLog` `error:`, `only_advisory_reasons`, `daily_alerts`, `friday_alerts`, `cmd_runs` `for spec`), brief↔plan ✓.

Claims checked against the code (not the plan's word):

- `describeDbError` (`src/core/portal/log.ts`): name + `CODE` `^[A-Z][A-Z0-9_]{0,40}$` only, generic `Error` described by its cause one level; never the message. `coded(…, "DB_TOO_NEW")` of `src/core/db/open.ts` gives `Error DB_TOO_NEW` → the existing `guardStore` DB_TOO_NEW row stays green with `failed(state.fault)` ✓. `readSettingsState` returns `fault: e` for both `too_new` and `unreadable` ✓.
- Wrapper EREs vs new shapes: `^summarise: .* settings=(too_new|unreadable)( |$)` and `^send: recipients=env .*store=(too_new|unreadable|invalid)( |$)` both match with a trailing ` | Name CODE` (the tail follows a space); the summarise `(record|count)=failed` and `^stopped: ` greps cannot be triggered by a tail ✓. `settings=` is today the last field of the header (`run-summarise.ts`), `store=` the last of the `send: recipients=` line ✓.
- `cmd_runs` portal filter already passes `test_mail=` and `client_error` heads and keeps a ` | Name( CODE)?` tail; `missing=A,B` passes ✓. The Friday line `run: mode=friday alert=…` passes the `^run: mode=friday ` grep ✓. Friday run = start, two step lines, alert, record, exit = 6 lines → `friday:12` = 2 runs ✓.
- The new Friday line goes before `finish`, which prints the record line before the exit line, so `outLines(f).slice(-2)` rows (`record=…`, `exit=`) stay green ✓. Friday unit has no `SuccessExitStatus`, so `alert=yes iff WORST>0` equals "mail sent" ✓. Daily: `alert=yes` forces `WORST>=2`; a step `rc>=2` always adds a non-advisory `<name>-exitN` token, so status `2` + only advisory tokens is exactly the advisory case ✓. `--status` comes from `MONITOR_EXIT_STATUS` (`mode_alert`) ✓.
- `sendTestMailAction` returned form state depends only on `r.result`/`r.reason`/`r.rejected`, unchanged; `finish`/`journal` of the settings actions map `failed` to `code: "failed"` whatever the cause; `/settings` copy (`copy.ts` `cap: … (5)`) unchanged → **`Full e2e in phase gate: no` is RIGHT for all three phases** ✓. `Driver: tdd` is right for all three (no fault carry, CLI skip, advisory mail, Friday line or split tail exists; each has a Vitest home that runs the real code/script).
- Dockerfile runtime stage copies `src/core` and `src/lib`, never `deploy/` → see F1.
- Privacy: `readTransportConfig(...).problems` holds variable names only (`smtp.ts`); tails only via `describeDbError`; mail subject built from regex-matched `[a-z0-9-]` tokens ✓.
- Rollback: Phase 1 rows (new image × unchanged EREs), Phase 2 row 2.2 (new image × previous-wrapper journal), Phase 3 table (previous image × new wrapper incl. `SENT_REJECTED_ERE` on the old `sent message_id=… rejected=1`) ✓.
- Triggered follow-ups (`change.md` table): F4 in scope; F5 not fired (no new result word, `TEST_MAIL_CODES` unchanged; `missing=` is a field); ob158 #4 and portal-backup-watch 1 recorded closed in Phase 3 § 4; chat-share-obs-fixes deferred rows checked in research § 9 (none targets the edited paths); OB-221 escalation half deferred with a reason (needs a new stamp) ✓.
- Progress ↔ phases: one `## Progress`, three `### Phase N` matching, criteria 1:1 (P1 6+1, P2 5+2, P3 7+3), no checkboxes in phase bodies ✓.

## Findings

### F1 — Runtime regex placed in a `deploy/` module the engine image does not ship

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 2 § 3 „Advisory set sync and fixtures”; Critical Implementation Details
- **Detail**: Phase 2 said `DAILY_ALERT_LINE_RE` and `FRIDAY_REASONS_LINE_RE` „live in the fixture module” `deploy/engine-line-fixtures.ts`, while `src/core/run-notify-failure.ts` needs both at run time (advisory condition, Friday sentences). The engine runtime stage of the `Dockerfile` copies `src/core` and `src/lib` only; a `src/core` → `deploy/` runtime import gives `MODULE_NOT_FOUND` in the image — exactly the class that broke the previous change — and the phase gates never build the image, so the alert mail would break in production with every local gate green.
- **Fix**: define `ADVISORY_REASONS`, `DAILY_ALERT_LINE_RE`, `FRIDAY_REASONS_LINE_RE` in `src/core/run-notify-failure.ts`; the fixture module imports and re-exports them; only `*.test.ts` import the fixture module; an import-guard grep joins criterion/row 2.3.
- **Decision**: FIXED (Critical Implementation Details „Import direction”, Phase 2 § 3 contract, criterion and Progress row 2.3)

### F2 — Friday `alert=no reasons=recipients-store` shape untested

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 1 and criterion 3.1
- **Detail**: `friday_alerts` adds `recipients-store` through `check_fail` without touching `WORST`; the usual case (store unreadable, fallback send to `MAIL_TO` succeeds) exits 0, so the new line is `alert=no reasons=recipients-store`. The plan's rows covered `yes`+reasons, `yes`, `no`, not this most likely shape, and did not say `FRIDAY_REASONS_LINE_RE` must accept it. That run mails nothing (unchanged policy: the exit code decides).
- **Fix**: row added to 3.1; Phase 2 § 3 states the regex accepts `alert=yes|no` with optional reasons; the no-mail consequence recorded under `## Known risks`.
- **Decision**: FIXED

### F3 — Split `cmd_runs` tail loses cross-group order

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 2
- **Detail**: printing the last 20 non-`client_error` lines then the last 10 `client_error` lines drops their relative journal order (no timestamps in `-o cat`). Acceptable for an ops summary.
- **Fix**: recorded under `## Known risks`.
- **Decision**: ACCEPTED

### F4 — Previous image × new wrapper for `notify-failure` has no explicit row

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 rollback table
- **Detail**: after a rollback the old `notify-failure` receives a journal with the new Friday line; old code has no Friday parsing, so it ignores it (research § 8). Harmless by construction; a row would only test code that does not exist.
- **Fix**: none; recorded.
- **Decision**: DISMISSED

VERDICT: PROCEED — claims hold against the code (EREs tolerate the tails, `describeDbError` gives name + code only, form state and copy unchanged so E2E `no` and `tdd` drivers are right, rollback rows cover both directions); the one critical (runtime regex in a `deploy/` module the image does not ship) is fixed in plan.md.
