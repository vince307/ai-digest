# Portal and backup watch between deploys — Plan Brief

> Full plan: `context/changes/portal-backup-watch/plan.md`
> Research: `context/changes/portal-backup-watch/research.md`

## What & Why

Audit findings OB-15, OB-16, OB-28, OB-29 (plus OB-17): a hung portal stays `active`, an externally stopped portal goes
silently `inactive`, a backup timer disabled after setup makes the Friday check silent, and a failed home pull leaves
its cause only on the Pi. Each gets a receiver that ends in the existing alarm mail or in a line `ssh ad-ops runs`
shows, while planned stops and not-yet-set-up states stay silent.

## Starting Point

The portal unit restarts only on unclean exits (143 is a success), Docker records `unhealthy` but nobody acts on it,
`mode_check` reads no portal state and gates all backup checks on the timer being enabled, and `ad-backup` logs only
rejections under a tag `ad-ops runs` does not read.

## Desired End State

An external `docker stop` restarts the portal, `systemctl restart docker` is a silent planned restart, a hung server is
SIGKILLed by its own health command (exit 137 → restart + one mail, at most 5 an hour). The Friday check alarms on an
enabled portal that is not active/healthy/on the deployed image and on a backup timer disabled after a stamp exists.
`ad-backup` writes `pull: …` result lines the agent reads through `ad-ops runs`.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| OB-16 unit shape | `RestartForceExitStatus=143` + `PartOf=docker.service` | Only shape proven to restart after an external stop and keep planned stops silent | Research |
| OB-15 health receiver | `--init` + health command SIGKILLs the server after 3 failures, armed after first success, own 4 s timeout | Needs no JS in the hung process; reuses Restart=/OnFailure= | Research + Plan |
| Crash-loop mail volume | `StartLimitIntervalSec=3600`, burst 5 | Caps mails at 5+1 an hour; then `failed`, reported by the check | Plan |
| OB-17 check | Only for an enabled portal; re-read `starting`/`activating` up to 60 s | Silent before § 16, no false alarm during a restart | Plan |
| OB-28 | `not-enabled` alarms only after a backup or pull stamp exists | No Friday mail before § 17 | change.md |
| OB-29 lines | `pull: list/get/ack/store …`, `get` without `exec`, ack failure exit 3 | Result and cause on the server | Research |
| `ad-ops runs` | Second fixed read of `-t ad-backup`, last 10 `pull:` lines; rejections excluded | change.md condition fired; rejections carry client text | Plan |
| Smoke proof | SIGSTOP the server in the image smoke, expect exit 137 | `/proc`, uid and cap-drop can be proven only in the image | Plan |

## Scope

**In scope:** portal unit, wrapper `mode_portal`/`mode_check`, `image-smoke.sh` portal part, `ad-backup`, `ad-ops-root`
`cmd_runs`, their tests, runbook §§ 15–17, `AGENTS.md`, follow-ups.

**Out of scope:** new units/timers, `ad-deploy-root`, `prod-verify.sh`, `cmd_status`, `deploy/home/`, check cadence,
OB-33 mail intro, OB-18/19/20/26/30/31/34, never-enabled backup alarm (FU-1 rest), disabled-portal alarm, migrations.

## Architecture / Approach

Every alarm is "a unit enters `failed`" → `OnFailure=ai-digest-alert@` → `notify-failure`. The portal's kill path
ends in exit 137 of the portal unit; the check's new reads end in exit ≥ 1 of `ai-digest-check.service`; the pull's
cause goes to journald under `ad-backup`, which `cmd_runs` now reads with fixed argv and fixed prefixes.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. The portal supervises itself (tdd) | Forced restart, PartOf, `--init`, killing health command, smoke proof | amd64 emulation on the Mac currently broken → image job cannot prove it |
| 2. The check watches what was set up (tdd) | `portal=` line and `after-setup` backup alarm | False alarm during a restart at 09:15 (mitigated by re-reads) |
| 3. `ad-backup` leaves its result (tdd) | `pull:` lines, tar exit code, `runs` reads them | A logger failure breaking a pull (guarded, tested) |
| 4. Runbook, docs, follow-ups, seam sweep (impl) | §§ 15–17, AGENTS.md, follow-ups, `[human]` rows | — |

**Prerequisites:** Docker for the installer test, shellcheck and the native-arch proof (sandbox disabled).
**Estimated effort:** ~4 implement sessions, one per phase.

## Open Risks & Assumptions

- This Mac's amd64 emulation answers `exec format error` for every amd64 container (observed 2026-11-13, also without
  `--init`); the ship's `image` job depends on it.
- Server Docker version, `live-restore` and how upgrades restart dockerd are unknown (`[human]` row 4.10).
- New alarm mails go beyond PRD v1's literal "Brak alertów w czasie rzeczywistym" (`[human]` row 4.8).

## Success Criteria (Summary)

- A stopped or hung portal comes back by itself and a hang mails the maintainer; planned stops never mail.
- The Friday check alarms on a broken enabled portal and on a backup timer disabled after setup, and stays silent before setup.
- The agent sees the last pull results in `ssh ad-ops runs`.
