# Handoff — `wrapper-alarm-gaps` (slice fix:wrapper-alarm-gaps, non-roadmap)

Written by the `/10x-new` step of run `2026-11-23-audit-fixes-2`: the change folder exists with `change.md`
(status `new`), the 16 contract findings checked against the repo at `a3d0cd7`. The next agent must not get wrong:
audit ids repeat across reports — always cite them with the report date ((11-18) or (11-23e)), and every line change
keeps fixed words, counts, positions and ` | Name CODE` only, never an address or a message.

## 1. State

| | |
|---|---|
| Branch | `feat/wrapper-alarm-gaps`, cut from `main` at `a3d0cd7` |
| Commits | one: `docs(wrapper-alarm-gaps): change identity (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | none yet (no `plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/wrapper-alarm-gaps/change.md` | identity, verbatim source, finding table (16 in scope, 0 fixed, 0 dropped), migration (none expected), `deploy/` (yes, reinstall after deploy), DESIGN-GAP proposals, follow-up scan, target, phase cut, autonomous decisions |
| `context/changes/wrapper-alarm-gaps/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/wrapper-alarm-gaps` |
| finding re-check | read in this step: `deploy/systemd/ai-digest-run.sh` (`daily_alerts`, `friday_alerts`, `mode_daily`, `mode_friday`, `manual_path_line`, `mode_check`, `deploy_line`), `deploy/ops/ad-ops-root` `cmd_runs`, `deploy/home/ai-digest-pull.sh` ack, `src/core/run-send.ts`, `src/core/run-notify-failure.ts`, `src/core/settings/{effective,recipients,test-mail}.ts`, `src/core/portal/log.ts` `describeDbError`, `deploy/README.md` Adresy digestu paragraph |
| Gate | not run (docs-only step; no code changed) |

## 4. Next command

`/10x-research wrapper-alarm-gaps`

## 5. Open

- Research items (from `change.md`): how the wrapper knows a list is stored without opening `settings.db` (OB-213); the configured-store marker (OB-219); orphan threshold while active vs the check's lock (OB-220); field order on `send: … sent` for `rejected_idx=`/`list_missed=` vs the `friday_alerts` regex (OB-214, OB-222); `settings_retry=` position vs the `settings=` grep and `settingsFaultTail` (OB-225); repeat reader for `settings-store` (OB-235); `run:` code copy vs `cmd_runs` pass-through (OB-238); cause-walk bound (OB-241); alert container access to `settings.db` (OB-230); server-side backup freshness in daily (OB-228).
- DESIGN-GAP proposals (mail sentences, `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE`, `ADVISORY_SENTENCE`, `INTRO`): six listed in `change.md` § New user-facing Polish sentences; each becomes a `[human]` row in the plan.
- Post-ship: Claude reinstalls `deploy/` after the verified deploy, never Friday 05:00–09:15 Warsaw.
- Follow-ups: engine-store-faults „OB-221 escalation half” (= OB-235) and „`alert=no reasons=recipients-store`” (via OB-243) fire here; others recorded in `change.md` as not fired or deferred.
- No lessons file exists in `context/foundation/`.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Next step `/10x-research` | `/10x-plan` (skill default), `/10x-frame` | step prompt fixes it; mechanism choices need proof against the wrapper greps | none: fixed by the run |
| 2 | Skip roadmap edits | roadmap lookup | non-roadmap fix; step prompt | owner turning it into a roadmap slice |
| 3 | OB-213 (11-18) in scope (recipients half) | „already fixed” by `older-image` | that alarm names the image, not the narrowed recipients | research showing the Friday run alarms on an older image itself |
| 4 | OB-228 (11-18) server side | Pi script change | Pi change needs a manual device copy | server signal unable to tell a stall from a normal night |
| 5 | Markers as wrapper files, no migration | schema in `settings.db`/`runs.db` | previous-image tolerance; stamps already exist | a cheap existing `runs.db` reader (still no migration) |
| 6 | Per-step env files (automatic-friday-run 13(d)) deferred | in scope | not an alarm gap | it rides on an edited `step` line at no extra risk |
| 7 | Mail sentences as DESIGN-GAP proposals | final copy | contract: new user-facing sentences need the owner | owner pre-accepting wording |
