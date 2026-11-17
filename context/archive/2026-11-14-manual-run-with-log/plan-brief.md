# Manual run with log (M-2 S-08) — Plan Brief

> Full plan: `context/changes/manual-run-with-log/plan.md`
> Research: `context/changes/manual-run-with-log/research.md`

## What & Why

The owner starts a fetch or a digest build from the dashboard and sees its state and log; a manual run never runs
beside a scheduled one, and the portal says why it was refused (PRD FR-012, FR-015, precedence rule). It is the first
portal action that makes the engine write, so the server half goes live only through maintainer steps after the
verified backups of runbook § 17.

## Starting Point

Engine runs start only from root systemd units through `ai-digest-run.sh`, under one `flock` on `.run.lock`. The
portal container has no Docker, no systemd, no secrets and no way to start a run; S-02 left a dashboard with the
scheduled run history (`runs.db`) and no live "running" state (follow-up #3).

## Desired End State

„Pobierz teraz” / „Zbuduj digest teraz” on `/` write one empty request file; a root path unit runs `ai-digest-run
manual`, which runs the same engine command through `step` or refuses with a fixed reason, and writes a state line and
a bounded, masked log the portal reads read-only. The dashboard shows queued → running → done / partial / failed /
refused, reconnects on reload, disables both buttons while anything runs (also a scheduled run), and `ssh ad-ops runs`
shows manual runs. No migration anywhere.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Trigger | Root `ai-digest-manual.path` on a root-owned spool, uid-1000 `requests/`, name-only intake | Root never opens a byte the portal wrote; uid 1000 cannot swap the parent | Research |
| Exclusion | Refuse (`flock -n`), never wait | A waiting request would hold across a scheduled run blind | change.md / Research |
| Start window, cooldown | 20 min (fetch) / 10 min (build) before any timer; 5 min cooldown | Backup/check lock waits are shorter than a manual fetch's ~930 s hold; bounds a compromised portal | Research / Plan |
| History | Newest 10 state files, no `runs.db` 0002 | A 0002 breaks the runs panel and `record-run` after rollback | Research |
| Log | 400 lines / 64 KiB, printable only, `secrets.env` values and URL userinfo masked by root | The log now reaches an internet-facing page | Research |
| Mail | Only wrapper failures (exit 3); engine outcomes and refusals exit 0 into the state file, no `SuccessExitStatus=` (plan review F5) | The owner watches the portal when a manual run fails; a usage exit is never hidden | Plan / plan review |
| Enabling | With § 17 backups running (live since 2026-11-14: a check, no longer a parking reason) | Engine writes the owner triggers count as portal-caused writes | change.md, re-review 2026-11-17 |
| Build copy | „Budowanie zapisuje digest bieżącego tygodnia. Wysyłka wymaga osobnej akcji.” | `build-digest` writes the real week file, not a preview | Plan (DESIGN-GAP 4) |
| Scheduled run visible | The wrapper's existing `root/data/run-active`, read by `runActiveMarker` (moved to `src/core/status/run-active.ts`); a manual run does not write it | One marker, one reader; closes S-02 follow-up #3; chat stays available during a manual run (no Claude call) | Re-review 2026-11-17 F1 (replaces `state/scheduled`) |
| Spool path in the portal | `AI_DIGEST_MANUAL_DIR`, else `dirname(engineRoot)/manual`; never created by the portal | E2E without touching the `webServer` entry | Plan |
| Live updates | Session-checked `GET /api/manual-run` polled every 2 s | One client leaf, no long-lived connection | Plan |
| Phases | Five: tdd, impl, tdd, impl, e2e | Root side and portal side each provable alone | Plan |

## Scope

**In scope:** wrapper `manual` mode; two units, installer dirs, portal mounts, `cmd_runs`, runbook § 18;
container proof (real `flock`, hostile spool); `src/core/manual/`; Server Action, polling route, dashboard section;
E2E seed spool, fake pickup, specs; follow-ups #3 and #8.

**Out of scope:** other manual kinds, arguments or a queue; `runs.db`/`portal.db`/engine migrations; mail on manual
engine failure; installing, enabling or triggering anything on the server; test-plan/test-stack edits.

## Architecture / Approach

Portal Server Action → `O_EXCL` empty file `requests/<kind>.<epoch>-<hex32>` → `ai-digest-manual.path`
(`DirectoryNotEmpty=`) → `ai-digest-run manual`: validate tree and names, empty `requests/`, cooldown, timer window,
`flock -n`, `step <kind>`, write `state/<id>.state` + `<id>.log` → portal reads `state/` (mounted read-only) through
`readManualStatus`, polled by a client leaf. One grammar, fixed in `deploy/manual-fixtures.ts`, shared by the wrapper
test, the portal parser and the E2E fake pickup.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Wrapper `manual` mode (tdd) | Intake, refusals, state/log, masking, retention, `lock_nowait`, shared fixtures | A secret or a followed symlink — planted-secret and symlink cases |
| 2. Server wiring (impl) | Units, installer, mounts, `cmd_runs`, runbook § 18, Linux container proof | Real `flock -n` and owners only provable in the container |
| 3. Portal core (tdd) | Writer, strict parser, outcomes, staleness, `runActiveMarker` move; test-side fake pickup (plan review F7) | Parser drifting from the wrapper — fixtures shared |
| 4. Dashboard + seed + seam sweep (impl, e2e yes) | Action, route, client leaf, DESIGN-GAP copy, empty spool in the seed, AGENTS.md | Route data without a session — 401 probe |
| 5. Manual-run E2E (e2e) | `manual-run-state-visible`, `manual-run-only-after-login` | Specs copying literals instead of fixtures |

**Prerequisites:** S-02 shipped (main `f78356f`); E2E on; Docker for the container test and shellcheck.
**Estimated effort:** five phase steps of one agent each; the server half is maintainer work after § 17.

## Open Risks & Assumptions

- `PROVABLE IN RUN: no`: path unit firing, lock vs a live timer, the live log are `[human]` rows (2.8, 2.9, 5.6, 5.7).
- `systemctl show --timestamp=unix` must print `@<epoch>` on the server, else every manual run is refused
  `schedule-unknown` (fail closed).
- A timer catching up after boot can still meet a running manual fetch (backup/check could die `lock busy`); rare.
- Window, cooldown, bounded log, newest-10 history, no mail and the § 17 ordering go beyond the literal PRD/kit:
  `[human]` 5.8; DESIGN-GAP copy 1–6: `[human]` 4.11.

## Success Criteria (Summary)

- The owner starts a fetch or a build from the dashboard and follows it to its result and log, also after a reload.
- A request during or just before a scheduled run is refused with a visible reason; a scheduled run is never delayed.
- Nothing about manual runs is visible or writable without a session; no secret reaches the log.
