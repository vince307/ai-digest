<!-- PLAN-REVIEW-REPORT -->
# Plan Review: audit-165-newsletter-demo-fixes Implementation Plan

- **Plan**: context/changes/audit-165-newsletter-demo-fixes/plan.md
- **Mode**: Deep (claims checked inline against the code; no sub-agent, the claim set was small enough to read directly)
- **Date**: 2026-12-06
- **Verdict**: SOUND
- **Findings**: 0 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Grounding: 15/15 paths ✓ (`run-send.ts`, `newsletter/check.ts`, `db/newsletter.ts`, `db/newsletter-sends.ts`,
`status/run-active.ts`, `readiness-fixtures.ts`, `engine-line-fixtures.ts`, `ai-digest-run.sh`, `ad-ops-root`,
`prod-verify.sh`, `demo-tile.tsx`, `guests-props.ts`, `journal-emitters-scan.test.ts`, `run-notify-failure.ts`,
`readiness.ts`; test files `check.test.ts`, `deliver.test.ts`, `run-check-sent.test.ts`, `newsletter*.test.ts`,
`run-newsletter.test.ts` exist), symbols ✓ (`runConfirm` `at = ed.sendStartedAt ?? weekRow?.sendStartedAt` and three
`new Date(at)` writes; `RunSendDeps` has `root`/`now`/`err`; `runActiveMarker(env, now, log?)` logs only a stale marker;
`runCheck` tests only `rows === 0`; `confirmedCountAtOrBefore`, `subscriberKey(unsubscribeToken)` used by `deliver.ts`;
`withNewsletterSendsRead` head `newsletter_sends_db=error`; `withReadPass` logs `head` only for an unclassifiable error,
so the new props lines never double-count; wrapper `NEWSLETTER_CHECK_ERE` result in group 2, three `PORTAL_EDITIONS_DB`
resets, `portal_lost_store` builds `"$1-lost"`; `ad-ops-root` `portal_state` ends `portal_editions_db=`, `portal_landing=`;
`prod-verify.sh` `mkeys`; readiness nine `line("…_db"` calls; `sample.ts` reasons; `TEMPLATES`/`STATE_WORDS` shape),
brief↔plan ✓. Progress↔Phase: 9/9, 10/10, 12/12, 14/14 rows equal the criteria text; no checkbox in phase bodies.
Drivers: all `tdd`, each with a failing-test lead and no implementation present ✓. `Full e2e in phase gate:` phase 3 `yes`
(page props of `/` and `/guests`), phases 1, 2, 4 `no` (engine, shell, EREs, docs) ✓. CI rows: `scripts/ci-local.sh --log
6ad6debfc86e6fe305f5b50fabea1f472a2b89db gate|ops-check|e2e` print `Test Files 267 passed (267)` (with ANSI colour codes
between the words; the row's regex `Test Files .*[0-9]+ passed` matches), `ALL PASSED`, `153 passed (3.4m)`, no `flaky` ✓.

## Product decisions scrutinised

- **Decision 1 (reverses audit-batch decision 4: `sent_at` = confirm time)** — kept. Every `sent_at` reader re-checked:
  `latestSent` orders by label; `sentByTheWeek` compares with `built_at` and one-`Date` strings; `createWeekMirror.sent`
  writes only on null/equal; `orphanedEditions` applies only to weeks with no edition rows, and a Friday-started send
  confirmed Fri–Sun or in a later ISO week stays 0. A normal send already writes `deps.now()` after the reply, so the
  meaning becomes uniform. Late beats never for FR-025. `[human-review]` row 1.7 present.
- **`newsletter-partial`** — normal week: unsubscribed/removed (`state != confirmed`) and later confirmers
  (`confirmed_at > sent_at`) are excluded, `rejected` counts as finished; rollback: an old image never prints `partial`,
  an old wrapper reads it as `unknown` (quiet); absent stores keep `skipped`/`missing`. Residual false alarms
  (`started` after a delivered-but-uncertain mail, a list running at 09:15) are in Known risks. Row 2.9 present.
- **`demo-db` / `demo-lost`** — closed door: `demo.db` absent → quiet, no stamp; rollback to a pre-S-10 image: no line →
  `unknown`, quiet, stamp untouched; DB_TOO_OLD quiet. One true-but-surprising case (restore without `demo.db`) → F3.
  Row 3.10 present.
- **Rollback safety** — no migration; nothing the new image writes is unreadable by the previous one (`sent_at` is the
  same column/format); the new `deploy/` meets an old image as `unknown`, the old `deploy/` meets the new image as
  `unknown`/one notice (combination table checked against `check_alerts` and `prod-verify.sh` groups).

## Follow-ups with a Trigger this change fires

All of change.md's table checked. Two more fire through phase 3's edit of `ad-ops-root` `portal_state`/`cmd_status`
and were missing → F2 (both already met in code; closures added to phase 4). Others under `deploy/ops/ad-ops-root`
(`cmd_runs` triggers) and `write_stamp`/`login.ts` triggers are not fired by this plan's files.

## Findings

### F1 — Enumerating test does not bind the check line and the alarm arm

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 1 (`deploy/readiness-names.test.ts`)
- **Detail**: The test asserted only the parser arm (`<name>=*`) and the variable (`PORTAL_<NAME>`). OB-436's actual loss
  is a store absent from the `run: mode=check` line and the `check_fail <name>-db` case; a future store could pass the
  test with a parsed but never printed or alarmed word. All nine current names already have `<name>=$PORTAL_<NAME>` on a
  check echo and a `check_fail <name-dash>` arm (wrapper `mode_check`), so the extra assertions cost nothing.
- **Fix**: Assert both per name (exception list with a reason for any legitimate miss).
- **Decision**: FIXED (plan.md Phase 3 § 1 contract)

### F2 — Two fired follow-ups missing from the closures

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 § 4
- **Detail**: `context/archive/2026-11-29-audit-m3-fixes/follow-ups/review-fixes.md` re-armed „landing-gates F10” with
  `Trigger: the next edit of portal_state in deploy/ops/ad-ops-root` — phase 3 edits `portal_state`. Already met in code
  (`portal_state` runs `portal_landing` only for `ready` `yes|no`, comment `landing-gates F10`). Also
  `2026-11-13-portal-login-readiness` „db-offsite-backup #4 still open” (`cmd_status` trigger, met like ob158) and its
  „Two readiness parsers kept in step by hand” (not fired, but the new names test addresses it).
- **Fix**: Add the three to the phase 4 closure list with evidence.
- **Decision**: FIXED (plan.md Phase 4 § 4 contract)

### F3 — Restore without `demo.db` alarms `demo-lost`; runbook silent

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 6 (runbook)
- **Detail**: `demo.db` is not backed up (D16), while the stamp `/opt/ai-digest/demo-configured` lives outside
  `root/data`. After a restore of `root/data` on the same host the next check alarms `demo-lost` every day until the
  owner removes the stamp. Correct (contacts lost) but the restore section (§ 17) must say it, or the owner meets an
  unexplained alarm right after a recovery.
- **Fix**: Runbook § 17 sentence in phase 3 § 6; Known risks entry.
- **Decision**: FIXED (plan.md Phase 3 § 6, Known risks)

### F4 — `ad-ops.test.ts` hard-coded sequences and props test files not named

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 §§ 3, 5
- **Detail**: `deploy/ops/ad-ops.test.ts` pins whole status sequences (`PORTAL_NONE`, the `portal=disabled|not-found|other`
  rows, `M3_UNKNOWN_KEYS` users) that all gain `portal_demo_db=unknown`; „demo-tile / guests-props tests” had no path
  (the real files are `src/app/dashboard/dashboard.demo-props.test.ts`, `src/app/guests/guests-props.demo-props.test.ts`).
- **Fix**: Named in the plan.
- **Decision**: FIXED

### F5 — List hint after a confirm of a non-newest edition

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 § 1
- **Detail**: `latestSent` orders by label, so a late confirm of an older edition (Tuesday confirmed after Friday sent)
  never reaches the list and the hint line is moot for it. By design (the list carries the newest edition).
- **Fix**: Known risks entry.
- **Decision**: ACCEPTED (recorded in Known risks)

### F6 — Phase 3 is the heaviest phase

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 3
- **Detail**: Five surfaces, a new test, props, sentence, runbook and the full E2E in one phase. Plausible for one agent;
  the split line already exists in decision 7.
- **Fix**: Known risks entry naming the split.
- **Decision**: ACCEPTED

VERDICT: PROCEED — the plan is sound against the code (all anchors, drivers, e2e lines, Progress and CI rows verified); three low-impact warnings fixed in plan.md, product reversals and new alarm reasons carry `[human-review]` rows.
