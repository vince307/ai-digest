# Handoff — `engine-store-faults` (slice fix:engine-store-faults)

Written by the `/10x-plan` step of run `2026-11-23-audit-fixes`. `plan.md` (3 phases, all `tdd`, all `Full e2e in phase
gate: no`) and `plan-brief.md` are written; nothing is implemented. The next agent must not get wrong: every tail is
` | <Name>[ <CODE>]` from `describeDbError` (`src/core/portal/log.ts`), never `fatal.ts` `describeError`, and the wrapper
EREs are proven through the one shared module `deploy/engine-line-fixtures.ts` (new, Phase 1), not literals per test.

## 1. State

| | |
|---|---|
| Branch | `feat/engine-store-faults`, cut from `main` at `c37fc20` |
| Commits | 3 on the branch after this step's commit: change identity, research, `docs(engine-store-faults): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 24 (`grep -c '^- \[ \]' plan.md`): 17 automated, 7 manual |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/engine-store-faults/plan.md` | full plan: 3 phases with `Driver`/`Driver why`/`Full e2e` lines, rollback-safety table as fixture test rows, `## Autonomous decisions`, `## Progress` |
| `context/changes/engine-store-faults/plan-brief.md` | two-page brief |
| `context/changes/engine-store-faults/change.md` | frontmatter `status: planned`, `updated` (body unchanged) |
| `context/changes/engine-store-faults/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/engine-store-faults` |
| spot reads at `ceda813`: `sendTestMail`, `runTestMail`, `sendTestMailAction`, `readSettingsState` (`fault` on both states), `guardStore` (invented codes), summarise header builder, `runSend` line, `INTRO`/subject of `run-notify-failure.ts`, `mode_friday`, `friday_alerts`, `only_advisory_reasons`, `check_fail`, `cmd_runs` `for spec` line, `describeDbError` | match `research.md` |
| `scripts/ci-local.sh --log c37fc20300e0fd61f9006f9812d39916a15a5f42 ops-check` | prints `::: shellcheck (21 files)` and `ALL PASSED` (log reused from `ef4a9bf`) — cited by row 3.8 |
| `metadata-guard.mjs inspect` / `mark-planned` | change.md `preparing` → `planned` |
| plan structure check | each `## Phase N:` body starts with `Driver:`, `Driver why:`, `Full e2e in phase gate: no`; Success Criteria map 1:1 to Progress rows (P1 6+1, P2 5+2, P3 7+3) |
| lint / typecheck / unit / build / smoke / e2e | not run: docs step (contract: no builds, servers or suites); baseline inherited, unverified: `c37fc20` lint OK, typecheck OK, unit 183 files / 3331 tests, build OK, smoke OK, e2e 109 passed |

## 4. Next command

`/10x-plan-review engine-store-faults`

## 5. Open

- Manual rows (human checklist): 2.6 `[human]` owner accepts the advisory subject „AI Digest — ostrzeżenie: <tokeny>
  (dzienny run wykonany)”, intro and four reason sentences (`src/core/run-notify-failure.ts`); 3.10 `[human]` post-ship
  reinstall of `deploy/` (orchestrator, runbook § 15) and, after Friday 2026-11-27, `ssh ad-ops runs` shows
  `run: mode=friday alert=`. Reviewer rows 1.7, 2.7, 3.8 (CI at ship), 3.9.
- Phase 3 needs Docker with the sandbox disabled (shellcheck, `install-ops.test.sh`).
- Follow-ups to write in Phase 3 (`follow-ups/review-fixes.md`): OB-221 escalation half deferred (stamp variant);
  `run-settings.ts` `show` tail and BUSY `guardStore` → `settings_save=busy`; closed: ob158 #4, portal-backup-watch 1,
  F4; F5 not fired.
- No `DESIGN-GAP` (mail copy is not a kit screen; owner acceptance row 2.6 instead). No lessons file exists.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | 3 phases, all `tdd` | 4–5 phases (separate docs/ops phase); an `e2e` phase | each phase has a failing-test home; seam sweep rides the last phase as the contract requires | plan review asking the `deploy/` diff isolated |
| 2 | `Full e2e in phase gate: no` for all | `yes` for Phase 1 (it edits a Server Action) | the action's returned form state is unchanged; only its journal line changes; row 1.7 checks it | review finding a form-state change |
| 3 | Shared `deploy/engine-line-fixtures.ts` (EREs verbatim, alert-line patterns, `OLD_IMAGE_LINES`/`NEW_IMAGE_LINES`) | literals per test | one definition for both sides, precedent `READINESS_FIXTURES`; makes the image × wrapper table executable | a simpler equivalent proof |
| 4 | Advisory copy and Friday sentences as in plan Phase 2 | unchanged subject | research proposal; Polish, tokens English; no kit source → `[human]` row 2.6 | owner wording |
| 5 | Research decisions 2–10 (tail position, no `recipients=` on catch, CLI uncapped, escalation deferred, OB-229 folded, split tail, no Friday `--alert`, status-2 rule) carried unchanged | re-deciding | settled with evidence in `research.md` | their own reversal conditions (research handoff at `ceda813`) |
| 6 | Skill's interactive steps (complexity, questions, phase approval, clipboard) skipped; roadmap untouched | asking | unattended run; non-roadmap change | none in this run |
