---
date: 2026-11-13T09:21:53+0100
researcher: Claude (autonomous run 2026-11-13-obsfix-s01, research step)
git_commit: fde9b46a33eb1dfcf7cbd4b4d203d82fdb9a6ccc
branch: feat/portal-backup-watch
repository: ai-digest
topic: "portal-backup-watch: settle OB-16's premise, give portal health a receiver (OB-15/OB-17), make the backup watch survive a disable (OB-28), log ad-backup's causes on the server (OB-29)"
tags: [research, deploy, systemd, docker, portal, backup, observability]
status: complete
last_updated: 2026-11-13
last_updated_by: Claude (autonomous run 2026-11-13-obsfix-s01)
---

# Research: portal-backup-watch

**Date**: 2026-11-13T09:21:53+0100
**Researcher**: Claude (autonomous run 2026-11-13-obsfix-s01)
**Git Commit**: fde9b46a33eb1dfcf7cbd4b4d203d82fdb9a6ccc
**Branch**: feat/portal-backup-watch
**Repository**: ai-digest

## Research Question

Derived from `context/changes/portal-backup-watch/change.md` (no human asked; unattended run):

1. **OB-16 premise.** What exit code does the foreground `docker run` client (as `ai-digest-run.sh` `mode_portal`
   `exec`s it) return when the container is stopped by `docker stop`, by a dockerd stop/restart, or killed? How do
   `SuccessExitStatus=`, `Restart=`, `PartOf=`/`BindsTo=docker.service`, `RestartPreventExitStatus=`,
   `RestartForceExitStatus=` and `OnFailure=` interact for each case on the server's systemd (Ubuntu 24.04, systemd 255)?
2. **OB-15.** How can Docker's health status drive a restart or an alarm (Docker has no native restart on
   `unhealthy`), and which option keeps a planned `systemctl stop`/deploy `try-restart` silent?
3. **OB-17 / OB-28 / OB-29.** Where in the code each fix lands, what the tests prove today, how the plan proves the
   fix, and whether change.md's open "would change" conditions fire.
4. A coarse phase shape for `/10x-plan`.

## Summary

- **The audit's OB-16 mechanism is half right.** Empirically (Docker 29.1.3): `docker stop`, `docker kill -s TERM`,
  a SIGTERM to the client and an in-container `kill -TERM 1` all make the client exit **143**; with today's unit
  (`SuccessExitStatus=130 143` + `Restart=on-failure`) systemd 255 ends `inactive (dead)`, `Result=success`, no
  restart, no `OnFailure=` — **silent, as the audit says**. But a **dockerd stop/restart or crash makes the client
  exit 125** (6/6 repetitions, plus the live-restore and SIGKILL variants), which is an unclean exit: today that path
  **restarts the portal and fires `OnFailure=` (a spurious mail)**, it is not silent. The audit's alternative fix
  `Restart=always` + `RestartPreventExitStatus=143` is **no fix**: for exit 143 it behaves exactly like today
  (empirical case 3).
- **What works for OB-16 (empirical, systemd 255):** `RestartForceExitStatus=143` (keeping `SuccessExitStatus=130 143`)
  restarts after an external SIGTERM/`docker stop`, while a planned `systemctl stop` and `systemctl restart` stay
  `Result=success`, no extra restart, no `OnFailure=`. `PartOf=docker.service` (with the existing
  `After=docker.service`) turns `systemctl restart docker` into a planned portal restart (no 125, no mail); a
  `systemctl stop docker` + `start docker` leaves the portal `inactive` (PartOf does not propagate start), and
  `BindsTo=` is worse (stops with docker, never comes back). So PartOf needs the check-side backstop (OB-17).
- **`OnFailure=` fires on every failed run, also before each auto-restart**, on systemd 255 (empirical: 3 auto-restarts
  + final start-limit failure = 4 triggers). The man page only says "when this unit enters the failed state". The
  audit's "1× through `OnFailure=`" for the start crash-loop is understated (several triggers; whether they collapse
  into fewer mails while `ai-digest-alert@` is still running was not measured).
