# Transcript home proxy (F-03) Implementation Plan

## Overview

Roadmap foundation F-03: on the target server both transcript mechanisms (`youtube-transcript`, `yt-dlp`) reach the
video service through a proxy in the author's home network, reachable only in the author's tailnet; the rest of the
server does not use it; the F-01 probe repeated through the proxy is green and recorded (PRD FR-004, Open Question 2;
unlocks S-03). This plan builds, and proves offline:

- an engine that honours the HTTP(S) proxy given by its container environment (global `fetch` through Node's
  `NODE_USE_ENV_PROXY`, `yt-dlp` through the inherited env), says `proxy=none|set` in the probe header (never the
  value), fails legibly when the proxy is down, and reads the re-probe correctly (audit P1, P2);
- `ad-ops-root` reading the proxy address from a root-owned file `/opt/ai-digest/transcript-proxy`, validating it
  strictly, and handing it ONLY to the probe container through a root-only temporary `--env-file` (never argv, never
  the image, never printed), with exit 3 for "the probe did not run" (P3), a legible image check (P4) and a lock plus
  stale-container removal (P8);
- an image smoke that runs both real mechanisms in the image through a fake proxy on an internal Docker network;
- the runbook steps a human follows (home Raspberry Pi with tinyproxy, the server file, the reachability check, the
  re-probe).

The outcome ("the probe through the proxy is green on the server") needs `[human]` rows after F-02 is live. At archive
F-03 becomes `in-progress`, never `done`.

## Current State Analysis

- `src/core/transcripts/primary.ts` `probePrimary` wraps the injected `fetch` in `observingFetch`;
  `src/core/run-probe-transcripts.ts` `defaultRunProbeTranscriptsDeps` injects Node's global `fetch`.
  `youtube-transcript` 1.3.1 uses `config?.fetch ?? fetch` at all three call sites (research (a)). A transport error
  ends in `classify`'s last branch as `detail="fetch failed"` (cause dropped). The `ok` branch ignores `obs`
  (audit P2: a failed InnerTube call hidden behind a watch-page success).
- `src/core/transcripts/fallback.ts` `probeFallback`: the `timedOut` branch runs before the `BLOCKED` stderr test
  (audit P1); `defaultRunYtDlp` spawns `yt-dlp` without `env`, so the child inherits the process env (research (b)).
- `src/core/transcripts/types.ts` `sanitizeDetail`: one line, quotes replaced, 200 chars; no credential scrub.
- `runProbeTranscripts` header: `probe-transcripts: <n> videos x 2 mechanisms`; engine exit 0/1/2.
- `deploy/ops/ad-ops-root` `cmd_probe_transcripts`: `read_tag APP_TAG` → `docker image inspect … >/dev/null 2>&1`
  (P4: daemon errors read as "not present") → `timeout --kill-after=10 900 docker run --rm --name ad-ops-probe
  --pull never <hardening> --memory 1g --pids-limit 256 <image> probe-transcripts`; every failure exits 1 (P3); no
  `-e`/`--env-file`; a stale `ad-ops-probe` makes the run fail (P8). One top-level `trap … EXIT` writes the audit line.
- `deploy/ops/ad-ops.test.ts` `describe("probe-transcripts")` pins the full DRY argv and asserts `--env-file`/` -e `
  are absent; docker/timeout stubs driven by `STUB_*` env. `deploy/ops/install-ops.test.sh` prints `PASS:
  probe-transcripts without APP_TAG exits 1 before docker` (seen in `scripts/ci-local.sh --log
  33e9cbc25885e273d2a5c94a8c6231bbdb74c51c ops-check`).
- `scripts/image-smoke.sh`: probe checks offline only (`--network none`, 8 `error` rows, exit 1); `image env` check
  has no proxy variables. Used by ci-local job `image` and by workflow `Deploy` (`build`).
- `deploy/README.md` § 12 documents the probe (exit 1 also for "container did not run"); § 13 the F-02 human steps.
- Node in the image `22.22.3`, in the ci-local gate `node:22-bookworm` (`.nvmrc` `22`); `NODE_USE_ENV_PROXY` exists
  since v22.21.0 and prints `[UNDICI-EHPA] … experimental` on stderr (research (a)).
- No `context/foundation/lessons.md` (no lesson to apply). E2E off. No migration (profile § 4).

## Desired End State

- With `HTTPS_PROXY`/`HTTP_PROXY`, `NODE_USE_ENV_PROXY=1` in its env, `probe-transcripts` sends every request of both
  mechanisms as `CONNECT www.youtube.com:443` to the proxy; the header says `proxy=set`; no output line contains the
  proxy value; a refused proxy gives `result=error` with the cause (never `blocked`). Proven by
  `src/core/transcripts/proxy.test.ts` (Vitest, fake proxy) and by `scripts/image-smoke.sh` (real image).
- `ssh ad-ops probe-transcripts` with no `/opt/ai-digest/transcript-proxy` behaves as today plus `proxy_file=none`;
  with a valid root-owned file the probe container (and nothing else) gets the env through `--env-file`; an invalid
  file stops before docker with exit 3. `ssh ad-ops status` shows `proxy_file=none|set|invalid`. Proven by
  `deploy/ops/ad-ops.test.ts` (dry-run) and the Ubuntu installer container test (real root ownership).
- `deploy/README.md` § 12 (exit codes, `proxy=`/`proxy_file=`, `Pośrednik` column) and new § 14 list every human step.

### Key Discoveries:

- Lowercase `https_proxy` wins over `HTTPS_PROXY` in Node and in yt-dlp's `urllib.request.getproxies` (research,
  External sources): any test child env must delete both cases inherited from the parent (the agent sandbox itself
  sets proxy variables), then set only what the test means.
- yt-dlp `-v` prints the proxy URL in full; `--proxy ""` overrides the env. The probe argv must never gain either.
- Docker `--env-file` takes values literally; `-e K=V` is visible in `ps` and in `ad-ops-root`'s `DRY:` lines; bare
  `-e K` would give the docker CLI itself the proxy (research (d)).
- A proxy CONNECT refusal reaches `fetch` as `TypeError("fetch failed")` with cause "Request was cancelled."; a closed
  port as cause `ECONNREFUSED`; yt-dlp prints `Unable to connect to proxy … Tunnel connection failed: 403 Forbidden`,
  which does not match `BLOCKED` (research (a), (b)).
- MagicDNS is not guaranteed inside a bridge container; the CONNECT target needs no client DNS (research (c)).

## What We're NOT Doing

- No real YouTube in the suite or the smoke; no server contact beyond `ssh ad-ops help|status`; no ops install,
  no file on the server, no image on the server (all `[human]`).
