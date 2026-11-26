# Portal and backup watch between deploys (audit OB-15, OB-16, OB-17, OB-28, OB-29) — Implementation Plan

## Overview

Four `high` findings of the observability audit `context/audits/observability/2026-11-12_2342-portal-db-backup.md`
(plus OB-17, OB-15's in-run receiver in the same function as OB-28) leave the portal and the backups without a reader
between deploys: a hung portal stays `active`, an externally stopped one goes silently `inactive`, a disabled backup
timer turns the check silent, and the cause of a failed home pull never reaches the server. This plan gives each a
receiver that ends in the one alarm path the project has (a unit enters `failed` → `OnFailure=` → `notify-failure`
mail) or in a line `ssh ad-ops runs` can read, while every planned stop and every not-yet-set-up state stays silent.
Shell and systemd under `deploy/` plus `scripts/image-smoke.sh`; no migration, no UI, no route.

## Current State Analysis

- `deploy/systemd/ai-digest-portal.service`: `Restart=on-failure`, `SuccessExitStatus=130 143`, `Wants=`/`After=`
  `docker.service`, `StartLimitIntervalSec=300`, `StartLimitBurst=5`, `OnFailure=ai-digest-alert@%n.service`. Research
  (empirical, systemd 255.4 and Docker 29) proved: `docker stop`/external SIGTERM → client exit 143 → `inactive`,
  `Result=success`, no restart, no mail (OB-16 silent path); a dockerd stop/restart/crash → client exit **125** →
  restart **and** a mail; `Restart=always` + `RestartPreventExitStatus=143` changes nothing; `RestartForceExitStatus=143`
  restarts after an external SIGTERM while a planned `systemctl stop`/`restart` stays silent; `PartOf=docker.service`
  turns `systemctl restart docker` into a planned, silent restart, but `stop docker` + `start docker` leaves the portal
  `inactive`; `OnFailure=` fires on every failed run, also before each auto-restart.
- `deploy/systemd/ai-digest-run.sh` `mode_portal`: `exec docker run --rm --name ai-digest-portal "${PORTAL_FLAGS[@]}"`
  with `--health-cmd "node -e '$health_js'"` (interval 30 s, start period 20 s, start interval 2 s, timeout 5 s,
  retries 3). Docker never acts on `unhealthy` (OB-15). Without `--init` node is PID 1 and ignores an in-namespace
  SIGKILL; Next's SIGTERM handler runs on the (possibly hung) event loop. With `--init` the health command can SIGKILL
  the node child → client exit 137 (research J4, native arm64).
- `PORTAL_FLAGS` and `health_js` exist twice: `ai-digest-run.sh` and `scripts/image-smoke.sh` `portal_flags`/`health_js`;
  `ai-digest-run.test.ts` "PORTAL_FLAGS, the health command and the health flags equal the image smoke's exactly"
  pins the pair.
- `mode_check`: backup block only when `systemctl is-enabled ai-digest-backup.timer` prints `enabled`, else one
  `run: mode=check backup=not-enabled` line, no liveness failure (OB-28); no portal read at all (OB-17). Its comment
  budgets 300 s lock + 120 s step + 30 s kill-after under `TimeoutStartSec=10min`.
- `deploy/ops/ad-backup`: one `logger -t ad-backup` call, in `reject`; `need_store` exits 3 with stderr only; `list`
  unlogged; `get` is `exec tar …` (its result never returns); `ack` is four `set -e` steps, a failure is a bare exit 1
  (OB-29). `deploy/home/ai-digest-pull.sh` treats any non-zero `get`/`ack` as a failure (no code-specific handling).
- `deploy/ops/ad-ops-root` `cmd_runs` reads only `journalctl -t ai-digest-run` lines matching
  `^run: mode=(daily|friday|check|backup|alert) ` (`ad-ops.test.ts` "runs fixed argv only…" pins the argv): an
  `ad-backup` line is invisible to the agent today. change.md's "would change" condition for adding that tag fired.
- On this Mac (arm64, Docker 29.1.3) an amd64 container currently fails even **without** `--init`
  (`exec /usr/local/bin/node: exec format error`, observed in this step with `ai-digest:local`, with and without
  `--platform linux/amd64`); research's "`--init` fails under emulation" is that host state, not `--init`.
  `scripts/ci-local.sh` job `image` builds `linux/amd64` on this same Mac, so its smoke depends on that emulation.
- `context/foundation/lessons.md` does not exist; no lesson applies.

## Desired End State

- The portal unit restarts after an external stop, rides through `systemctl restart docker` silently, and a portal
  whose server stops answering is SIGKILLed by its own health command after 3 consecutive failed probes (once it had
  answered at least once): exit 137 → restart → one alert mail per kill, capped by the start limit (5 starts per hour)
  after which the unit stays `failed`. A planned `systemctl stop`, `systemctl restart` and the deploy's `try-restart`
  stay `Result=success` with no mail.
- `ai-digest-run check` adds `run: mode=check portal=not-enabled` (no alarm) or
  `run: mode=check portal=enabled active=<…> health=<…> image=<current|other|none>`, a liveness failure (exit ≥ 1 →
  the existing alarm mail) unless `active`, `healthy` and `current`, after waiting up to 60 s for a transient
  `starting`/`activating`. With the backup timer not enabled it still prints `backup=not-enabled`, but adds
  ` after-setup` and fails liveness when `last-backup-ok` or the pull stamp exists.
- `ad-backup` writes one `pull: …` line per verb to `logger -t ad-backup` (`list n=`, `get name= rc=`, `ack name=`,
  `ack failed step=`, `store missing verb=`); `get` returns tar's exit code; an `ack` failure exits 3. `ssh ad-ops runs`
  prints the last 10 such lines after the wrapper lines. Rejections stay root-only.
- `scripts/image-smoke.sh` runs the portal with `--init` and proves the kill path on the real image
  (`PASS: portal health kills a hung server (exit 137)`).
- Runbook `deploy/README.md` §§ 15–17 and `AGENTS.md` describe the new lines, alarms and the maintainer's reinstall and
  drills; nothing changes on the Pi.

### Key Discoveries:

- `deploy/systemd/ai-digest-run.sh` `mode_portal`, `PORTAL_FLAGS`, `mode_check`, `timer_line`, `stamp_line`; the dry-run
  test harness (`AI_DIGEST_RUN_DRY_RUN=1`, `AI_DIGEST_RUN_TEST_PATH` stubs for `docker`, `systemctl`, `date`, …) in
  `deploy/systemd/ai-digest-run.test.ts`.
- `deploy/ops/ad-ops-root` `portal_state` already classifies `is-enabled`/`is-active`/`Health.Status`/`Config.Image`
  into fixed sets; `cmd_runs` filters by fixed prefixes, printable characters, 300 characters, last 30 lines.
- `deploy/ops/ad-backup.test.ts` stubs `logger` as `echo "LOGGER $*" >>"$STUB_LOG"`.
- CI log lines seen in `scripts/ci-local.sh --log 941bcec696ffaad6db38e09e2bf4c3543f62ae1d <job>` (the tree main
  `d2e4ab3` reused): ops-check `PASS: systemd units installed and verified`, `PASS: ad-backup: list, get piped to tar
  -t, ack and rejections through the forced command; read-only store, no secrets`, `PASS: ad-ops runs through the
  forced command: timers unknown without systemd, arguments rejected`, `ALL PASSED`; image `PASS: portal healthy
  under the server flags`, `ALL PASSED`; gate `Test Files  58 passed (58)`.

## What We're NOT Doing

- No new unit or timer (no `portal-watch`): ten units stay ten; the portal is not enabled yet.
- No SIGTERM-based health action (cannot stop a hung event loop) and no `Restart=always` + `RestartPreventExitStatus`
  (proven to change nothing); no `BindsTo=` (never comes back).
- No change to `ad-deploy-root` (`portal_restart` skipping a `failed` portal stays portal-walking-skeleton FU § 6),
  `scripts/prod-verify.sh`, `prod-deploy.sh`, `deploy.yml`, `ad-ops-root` `cmd_status` (db-offsite-backup FU-4 stays
  open), `deploy/home/` (the Pi gets nothing new).
- No alarm on a never-enabled backup timer (FU-1 stays open for that case) and none on a disabled portal (portal FU § 4,
  trigger not fired).
- No new state file under `/var/lib/ad-backup` (`last-seen`, `last-pull-name`); the pull stamp stays one epoch line.
- No `rejected` lines in `ad-ops runs` (client-controlled text); no `run: mode=portal` line (it would land under the
  `ai-digest-portal` journal tag, which `runs` does not read); OB-18, OB-19, OB-20, OB-26, OB-30, OB-31, OB-33, OB-34 out.
- No change to the check's cadence (Friday 09:15; db-offsite-backup FU-2) or to the mail intro of the check alarm
  (OB-33: a portal/backup alarm arrives under the digest-oriented intro; follow-up).
- No migration, no database state (the portal must not depend on the engine database for its own liveness).
- No root action by the run; the run never installs, enables or starts units.

## Implementation Approach

Three test-first vertical chunks, one per receiver, then the documents. Phase 1 makes the portal unit and container
supervise themselves (OB-16 + OB-15), proven by unit/wrapper tests, a native-arch container proof and the image smoke.
Phase 2 makes the Friday check read what the maintainer set up (OB-17 + OB-28). Phase 3 makes `ad-backup` leave its
result on the server and lets `ad-ops runs` show it (OB-29). Phase 4 updates the runbook and agent docs, records
follow-ups, sweeps the seams and carries the maintainer rows. Every server-side change is inert until the maintainer
reinstalls `deploy/` after the verified deploy (runbook § 15); the portal parts act only once § 16 enabled the portal,
the backup parts only once § 17 wrote a stamp.

## Critical Implementation Details

- **The health command must time itself out.** Docker kills a probe that exceeds `--health-timeout 5s`; a killed probe
  never updates the counter, so a hung server (fetch never settles) would never be killed. The fetch therefore aborts
  itself after 4 s (`AbortSignal.timeout(4000)`) and counts that as a failure before exiting 1.
- **Arm only after the first success; reset on success.** One file in the container's `/tmp` tmpfs (fresh per
  container): absent = never answered (failures are not counted, a slow cold start is never killed); a success writes
  `0`; a failure with the file present writes n+1, and at n+1 = 3 SIGKILLs the server process — the `/proc` entry whose
  cmdline is `node` `server.js`, never PID 1 (`docker-init`) and never the probe itself — then exits 1. Same uid
  (1000) as the server, so `--cap-drop ALL` does not block the signal.
