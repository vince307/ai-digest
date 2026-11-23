# Handoff — `wrapper-alarm-gaps` (slice fix:wrapper-alarm-gaps, non-roadmap)

Written by the `/10x-plan-review` step of run `2026-11-23-audit-fixes-2`: verdict PROCEED, `plan.md` fixed in place
(1 critical, 3 warnings), `change.md` is `plan_reviewed`. The next agent must not get wrong: the import guard is now
`grep -rlE "from ['\"](\.\./)+deploy/" src/core src/lib | grep -v '\.test\.ts$'` (the old bare `grep 'deploy/'` is red
at baseline), and `describeDbError` keeps today's rule when no link is coded (generic `Error` → first non-generic link).

## 1. State

| | |
|---|---|
| Branch | `feat/wrapper-alarm-gaps`, cut from `main` at `a3d0cd7` |
| Commits | four: identity, research, plan, `docs(wrapper-alarm-gaps): plan review` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 36 (24 automated, 5 `[reviewer]`, 7 `[human]`; review added 5.7) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/wrapper-alarm-gaps/reviews/plan-review.md` | review report: 8 findings with decisions, code checks of the focus areas, `VERDICT: PROCEED` |
| `context/changes/wrapper-alarm-gaps/plan.md` | fixed: Phase 1 import guard (F1), `describeDbError` fallback rule (F2), `run-settings.ts` note (F7); Phase 4 daily scope + stub knob (F3); Phase 5 `[human]` policy row + Progress 5.7 (F4); new `## Known risks` (F4–F6, F8) |
| `context/changes/wrapper-alarm-gaps/change.md` | status `plan_reviewed` |
| `context/changes/wrapper-alarm-gaps/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/wrapper-alarm-gaps` |
| `grep -rln 'deploy/' src/core src/lib \| grep -v '\.test\.ts$'` | 5 files (comments) → plan guard wrong (F1) |
| `grep -rlE "from ['\"](\.\./)+deploy/" src/core src/lib \| grep -v '\.test\.ts$'` | `src/core/manual/status.ts` only ✓ |
| `git diff --stat main -- Dockerfile .dockerignore` | empty ✓ |
| Code read: `mode_friday`, `friday_alerts`, `daily_alerts`, `mode_daily`, `mode_check`, `manual_path_line`, `stamp_line`, `step`, `ad-ops-root` `cmd_runs`, `runSend`, `effectiveRecipients`, `sendTestMail`, `describeDbError`, `runNotifyFailure`, Dockerfile stages | plan claims hold; Friday `WORST` raise only newly mails `recipients-ignored` |
| `grep -rln SUMMARISE_SETTINGS_ERE src deploy scripts` | three importers (F8) |
| Gate (lint, typecheck, Vitest, build, smoke, E2E) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-tdd wrapper-alarm-gaps phase 1`

## 5. Open

- `[human]` rows: 2.8 `FRIDAY_SENTENCE["recipients-ignored"]`, 3.6 `ADVISORY_SENTENCE["settings-lost"]`, 4.6
  `ADVISORY_SENTENCE["systemctl-unknown"]`, 4.7 `ADVISORY_SENTENCE["backup-stamp"]` (`src/core/run-notify-failure.ts`,
  DESIGN-GAP wording); 5.7 alarm policy (tokens, bounds, `settings-lost` escalation); post-ship 5.5 reinstall `deploy/`
  (runbook § 15, never Friday 05:00–09:15 Warsaw) and 5.6 first daily / Friday 2026-11-27 lines.
- `[reviewer]` 5.4: impl-review builds the image and runs `scripts/image-smoke.sh` (binding lesson).
- Known risks in `plan.md` `## Known risks`: `settings-lost` escalation, empty `is-enabled` for a missing unit, shorter
  `cmd_runs` daily tail, `SUMMARISE_SETTINGS_ERE` rename in Phase 3.
- Deferred: OB-230 (11-18) (`change.md`; Phase 5 writes it into `follow-ups/review-fixes.md` with `Trigger:`); retry
  count on `send: recipients=` (`src/core/settings/recipients.ts` `BUSY_RETRIES`).
- No lessons file in `context/foundation/`.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Verdict PROCEED, fixes applied in `plan.md` | RETHINK | every focus claim held in the code; findings were wording/command fixes | a claim of the plan contradicted by the code during tdd |
| 2 | OB-230 deferral accepted | requiring a read-only route | `:ro` mount fails the WAL open; `immutable=1` misses `-wal` pages; no address on any line today | a read-only engine mount on the alert container for another reason |
| 3 | Keep `settings-lost` feeding `settings-store-since`; add `[human]` 5.7 | narrowing the since-stamp to `settings-store` | OB-235 asks for escalation of an unattended store fault; the runbook names the marker removal | owner rejecting row 5.7 |
| 4 | Daily `systemctl-unknown` reads only the backup timer | adding a manual-path query to the daily run | smallest change; the check already covers the path unit | owner wanting manual-path state daily |
| 5 | Review run inline without a sub-agent | skill's one verification sub-agent | the risky claims sat in a handful of files already read | none |
| 6 | Triage decided in place (no AskUserQuestion) | interactive triage | unattended run (contract rule 1) | none |