- **Health (OB-15):** Docker never acts on `unhealthy` (Dockerfile reference: it only records the status and emits a
  `health_status` event; empirical: 10 failing probes, `status=running restarts=0`). From inside the container the
  health command **cannot** produce a non-success exit without `--init`: PID 1 ignores an in-namespace SIGKILL
  (empirical J5, case F), and SIGTERM/SIGINT give 143/130 — success, and useless against a hung event loop because
  Next's handler (`node_modules/next/dist/server/lib/start-server.js`, `cleanup`) runs on that loop. **With `--init`**
  (`docker-init` as PID 1, node as its child) the health command can SIGKILL node → client exits **137** (empirical
  J4, native arm64 image) → `Restart=on-failure` restarts and `OnFailure=` mails; a planned stop still yields 143
  (J2, J3). The other receiver is host-side: `mode_check` reads `portal_health` (OB-17), only on its Friday cadence.
- **OB-28** fix lands in `ai-digest-run.sh` `mode_check`'s `else` branch: alarm (`live=1`) when the timer is not
  enabled but `$APP_DIR/last-backup-ok` or `$PULL_STAMP` exists. The existing test "timer not enabled … exit as today
  even with no stamps" stays the "never set up" guard.
- **OB-29:** `ad-backup` lines tagged `ad-backup` are **not readable through `ad-ops runs`** (`ad-ops-root` `cmd_runs`
  reads only `journalctl -t ai-digest-run` lines matching `^run: mode=(daily|friday|check|backup|alert) `). change.md's
  condition for pulling the `ad-backup` tag into `runs` therefore **fires** (see Open Questions / plan choice).

## Detailed Findings

### 1. OB-16: the `docker run` client exit code (empirical + doc)

