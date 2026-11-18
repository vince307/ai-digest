# Handoff — `silent-fallback-alarms` (slice fix:silent-fallback-alarms)

Written by the `/10x-research` step: `research.md` answers every scope question of `change.md` and proposes six coarse
phases; no product code changed. The next agent must not get wrong: the OB-189 fix needs BOTH halves (`requestManualRun`
busy predicate AND `actionsDisabled` in `src/app/dashboard/manual-copy.ts`), and the existing E2E test
„manual-run-state-visible: a request nobody picks up … blocks a second one” pins today's dead end and must be flipped,
not kept green.

## 1. State

| | |
|---|---|
| Branch | `feat/silent-fallback-alarms`, cut from `main` at `4eebd99` |
| Commits | 2 (`af741e1` new, plus this research commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no plan yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/silent-fallback-alarms/research.md` | source-backed findings (symbols, no line numbers): OB-165 word path and grep site, BUSY retry site, OB-166 partial fold-in, OB-176 fix, OB-178 out, pull cadence table and 30 h daily threshold, OB-189 two halves + newest-first pick + `manual_path=` check/status, phase shape |
| `context/changes/silent-fallback-alarms/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/silent-fallback-alarms/handoff.md` | this file |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `git branch --show-current` | `feat/silent-fallback-alarms` |
| Audit read | `git show origin/docs/observability-audit-2026-11-17-landing-obs-s07-s08:context/audits/observability/2026-11-18_1759-settings-usage-manual-run-landing.md` — OB-165/166/176/178/189 rows read |
| Code claims | read in source: `readSettingsState`, `effectiveSummariseConfig`, `runSummarise` header, `openDatabase` busy_timeout, `daily_alerts`, `mode_daily`, `stamp_line`, `mode_check`, `mode_manual` (oldest pick), `ad-backup` ack, `ai-digest-pull.sh` ack target, timers, `cmd_status`/`cmd_runs`, `requestManualRun`, `view`, `actionsDisabled`, the E2E not-picked-up test, `StoreFault`/`faultWord` (7 call sites), `describeDbError`, `bindUsage` |
| `metadata-guard.mjs inspect` / `mark-researched` | ok, `changed: true` |
| lint / typecheck / unit / build / smoke / e2e | not run: research-only step, no code changed (baseline `4eebd99` inherited, unverified here) |

## 4. Next command

`/10x-plan silent-fallback-alarms`

## 5. Open

- Home device time zone not in the repo (`deploy/home/ai-digest-pull.timer` has no zone); the 30 h daily threshold is
  chosen to be correct for both Warsaw and UTC; a first-miss alarm would need it confirmed.
- Advisory daily reasons (`settings-store`, `pull-stamp`) keeping `last-daily-ok` is a semantic change to `mode_daily`
  ("stamp only on `alert=no`"); the plan must decide and document it (runbook § 15, wrapper header).
- `deploy/` changes (phases 3–5) reach production only via the reinstall after a verified deploy (runbook § 15); no
  change to `deploy/home/ai-digest-pull.sh` or `deploy/ops/ad-backup` is proposed, so no device copy.
- Runbook § 17 `usage.db` paragraph says the Friday pull alarm fires after 48 h; code is 72 h (`mode_check`) — fix in the
  docs phase.
- OB-178 (`bindUsage` fail-open) stays in the audit for the periodic batch (different mechanism).
- No lessons file in the foundation folder.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Pull alarm site | daily wrapper (`mode_daily`, after the steps) | a new unit/timer; a daily check timer; Friday only | daily is the only enabled every-day timer after the 04:15 pull; the run never enables units; a daily check trips `check-sent --previous` logic | maintainer adding/enabling a dedicated pull-check timer |
| 2 | Pull threshold | stamp age > 30 h, gated on `ai-digest-backup.timer` enabled, reason `pull-stamp` | first-miss rule (`last-pull < last-backup-ok` + 3 h); name-bearing stamp | robust to the unknown device zone; stamp age already equals "newest un-acked" (pull acks every good run); name in stamp breaks the old wrapper's `stamp_line` (rollback) | device zone confirmed Warsaw and owner wanting first-miss alarms |
| 3 | Friday 72 h | unchanged | lower to 30 h | avoids two mails the same Friday morning; D6 of db-offsite-backup kept as backstop | daily run being retired or not reaching the check |
| 4 | BUSY retry site | `effectiveSummariseConfig`, up to 2 extra attempts on `SQLITE_BUSY*` (no sleep: each reopen gets the 5 s `busy_timeout`) | retry in `readSettingsState` | `readSettingsState` serves synchronous portal request paths | a portal reader needing the same retry |
| 5 | OB-166 | fold in the `code` carry in `readSettingsState` (needed for the BUSY test); portal log pass-through optional | full OB-166 now; leave it out | same function edit as item 1 | plan finding the pass-through costly |
| 6 | OB-178 | out | fold into OB-176 | identity already intact (`bindUsage` logs the raw error); needs a policy mechanism | evidence that `describeDbError` hides the write-fault code |
| 7 | OB-189 wrapper pick | recommend newest-first in `mode_manual` + fake pickup | keep oldest-first | otherwise a revived unit refuses the orphan `stale` and drops the owner's fresh request with no state | plan scoping the wrapper out (then one extra click on revival) |
| 8 | Manual path alarm | enabled-but-not-active, or not-enabled with an orphan older than the pickup bound; quiet when disabled and empty | alarm whenever spool exists; gate the portal mount on the unit | "no alarm before setup"; mount gating couples to portal restarts | maintainer enabling the path unit everywhere (then disabled = alarm) |
| 9 | Phase count | 6 coarse (5 if docs fold in) | ~10 thin | step prompt asks 5–6 coarse vertical phases | plan-review asking a split |
