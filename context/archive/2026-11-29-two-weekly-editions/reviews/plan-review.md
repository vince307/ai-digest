<!-- PLAN-REVIEW-REPORT -->
# Plan Review: two-weekly-editions Implementation Plan

- **Plan**: context/changes/two-weekly-editions/plan.md
- **Mode**: Deep (claims checked against the code directly; no sub-agent)
- **Date**: 2026-11-29
- **Verdict**: REVISE → SOUND after the in-plan fixes (autonomous triage, run 2026-11-28-m3)
- **Findings**: 2 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict (before fixes) |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | FAIL (F2) |
| Blind Spots | FAIL (F1, F3) |
| Plan Completeness | WARNING (F5, F6) |

## Grounding

Grounding: 8/8 paths ✓ (`src/core/db/digests.ts`, `run-build-digest.ts`, `run-send.ts`, `run-check-sent.ts`,
`chat/guards.ts`, `deploy/systemd/ai-digest-run.sh`, `deploy/ops/install-ops.sh`, `scripts/prod-reinstall-local.sh`),
symbols ✓ (`weekday_gate`, `friday_alerts`, `mode_check` Fri–Sun / `--previous`, `record_run` mode case, `unit_enabled`,
`QUIET_WINDOWS` `friday:` flags, `UNITS` twelve, `SERVICES`/`TIMERS` five, `timer_words`, deploy window `50[5-9]`,
`MANUAL_REQ_RE` `fetch|build-digest`, `SENT_REJECTED_ERE`, `BUILD_SKIPPED_ERE`, CLI arg refusals of `build-digest`,
`send` `WEEK`, `check-sent`), brief↔plan ✓ (brief updated for F1/F2). Parsers of `build-digest: week`, `send: week`,
`check: week`: only `deploy/engine-line-fixtures.ts` and the wrapper (grep), so ` edition=` placement is safe as planned.
ci-local citations observed (sandbox disabled) in `scripts/ci-local.sh --log d977474… <job>`: image
`PASS: usage track in the image`; ops-check `ALL PASSED`, `PASS: systemd units installed and verified`,
`PASS: timers not enabled by the installer`; e2e `127 passed (3.3m)`, `1 flaky`.

Driver lines: P1 tdd, P2 tdd, P3 impl, P4 impl — right. `Full e2e in phase gate`: P1–P3 `no` (no rendered UI or
route; the E2E chat fake skips quiet windows, the manual pickup never runs the CLI), P4 `yes` — right.
Progress↔phase: one `## Progress`, every success bullet has its row (5+1, 9, 9+1, 7+8).

## Findings

### F1 — The weekday-derived slot changes today's Friday while the Tuesday timer is off

- **Severity**: ❌ CRITICAL
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Blind Spots
- **Location**: Desired End State, Phase 1 § 3 `editionFor`, Phase 2 §§ 1, 3
- **Detail**: `editionFor(now)` picked `W-2` on Tue–Thu and last week's Friday on Monday. `build-digest` runs on any
  weekday through the dashboard manual kind (`MANUAL_REQ_RE='^(fetch|build-digest)…'`, `mode_manual`). With the
  Tuesday timer off (the default after deploy), a manual Wednesday build created `W-2`; Friday's automatic send then
  sends `unsentBefore(W-5)` = `W-2` and `W-5` — two mails with new subjects where today there is one. A Monday build
  hit last week's sent Friday edition (`already sent; nothing added`) where today it claims into the new week. Also
  the Friday edition always got the `· piątek` subject and a since-edition header, so even the plain Friday mail
  changed. And on a rollback with the timer still enabled, the previous image's `build-digest`/`send` (no flag)
  would mail the whole week on Tuesday.