Doc: Docker "Running containers" § Exit status — "Exit code `125` indicates that the error is with Docker daemon
itself … Any exit code other than `125`, `126`, and `127` represent the exit code of the provided container command"
(https://docs.docker.com/engine/containers/run/). "By default, when the Docker daemon terminates, it shuts down
running containers" (https://docs.docker.com/engine/daemon/live-restore/). Next: `start-server.js` `cleanup` calls
`process.exit(143)` on SIGTERM and `process.exit(130)` on SIGINT (Next 16.4.6 in `node_modules`).

Empirical A–H (host Docker 29.1.3, image `ai-digest:local` = the real portal `server.js`, flags as `PORTAL_FLAGS`,
foreground `docker run --rm`; script kept in the step's scratchpad, not in the repo):

```
case A: docker stop                         client rc=143
case B: docker kill -s TERM                 client rc=143
case C: docker kill (SIGKILL)               client rc=137
case D: SIGTERM to the docker client        client rc=143   (= what `systemctl stop` sends the main PID)
case E: inside the container kill -TERM 1   client rc=143
case F: inside kill -KILL 1                 after 3 s: running=true (ignored), then docker stop rc=143
case G: health-cmd 'exit 1', 1 s, retries 2 status=running health=unhealthy failing=10 restarts=0
```

Empirical dockerd (throw-away `docker:29-dind`, nested dockerd 29, a busybox stand-in that `exit 143`s on TERM):

```
case dockerd SIGTERM, default opts:   client rc=125  "Error waiting for container: Canceled: grpc: the client connection is closing: context canceled"
case dockerd SIGTERM, --live-restore: client rc=125  "error waiting for container: unexpected EOF"   (container still Up after dockerd start)
case dockerd SIGKILL (crash):         client rc=125  "error waiting for container: unexpected EOF"
rep 1..6 (default opts, SIGTERM):     client rc=125 every time
```

Verdict: the audit's "`docker stop` → 143 → silent" holds; "restart dockerd → 143" does not (125). Caveat: the
server's Docker version was not read (no `ad-ops` command prints it); the dockerd result is from Docker 29 nested.

### 2. OB-16: systemd 255 interaction (empirical + doc)

Doc (systemd 255, https://www.freedesktop.org/software/systemd/man/255/systemd.service.html):
`Restart=` — when "the death of the process is a result of systemd operation (e.g. service stop or restart), the
service will not be restarted"; `on-failure` restarts on unclean exit codes/signals, timeouts, watchdog.
`SuccessExitStatus=` — listed codes "will be considered successful termination". `RestartPreventExitStatus=` —
"will prevent automatic service restarts, regardless of … `Restart=`". `RestartForceExitStatus=` — "will force
automatic service restarts, regardless of … `Restart=`". systemd.unit(5) 255: `OnFailure=` — "activated when this unit
enters the 'failed' state"; `PartOf=` — "When systemd stops or restarts the units listed here, the action is
propagated to this unit" (one-way); `BindsTo=` — "if the unit bound to is stopped, this unit will be stopped too";
units with `Restart=` that reach the start limit "are not attempted to be restarted anymore".

Empirical (throw-away `ubuntu:24.04` with systemd 255.4-1ubuntu8.18 as PID 1; stand-in main process
`sh -c 'trap "exit 143" TERM; …'`, confirmed `code=exited, status=143` — without `SuccessExitStatus` it fails with
`Result=exit-code ExecMainStatus=143`; every test unit has `OnFailure=mark@%n.service`, `RestartSec=1`,
`StartLimitBurst=3`/`IntervalSec=60`):

```
1. today's portal (Restart=on-failure, SuccessExitStatus=130 143), external SIGTERM → 143:
     ActiveState=inactive Result=success NRestarts=0, OnFailure marks: 0          ← OB-16 silent path, confirmed
2. + RestartForceExitStatus=143, external SIGTERM:  active/running NRestarts=1, marks 0
     planned systemctl stop:                        inactive Result=success, marks 0
     planned systemctl restart:                     active/running NRestarts=0, marks 0
3. Restart=always + RestartPreventExitStatus=143, external SIGTERM:
     inactive Result=success NRestarts=0, marks 0                                ← audit's alternative = no change
4. exit 125 (dockerd gone), Restart=on-failure, burst 3/60 s:
     failed Result=exit-code NRestarts=3, marks 4 ("Failed with result 'exit-code'" logged before each "Scheduled restart")
5. PartOf=dep + After=dep: systemctl restart dep → active/running, main pid changed, marks 0
     systemctl stop dep; systemctl start dep → inactive/dead after both, marks 0
6. BindsTo=dep: stop dep → inactive; start dep → still inactive; dep SIGKILLed → inactive; marks 0
```

Consequences for the portal unit (`deploy/systemd/ai-digest-portal.service`):

| Event | Today | + `RestartForceExitStatus=143` | + `PartOf=docker.service` |
|---|---|---|---|
| `systemctl stop` / deploy `try-restart` (`ad-deploy-root` `portal_restart`) | 143, success, silent | unchanged (case 2) | unchanged |
| `docker stop` / `docker kill -s TERM` / external SIGTERM | 143, **inactive, silent** (OB-16) | restarts, silent | — |
| `docker kill` (SIGKILL) | 137 → restart + `OnFailure=` mail | same | same |
| `systemctl restart docker` | 125 → restart + **spurious mail** (resolve_tag may also die with exit 3 while dockerd is down, more restarts) | same | planned stop + start, silent (case 5) |
| `systemctl stop docker` then `start docker` | 125 → restart attempts while dockerd is down, likely start-limit `failed` + mail | same | portal stopped as planned, **stays inactive, silent** (case 5) → needs OB-17 |
| dockerd crash | 125 → restart + mail (correct) | same | same |

### 3. OB-15: giving health a receiver

- Doc: Dockerfile reference HEALTHCHECK — "After a certain number of consecutive failures, it becomes `unhealthy`";
  "When the health status of a container changes, a `health_status` event is generated" — no restart or other action
  (https://docs.docker.com/reference/dockerfile/). `docker run --restart` acts only on container exit.
- Today: `mode_portal` (`deploy/systemd/ai-digest-run.sh`) passes `--health-cmd "node -e '$health_js'"`, interval 30 s,
  retries 3; readers are only `ad-deploy-root` `portal_restart` (reports, never fails), `ad-ops-root` `portal_state`
  (on request), `scripts/prod-verify.sh` (post-deploy). Audit OB-15 holds.
- Empirical, native-arch stand-in (`node:22-bookworm`, a node server whose SIGTERM handler exits 143 like Next):

```
J1 no --init: docker stop                         client rc=143
J2 --init: pid1=docker-init child=node; docker stop client rc=143
J3 --init: SIGTERM to the client (systemctl stop) client rc=143
J4 --init: health-cmd SIGKILLs the node child      client rc=137
J5 no --init: health-cmd kill -KILL 1             running=true health=healthy (signal ignored), then stop rc=143
```

  (The same `--init` test on the amd64 `ai-digest:local` image under emulation fails on this arm64 Mac with
  `[FATAL tini (7)] exec node failed: Exec format error` — a host artefact; the server is amd64. `scripts/image-smoke.sh`
  in the `image` CI job would exercise `--init` on the real image.)

Options:

| Option | Mechanism | Planned stop silent? | Hung loop covered? | Cost |
|---|---|---|---|---|
| (a) `--init` + health-cmd kills node after N consecutive failed probes (counter in the writable `/tmp` tmpfs) | exit 137 → `Restart=on-failure` → `OnFailure=` mail per kill (case 4 pattern), start limit → `failed` | yes (J2/J3: 143) | yes (SIGKILL needs no JS) | `PORTAL_FLAGS` + `--init` must change in `scripts/image-smoke.sh` `portal_flags` too (a test compares them); health js grows |
| (b) health-cmd sends SIGTERM to PID 1 + `RestartForceExitStatus=143` | 143 → forced restart, no mail | yes | **no**: Next's handler runs on the hung loop | small, but blind to the very case OB-15 names |
| (c) `mode_check` reads health at `portal=enabled` (OB-17) | check exit ≥ 1 → `OnFailure=` of `ai-digest-check.service` → mail | yes if gated on `is-enabled` and tolerant of `starting`/`activating` | detection only, weekly (Fri 09:15), no restart | same edit as OB-28 |
| (d) new watch timer (`portal-watch`, every few minutes) | host restart + alarm | yes with the same gate | yes | an 11th unit (`units.test.ts` "exactly the ten units", `install-ops.sh` list, runbook), another enable step for the maintainer |

Recommendation for the plan: (a) for restart + immediate alarm, plus (c) as the backstop that also catches the states
(a) cannot (`failed` after the start limit, `inactive` after `stop docker`/`start docker`, wrong tag). (d) is out of
proportion for a portal that is not yet enabled; (b) does not cover a hang.

### 4. OB-17 / OB-28 in `mode_check`

- `ai-digest-run.sh` `mode_check`: backup block gated by `systemctl is-enabled ai-digest-backup.timer` == `enabled`;
  else only `echo "run: mode=check backup=not-enabled"` (OB-28 confirmed). No portal read at all (OB-17 confirmed).
- OB-28 shape: in the `else` branch, if `[[ -e "$APP_DIR/last-backup-ok" || -e "$PULL_STAMP" ]]` (setup happened) print
  e.g. `run: mode=check backup=not-enabled after-setup` and set `live=1`; a removed unit file makes `is-enabled` answer something other than
  `enabled` (stdout output for a missing unit not verified here), so it falls into the same branch. Before § 17 both stamps are absent → silent (FU-1 stays open).
- OB-17 shape: when `systemctl is-enabled ai-digest-portal.service` == `enabled`, require `is-active` == `active`,
  `docker inspect -f '{{.State.Health.Status}}' ai-digest-portal` == `healthy` and `{{.Config.Image}}` ==
  `$IMAGE:$TAG` (TAG from `resolve_tag`, already called at the top of `mode_check`); otherwise `live=1`. Parsing
  exists in `ad-ops-root` `portal_state` (fixed sets); the wrapper already keeps byte-identical copies of `read_tag`
  and `read_proxy_file` with a test (`ai-digest-run.test.ts` "read_tag and read_proxy_file are byte-identical…"),
  the precedent if the plan shares `portal_state`'s logic. Transient `starting`/`activating` (a deploy `try-restart`
  at Friday 09:15) should not alarm — e.g. treat as a note, or one retry; plan decides. The portal `disabled`/
  `not-found` → silent (portal FU-4's trigger has not fired).
- The check's mail intro (`notify-failure` for `ai-digest-check.service`) talks about the digest; a portal/backup
  alarm will carry the right journal lines under a misleading intro — that is OB-33, out of scope; note in the plan.

### 5. OB-29: `deploy/ops/ad-backup`

- Confirmed: one `logger -t ad-backup` call, in `reject`; `need_store` exits 3 with stderr only; `list` unlogged;
  `get` is `exec tar …` (its result never returns to the script); `ack` = `mktemp` / `chmod` / `date` / `mv` under
  `set -e`, a failure is a bare exit with stderr to the Pi.
- Fix shape: `logger -t ad-backup` result lines from fixed sets (`list n=<count>`, `get name=<name> rc=<rc>` — needs
  `exec` dropped, `tar … || rc=$?`, stdout stays the stream, logger writes to journald —, `ack name=<name>`,
  `store missing verb=<verb>`, `ack failed step=<mktemp|mv>`); names are already validated by `NAME_RE`.
  The pull stamp must stay one epoch line (`ai-digest-run.sh` `stamp_line` marks a multi-line file `invalid`), so a
  "name of the acked snapshot" or "last attempt" goes into a separate file under `$STATE` (e.g. `last-pull-name`,
  `last-seen` written by `list`) — that also lets the check tell "Pi never connected" from "connected, never acked".
- Visibility: `ad-ops-root` `cmd_runs` reads `journalctl -t ai-digest-run … | grep -E '^run: mode=(daily|friday|check|backup|alert) '`
  only, and `ad-ops.test.ts` "runs fixed argv only: systemctl show per timer and one journalctl on the wrapper tag"
  pins that argv. Without a `cmd_runs` change the new lines are visible to the maintainer as root
  (`journalctl -t ad-backup`), not to the agent. `rejected` lines carry `command=%q` from the client and must not be
  copied into `runs` unless filtered to printable fixed prefixes.

### 6. Tests today and how each fix is proven

| Finding | Proves it today | Fix proof (precedent) |
|---|---|---|
| OB-16 | `deploy/systemd/units.test.ts` "portal service: long-running, restarts on failure…" pins `Restart=on-failure`, `SuccessExitStatus=130 143`, `After`/`Wants` docker | same test gains `RestartForceExitStatus`, `PartOf=docker.service`; `install-ops.test.sh` `systemd-analyze verify` validates the directives (container, sandbox disabled). Runtime semantics: this research's empirical table (an optional systemd-in-container test is possible but not a repo precedent) |
| OB-15 | `ai-digest-run.test.ts` "removes a stale container, then runs the portal image under PORTAL_FLAGS…" and "PORTAL_FLAGS, the health command and the health flags equal the image smoke's exactly" | those two tests drive `--init` + the new health js (tdd); `scripts/image-smoke.sh` run on the real image in the `image` CI job proves the container still starts healthy with `--init`; a smoke step that fakes a failing probe is optional |
| OB-17, OB-28 | `ai-digest-run.test.ts` describe "ai-digest-run check: backup and pull freshness (gated on the backup timer)" — the stub `systemctl` answers `STUB_BACKUP_ENABLED`; the stub `docker` returns empty for `docker inspect` | new cases with stamps present + timer disabled → exit 1; stub `systemctl` gets per-unit answers for `ai-digest-portal.service`, stub `docker` gets `STUB_PORTAL_HEALTH`/`STUB_PORTAL_IMAGE` for `inspect`; "never set up" cases stay exit 0 |
| OB-29 | `deploy/ops/ad-backup.test.ts` with a stub `logger` writing `LOGGER $*` to `STUB_LOG` (rejections only) | per-verb `LOGGER` assertions, `get` rc on a failing tar stub, ack failure via a failing `mktemp` stub (the `ai-digest-run.test.ts` `STUB_MKTEMP_FAIL` pattern); `ad-ops.test.ts` "runs" cases if `cmd_runs` changes |

## Code References

- `deploy/systemd/ai-digest-portal.service` — `Restart=on-failure`, `SuccessExitStatus=130 143`, `OnFailure=`, `StartLimit*`, `Wants`/`After=docker.service`
- `deploy/systemd/ai-digest-run.sh` `mode_portal` — health flags, `exec docker run`; `PORTAL_FLAGS`; `resolve_tag` (docker image inspect, `die` exit 3)
- `deploy/systemd/ai-digest-run.sh` `mode_check`, `timer_line`, `stamp_line` — OB-17/OB-28 site
- `deploy/ops/ad-ops-root` `portal_state`, `cmd_runs` — health parsing; `runs` tag filter
- `deploy/ops/ad-deploy-root` `portal_restart` — `systemctl try-restart`, health poll, audit only
- `deploy/ops/ad-backup` `reject`, `need_store`, verbs `list`/`get`/`ack`
- `scripts/image-smoke.sh` `portal_flags`; `scripts/prod-verify.sh` portal rule
- `node_modules/next/dist/server/lib/start-server.js` `cleanup` — 143/130 exit codes
- Tests: `deploy/systemd/units.test.ts`, `deploy/systemd/ai-digest-run.test.ts`, `deploy/ops/ad-backup.test.ts`, `deploy/ops/ad-ops.test.ts`, `deploy/ops/install-ops.test.sh`

## Architecture Insights

- Every alarm path is "a unit enters `failed`" → `OnFailure=ai-digest-alert@%n.service` → `ai-digest-run alert` →
  `notify-failure`. A fix that wants a mail must end in a non-success exit of a unit; a fix that wants silence must
  end in a success exit or a systemd-initiated stop.
- On systemd 255 every failed run triggers `OnFailure=`, also when an auto-restart follows; a kill-based health fix
  therefore mails per kill, and the start limit (5 in 300 s) caps a loop.
- Monitoring is gated by what the maintainer enabled; the fixes keep that gate but add "setup happened" evidence
  (stamps) so a later disable is not silence.

## Historical Context (from prior changes)

- `context/archive/2026-11-12-portal-walking-skeleton/follow-ups/review-fixes.md` § 4 (Friday check silent on a disabled
  portal; trigger not fired) and § 6 (`portal_restart` skips a `failed` portal) — per change.md, out.
- `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` FU-1 (never enabled), FU-2 (cadence), FU-4
  (`ad-ops status` backup keys) — per change.md.
- The unit test comment in `units.test.ts` records why `SuccessExitStatus=130 143` exists (impl-review of F-01:
  a deploy `try-restart` must not fire `OnFailure=`); `RestartForceExitStatus=143` keeps that guarantee (case 2).

## Related Research

- `context/audits/observability/2026-11-12_2342-portal-db-backup.md` — source audit (§ 8 left OB-16's premise open).

## Open Questions

- Server Docker version and whether `live-restore` is set: not readable through `ad-ops`; results above are Docker 29.
  With live-restore the portal container survives a dockerd restart while the client exits 125 → the unit restarts and
  `mode_portal` removes and recreates the container (same outcome, one restart).
- How docker-ce upgrades restart dockerd on the server (`restart` vs `stop`+`start`): decides whether `PartOf=` alone
  keeps the portal up; the OB-17 check covers the other case. Not verified.
- Whether several `OnFailure=` triggers during one crash loop collapse into one `ai-digest-alert@` run (the instance
  is still `activating`) or mail several times: not measured.
- Plan choices: health-kill threshold N and counter location; `starting` tolerance in the check; whether `cmd_runs`
  gains the `ad-backup` tag (change.md's condition fires) or the maintainer reads `journalctl -t ad-backup` as root;
  extra stamp file names under `/var/lib/ad-backup`.

## Proposed phase shape (for `/10x-plan`)

1. **Portal restarts itself and alarms (OB-16 + OB-15)** — `Driver: tdd`. Unit: `RestartForceExitStatus=143`,
   `PartOf=docker.service`; `mode_portal`: `--init` + health js with a failure counter that SIGKILLs node; mirror in
   `scripts/image-smoke.sh` `portal_flags`. Red first in `units.test.ts` and the two portal tests of
   `ai-digest-run.test.ts`; then `install-ops.test.sh` + shellcheck + image smoke. Optional `run: mode=portal start` line.
2. **The check watches what was set up (OB-28 + OB-17)** — `Driver: tdd`. `mode_check`: backup alarm after a stamp;
   portal block at `portal=enabled`. Stub extensions in `ai-digest-run.test.ts`; header comment of the wrapper updated.
3. **ad-backup leaves its cause on the server (OB-29, + `cmd_runs` tag if chosen, FU-4 keys if `cmd_status` is touched)**
   — `Driver: tdd`. `ad-backup.test.ts` with the stub logger; `ad-ops.test.ts` for `runs`.
4. **Runbook and `[human]` rows** — `Driver: impl`. `deploy/README.md` § 15–17 text (what the new lines and alarms mean,
   reinstall `deploy/` after the verified deploy, check `ssh ad-ops status`/the check, copy nothing new to the Pi
   unless `deploy/home/` changed). No UI, no route, no E2E in any phase (`Full e2e in phase gate: no`).
