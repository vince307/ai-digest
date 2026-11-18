# Handoff — `silent-fallback-alarms` (slice fix:silent-fallback-alarms)

Written by the `/10x-plan` step: `plan.md` (5 phases, 4 `tdd` + 1 `e2e`) and `plan-brief.md` are written, and
`change.md` is `planned`. No product code has changed. The next agent must not get these wrong. Phase 3's gate runs
the full E2E suite, so Phase 3 itself must update the existing test „manual-run-state-visible: a request nobody picks
up …” (it now asserts the buttons are enabled). The settings grep in `daily_alerts` must sit BEFORE the
`((rc == 1)) || return 0` early return.

## 1. State

| | |
|---|---|
| Branch | `feat/silent-fallback-alarms`, cut from `main` at `4eebd99` |
| Commits | 3 (`af741e1` new, `4c3f894` research, plus this plan commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 35 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/silent-fallback-alarms/plan.md` | full plan with 5 phases: P1 error identity + settings read (tdd), P2 daily alarms `settings-store`/`pull-stamp` (tdd), P3 manual way out (tdd, full e2e yes), P4 path-unit visibility + seam sweep (tdd), P5 E2E way-out journey (e2e). Also `## Autonomous decisions` and `## Progress` |
| `context/changes/silent-fallback-alarms/plan-brief.md` | two-page brief with a key decisions table |
| `context/changes/silent-fallback-alarms/change.md` | frontmatter only: `status: preparing → planned` |
| `context/changes/silent-fallback-alarms/handoff.md` | this file |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `git branch --show-current` | `feat/silent-fallback-alarms` |
| Source re-read | `daily_alerts`, `mode_daily`, `stamp_line`, `mode_check`, `mode_manual` (oldest pick, `MANUAL_STALE_PAST=120`), `cmd_status`, `requestManualRun`, `NOT_PICKED_UP_MS`, `view`, `actionsDisabled`, the E2E not-picked-up test, fake pickup sort, `readSettingsState`, `effectiveSummariseConfig`, `describeDbError`, `StoreFault`, `settingsProps` log site |
| Earlier CI log lines cited by `(CI at ship)` row 4.9 | `.ci-local/4eebd995…/ops-check.log` contains `::: shellcheck (21 files)` and `ALL PASSED` |
| Success Criteria ↔ Progress mapping | 1:1 per phase (5/6/7/12/5 bullets = rows) |
| Driver / Full-e2e lines | 5 + 5 present under each `## Phase N:` |
| `metadata-guard.mjs inspect` / `mark-planned` | ok, `changed: true` |
| lint / typecheck / unit / build / smoke / e2e | not run: planning-only step, no code changed (baseline `4eebd99` inherited, unverified here) |

## 4. Next command

`/10x-plan-review silent-fallback-alarms`

## 5. Open

- `[visual]` row 3.6: „Ręczny przebieg” in 2 states (orphan with buttons enabled; after a second click „Czeka na serwer”), at 1280 and 400 px, in light and dark.
- `[human]` rows after the ship, which the orchestrator proves itself: 4.10 reinstall `deploy/` (runbook § 15), 4.11 `ssh ad-ops status` shows the four `manual_path*` keys, 4.12 the first daily run shows `run: mode=daily pull_ok=<N>h`.
- The home device's time zone is not in the repo; 30 h is correct for both zones and tolerates one missed pull.
- Rollback window: until the reinstall, production runs the old wrapper. With the new image and the old wrapper, one manual request can be dropped after a revived unit (plan Phase 3, Implementation Note).
- OB-178 (`bindUsage`, `src/core/usage/record.ts`) stays in the audit for the periodic batch.
- No lessons file exists in the foundation folder.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Daily stamp for the new reasons | advisory set `settings-store pull-stamp`: mail (exit 2), stamp still written | stamp only on `alert=no` | the stamp means the engine steps ran; withholding it adds a misleading Friday `daily_ok` stale line | owner wanting every daily alarm to trip the Friday stamp line |
| 2 | BUSY retry | `effectiveSummariseConfig`, 2 extra reads, no sleep, injected reader for tests | retry in `readSettingsState` | portal request paths are synchronous | a portal reader needing the retry |
| 3 | OB-166 | `fault: unknown` on `too_new`/`unreadable`; `/settings` log sites pass `{ error: state.fault }` | raw code string in the state | `describeDbError` keeps the `cmd_runs` tail shape | plan review finding the log sites out of scope |
| 4 | Settings cause in CLI | none (header unchanged) | extra `summarise:` cause line | header tests pin `settings=` last; mail plus the `/settings` tail suffice | owner asking for the cause in the mail |
| 5 | Manual pick order | newest valid request (wrapper and fake pickup) | oldest | the orphan is `stale` (120 s) by revival time; oldest-first drops the fresh request | plan review scoping the wrapper out |
| 6 | Path-unit visibility | check line and 4 status keys (incl. `manual_path_orphan`); no daily line | daily line; 3 keys | the portal shows the orphan at once; the orphan is the half systemd cannot show | owner wanting a daily mail |
| 7 | Status key position | after `portal_state` | before it | appending keeps every existing assertion | none expected |
| 8 | Phase cut | 5 phases (4 tdd, 1 e2e); docs ride with the phases; seam sweep in P4 | 6 with a docs phase | step prompt asks 5–6 coarse phases, docs folded in where natural | plan review asking a split |
| 9 | Existing E2E test | flipped in P3 (its full-e2e gate would fail otherwise); P5 adds the click journey | flip only in P5 | P3 touches rendered UI, so its gate runs the full suite | plan review moving the flip |
| 10 | Risk id for P5 | none in the test plan (predates S-08); cite OB-189, nearest #1 | invent an id | test plan has no manual-run risk | a test-plan update adding one |
| 11 | PRD deviation `[human]` row | none | add one | nothing contradicts the PRD's text; daily alarms are within the owner's 2026-11-18 slice decision (PRD Open Question 1 is non-blocking) | owner reading Open Question 1 as "alerts unchanged" |
| 12 | Interactive skill steps | skipped (complexity, questions, phase approval, clipboard) | ask | unattended run; answers from research, change.md, the step prompt | none |
