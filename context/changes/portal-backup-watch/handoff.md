# Handoff — `portal-backup-watch` (slice fix:portal-backup-watch)

Written by the `/10x-research` step. `research.md` settles OB-16's premise empirically: `docker stop`/external SIGTERM
→ client 143 → silent `inactive` (audit right), but a dockerd stop/restart/crash → client **125** → restart plus a
spurious `OnFailure=` mail (audit wrong there), and the audit's `Restart=always` + `RestartPreventExitStatus=143` changes
nothing. The next agent must not plan that alternative; `RestartForceExitStatus=143` (+ `PartOf=docker.service`) is the
proven shape.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-backup-watch`, cut from `main` at `d2e4ab3` |
| Commits | 2 on the branch: change identity, `docs(portal-backup-watch): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (metadata-guard `mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-backup-watch/research.md` | findings: OB-16 exit codes and systemd 255 semantics (doc + empirical tables), OB-15 health options, OB-17/OB-28 `mode_check` shape, OB-29 `ad-backup` shape and `cmd_runs` visibility, test map, proposed phases |
| `context/changes/portal-backup-watch/change.md` | status `new` → `preparing`, `updated` (frontmatter only) |
| `context/changes/portal-backup-watch/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-backup-watch` |
| Host Docker 29.1.3, foreground `docker run --rm` of `ai-digest:local` portal (`PORTAL_FLAGS`) | `docker stop` 143, `kill -s TERM` 143, `docker kill` 137, SIGTERM to client 143, in-container `kill -TERM 1` 143, in-container `kill -KILL 1` ignored; failing health → `running unhealthy restarts=0` |
| Throw-away `docker:29-dind`, dockerd SIGTERM (6 reps), `--live-restore`, SIGKILL | client 125 every time |
| Throw-away `ubuntu:24.04` with systemd 255.4 as PID 1, stand-in exiting 143 | today's unit: inactive/success, no restart, no OnFailure; `RestartForceExitStatus=143`: restart on external TERM, planned stop/restart silent; `Restart=always`+`RestartPreventExitStatus=143`: same as today; exit 125: OnFailure on each of 3 restarts + final (4); `PartOf`: restart propagates, stop+start leaves inactive; `BindsTo`: stays inactive |
| `node:22-bookworm` (native arm64) with `--init` | docker stop 143, client SIGTERM 143, health-cmd SIGKILL of node child 137 |
| Docs | systemd.service(5)/systemd.unit(5) v255, Docker run exit status, live-restore, Dockerfile HEALTHCHECK (cited in research.md) |
| Cleanup | every `pbw-research-*` container removed (`docker ps -a --filter name=pbw-research -q` → 0) |
| Local gate | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan portal-backup-watch`

## 5. Open

- Plan choices (research.md § Open Questions): health-kill threshold and counter (`ai-digest-run.sh` `mode_portal`,
  `/tmp` tmpfs), `starting`/`activating` tolerance in `mode_check`, extra state files under `/var/lib/ad-backup`
  (`ad-backup` `ack`/`list`), and whether `ad-ops-root` `cmd_runs` gains the `ad-backup` tag — change.md's
  "would change" condition for that **fired** (`cmd_runs` reads only `-t ai-digest-run`).
- `--init` changes `PORTAL_FLAGS` and must change `scripts/image-smoke.sh` `portal_flags` identically (test
  "PORTAL_FLAGS, the health command and the health flags equal the image smoke's exactly"); `--init` on the amd64
  image could not be run on this arm64 Mac (tini `Exec format error` under emulation) — the `image` CI job proves it.
- Unverified on the server: Docker version / `live-restore`, how docker-ce upgrades restart dockerd; OB-17's check is the
  backstop for `stop docker` + `start docker`.
- Alarms stay silent before § 16/§ 17 (portal not enabled, no backup/pull stamp).
- `[human]` rows for the plan: maintainer reinstalls `deploy/` after the verified deploy (runbook § 15) and checks
  `ssh ad-ops status`/the check output; `deploy/home/` changes reach the Pi only by the maintainer (§ 17).
- OB-33 (check mail intro talks about the digest) will mislabel portal/backup alarms; out of scope, note in the plan.
- Follow-ups unchanged: db-offsite-backup FU-1, FU-2, FU-4 (unless `cmd_status` touched); portal-walking-skeleton #4, #6.

## 6. Autonomous decisions

- **No sub-agents; research done in the main context.** Rejected: 2–4 parallel workers (skill default). Why: the scope
  is a handful of known files under `deploy/` already named by change.md, and the decisive work was serial empirical
  tests. Would change: a scope spanning `src/core` or several unrelated subsystems.
- **Empirical proof in throw-away containers (own image, `node:22-bookworm`, `docker:29-dind`, `ubuntu:24.04`+systemd),
  never the server, never CoiledSpring's containers; no `--platform` flag.** Would change: an `ad-ops` command that
  exposes the server's Docker/systemd versions (then re-check against them).
- **Recommend `--init` + health kill (a) plus the check backstop (c); reject SIGTERM-based health (b) and a new watch
  timer (d).** Why: (b) cannot stop a hung event loop (handler runs on it); (d) adds an 11th unit and an enable step for
  a portal not yet enabled. Would change: the maintainer wanting sub-weekly detection without a restart path, or
  `--init` failing the image smoke on amd64.
- **Phase shape: 3 tdd phases + 1 impl (runbook/human rows).** Would change: the plan merging phases 2 and 3 if
  `cmd_runs` stays untouched.
- The skill's clarifying questions were not asked (unattended run; scope from change.md).