- No `undici` dependency; no `--proxy` in the yt-dlp argv; nothing proxy-related in `Dockerfile`, `docker/yt-dlp.conf`,
  Docker daemon config or `install-ops.sh` (the installer never creates or writes the proxy file).
- No proxy for `fetch`, `add-source`, Docker pulls, `ad-deploy-root` or CoiledSpring.
- No transcript storage, no `BLOCK_REASON` widening (S-03 follow-ups `2026-11-08-server-transcript-probe` #2, #4).
- Audit P5-P7, P9 stay out (follow-up, Trigger S-03). No migration. No edit of `autonomous-run.md` (no profile change).

## Implementation Approach

Four vertical phases, each green on its own:

1. **Engine** (tdd): proxy state in the header, legible proxy failures, credential scrub, P1, P2; an end-to-end Vitest
   proof with a fake CONNECT proxy and a `tsx` child of the real CLI.
2. **`ad-ops-root`** (tdd): proxy file → validated → root-only `--env-file` for the probe container only; exit 3, P4,
   P8, `proxy_file=` in `status`; installer container test proves real root ownership.
3. **Image smoke through a fake proxy** (impl): both real mechanisms in the image, internal network, no egress.
4. **Runbook, docs, follow-ups, seam sweep, `[human]` rows** (impl).

The phases follow research § Proposed phases unchanged.

## Critical Implementation Details

- **The proxy environment (one set, everywhere):** exactly these lines, in this order, in `ad-ops-root`'s env-file,
  the smoke's env-file and the Vitest child env:
  `HTTPS_PROXY=<v>`, `HTTP_PROXY=<v>`, `NO_PROXY=localhost,127.0.0.1`, `NODE_USE_ENV_PROXY=1`,
  `NODE_OPTIONS=--disable-warning=UNDICI-EHPA`. The last line suppresses only the experimental-proxy warning (decision
  below); if Node refuses `--disable-warning` in `NODE_OPTIONS`, the phase drops that line everywhere, accepts the
  warning on stderr, and records it in the handoff (stdout rows are unaffected).
- **Never the value:** the engine reads the proxy variables only to decide `none|set` (`HTTPS_PROXY`, `https_proxy`,
  `HTTP_PROXY`, `http_proxy` non-empty → `set`). `ad-ops-root` prints only `proxy_file=none|set|invalid`. No `DRY:`
  line, audit line, stdout or stderr line of either may contain the value; `sanitizeDetail` replaces
  `<scheme>://<userinfo>@` with `<scheme>://***@` as defence in depth. Precisely: the credentials are never printed;
  the proxy host and port CAN appear in a yt-dlp row detail when the proxy refuses the TCP connection (`Unable to
  connect to proxy … HTTPSConnection(host='<h>', port=<p>) … Connection refused`, research (b)) — accepted, see Known
  risks (plan-review F4). `ad-ops-root` writes the env-file with bash builtins only (`printf`/redirection), never
  through an external process whose argv would carry the value (plan-review F6).
- **Engine header:** `probe-transcripts: <n> videos x 2 mechanisms proxy=<none|set>`. When a proxy variable is set
  but `NODE_USE_ENV_PROXY` is not `1`, one stderr line `probe-transcripts: a proxy is set but NODE_USE_ENV_PROXY is not
  1: youtube-transcript goes direct` (header still `proxy=set`).
- **`ad-ops-root` order in `cmd_probe_transcripts`:** (1) proxy file → `none` | `set` | invalid → exit 3 with
  `probe-transcripts: invalid $APP_DIR/transcript-proxy (<reason>; deploy/README.md § 14)`, reason from a fixed list
  (`not a regular file`, `symlink`, `not owned by root`, `group/other access`, `not one line`, `bad value`), never the
  content; (2) `read_tag APP_TAG` → exit 3; (3) `docker image inspect` with stderr captured: `No such image` → `not
  present; pull it (§ 6)` exit 3, other failure → `docker error: <first stderr line, sanitized>` exit 3; (4) `flock -n
  $APP_DIR/.probe.lock` busy → `another probe is running` exit 3; (5) `docker rm -f ad-ops-probe` (safe under the
  lock); (6) print `app_tag=…`, `proxy_file=…`; (7) when `set`: `umask 077`, `mktemp $APP_DIR/.probe-env.XXXXXX`,
  write the five lines, add `--env-file <path>` to the fixed argv; (8) `timeout … docker run … | tee <root-only temp
  stdout copy>` under `pipefail`; (9) exit 0 when the container exited 0; 1 only when it exited 1 AND its stdout has
  exactly two `^summary mechanism=` lines; everything else (124, 137, 2, other codes, exit 1 without summaries) → a
  named message and exit 3. Exit codes: 0 all ok, 1 the probe ran and some pair is not ok, 2 usage, 3 the probe did not
  run.
- **Cleanup and the existing trap:** the script already owns one `trap … EXIT` (audit line). Temp files are removed by
  a cleanup function called from THAT trap (one trap, extended), never by a second `trap … EXIT` that would replace
  the audit trap. The lock file `$APP_DIR/.probe.lock` is NEVER removed (mirror `ad-deploy-root` `cmd_deploy`:
  `exec 9>"$APP_DIR/.deploy.lock"; flock -n 9`): unlinking a flock file lets a waiter holding the old inode and a new
  caller on a fresh inode run two probes at once (plan-review F2). Under the lock, before writing a new env-file,
  remove stale `$APP_DIR/.probe-env.*` / stdout copies left by a SIGKILL with `find "$APP_DIR" -maxdepth 1 -name
  '.probe-env.*' -type f -delete` (the script runs `set -f`: no glob) (plan-review F6).
- **File checks portable to Bash 3.2 (macOS tests) and Ubuntu:** no `stat -c`/`stat -f`; use `[[ -L ]]`, `[[ -f ]]`
  and `find "$f" -maxdepth 0 -user <uid> ! -perm -g=r ! -perm -g=w ! -perm -o=r ! -perm -o=w` (or equivalent). The
  required owner is uid 0, except in dry-run (`AD_OPS_DRY_RUN=1`), where it is the invoking uid (tests run unprivileged;
  sudo resets env, so dry-run cannot be reached on the server). Size ≤ 512 bytes; exactly one non-empty line (a final
  newline allowed).
- **Value grammar (bash `=~`, then numeric checks):** `^http://` + optional userinfo `[A-Za-z0-9._~-]{1,64}:[A-Za-z0-9._~-]{1,128}@`
  + host = IPv4 in `100.64.0.0/10` (octets ≤ 255) OR a lowercase DNS name with ≥ 2 labels whose last label is
  alphabetic (so no other IP literal passes) + `:` port 1–65535 without leading zero + optional `/`. No `%` (no
  percent-encoding), no `https://` proxy scheme, no path/query.
- **Vitest child never reaches the internet:** before the probe child, a guard child (`node -e` fetch of
  `http://proxy-guard.invalid/` with the same env) must make the fake proxy record `CONNECT proxy-guard.invalid:80`;
  if it does not, the test fails WITHOUT spawning the probe child. The fake proxy answers every CONNECT with `403` and
  closes. The probe child is spawned asynchronously (the proxy lives in the test process).

## Phase 1: Engine honours and reports the container's proxy, test-first

Driver: tdd
Driver why: no proxy reporting, cause detail, scrub or P1/P2 behaviour exists, and Vitest cases (unit + fake-proxy child) fail first.
Full e2e in phase gate: no

### Overview

The engine side of the proxy: both mechanisms take the transport from the environment, the probe says which, and
failures read correctly. Proven end to end offline.

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/transcripts/proxy.test.ts` (new), `src/core/transcripts/fallback.test.ts`,
`src/core/transcripts/primary.test.ts`, `src/core/run-probe-transcripts.test.ts` (also the `sanitizeDetail` scrub
case)

**Intent**: Pin every behaviour below before writing it.

**Contract**: cases —
- `proxy.test.ts`: fake CONNECT proxy (`http.createServer` + `connect` handler recording `req.url` and whether
  `proxy-authorization` was sent, answering `HTTP/1.1 403 Forbidden`); stub `yt-dlp` script first on the child `PATH`
  that writes its `HTTPS_PROXY` and `$*` to a temp file, prints `ERROR: Unable to connect to proxy` and exits 1; child
  env = parent env minus every case of `*_proxy`/`*_PROXY`/`NODE_USE_ENV_PROXY`/`NODE_OPTIONS`, plus the five lines
  with `<v> = http://probe:s3cret-value@127.0.0.1:<port>`; guard child as in Critical Implementation Details; then
  `tsx src/core/cli.ts probe-transcripts` (async, `cwd` a temp dir, timeout ≈ 60 s). Asserts: exit 1; header ends
  `proxy=set`; 4 `mechanism=youtube-transcript result=error` rows with `detail="fetch failed: Request was cancelled."` (the CONNECT-403 cause, research (a); if
  Node reports another cause, pin the observed one and use the same string in Phase 3); no `result=blocked`;
  the proxy recorded ≥ 4 `CONNECT www.youtube.com:443`, each with credentials; the stub saw `HTTPS_PROXY` equal to
  `<v>` and an argv without `--proxy` and `-v`; stdout+stderr contain neither `s3cret-value` nor `127.0.0.1:<port>`;
  stderr has no `UNDICI-EHPA`.
- `fallback.test.ts`: (P1) timed out + `HTTP Error 429` stderr → `blocked`, detail ends `; timeout after 90000 ms`;
  plain timeout → `error`, detail `timeout after 90000 ms` plus the last `ERROR:`/`WARNING:` line when present
  (replaces `a timed out run -> error 'timeout'`); `Unable to connect to proxy … Tunnel connection failed: 403
  Forbidden` → `error`, never `blocked`.
- `primary.test.ts`: a `fetch` rejecting `TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } })` →
  `error`, detail `fetch failed: ECONNREFUSED`; cause without code → its message; (P2) watch-page success after an
  InnerTube `LOGIN_REQUIRED` (or non-2xx, or no response) → `ok` with detail `innertube <LOGIN_REQUIRED|status|no
  response>; path=watch`; InnerTube success → `ok` without detail.
- header: `proxy=none` with an empty env, `proxy=set` for each of the four variable spellings, the stderr warning
  when set without `NODE_USE_ENV_PROXY=1`; `sanitizeDetail("… http://u:p@100.64.1.2:8888 …")` contains
  `http://***@100.64.1.2:8888` and not `u:p`.

#### 2. Engine changes

**Files**: `src/core/run-probe-transcripts.ts`, `src/core/transcripts/primary.ts`, `src/core/transcripts/fallback.ts`,
`src/core/transcripts/types.ts`

**Intent**: `RunProbeDeps` gains the proxy state (derived from an env object in `defaultRunProbeTranscriptsDeps`, an
exported pure helper so tests need no `process.env` mutation); header and warning as in Critical Implementation
Details. `classify`'s last branch appends the cause (`cause.code ?? cause.message`). The `ok` branch of `probePrimary`
annotates from `obs` (P2). `probeFallback` tests stderr classes before the timeout and keeps the timeout in the detail
(P1). `sanitizeDetail` scrubs userinfo. No change to the HTTP path, the yt-dlp argv or `/etc/yt-dlp.conf`.

**Contract**: header `probe-transcripts: <n> videos x 2 mechanisms proxy=<none|set>`; engine exit codes unchanged
(0/1/2); `ProbeResult` shape unchanged.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/transcripts src/core/run-probe-transcripts.test.ts` (sandbox disabled) fails on the new cases; every other test file passes
- Green: the same command passes; `proxy.test.ts` observed ≥ 4 `CONNECT www.youtube.com:443` (count recorded in the handoff)
- Deliberate break + meta-check: (a) drop `NODE_USE_ENV_PROXY` from the child env → the guard assertion goes red and the probe child is NOT spawned (meta-check: proves the proof depends on Node's env switch and that a broken switch cannot leak a real request); (b) restore the old `timedOut`-first order → the P1 case goes red; (c) remove the userinfo scrub → the scrub case goes red. Each restored
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 22 files / 395 tests + delta: +1 file, + the new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Read `proxy.test.ts`: the child env deletes both cases of every proxy variable before setting them, the guard runs first, and nothing in the test can reach a real host
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> gate` has a line matching `Test Files .* passed` and none matching `Test Files .* failed` (Node of `node:22-bookworm` honours the switch) — the same line kind seen as `Test Files … 22 passed (22)` in `scripts/ci-local.sh --log 33e9cbc25885e273d2a5c94a8c6231bbdb74c51c gate`

**Implementation Note**: Vitest with the sandbox disabled (contract: tsx IPC `listen EPERM`). No server contact.

---

## Phase 2: `ad-ops-root` proxy file to the probe container only, exit codes, test-first

Driver: tdd
Driver why: `ad-ops-root` has no proxy-file path, no exit 3, no lock; dry-run cases in `deploy/ops/ad-ops.test.ts` fail first.
Full e2e in phase gate: no

### Overview

The server side: one root-owned file, validated, delivered by `--env-file` to one container, never shown; the probe's
exit codes tell "ran" from "did not run".

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/ops/ad-ops.test.ts`

**Intent**: Extend stubs: docker stub prints `STUB_DOCKER_STDERR` on stderr for non-`run` subcommands, copies the
file after `--env-file` into `$STUB_ENVFILE_COPY` on `run`, and prints `STUB_DOCKER_RUN_STDOUT` on `run`; a `flock`
stub (exit `STUB_FLOCK_EXIT`, default 0).

**Contract**: cases — (1) no proxy file → DRY argv identical to today's pinned line plus nothing else, stdout
`app_tag=…` then `proxy_file=none`; (2) valid file (`0600`, owned by the test uid) for each accepted form
(`http://100.64.0.1:8888`, `http://100.127.255.254:3128/`, `http://user:pass@proxy.example.com:8080`) → the DRY argv
gains exactly `--env-file <path under APP_DIR>` before the image, the copied env-file equals the five lines,
`proxy_file=set`, the temp file is gone afterwards; (3) the value never appears in stdout, stderr, DRY or AUDIT lines
(credential and IP forms); (4) refusals with exit 3, no docker call, reason printed, value not printed: symlink,
directory, mode `0644`, mode `0640`, two lines, empty, `https://…`, `http://10.0.0.1:8888`, `http://100.128.0.1:8888`,
`http://1.2.3.4:80`, port `0`/`65536`/`080`, `%` in userinfo, a path, trailing spaces; (5) no `APP_TAG` → 3; (6)
`No such image` → 3 + `pull it`; daemon error → 3 + `docker error:`; (7) lock busy → 3, no `docker run`; after a run `.probe.lock` still exists and no `.probe-env.*` remains (a
pre-seeded stale `.probe-env.x` is removed); (8)
`docker rm -f ad-ops-probe` precedes `docker run`; (9) container exit 1 with two `summary mechanism=` lines → 1;
exit 1 without them → 3; 124, 137, 125 → 3 with their messages; 0 → 0; (10) `status` prints `proxy_file=none|set|invalid`
and `image_present=unknown` on a docker error that is not `No such image`; (11) help lists the exit codes.

#### 2. Root script

**File**: `deploy/ops/ad-ops-root`

**Intent**: `cmd_probe_transcripts` and `cmd_status` as in Critical Implementation Details: a `read_proxy_file`
helper (validation only, returns the state; the value stays in a local variable used only to write the env-file),
`image_present` helper shared by `status` and the probe (P4), lock + stale removal (P8), stdout copy + summary count
(P3), one cleanup function called from the existing EXIT trap. Header comment names the file and that its value is a
secret. Bash 3.2 compatible.

**Contract**: exit 0/1/2/3 as above; output keys `app_tag=`, `proxy_file=`; file `$APP_DIR/transcript-proxy`.

#### 3. Installer container test

**File**: `deploy/ops/install-ops.test.sh`

**Intent**: The existing probe check expects 3 (`PASS: probe-transcripts without APP_TAG exits 3 before docker`). New
checks run as root in Ubuntu: installer created no `/opt/ai-digest/transcript-proxy`; a valid root `0600` file passes
validation (the run proceeds to the APP_TAG refusal); the same file `chown nobody` → `not owned by root`, exit 3, value
absent from the output; a symlink to a valid root file → `symlink`, exit 3. Files removed afterwards.

**Contract**: new lines `PASS: probe-transcripts without APP_TAG exits 3 before docker` (replaces the `exits 1` line),
`PASS: installer creates no transcript-proxy file`, `PASS: probe-transcripts proxy file: root-owned accepted, foreign
owner and symlink refused with exit 3, value never printed`, before `ALL PASSED`. Gate command unchanged:
`docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` (CI job `ops-check`).

### Success Criteria:

#### Automated Verification:

- Red first: with only the test changes, `node_modules/.bin/vitest run deploy/ops/ad-ops.test.ts` (sandbox disabled) fails on the new cases; every other test file passes
- Green: the same command passes every listed case (count recorded in the handoff)
- Installer container test: `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` (sandbox disabled) prints the three PASS lines above and `ALL PASSED`
- Shell: `/bin/bash -n deploy/ops/ad-ops-root` exits 0; `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` (sandbox disabled) prints nothing
- Deliberate break + meta-check: (a) pass the proxy as `-e "HTTPS_PROXY=$value"` instead of the env-file → case (3) goes red (meta-check: proves the assertion inspects the DRY argv for the value, not merely the absence of `--env-file`); (b) drop the owner check → the container test's foreign-owner check fails (Vitest stays green: dry-run cannot prove root ownership — that is why the container test exists); (c) add a second `trap … EXIT` for cleanup → the AUDIT `result exit=` case goes red; (d) map container exit 1 without summaries to 1 → case (9) goes red. Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phase 1 delta, no new Vitest file)

#### Manual Verification:

- [reviewer] Read `cmd_probe_transcripts`: no caller input reaches docker, the value only reaches the env-file (0600, removed on every exit path through the one EXIT trap), docker and other containers get no proxy, validation rejects every non-listed form
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> ops-check` has a line matching `^PASS: probe-transcripts without APP_TAG exits 3 before docker$` before `ALL PASSED` — the same line kind seen as `PASS: probe-transcripts without APP_TAG exits 1 before docker` in `scripts/ci-local.sh --log 33e9cbc25885e273d2a5c94a8c6231bbdb74c51c ops-check`

**Implementation Note**: Changing `ad-ops-root` needs the maintainer's ops re-install (§ 3) — a `[human]` row in
Phase 4. The run never runs `install-ops.sh` on the server.

---

## Phase 3: Image smoke through a fake proxy

Driver: impl
Driver why: the proof is a shell smoke of the built image on an internal Docker network, not a Vitest red→green loop.
Full e2e in phase gate: no

### Overview

The real `yt-dlp` and the real in-image Node honour the env-file, with no egress.

### Changes Required:

#### 1. Smoke

**File**: `scripts/image-smoke.sh`

**Intent**: After the offline probe check: create `docker network create --internal ad-smoke-px-$$`; start a proxy
container from the same image (`--entrypoint node -e '<inline CONNECT logger answering 403>'`, port 3128, name
`ad-smoke-px-$$-proxy`); write a temp env-file with the five lines and `<v> = http://smoke:smoke-secret@ad-smoke-px-$$-proxy:3128`;
run `probe-transcripts` with the probe hardening flags minus `--network none`, plus `--network <net> --env-file
<file>`; assert exit 1, header `proxy=set`, 8 `result=error` rows, no `blocked`, `yt-dlp` rows' detail mentions
`Unable to connect to proxy`, `youtube-transcript` rows' detail is POSITIVELY the CONNECT-403 cause (`fetch failed:
Request was cancelled.`, research (a) in-image; the same string `proxy.test.ts` pins in Phase 1) and matches neither
`ENOTFOUND` nor `EAI_AGAIN` — the positive match is the proof, because the CONNECT count below is shared with yt-dlp
(which alone makes ≥ 8 through retries) and Docker's DNS on `--internal` networks differs by version (plan-review F3),
the proxy log (`docker logs`) has ≥ 8 `CONNECT www.youtube.com:443`, the output
contains neither `smoke-secret` nor `UNDICI-EHPA`. A `trap` removes containers, network and file on every exit. The
`image env` check also fails when `Config.Env` has any `*_PROXY`/`*_proxy`, `NODE_USE_ENV_PROXY` or `NODE_OPTIONS`.

**Contract**: new line `PASS: probe-transcripts through a fake proxy: both mechanisms CONNECT www.youtube.com:443,
proxy=set, no credentials in output` before `ALL PASSED`. Gate command (job `image`, unchanged form):
`docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local`.

### Success Criteria:

#### Automated Verification:

- `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` (sandbox disabled) prints the new PASS line and `ALL PASSED`; afterwards `docker network ls --filter name=ad-smoke-px` and `docker ps -a --filter name=ad-smoke-px` list nothing
- Shellcheck over the full set (as in Phase 2) prints nothing
- Deliberate break + meta-check: (a) drop `NODE_USE_ENV_PROXY=1` from the smoke env-file → the positive `youtube-transcript` detail check goes red (direct: no `Request was cancelled.`) while the yt-dlp check stays green (meta-check: the two mechanisms are proven separately); (b) build a scratch image `FROM ai-digest:local` with `ENV HTTPS_PROXY=x` → the `image env` check goes red. Each restored, scratch image removed
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phase 1 delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> image` has a line matching `^PASS: probe-transcripts through a fake proxy: ` before `ALL PASSED` — the same line kind seen as `PASS: probe-transcripts offline: 8 error rows, exit 1` in `scripts/ci-local.sh --log 33e9cbc25885e273d2a5c94a8c6231bbdb74c51c image`

**Implementation Note**: The same script runs in workflow `Deploy` `build` (GitHub runner); internal networks work
there too. No `--platform` on pulls of shared base images (profile § 8).

---

## Phase 4: Runbook, docs, follow-ups and seam sweep

Driver: impl
Driver why: documentation and naming consistency, proven by grep checks, with no behaviour a failing test could lead.
Full e2e in phase gate: no

### Overview

What the maintainer follows, what agents read, what is carried, and the `[human]` checklist.

### Changes Required:

#### 1. Runbook

**File**: `deploy/README.md`

**Intent** (Polish): § 12 — header with `proxy=`, `proxy_file=` from `ad-ops-root`, exit codes 0/1/2/3, a `Pośrednik`
column in „Wyniki” (`brak` for the 2026-11-09 row), steps point at § 14. New § 14 „Pośrednik domowy dla transkryptów
(F-03)”: how it works (file → `ad-ops-root` → `--env-file` → only the probe container; Docker, other containers and
CoiledSpring without proxy; value never printed); maintainer steps: (1) Raspberry Pi in the tailnet: `apt install
tinyproxy`, `/etc/tinyproxy/tinyproxy.conf` with `Port 8888`, `Listen <Pi tailnet IP>`, `Allow <server tailnet IP>`
only, `ConnectPort 443`, small `MaxClients`, systemd drop-in `After=tailscaled.service` + `Wants=` +
`Restart=on-failure`, Tailscale ACL server → Pi:8888 only, check from another tailnet host gets 403; (2) server as root:
`install -m 600 -o root -g root /dev/null /opt/ai-digest/transcript-proxy`, write one line `http://<Pi tailnet
IP>:8888` with an editor (not `echo` into shell history), `ssh ad-ops status` shows `proxy_file=set`, and
`/root/.docker/config.json` (if present) has no `proxies` key (it would give every container a proxy); (3)
reachability bridge → tailnet: the `docker run --rm --pull never --entrypoint node <image> -e "<net.connect>"` one-liner
from research (c) prints `ok`; (4) ops re-install from merged `main` (§ 3); (5) the new image on the server through
`Deploy` (§ 13, after F-02's steps) or § 6; (6) `ssh ad-ops probe-transcripts` → expect `proxy_file=set`, header
`proxy=set`; record the row (also whether yt-dlp's `--js-runtimes node` solved challenges); (7) close PRD Open
Question 2 (`/10x-prd`) and F-03 (`/10x-roadmap`). Disabling = remove the file. Paid fallback = same file with
`http://user:pass@host:port` (allowed characters listed). § 1 mentions the file.

**Contract**: § 14 exists; file path, key names and exit codes identical to `ad-ops-root`.

#### 2. Agent docs and follow-ups

**Files**: `AGENTS.md`, `context/changes/transcript-home-proxy/follow-ups/review-fixes.md` (new)

**Intent**: `AGENTS.md` `probe-transcripts` entry: honours `HTTPS_PROXY`/`HTTP_PROXY` with `NODE_USE_ENV_PROXY=1`,
prints `proxy=`; `ad-ops probe-transcripts` exit 3. Follow-ups, each with `Trigger:`: audit P5-P7, P9 (Trigger: S-03);
`NODE_USE_ENV_PROXY` experimental — re-run `proxy.test.ts` and the smoke on any Node change (Trigger: a change of the
Node version in `Dockerfile` or `.nvmrc`); S-03/S-07 engine container must get the same env-file and only it (Trigger:
S-03, S-07); percent-encoded credentials for a paid proxy (Trigger: switching to a paid proxy whose credentials need
`%`); `--js-runtimes node` evidence still open until the `[human]` re-probe (Trigger: the re-probe row).

#### 3. Seam sweep

**Intent**: One name per concept across `ad-ops-root`, `ad-ops.test.ts`, `install-ops.test.sh`, `image-smoke.sh`,
`proxy.test.ts`, `deploy/README.md`, `AGENTS.md`: `transcript-proxy`, `proxy_file=`, `proxy=`, the five env lines,
exit 3; remove stale text („1 … albo kontener nie zadziałał”, the old header without `proxy=`); the hardening string
still identical in `ad-ops-root`, `ad-deploy-root`, `image-smoke.sh`.

### Success Criteria:

#### Automated Verification:

- Seam sweep: `rg -n "albo kontener nie zadziałał|exits 1 before docker" deploy scripts AGENTS.md` prints nothing; `rg -c "NODE_USE_ENV_PROXY=1" deploy/ops/ad-ops-root scripts/image-smoke.sh src/core/transcripts/proxy.test.ts deploy/README.md` counts ≥ 1 in each; `rg -c "transcript-proxy" deploy/ops/ad-ops-root deploy/ops/install-ops.test.sh deploy/README.md` ≥ 1 in each; `rg -c -F -- "--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges" deploy/ops/ad-ops-root scripts/image-smoke.sh` ≥ 1 in each, and `rg -c -F -- '--tmpfs "/tmp:rw,exec,nosuid,nodev,size=256m"' deploy/ops/ad-deploy-root` ≥ 1 (its `smoke` `hard=` array quotes the value and breaks the line before `--cap-drop`, so the one-line literal cannot match there; `ad-deploy-root` is out of scope — plan-review F1); `rg -n "HTTPS_PROXY|NODE_USE_ENV_PROXY" Dockerfile docker/ deploy/ops/install-ops.sh` prints nothing; `follow-ups/review-fixes.md` has 5 `Trigger:` lines
- `rule files`: `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- Scope: `git diff main --stat` lists only `src/core/transcripts/*`, `src/core/run-probe-transcripts*`, `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts`, `deploy/ops/install-ops.test.sh`, `scripts/image-smoke.sh`, `deploy/README.md`, `AGENTS.md`, `context/foundation/roadmap.md` and the change dir
- Deliberate break + meta-check: rename `proxy_file=` to `proxy-file=` in `deploy/README.md` § 14 only → the key check `rg -c "proxy_file=" deploy/ops/ad-ops-root deploy/README.md` shows the README count drop to the § 12 mention only; restore (meta-check: the grep catches a drifted key, not merely the file's existence)
- Local gate green in contract order (sandbox disabled for Vitest; baseline + all deltas: +1 file, the new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Read § 12 and § 14 as the maintainer: each step names where it happens (Pi, Tailscale admin, server, Mac), the order is Pi → file → reachability → ops re-install → image → re-probe, and no step prints the proxy value
- [human] Raspberry Pi: tinyproxy listening only on its tailnet IP, `Allow` only the server's tailnet IP, `ConnectPort 443`, systemd after `tailscaled`, Tailscale ACL server → Pi:8888; a non-allowed host gets 403 (§ 14 step 1)
- [human] Server, as root: `/opt/ai-digest/transcript-proxy` root:root 0600 with `http://<Pi tailnet IP>:8888`; `ssh ad-ops status` shows `proxy_file=set` after the ops re-install (§ 14 step 2)
- [human] Server: bridge container → Pi tailnet IP:8888 reachability one-liner prints `ok` (§ 14 step 3)
- [human] Server: re-install ops from merged `main` (§ 3) so `ad-ops-root` has the proxy path and exit 3 (§ 14 step 4)
- [human] New image on the server: through `Deploy` after F-02's § 13 steps (maintainer's order: F-02 human steps first), or § 6 by hand (§ 14 step 5)
- [human] Re-probe `ssh ad-ops probe-transcripts` through the proxy: `proxy_file=set`, header `proxy=set`, result row in § 12 „Wyniki” with `Pośrednik` and the `--js-runtimes node` observation (§ 14 step 6)
- [human] Close PRD Open Question 2 (`/10x-prd`) and F-03 → `done` (`/10x-roadmap`) only after a green re-probe (§ 14 step 7)
- [human] Confirm or reverse: the proxy credentials (paid fallback) live in `/opt/ai-digest/transcript-proxy`, not in `secrets.env` as `shape-notes.md` sketched; the validator already accepts `user:pass@hostname`; `ad-ops probe-transcripts` exit 3 (`## Autonomous decisions`)

**Implementation Note**: The `[human]` rows stay unchecked at archive; the run never touches the server or the Pi.

---

## Testing Strategy

### Unit Tests:

- `primary.test.ts`, `fallback.test.ts`, the probe-runner test: cause in detail, P1, P2, header and warning, scrub.
- `deploy/ops/ad-ops.test.ts`: proxy file states, validation table, env-file delivery, value never printed, exit
  codes, lock, stale removal, `status`.

### Integration Tests:

- `src/core/transcripts/proxy.test.ts`: real CLI under `tsx` through a fake CONNECT proxy, stub `yt-dlp` env proof.
- `deploy/ops/install-ops.test.sh` (Ubuntu 24.04 container): real root ownership, symlink, exit 3 through sudo.
- `scripts/image-smoke.sh`: both real mechanisms in the image through a fake proxy on an internal network.

### Manual Testing Steps:

1. Reviewer: the `[reviewer]` rows of Phases 1–4.
2. Maintainer: the `[human]` rows of Phase 4, in order (§ 14), after F-02's § 13 steps.

## Performance Considerations

`proxy.test.ts` runs the real probe (3 × 2 s pauses + fast 403s): ≈ 10 s, timeout 60 s. The smoke adds one container
run (~8 fast proxy refusals, yt-dlp retries). On the server the probe through a home uplink is slower; the 900 s
limit is unchanged.

## Migration Notes

None: no schema, no data. Rollback = revert the merge and re-install ops; removing the server file restores today's
direct behaviour without any re-install.

## Archive handling (roadmap)

Contract § Change 2 overrides `/10x-archive`'s default (`done`). After the archive skill runs, in the same
`chore(archive): zamknij transcript-home-proxy` commit, `context/foundation/roadmap.md` must show: F-03 `Status:
in-progress` in both the `## At a glance` row and the `### F-03` body (never `done`); no F-03 entry under `## Done`
(remove it if the skill added one); the `## Backlog Handoff` F-03 row's Notes = „proxy w silniku i ad-ops-root scalone;
czeka na Raspberry Pi z tinyproxy, plik /opt/ai-digest/transcript-proxy, reinstalację ops, nowy obraz na serwerze i
ponowną sondę przez pośrednika ([human], deploy/README.md § 14)”; S-03 stays `proposed`. Phase 4's `[human]` rows stay
unchecked; F-03 becomes `done` only through `/10x-roadmap` after a green re-probe. At archive also close
`2026-11-08-server-transcript-probe` #1 with a pointer to this change (proxy chosen); its #3 and
`2026-11-08-vps-agent-ops` #2 (`--js-runtimes node`) stay open with a pointer to the re-probe row. Check: `grep -n
"F-03" context/foundation/roadmap.md` shows `in-progress` and no `done` for F-03; `grep -n "S-03"` still `proposed`.

## References

- Change: `context/changes/transcript-home-proxy/change.md`; research: `context/changes/transcript-home-proxy/research.md`
- Contract: `context/runs/2026-11-09-f02-f03/agent-contract.md` § Change 2
- Format example: `context/archive/2026-11-09-gated-server-deploy/plan.md`
- Code: `src/core/transcripts/primary.ts` `probePrimary`, `observingFetch`, `classify`; `fallback.ts` `probeFallback`,
  `defaultRunYtDlp`, `BLOCKED`; `types.ts` `sanitizeDetail`; `src/core/run-probe-transcripts.ts`
  `runProbeTranscripts`, `defaultRunProbeTranscriptsDeps`; `src/core/run-fetch.test.ts` `real entry point under tsx`;
  `deploy/ops/ad-ops-root` `read_tag`, `run`, `audit`, `cmd_status`, `cmd_probe_transcripts`; `deploy/ops/ad-ops.test.ts`
  `stub`, `root`, `describe("probe-transcripts")`; `deploy/ops/ad-deploy-root` (flock pattern);
  `deploy/ops/install-ops.test.sh` `as_ops`; `scripts/image-smoke.sh` `hard`
- Audit (unmerged, PR #17): `origin/docs/observability-audit-2026-11-08-pending-f01:context/audits/observability/2026-11-09_0022-probe-transcripts-ci-local-recovery.md`

## Known risks

- **Bridge → tailnet egress on the server** is inferred, not observed (research (c)); the `[human]` one-liner proves
  it before the re-probe. If it fails: a recorded follow-up (Tailscale firewall mode / `ts-forward`), not
  `--network host`.
- **`NODE_USE_ENV_PROXY` is experimental** (Stability 1.1); a Node change can alter it — the Vitest guard and the smoke
  catch it (follow-up trigger).
- **The home IP may get blocked too** (PRD OQ2 accepted risk); the paid fallback is a file edit, no code change.
- **`docker inspect` shows `Config.Env` (the value) while the probe container exists** — root/docker group only,
  `--rm` removes it; accepted.
- **Friday dependency on the Pi** (S-07) — out of scope here; S-07 inherits the rule.
- **Proxy host:port in a yt-dlp row** (plan-review F4): when the proxy refuses the TCP connection, yt-dlp's error names
  `host='<h>', port=<p>`, which lands in the row detail (credentials do not; `sanitizeDetail` scrubs `://user:pass@`).
  Accepted: host:port of a tailnet IP or a paid proxy is not a credential, and `ssh ad-ops probe-transcripts` output
  reaches only the maintainer. The § 14 runbook says to check a row before pasting it into § 12 „Wyniki”.
- **Docker CLI proxy injection** (plan-review F5): a `proxies` block in root's `~/.docker/config.json` (or Docker
  Desktop's proxy setting on the Mac) makes the docker CLI add `HTTP_PROXY`/`http_proxy`/`HTTPS_PROXY`/`https_proxy`
  to EVERY container it starts; lowercase wins in Node and yt-dlp, so it would override the env-file and break "only
  the probe container". The server has none today (nothing in the repo writes it); § 14 step 2 adds a check that
  `/root/.docker/config.json` has no `proxies` key. On the Mac the smoke fails closed (internal network), never leaks.
- **`NODE_OPTIONS=--disable-warning=UNDICI-EHPA`** — verified at plan review on Node v22.22.3 (plain `node`, offline,
  `HTTPS_PROXY=http://127.0.0.1:9`): warning suppressed, `fetch failed ECONNREFUSED`; Phase 1 still confirms it under
  `tsx` (sandbox blocked tsx IPC at review).

## Autonomous decisions

- **Global `fetch` via `NODE_USE_ENV_PROXY=1`**, set in the container env (env-file), not in the image or the code.
  Rejected: npm `undici` `EnvHttpProxyAgent` (new dependency, version coupling with Node's bundled undici). Why:
  observed working in-image on Node 22.22.3, zero code in the HTTP path. Would change it: a Node change removing the
  switch.
- **The experimental warning:** suppressed for that one code with `NODE_OPTIONS=--disable-warning=UNDICI-EHPA` in the
  same env set. Rejected: `NODE_NO_WARNINGS=1` (hides every warning), accepting it (noise on every server probe and in
  the § 12 record, easy to mistake for an error). Would change it: Node refusing the flag in `NODE_OPTIONS` → drop the
  line, accept the stderr warning (stdout rows unaffected), record it.
- **Validator accepts the paid-fallback form now** (`http://user:pass@hostname:port`) besides a tailnet IPv4. Rejected:
  tailnet-IP-only (the PRD says the fallback goes „przez to samo ustawienie”; restricting would need another code
  change and ops re-install to switch). Consequence: the value is always treated as a secret (`proxy_file=set`, never
  host:port), file mode without group/other access. Not against the PRD's literal text. Would change it: the
  maintainer wanting host:port printed (then IP-only).
- **Credentials in `/opt/ai-digest/transcript-proxy`, not `secrets.env`** (shape-notes sketch). Why: the contract fixes
  one root-owned file read by `ad-ops-root`; `secrets.env` does not exist yet (S-07) and is meant for the engine's own
  secrets. Deviation from shape-notes (not the PRD) → `[human]` confirm row. Would change it: S-07 designing one secrets
  file for every container.
- **IP, not a MagicDNS name, for the Pi in the runbook** (research (c)); the grammar still allows names for the paid
  fallback. Would change it: a server check that MagicDNS resolves inside bridge containers.
- **Env-file in `$APP_DIR` (`umask 077`, `mktemp`), removed through the existing EXIT trap.** Rejected: `-e K=V`
  (argv, `ps`, DRY lines), bare `-e K` (the docker CLI would carry the proxy). Would change it: none known.
- **Exit 3 = "the probe did not run"** (P3), in. Changes the installer-test PASS line and § 12; no program consumes
  the old code 1 (`scripts/prod-*` do not call the probe). Would change it: a consumer relying on 1.
- **P4 in; P8 as `flock` + `docker rm -f`.** Rejected: bare `rm -f` (kills a concurrent probe), refusing when the name
  exists (a stale exited container blocks forever). Would change it: none.
- **P1, P2 in; P5-P7, P9 out** (follow-up, Trigger S-03). Why: P1/P2 change how the re-probe that closes OQ2 reads.
- **Proxy file checked before `APP_TAG`**, so the Ubuntu container test (no image there) can prove real root ownership.
  Would change it: none.
- **`proxy_file=` in `status` too** — lets the maintainer check step 2 without running the probe. Key names `proxy_file=`
  (what `ad-ops-root` configured) vs `proxy=` (what the container saw) are deliberately different.
- **Offline proof split** (research (e)): Vitest child of the real CLI (primary + stub `yt-dlp` env inheritance) and the
  image smoke (real `yt-dlp` and in-image Node). Guard child first so a broken switch can never reach YouTube.
- **Four phases as research proposed**; drivers tdd, tdd, impl, impl; seam sweep in Phase 4 (last `impl` phase).
- **Roadmap F-03 → `planning` committed with this plan** (contract override of the skill's "do not commit"); archive
  sets `in-progress`, never `done`; S-03 stays `proposed`.
- **No decision against the PRD's literal text.** The one deviation (credential location) is against `shape-notes.md`
  and has a `[human]` row.
- **No questions, no subagents, no plan-brief interview**: research answered every codebase question; the interview
  is replaced by the decisions above (unattended run). Would change it: an interactive session.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Engine honours and reports the container's proxy, test-first

#### Automated

- [x] 1.1 Red first: the new engine cases fail, other files pass — f97dfd7
- [x] 1.2 Green: engine tests pass; proxy.test.ts saw ≥ 4 CONNECT www.youtube.com:443 — f97dfd7
- [x] 1.3 Deliberate breaks (env switch dropped, timeout-first order, scrub removed) go red and are restored — f97dfd7
- [x] 1.4 Local gate green (baseline + delta) — f97dfd7

#### Manual

- [x] 1.5 [reviewer] proxy.test.ts: both env cases deleted, guard first, no real host reachable — impl-review
- [x] 1.6 [reviewer] (CI at ship) gate log Test Files passed, none failed — CI ci-local@7c8c1ab

### Phase 2: ad-ops-root proxy file to the probe container only, exit codes, test-first

#### Automated

- [x] 2.1 Red first: the new ad-ops.test.ts cases fail, other files pass (7ea69e6)
- [x] 2.2 Green: ad-ops.test.ts passes every listed case (7ea69e6)
- [x] 2.3 Installer container test prints the three PASS lines and ALL PASSED (7ea69e6)
- [x] 2.4 bash -n and shellcheck clean (7ea69e6)
- [x] 2.5 Deliberate breaks (value via -e, owner check dropped, second EXIT trap, exit 1 without summaries) go red and are restored (7ea69e6)
- [x] 2.6 Local gate green (baseline + delta) (7ea69e6)

#### Manual

- [x] 2.7 [reviewer] cmd_probe_transcripts: value only in the env-file, removed on every path, no proxy elsewhere, strict grammar — impl-review
- [x] 2.8 [reviewer] (CI at ship) ops-check log shows the exits 3 before docker PASS line before ALL PASSED — CI ci-local@7c8c1ab

### Phase 3: Image smoke through a fake proxy

#### Automated

- [x] 3.1 Image smoke prints the fake-proxy PASS line and ALL PASSED; no ad-smoke-px network or container left — 34b6c43
- [x] 3.2 Shellcheck over the full set clean — 34b6c43
- [x] 3.3 Deliberate breaks (env switch dropped from the smoke env-file, proxy env baked into a scratch image) go red and are restored — 34b6c43
- [x] 3.4 Local gate green (baseline + delta) — 34b6c43

#### Manual

- [x] 3.5 [reviewer] (CI at ship) image log shows the fake-proxy PASS line before ALL PASSED — CI ci-local@7c8c1ab

### Phase 4: Runbook, docs, follow-ups and seam sweep

#### Automated

- [x] 4.1 Seam sweep: names, env set, hardening string, no proxy in the image or installer, five Trigger lines — 442107e
- [x] 4.2 validate-rule-files.sh PASS — 442107e
- [x] 4.3 Scope: diff lists only the planned files — 442107e
- [x] 4.4 Deliberate break (drifted proxy_file key in the runbook) is caught and restored — 442107e
- [x] 4.5 Local gate green (baseline + all deltas) — 442107e

#### Manual

- [x] 4.6 [reviewer] Runbook § 12 and § 14 read as the maintainer: places, order, no value printed — impl-review 9f52421
- [x] 4.7 [human] Raspberry Pi with tinyproxy, tailnet-only listen, Allow server only, ConnectPort 443, ACL; non-allowed host gets 403 — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-10: proxy_file=set, app_tag 02040b1, 8/8 ok, kod 0; PRD Open Question 2 rozstrzygnięte 2026-11-10; F-03 done w roadmapie, PR #20, #26), zamknięte 2026-11-11
- [x] 4.8 [human] Server proxy file root:root 0600; status shows proxy_file=set — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-10: proxy_file=set, app_tag 02040b1, 8/8 ok, kod 0; PRD Open Question 2 rozstrzygnięte 2026-11-10; F-03 done w roadmapie, PR #20, #26), zamknięte 2026-11-11
- [x] 4.9 [human] Bridge container to Pi tailnet IP reachability check prints ok — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-10: proxy_file=set, app_tag 02040b1, 8/8 ok, kod 0; PRD Open Question 2 rozstrzygnięte 2026-11-10; F-03 done w roadmapie, PR #20, #26), zamknięte 2026-11-11
- [x] 4.10 [human] Re-install ops from merged main — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-10: proxy_file=set, app_tag 02040b1, 8/8 ok, kod 0; PRD Open Question 2 rozstrzygnięte 2026-11-10; F-03 done w roadmapie, PR #20, #26), zamknięte 2026-11-11
- [x] 4.11 [human] New image on the server through Deploy (after F-02 steps) or § 6 — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-10: proxy_file=set, app_tag 02040b1, 8/8 ok, kod 0; PRD Open Question 2 rozstrzygnięte 2026-11-10; F-03 done w roadmapie, PR #20, #26), zamknięte 2026-11-11
- [x] 4.12 [human] Re-probe through the proxy and record the row in § 12 Wyniki — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-10: proxy_file=set, app_tag 02040b1, 8/8 ok, kod 0; PRD Open Question 2 rozstrzygnięte 2026-11-10; F-03 done w roadmapie, PR #20, #26), zamknięte 2026-11-11
- [x] 4.13 [human] Close PRD Open Question 2 and F-03 to done after a green re-probe — zrobione (deploy/README.md § 12 „Wyniki”, wiersz 2026-11-10: proxy_file=set, app_tag 02040b1, 8/8 ok, kod 0; PRD Open Question 2 rozstrzygnięte 2026-11-10; F-03 done w roadmapie, PR #20, #26), zamknięte 2026-11-11
- [x] 4.14 [human] Confirm or reverse: credentials in the proxy file not secrets.env, user:pass@hostname accepted, exit 3 — decyzja właściciela 2026-11-11: potwierdzone
