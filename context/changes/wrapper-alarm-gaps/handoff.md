# Handoff — `wrapper-alarm-gaps` (slice fix:wrapper-alarm-gaps, non-roadmap)

Written by the `/10x-research` step of run `2026-11-23-audit-fixes-2`: `research.md` settles a mechanism for all 16
findings and proposes six coarse phases; `change.md` is `preparing`. The next agent must not get wrong: OB-213's new
Friday reason only mails if `mode_friday` raises `WORST` to at least 1 whenever `RUN_REASONS` is non-empty (an old
image's `send` exits 0), and every new `sent`-line field goes between `response="…"` and ` rejected=<n>` so
`SENT_REJECTED_ERE` still matches. Cite audit ids with their date ((11-18), (11-23e)).

## 1. State

| | |
|---|---|
| Branch | `feat/wrapper-alarm-gaps`, cut from `main` at `a3d0cd7` |
| Commits | two: `docs(wrapper-alarm-gaps): change identity (autonomous run)`, `docs(wrapper-alarm-gaps): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by the research skill's `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | none yet (no `plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/wrapper-alarm-gaps/research.md` | source-backed findings per audit id, marker placement, OB-213 rule, field orders, image impact, fixtures pattern, proposed phases P1–P6 |
| `context/changes/wrapper-alarm-gaps/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/wrapper-alarm-gaps/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/wrapper-alarm-gaps` |
| sources read | `deploy/systemd/ai-digest-run.sh` (`record_run`, `step`, `daily_alerts`, `friday_alerts`, `only_advisory_reasons`, `mode_daily`, `mode_friday`, `mode_check`, `stamp_line`, `deploy_line`, `manual_path_line`, `mode_manual`, `mode_alert`, `alert_container`), `deploy/ops/ad-ops-root` `cmd_runs`, `deploy/engine-line-fixtures.ts`, systemd timer/path/service units, `Dockerfile`, `.dockerignore`, `src/core/{run-send,run-test-mail,run-notify-failure,run-summarise,run-record-run,cli}.ts`, `src/core/settings/{recipients,test-mail,effective}.ts`, `src/core/db/settings.ts`, `src/core/portal/log.ts`, `src/lib/client-error.ts` `NAME` |
| `metadata-guard.mjs inspect` / `mark-researched` | ok, `changed: true` |
| Gate | not run (docs-only step; no code changed) |

## 4. Next command

`/10x-plan wrapper-alarm-gaps`

## 5. Open

- Plan decisions listed in `research.md` § Open Questions: token names and the advisory set (`settings-lost`, `systemctl-unknown`, `backup-stamp` advisory; `recipients-ignored`, `settings-store-repeat` alarming), optional retry count on `send: recipients=`.
- Advisory parity: `only_advisory_reasons` in `ai-digest-run.sh` and `ADVISORY_REASONS` in `src/core/run-notify-failure.ts` must change in the same phase (test "the bash advisory set equals ADVISORY_REASONS").
- Image: core phases change the image but need no `Dockerfile`/`.dockerignore` edit as long as new grammar extends `deploy/engine-line-fixtures.ts` (a NEW `deploy/*-fixtures.ts` imported by a `src/core` test needs a `COPY` in the `portal-build` stage and a `!deploy/<file>` whitelist line). impl-review builds the image and runs `scripts/image-smoke.sh` (binding lesson).
- OB-230 needs `alert_container` to mount `$APP_DIR/root:/srv/ai-digest` read-write (WAL; a `:ro` mount would mask nothing).
- DESIGN-GAP proposals (six mail sentences in `change.md`) become `[human]` rows in the plan; already-accepted copy stays.
- Post-ship: Claude reinstalls `deploy/` after the verified deploy, never Friday 05:00–09:15 Warsaw.
- No lessons file in `context/foundation/`.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Markers (OB-219 `settings-configured`, OB-213 `recipients-configured`, OB-235 `settings-store-since`) as wrapper stamp files under `$APP_DIR` | `runs.db` N-of-7 reader; columns in `settings.db` | `mode_check` has no `runs.db` reader (only `record_run` writes); a reader is a new CLI command plus a container inside the 600 s check budget; stamps follow `last-record-failed` and survive a lost `data/` | an existing cheap `runs.db` read command appearing in the engine |
| 2 | OB-213: marker or `root/data/settings.db` presence + `sent` line + no `^send: recipients=` line → `recipients-ignored`, and raise `WORST` on any Friday reason | detecting pre-S-09 by sha; relying on `older-image` | wrapper survives rollbacks; the check runs after the send and names only the image; without raising `WORST` the reason mails nothing | owner preferring a sha list of pre-S-09 images |
| 3 | OB-238 via wrapper `run:` lines `settings_fault=`/`store_fault=` | `cmd_runs` passing `summarise:`/`send:` heads | no `ad-ops-root` change; reasons lines are `$`-anchored for the mail parser | owner wanting the raw engine lines in `ssh ad-ops runs` |
| 4 | OB-220 orphan threshold 1800 s while active | 60 s everywhere | a running manual service (`TimeoutStartSec=25min`) legitimately delays a second request; the check's lock does not | a manual service timeout change |
| 5 | OB-228 daily reads `last-backup-ok` (30 h, advisory) | Pi script change | server stamp distinguishes a stall (backup 03:30, daily 05:00); no device copy | backup schedule moving after the daily run |
| 6 | Research step used no sub-agents | 2–4 parallel workers (skill default) | the questions converge on two files (wrapper, core recipients/settings); local reading kept anchors exact | a wider scope |
| 7 | Research anchors use symbols, not `file:line` | skill's `file:line` format | run contract hard rule | none |