- **`health_js` stays single-quote-free** (it is embedded as `node -e '$health_js'` and the equality test extracts it
  with `health_js='([^']*)'`), byte-identical in `scripts/image-smoke.sh`; `--init` goes into both flag arrays.
- **`ad-backup get` stdout is the tar stream only.** Every `logger` call is `>/dev/null 2>&1 || true` (the installer
  test's container has no journald socket; stdout redirected too so nothing can ever enter the tar stream, plan review F4); `exec` is dropped so the result line can be written,
  and the shim exits with tar's code.
- **Check budget.** The portal wait (12 × 5 s re-reads at most, through `run sleep` so the dry-run stub can skip it)
  raises the worst case to 300 + 120 + 30 + 60 s = 510 s < `TimeoutStartSec=10min`; update the `mode_check` comment.

## Phase 1: The portal supervises itself (OB-16 + OB-15)

Driver: tdd
Driver why: no forced restart, `PartOf=`, `--init` or killing health command exists; `units.test.ts` and the portal tests of `ai-digest-run.test.ts` can fail first.
Full e2e in phase gate: no

### Overview

An externally stopped portal restarts, a dockerd restart is a planned restart, a hung server is killed by its own
health command and restarted with one mail; planned stops stay silent.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/systemd/units.test.ts`, `deploy/systemd/ai-digest-run.test.ts`

**Intent**: The portal-service test additionally expects `RestartForceExitStatus=143`, `PartOf=docker.service`,
`StartLimitIntervalSec=3600`, `StartLimitBurst=5`, and still `SuccessExitStatus=130 143` (comment: the empirical
table of research § 2). The portal wrapper tests expect `--init` in the run line and in `PORTAL_FLAGS` = smoke
`portal_flags` (existing equality test), and a `health_js` that carries the abort timeout, the `/tmp` counter, the
threshold 3 and `SIGKILL`, still equal to the smoke's.

**Contract**: test names may be extended; the equality test stays the single pin of the wrapper/smoke pair.

#### 2. Portal unit

**File**: `deploy/systemd/ai-digest-portal.service`

**Intent**: Add `PartOf=docker.service` and `RestartForceExitStatus=143`; raise `StartLimitIntervalSec` to 3600 so a
recurring hang mails at most 5 times an hour and then stays `failed` (the check reports it); comment why each exists.

**Contract**: `[Unit]` `PartOf=docker.service`, `StartLimitIntervalSec=3600`, `StartLimitBurst=5`; `[Service]`
`RestartForceExitStatus=143`; every other key unchanged.

#### 3. Wrapper portal mode and the smoke

**File**: `deploy/systemd/ai-digest-run.sh` (`PORTAL_FLAGS`, `mode_portal`, header comment), `scripts/image-smoke.sh`
(`portal_flags`, `health_js`, a new step after `portal healthy under the server flags`)

**Intent**: `--init` in both flag sets; the new `health_js` (see Critical Implementation Details) in both. The smoke,
after the portal is healthy, stops the server process with SIGSTOP through `docker exec` (never PID 1) and waits up to
240 s for the container to exit, expecting 137: `ok "portal health kills a hung server (exit 137)"`. The slim image has
no `pgrep`/procps: find the pid by scanning `/proc/*/cmdline` with `docker exec … node -e` (or the `sh` builtin `kill`),
and every capture carries `|| fail "<what>"` like the rest of the smoke (plan review F5).

**Contract**: health flags unchanged (interval 30 s, start period 20 s, start interval 2 s, timeout 5 s, retries 3);
the smoke container is the existing detached one (no `--rm`, so `docker wait` returns its code).

### Success Criteria:

#### Automated Verification:

- Red first: the new expectations in `units.test.ts` and the portal tests of `ai-digest-run.test.ts` fail before the change, other files pass
- Green: `node_modules/.bin/vitest run deploy/systemd` passes
- Deliberate breaks, each red then restored: drop `RestartForceExitStatus=143` (units test red); drop `--init` from `portal_flags` only (equality test red — meta-check: proves the pair stays one set, not the kill behaviour, which the next two rows prove); in the native proof, set the threshold to 99 (container still running at 180 s — red)
- Native-arch proof (sandbox disabled, script in the scratchpad, not in the repo): a throw-away `node:22-bookworm` container with `--init`, the wrapper's exact health flags and `health_js`, and a stand-in `server.js` that answers `/api/health` on 3000 inside the container, then SIGSTOPs itself: exits 137 within 180 s; the same container stopped with `docker stop` exits 143; the container is removed afterwards
- `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` prints `PASS: portal health kills a hung server (exit 137)` and `ALL PASSED` (sandbox disabled); if this Mac's amd64 emulation still answers `exec format error` for a plain `docker run --rm --platform linux/amd64 --entrypoint node ai-digest:local -e 1`, record that as infrastructure in handoff §3 and leave the proof to row 1.10
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` (`systemd-analyze verify` accepts the new directives)
- shellcheck command from `AGENTS.md` exits 0
- Local gate green (contract § Verification incl. `scripts/portal-local.sh smoke 3100`; Vitest baseline 58 files + 0)

#### Manual Verification:

- [reviewer] A planned `systemctl stop`/`restart` and the deploy's `try-restart` still end `Result=success` with no `OnFailure=`: `SuccessExitStatus=130 143` kept, nothing in `ad-deploy-root` changed (research § 2 case 2)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has `PASS: portal healthy under the server flags` and `ALL PASSED` (both seen in `scripts/ci-local.sh --log 941bcec696ffaad6db38e09e2bf4c3543f62ae1d image`) and a line matching `^PASS: portal health kills a hung server`
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: systemd units installed and verified` and `ALL PASSED` (both seen in `scripts/ci-local.sh --log 941bcec696ffaad6db38e09e2bf4c3543f62ae1d ops-check`)

---

## Phase 2: The check watches what was set up (OB-17 + OB-28)

Driver: tdd
Driver why: `mode_check` reads no portal state and never alarms on a disabled backup timer; dry-run cases in `ai-digest-run.test.ts` can fail first.
Full e2e in phase gate: no

### Overview

The Friday check reports an enabled portal that is not running healthy on the deployed image, and a backup timer
disabled after setup; both stay silent while the maintainer has not set them up.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/systemd/ai-digest-run.test.ts`

**Intent**: Extend the `systemctl` stub with per-unit answers for `ai-digest-portal.service` (`is-enabled`, `is-active`)
and the `docker` stub with `inspect` answers for `{{.State.Health.Status}}` and `{{.Config.Image}}`, including a
sequence (`starting` then `healthy` / `starting` then `unhealthy`), and a `sleep` stub that logs and returns. The stub's
`is-enabled` answers `${STUB_ENABLED:-enabled}` for every unit but the backup timer today, so `ai-digest-portal.service`
gets its own variable defaulting to `disabled` (plan review F2): every existing check case keeps its lines and exit. Cases:
portal not enabled (and `not-found`) → `portal=not-enabled`, exit unchanged; enabled + active + healthy + current image
→ exit 0; each of inactive, failed, unhealthy, no container, other image → exit 1 with the line naming it; `starting`
then `healthy` → exit 0 after re-reads; `starting` throughout → exit 1 after 12 re-reads; backup timer not enabled with
`last-backup-ok` or the pull stamp present → `backup=not-enabled after-setup`, exit 1; the existing "timer not enabled …
even with no stamps" case stays exit 0.

**Contract**: the existing describe for backup freshness keeps its cases; a new describe for the portal block.

#### 2. `mode_check`

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_check`, a new `portal_line` function, header comment)

**Intent**: After the backup block and before `check-sent`: when `systemctl is-enabled ai-digest-portal.service`
prints `enabled`, read `is-active`, `Health.Status` and `Config.Image` into fixed sets (as `ad-ops-root`
`portal_state` does), re-read every 5 s while `activating` or `starting` (at most 12 times), print one line and fail
liveness unless `active`, `healthy` and image = `$IMAGE:$TAG`; otherwise print `portal=not-enabled`. In the backup
`else` branch, a stamp present (`-e` or `-L`) on `$APP_DIR/last-backup-ok` or `$PULL_STAMP` adds ` after-setup` and
fails liveness.

**Contract**: lines `run: mode=check portal=not-enabled`,
`run: mode=check portal=enabled active=<active|inactive|failed|activating|other> health=<healthy|starting|unhealthy|none> image=<current|other|none>`,
`run: mode=check backup=not-enabled` (unchanged when no stamp), `run: mode=check backup=not-enabled after-setup`.
All existing check lines byte-identical; worst case comment 510 s.

### Success Criteria:

#### Automated Verification:

- Red first: the new portal and after-setup cases fail before the change, every existing check case passes
- Green: `node_modules/.bin/vitest run deploy/systemd` passes
- Deliberate breaks, each red then restored: drop `live=1` in the after-setup branch (after-setup case red — meta-check: the never-set-up case stays green under the break, so it proves the gate, the new case proves the alarm); accept `starting` as healthy without re-reading (the `starting` throughout case red); compare the image with any tag (other-image case red)
- shellcheck command from `AGENTS.md` exits 0
- Local gate green (contract § Verification incl. portal smoke; Vitest baseline 58 files + 0)

#### Manual Verification:

- [reviewer] Before § 16/§ 17 the check prints `portal=not-enabled` and `backup=not-enabled` and its exit is what it is today; `timer_line`, `stamp_line`, the daily/Friday modes and every pre-existing line unchanged in the diff

---

## Phase 3: `ad-backup` leaves its result on the server (OB-29)

Driver: tdd
Driver why: `ad-backup` logs only rejections and `cmd_runs` reads one tag; `ad-backup.test.ts` and `ad-ops.test.ts` can fail first.
Full e2e in phase gate: no

### Overview

Every verb leaves one `pull: …` line in the server journal, and the agent reads the last 10 through `ssh ad-ops runs`.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/ops/ad-backup.test.ts`, `deploy/ops/ad-ops.test.ts`

**Intent**: `ad-backup`: `LOGGER` lines `-t ad-backup -- pull: list n=<n>`, `pull: get name=<name> rc=0` (and `rc≠0`
with a failing `tar` stub, exit = that code, no line on stdout), `pull: ack name=<name>`, `pull: ack failed step=mktemp`
(failing `mktemp` stub, exit 3, stamp unchanged), `pull: store missing verb=<list|get|ack>` (exit 3); a failing
`logger` stub changes no verb's output or exit. `ad-ops runs`: the argv list gains
`journalctl -t ad-backup --since -14d -o cat --no-pager` after the wrapper's; only `^pull: (list|get|ack|store) ` lines
are printed (last 10, printable, 300 characters), a `rejected …` line with client text never is.

**Contract**: the existing rejection and verb tests keep their assertions.

#### 2. Shim and `runs`

**File**: `deploy/ops/ad-backup` (a `note` helper, `need_store`, verbs `list`/`get`/`ack`, header), `deploy/ops/ad-ops-root`
(`cmd_runs`, its comment, help text if it describes `runs`)

**Intent**: The lines above from fixed words plus `NAME_RE`-validated names and integers only; `get` without `exec`
(`tar … || rc=$?`, exit `$rc`); each `ack` step guarded (`mktemp`, `chmod`, write, `mv`) → line + exit 3; `cmd_runs`
appends the second fixed `journalctl` read with the same printable/cut filters, `tail -n 10`.

**Contract**: `ad-backup` stdout unchanged for every verb (names, tar stream, `acked=<name>`); exit codes unchanged
except an `ack` step failure (bare 1 → 3); `reject` unchanged.

### Success Criteria:

#### Automated Verification:

- Red first: the new `ad-backup.test.ts` and `ad-ops.test.ts` cases fail before the change, other files pass
- Green: `node_modules/.bin/vitest run deploy/ops` passes
- Deliberate breaks, each red then restored: restore `exec tar` (get-result case red); remove `2>/dev/null || true` from one `logger` call with the failing-logger stub (that case red — meta-check: proves logging can never break a pull, not that the line is written); widen the `cmd_runs` grep to `^(pull|rejected)` (the client-text case red)
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED`
- shellcheck command from `AGENTS.md` exits 0
- Local gate green (contract § Verification incl. portal smoke; Vitest baseline 58 files + 0)

#### Manual Verification:

- [reviewer] No `logger` line carries client text other than a `NAME_RE`-validated name; `get` stdout is the tar stream only
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: ad-backup: list, get piped to tar -t, ack and rejections through the forced command; read-only store, no secrets`, `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected` and `ALL PASSED` (all seen in `scripts/ci-local.sh --log 941bcec696ffaad6db38e09e2bf4c3543f62ae1d ops-check`)

---

## Phase 4: Runbook, docs, follow-ups, seam sweep and owner rows

Driver: impl
Driver why: runbook, agent docs and follow-up bookkeeping plus a diff review; no new logic.
Full e2e in phase gate: no

### Overview

The maintainer knows what the new lines and alarms mean and what to do after the deploy; the next agent finds them in
`AGENTS.md`; open ends become follow-ups.

### Changes Required:

#### 1. Runbook and agent docs

**File**: `deploy/README.md` (§ 15 check lines, § 16 portal supervision and drill, § 17 pull lines and the disable
alarm), `AGENTS.md` (`deploy/systemd/` and `deploy/ops/ad-backup` bullets, `ssh ad-ops runs`)

**Intent**: Document the restart/kill/mail behaviour and the hourly start limit; the check's `portal=` and
`backup=not-enabled after-setup` lines; the `pull: …` lines and where to read them; the reinstall after the verified
deploy (§ 15 order) and the drills of the `[human]` rows; that `deploy/home/` did not change. Also (plan review F1, F3):
§ 17 steps 6–8 are done in one sitting, never across a Friday 05:00–09:15 (steps 6/7 write the stamps that arm the
after-setup alarm before step 8 enables the timer); § 17 "Odwołanie" also removes `/opt/ai-digest/last-backup-ok` and
`/var/lib/ad-backup/last-pull`, or the check alarms every Friday after a deliberate revocation; § 16: stop the portal
with `systemctl stop`/`disable --now` (a bare `docker stop` now restarts it), every start counts against the hourly
limit (manual, `PartOf=`, deploy `try-restart`), and `systemctl reset-failed ai-digest-portal.service` between the
drills of row 4.11 or after the limit was hit.

**Contract**: Polish runbook text as today; placeholders only (no host, address or domain).

#### 2. Follow-ups

**File**: `context/changes/portal-backup-watch/follow-ups/review-fixes.md` (new),
`context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` (FU-1 note)

**Intent**: New entries, each with a `Trigger:` line: OB-33 check-alarm intro (first portal/backup alarm mail, or the
next edit of `notify-failure`); rejected `ad-backup` lines in `runs` (a pull failing on a rejection); server Docker
version / `live-restore` readable through `ad-ops` (a dockerd incident or a docker-ce upgrade); OB-20 `run: mode=portal`
line under the right tag (next edit of `cmd_runs`). FU-1 gets a line: the after-setup alarm is in (this change), the
never-enabled case stays open.

**Contract**: archived follow-up entries only gain a line; nothing else in the archive changes.

#### 3. Seam sweep (all phases)

**Intent**: Read the diff of Phases 1–3 for duplicated helpers (a second portal-state classifier drifting from
`ad-ops-root` `portal_state`'s fixed sets, a second logger wrapper), stale comments (header of `ai-digest-run.sh` for
`portal`/`check`, `mode_check` budget, `units.test.ts` comment on `SuccessExitStatus`, `image-smoke.sh` header,
`ad-backup` header, `cmd_runs` comment "only the wrapper's own identity lines") and fix them in place; list findings in
handoff §3.

### Success Criteria:

#### Automated Verification:

- `validate-rule-files.sh` PASS; deliberate break: a bogus path `deploy/ops/nothing.sh` in `AGENTS.md` makes it FAIL, restored
- No address leaked: `git grep -n -E '100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.[0-9]+\.[0-9]+' -- deploy AGENTS.md` finds nothing
- Seam sweep done: findings and fixes listed in handoff §3; `grep -n "only the wrapper's own identity lines" deploy/ops/ad-ops-root` finds nothing stale
- Follow-ups file has at least 4 `Trigger:` lines
- Scope: `git diff --name-only d2e4ab3..HEAD` lists only files named in this plan (plus `context/changes/portal-backup-watch/`)
- Local gate green (contract § Verification incl. portal smoke; Vitest baseline 58 files + 0)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` shows `Test Files` passed with none failed (seen as `Test Files  58 passed (58)` in `scripts/ci-local.sh --log 941bcec696ffaad6db38e09e2bf4c3543f62ae1d gate`); expected 58 files
- [human] Confirm the new alarm paths against the PRD's literal text: PRD v1 Non-Goals "Brak alertów w czasie rzeczywistym" and PRD v2 Open Question 1 (whether failure mails stay unchanged) — this change adds an immediate mail per portal health kill (at most 5 an hour, then the unit stays `failed`), check alarms for an enabled portal that is not active/healthy/current, and for a backup timer disabled after setup
- [human] After the deploy of the merge sha (`scripts/prod-verify.sh <merge sha>` exit 0 first), in the § 15 window: reinstall `deploy/` (`install-ops.sh` ends `done` with `changed:` for `ai-digest-run`, `ai-digest-portal.service`, `ad-backup`, `ad-ops-root`); `ssh ad-ops runs` shows the next check with `portal=not-enabled` (or the enabled line) and `backup=not-enabled` without `after-setup` and no alarm mail
- [human] On the server, record in runbook § 16: `docker info --format '{{.ServerVersion}} {{.LiveRestoreEnabled}}'` and how docker-ce upgrades restart dockerd (`restart` or `stop`+`start`) — `ad-ops` cannot read either
- [human] After § 16 (portal enabled): drill — `docker stop ai-digest-portal` → the unit is `active` again within ~10 s, no mail; SIGSTOP of the portal's node process → within ~3 min exit 137, restart, one alert mail; `systemctl restart docker` → portal back, no mail
- [human] After § 17 (first pull acked): `ssh ad-ops runs` shows `pull: list`, `pull: get … rc=0`, `pull: ack` lines; `systemctl disable --now ai-digest-backup.timer` + `systemctl start ai-digest-check.service` → `backup=not-enabled after-setup` and an alarm mail; re-enable the timer

---

## Testing Strategy

### Unit Tests:

- `units.test.ts`: portal unit directives (Phase 1).
- `ai-digest-run.test.ts`: portal run line and the wrapper/smoke pair (Phase 1); check portal block, transient
  re-reads, after-setup alarm, unchanged never-set-up behaviour (Phase 2).
- `ad-backup.test.ts`: per-verb result lines, tar exit code, `ack` step failure, store missing, failing logger (Phase 3).
- `ad-ops.test.ts`: `runs` argv and filtering (Phase 3).

### Integration Tests:

- `install-ops.test.sh` in `ubuntu:24.04` (`systemd-analyze verify`, the `ad-backup` forced command) — Phases 1 and 3.
- Native-arch container proof of the kill path (Phase 1, scratchpad) and `scripts/image-smoke.sh` on the amd64 image
  (Phase 1 locally if emulation works, always in the CI `image` job).

### Manual Testing Steps:

1. The maintainer's reinstall and drills (`[human]` rows of Phase 4).

## Performance Considerations

- One extra probe file write per 30 s in the portal's tmpfs; the image smoke grows by up to ~4 min (the kill wait) on
  the `image` job; the check grows by at most 60 s only while the portal is starting.

## Migration Notes

- None (no database change). Rollback: the previous wrapper/unit/shim come back with a reinstall of the previous
  `deploy/`; the image is unchanged by this plan except for the smoke script, which is not in the image.

## References

- Research: `context/changes/portal-backup-watch/research.md`
- Change identity and scope: `context/changes/portal-backup-watch/change.md`
- Audit: `context/audits/observability/2026-11-12_2342-portal-db-backup.md`
- Format and precedent: `context/archive/2026-11-12-db-offsite-backup/plan.md`
- Code: `deploy/systemd/ai-digest-portal.service`; `deploy/systemd/ai-digest-run.sh` `PORTAL_FLAGS`, `mode_portal`,
  `mode_check`; `scripts/image-smoke.sh` `portal_flags`; `deploy/ops/ad-backup`; `deploy/ops/ad-ops-root`
  `portal_state`, `cmd_runs`

## Open Risks & Assumptions

- The Mac's amd64 emulation currently fails every amd64 container (observed in this step, also without `--init`): until
  it works again, the `image` job of `scripts/ci-local.sh` cannot prove Phase 1 and the ship's gate fails for
  infrastructure, not product reasons.
- Docker version and `live-restore` on the server are unknown; with live-restore a dockerd restart still makes the
  client exit 125 (research), so the unit restarts once and recreates the container — same outcome.
- Whether several `OnFailure=` triggers during a burst collapse into one `ai-digest-alert@` run was not measured; the
  start limit caps the count either way.
- Under amd64 emulation (the CI `image` job on this Mac) a probe can be slow; the 4 s self-timeout counts it as a
  failure, and three in a row after the first success would kill the smoke portal early. If the kill step or `portal
  healthy` turns flaky only in the `image` job, that is emulation speed, not the product (plan review F6).
- `/proc/<pid>/cmdline` lookup assumes the server is the only `node server.js` in the container (true: the probe runs
  `node -e`).

## Autonomous decisions

- **D1 — OB-16: `RestartForceExitStatus=143` + `PartOf=docker.service`, `SuccessExitStatus=130 143` kept.** Rejected:
  the audit's `Restart=always` + `RestartPreventExitStatus=143` (research case 3: no change), `BindsTo=` (never comes
  back). Why: the only shape research proved restarts after an external stop and keeps planned stops silent. Would
  change: the server's systemd not being 255 (re-check the cases), or a need to restart after SIGINT (130).
- **D2 — OB-15: `--init` + a self-timing health command that SIGKILLs the server after 3 consecutive failures, armed
  after the first success; plus the check (D4) as backstop.** Rejected: SIGTERM-based action (blind to a hung loop),
  a new watch timer (an 11th unit and an enable step for a portal not yet enabled). Why: the kill needs no JavaScript in
  the hung process and reuses `Restart=`/`OnFailure=`. Would change: the image smoke failing with `--init` on amd64, or
  the maintainer wanting detection without restarts.
- **D3 — Mail volume in a crash loop: `StartLimitIntervalSec=3600`, `StartLimitBurst=5` (was 300/5).** Rejected:
  keeping 300 s (kills ≥ ~2 min apart never reach 5 in 300 s → one mail every ~2 min without end), a rate limit inside
  `ai-digest-alert@`. Why: at most 5 mails + 1 final an hour, then the unit stays `failed` and the check/prod-verify
  report it. Would change: the maintainer preferring the portal to keep retrying (then a rate limit on the alert side).
- **D4 — OB-17: the check reads the portal only when its unit is `enabled`; `starting`/`activating` re-read for up to
  60 s; image must equal the deployed tag.** Rejected: a note-only `starting` (a portal stuck starting would be silent),
  alarming a disabled portal (portal FU § 4, trigger not fired). Would change: the portal enabled for two weeks (FU § 4).
- **D5 — OB-28: alarm on `not-enabled` only after `last-backup-ok` or the pull stamp exists.** Rejected: alarm on every
  `not-enabled` (mails every Friday before § 17). Would change: § 17 step 8 done (then FU-1's full rule is safe).
- **D6 — OB-29: `pull: …` result lines per verb, `get` without `exec`, `ack` failure exit 3; no new state files.**
  Rejected: `last-seen`/`last-pull-name` files (the journal lines already tell "never connected" from "never acked").
  Would change: the check needing to print that distinction itself.
- **D7 — `cmd_runs` gains a second fixed read of the `ad-backup` tag (last 10 `^pull: (list|get|ack|store) ` lines);
  rejections stay root-only.** Why: change.md's condition fired (the agent cannot see the cause otherwise); rejected
  lines carry client text. Would change: a pull failing on a rejection in practice (follow-up).
- **D8 — The smoke proves the kill on the real image (SIGSTOP of the server, expect 137).** Rejected: proof only by
  the static equality test. Why: `/proc` lookup, uid and `--cap-drop ALL` can only be proven in the image. Would change:
  the `image` job's time budget becoming a problem (then a separate opt-in smoke step).
- **D9 — No `run: mode=portal` line (OB-20 part).** Why: it would be journaled under `ai-digest-portal`, which `runs`
  does not read. Would change: the follow-up that adds that tag to `runs`.
- **D10 — Four phases (tdd ×3, impl ×1), complexity MEDIUM, 0 questions asked** (unattended run; research and change.md
  settle the product questions). Would change: a plan review asking to merge Phases 2 and 3.
- **Impl-review addendum (2026-11-13):** the server process is found by its LAST cmdline argument (`server.js`) and never PID 1, not by `argv[1]`: under amd64 emulation the cmdline is `node --no-opt -r /proc/.reset server.js` (observed), and docker-init's cmdline also ends with `server.js`. Would change: a server started with arguments after `server.js`.
- **PRD deviation:** the immediate portal mail and the new check alarms go beyond PRD v1's literal Non-Goal "Brak
  alertów w czasie rzeczywistym" and touch PRD v2 Open Question 1 → `[human]` row 4.8.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: The portal supervises itself (OB-16 + OB-15)

#### Automated

- [x] 1.1 Red first: new portal unit and wrapper expectations fail, other files pass — 8b08a98
- [x] 1.2 Green: deploy/systemd tests pass — 8b08a98
- [x] 1.3 Deliberate breaks (forced restart dropped, --init dropped from the smoke only, threshold unreachable in the native proof) go red and are restored — 8b08a98
- [x] 1.4 Native-arch proof: hung stand-in exits 137 within 180 s, docker stop exits 143, container removed — 8b08a98
- [x] 1.5 Image build and image-smoke print the kill PASS line and ALL PASSED, or the emulation failure is recorded as infrastructure — e84e865 (impl-review: red before the last-argument lookup fix, green after)
- [x] 1.6 install-ops container test ends ALL PASSED — 8b08a98
- [x] 1.7 shellcheck exits 0 — 8b08a98
- [x] 1.8 Local gate green (baseline + delta) — 8b08a98

#### Manual

- [x] 1.9 [reviewer] Planned stop, restart and try-restart stay success without OnFailure — e84e865 (SuccessExitStatus=130 143 kept, ad-deploy-root not in the diff)
- [x] 1.10 [reviewer] (CI at ship) image log has portal healthy, the kill PASS line and ALL PASSED — CI ci-local@11ab01a
- [x] 1.11 [reviewer] (CI at ship) ops-check log has systemd units verified and ALL PASSED — CI ci-local@11ab01a

### Phase 2: The check watches what was set up (OB-17 + OB-28)

#### Automated

- [x] 2.1 Red first: new portal and after-setup check cases fail, existing check cases pass — 5319410
- [x] 2.2 Green: deploy/systemd tests pass — 5319410
- [x] 2.3 Deliberate breaks (after-setup live=1 dropped, starting accepted as healthy, any image accepted) go red and are restored — 5319410
- [x] 2.4 shellcheck exits 0 — 5319410
- [x] 2.5 Local gate green (baseline + delta) — 5319410

#### Manual

- [x] 2.6 [reviewer] Before setup the check prints not-enabled for portal and backup with today's exit; pre-existing lines unchanged — 5319410 (timer_line, stamp_line untouched; tests "not enabled or not found" and the no-stamp case keep exit)

### Phase 3: `ad-backup` leaves its result on the server (OB-29)

#### Automated

- [x] 3.1 Red first: new ad-backup and runs cases fail, other files pass — 498d222
- [x] 3.2 Green: deploy/ops tests pass — 498d222
- [x] 3.3 Deliberate breaks (exec tar restored, unguarded logger, rejected lines let into runs) go red and are restored — 498d222
- [x] 3.4 install-ops container test ends ALL PASSED — 498d222
- [x] 3.5 shellcheck exits 0 — 498d222
- [x] 3.6 Local gate green (baseline + delta) — 498d222

#### Manual

- [x] 3.7 [reviewer] Logger lines carry no client text beyond validated names; get stdout is the tar stream only — e84e865 (note callers: fixed verb, integers, snapshot_name-validated name; note stdout now to /dev/null)
- [x] 3.8 [reviewer] (CI at ship) ops-check log has the ad-backup and ad-ops runs PASS lines and ALL PASSED — CI ci-local@11ab01a

### Phase 4: Runbook, docs, follow-ups, seam sweep and owner rows

#### Automated

- [x] 4.1 validate-rule-files PASS, deliberate bogus path FAILs and is restored — c6f4668
- [x] 4.2 No tailnet address in deploy/ or AGENTS.md — c6f4668
- [x] 4.3 Seam sweep done and listed in handoff; no stale runs comment — c6f4668
- [x] 4.4 Follow-ups file has at least 4 Trigger lines — c6f4668
- [x] 4.5 Scope: diff lists only files named in the plan — c6f4668
- [x] 4.6 Local gate green (baseline + delta) — c6f4668

#### Manual

- [x] 4.7 [reviewer] (CI at ship) gate log shows Test Files passed with none failed — CI ci-local@11ab01a
- [x] 4.8 [human] Confirm the new alarm paths against PRD v1 Non-Goal "no real-time alerts" and PRD v2 Open Question 1 — decyzja właściciela 2026-11-13: mail od razu przy padzie portalu (OnFailure) to świadomy wyjątek od „bez alertów w czasie rzeczywistym”; gotowość logowania tylko w piątkowej kontroli
- [x] 4.9 [human] Reinstall deploy/ after the verified deploy; next check shows not-enabled lines without alarm — zamknięty z dowodem 2026-11-14: reinstalacja deploy/ z main f78356f (install-ops: 16 zmian), kontrola 08:59 UTC: `run: mode=check portal=not-enabled`, exit=0, bez maila
- [x] 4.10 [human] Record server Docker version, live-restore and how docker-ce upgrades restart dockerd in runbook § 16 — 2026-11-14: docker-ce 29.8.2, live-restore off, upgrades manual only (not in unattended-upgrades); runbook § 16 „Nadzór portalu”
- [x] 4.11 [human] After § 16: drill docker stop, hung server and docker restart with the expected mails — 2026-11-14: docker stop exit=143 restart no mail; hung server health-kill exit=137 restart one mail; docker restart not drilled on the shared host (decyzja właściciela 2026-11-14); runbook § 16
- [x] 4.12 [human] After § 17: pull lines visible in ad-ops runs; disabling the backup timer alarms after setup; timer re-enabled — zweryfikowane 2026-11-26: pull: list/get/ack w ssh ad-ops runs; po wyłączeniu timera kopii kontrola na żądanie dała backup=not-enabled after-setup, alert=yes reasons=backup-after-setup i mail alarmu; timer włączony z powrotem, backup_timer=enabled (H-009)