- **Fix (applied)**: the slot is the caller's flag. No argument = current ISO week's Friday edition on every day
  (today's label); `--tuesday` only from the wrapper's `tuesday` mode (both `build-digest` and `send`); a week with no
  Tuesday edition row renders and mails byte-identically to today (`hasTuesday`). The previous CLI refuses the flag
  (exit 2), so a rollback with the timer on fails loudly. Two rollback-walk rows added (timer off, explicit resend).
  - Strength: Friday is exactly today's until the owner enables Tuesday; manual runs keep their meaning.
  - Tradeoff: a manual build on Monday/early Tuesday with the timer on puts items in Friday's edition (Known risks).
  - Confidence: HIGH — the arg refusals were read in `run-build-digest.ts` `USAGE`, `run-send.ts` `WEEK`.
  - Blind spot: none significant.
- **Decision**: FIXED (plan decision 16)

### F2 — `runs.db` CHECK refuses a `tuesday` mode

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness
- **Location**: Phase 3 § 3 (`RunMode`, `MODES`), § 2 `record_run`
- **Detail**: `src/core/db/runs-migrations/0001_runs.sql` has `mode TEXT NOT NULL CHECK (mode IN ('daily', 'friday',
  'check', 'backup'))`. Adding `tuesday` to `MODES` makes every Tuesday `record-run` fail the insert →
  `record=failed` → `last-record-failed` → the check alarms `record-failed` for 7 days. A `runs.db` 0002 would make the
  previous image's `record-run` (openDatabase, DB_TOO_NEW) and both portals' exact-track reader refuse the file.
- **Fix (applied)**: record Tuesday runs as `friday`-mode rows (the wrapper's `record_run` maps `tuesday` → `--mode
  friday`), distinguished by the Warsaw weekday of `started_at` (exact under the two weekday gates); a new slot read
  beside `latestByMode`, the `friday` prune `keep` doubled, the runs card reads the slot rows. `RunMode`/`MODES`
  unchanged; journal and run-active marker keep `mode=tuesday`.
- **Decision**: FIXED (plan decision 17)

### F3 — Narrowed rule 3 misfires after an explicit resend

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details „Mirror rule”, Phase 2 § 3
- **Detail**: the mirror wrote the week `sent_at` only when null. An explicit `send <W>-2` resend moves Tuesday's own
  `sent_at`; the week keeps the old string, which then matches no edition, so any unsent edition of the week built
  before it reads „sent by the week” — exactly decision 7's „would change” case (reachable after F1 through a Monday
  manual build of `W-5`).
- **Fix (applied)**: the week `sent_at` is also moved when it equals this edition's previous own `sent_at`; invariant
  stated; a send test and a rollback-walk row added (decision 18).
- **Decision**: FIXED

### F4 — Tuesday quiet windows pause chat while the timer is off

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 3 `QUIET_WINDOWS` `days: [2, 5]`
- **Detail**: the portal cannot see systemd, so chat is refused Tuesday 05:50–08:30 and 09:05–09:30 even before the
  owner enables Tuesday — a small portal change while Tuesday is off.
- **Fix**: accepted into `## Known risks` (run-active stays the real guard).
- **Decision**: ACCEPTED

### F5 — Enabling the timer on Tue–Thu alarms that day's check

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 § 2 `mode_check`, Phase 4 § 4 runbook § 15
- **Detail**: the check asks `--tuesday` as soon as `unit_enabled` says enabled; an enable on Wednesday after the slot
  makes the 09:15 check report `W-2` not built.
- **Fix (applied)**: runbook § 15 tells the owner to enable on Friday–Monday; „Następny digest” staying on Tuesday
  after a later disable added to Known risks.
- **Decision**: FIXED

### F6 — Open follow-up `db-offsite-backup` #1 not decided

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: What We're NOT Doing
- **Detail**: `Trigger: S-04 or S-06 planning` („backup timer never enabled stays silent”) was not named. The backup
  set does not change here and `backup=not-enabled after-setup` already alarms once § 17 started.
- **Fix (applied)**: deferral recorded in the out list (restated by Phase 4's follow-ups file).
- **Decision**: FIXED

### F7 — Phase 3 is large

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 3
- **Detail**: units, the ~1900-line wrapper, engine mode lists, `ad-ops-root`, two scripts. Each change is a list or
  known shape with its test named; not split (a fresh agent can finish it; contract rule 3 covers a handoff).
- **Decision**: ACCEPTED (Known risks)

### F8 — Other claims verified, no change

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: whole plan
- **Detail**: verified against code and found sound: the rollback walk (Tuesday sent → previous image `already sent`
  on the mirrored week row, items claimed into the next week, check exit 0 — the accepted `[human]` 4.12 cost;
  certain failure → previous Friday mails the cumulative week; uncertain → previous `send started … not confirmed` and
  `uncertain` exit 1, loud), roll-forward (week `sent_at` by the previous image matches no edition → editions built
  before it count sent, a missing Friday counts sent), the cross-file write order inside the immediate transaction,
  claim-once across slots (`digest_items.item_id` PRIMARY KEY, membership only partitions), Tuesday certain failure →
  Friday's automatic send mails `W-2` then `W-5`, Tuesday uncertain → Friday sends `W-5`, prints `W-2` uncertain,
  exit 1; DST via `isoWeek` and `OnCalendar … Europe/Warsaw`; `notify-failure` unit regex accepts
  `ai-digest-tuesday.service`; deploy order image → reinstall keeps the old wrapper's Friday EREs matching.
- **Decision**: DISMISSED (no issue)

VERDICT: PROCEED — the store-C design and rollback walk hold against the code; the two CRITICALs (weekday-derived slot changing Friday while Tuesday is off, the `runs.db` mode CHECK) are fixed in plan.md without changing the approach.
