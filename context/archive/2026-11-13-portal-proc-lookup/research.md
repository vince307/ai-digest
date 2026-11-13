---
date: 2026-11-13T12:40:43+01:00
researcher: Claude (autonomous run 2026-11-13-obsfix-s01, research step)
git_commit: e806a02ec6f65aa9f54d7594d2c67c5272df82bb
branch: feat/portal-proc-lookup
repository: ai-digest
topic: "A portal-server process lookup inside the container that is correct natively (amd64 CI, production) and under Rosetta (ci-local)"
tags: [research, portal, image-smoke, health-check, procfs, docker-init]
status: complete
last_updated: 2026-11-13
last_updated_by: Claude (autonomous run 2026-11-13-obsfix-s01, research step)
---

# Research: portal server process lookup, native vs Rosetta

**Date**: 2026-11-13T12:40:43+01:00
**Researcher**: Claude (autonomous run 2026-11-13-obsfix-s01, research step)
**Git Commit**: e806a02ec6f65aa9f54d7594d2c67c5272df82bb
**Branch**: feat/portal-proc-lookup
**Repository**: ai-digest

## Research Question

Which criterion finds exactly the portal server process inside the portal container, both on native Linux (where
Next's `process.title` rewrites `/proc/<pid>/cmdline`) and under Docker Desktop's Rosetta emulation on the maintainer's
Mac (the `scripts/ci-local.sh` job `image`), so that the ci-local proof of the hung-portal kill path transfers to the
native `Deploy` `build` smoke and to production? Edge cases: the health probe's own processes, `docker exec`
processes, docker-init as PID 1, Rosetta's own layout. Derived from `change.md` (claims table, row "Unit tests must
cover both cmdline forms") and handoff § 5.

## Summary

- **Reproduced natively.** A native arm64 build of this repo's `Dockerfile` (no `--platform`, no emulation) run with the
  exact portal flags shows the server's cmdline as `"next-server (v\u0000"` — the title truncated to the 15 bytes the
  original `node\0server.js\0` argv occupied. Under Rosetta (the amd64 image) the same process keeps
  `"node\u0000--no-opt\u0000-r\u0000/proc/.reset\u0000server.js\u0000"`. The current last-argument lookup therefore
  finds nothing natively (count probe exit 1) and finds the server under emulation (exit 0) — the exact split between
  the red `Deploy` run 43416931216 and the green ci-local.
- **Chosen criterion: `pid != 1` and the ppid field of `/proc/<pid>/stat` equals `1`.** In all four observed tables
  (native and emulated; `docker exec` and health-probe contexts) the server (pid 7) is the only process whose parent is
  docker-init (PID 1); `docker exec` and healthcheck processes enter the pid namespace with ppid `0`, and the probe's
  `node` is a child of the healthcheck's `/bin/sh` (ppid `19`). It reads nothing Next or Rosetta controls.
- **Proved by execution natively and emulated**: with the ppid criterion in `health_js` and in a `stop_js` that
  requires exactly one match, both containers found `stopped pid=7`, went unhealthy and exited **137** after 102 s.
- **Rejected**: cmdline (either or both forms — depends on Next's title and the argv length), `/proc/<pid>/comm`
  (`next-server (v` natively vs `next-server (v1` under Rosetta: works only as a prefix of Next's title),
  `/proc/<pid>/exe` (`/usr/local/bin/node` natively vs `/run/rosetta/rosetta` emulated, and probe processes are also
  node). No container-layout change is needed: `--init` stays the precondition.
- **Native full image smoke is not possible on this Mac**: the arm64 image fails the smoke at `yt-dlp does not run`
  (`rosetta error: failed to open elf at /lib64/ld-linux-x86-64.so.2`; `yt-dlp_linux` is an amd64-only binary), long
  before the portal section. The portal section alone runs natively (above).

## Detailed Findings

### Where the lookup lives today

- `deploy/systemd/ai-digest-run.sh` `mode_portal`: local `health_js` (fetch `/api/health` with
  `AbortSignal.timeout(4000)`; failure counter in `/tmp/hc`; at the third failure in a row it scans `/proc/*/cmdline`
  and SIGKILLs every `d!=="1"&&a[a.length-2]==="server.js"`). Run with `PORTAL_FLAGS` (contains `--init`).
- `scripts/image-smoke.sh` portal section: a byte-identical `health_js`, `portal_flags`, and `stop_js` (same
  last-argument test, SIGSTOP, exit 0 if any matched) run through `docker exec … node -e "$stop_js"`, followed by the
  wait for exit code 137.
- `deploy/systemd/ai-digest-run.test.ts`, describe block of the portal mode: test "PORTAL_FLAGS, the health command and
  the health flags equal the image smoke's exactly (impl-review)" pins `health_js` wrapper == smoke (stays useful);
  test "runs the portal under --init …" asserts `js` contains `"server.js"`; test "finds the server by its last
  argument, never PID 1 …" asserts `a[a.length-2]==="server.js"` and `d!=="1"` in both `health_js` and `stop_js`.
  Both of the last two only grep the JS text; nothing executes the lookup.
- `node_modules/next/dist/server/lib/start-server.js` `startServer`: ``process.title = `next-server (v${"16.4.6"})` ``
  unconditionally. The Next standalone `server.js` reaches `startServer`, and the observed native cmdline confirms it.

### Native reproduction (arm64 image, no emulation) vs Rosetta (amd64 image)

Setup: native image `pplookup-arm64:local` built from this branch's `Dockerfile` without `--platform` (build exit 0;
the `ADD` of the amd64 `yt-dlp_linux` does not execute it, so the build succeeds); emulated image `ai-digest:local`
(the maintainer's existing amd64 build, `Architecture: amd64`, used read-only). Both run with exactly the smoke's
`portal_flags` (`--init --entrypoint node -w /app/portal …`, `server.js`) on an `--internal` network, no published
port. `uname -m` inside: `aarch64` and `x86_64`. Dump from `docker exec <c> node -e <dump>` (fields: pid, ppid from
`/proc/<pid>/stat` after the last `)`, `comm`, `readlink exe`, cmdline JSON):

Native arm64:
```
pid=1 ppid=0 self=false comm="docker-init" exe=/usr/sbin/docker-init cmdline="/sbin/docker-init\u0000--\u0000node\u0000server.js\u0000"
pid=7 ppid=1 self=false comm="next-server (v" exe=/usr/local/bin/node cmdline="next-server (v\u0000"
pid=25 ppid=0 self=true comm="node" exe=/usr/local/bin/node cmdline="node\u0000-e\u0000const fs=require(…"
```

Rosetta amd64:
```
pid=1 ppid=0 self=false comm="docker-init" exe=/usr/sbin/docker-init cmdline="/sbin/docker-init\u0000--\u0000node\u0000server.js\u0000"
pid=7 ppid=1 self=false comm="next-server (v1" exe=/run/rosetta/rosetta cmdline="node\u0000--no-opt\u0000-r\u0000/proc/.reset\u0000server.js\u0000"
pid=25 ppid=0 self=true comm="node" exe=/usr/local/bin/node cmdline="node\u0000--no-opt\u0000-r\u0000/proc/.reset\u0000-e\u0000const fs=require(…"
```

Raw `/proc/<pid>/stat` heads (note the space and `(` inside the comm, which is why the ppid must be parsed after the
LAST `)`):
```
native:  1 (docker-init) S 0 1 1 0 -1 …        7 (next-server (v) S 1 7 1 0 -1 …
rosetta: 1 (docker-init) S 0 1 1 0 -1 …        7 (next-server (v1) T 1 7 1 0 -1 …
```
(The `T` state on the emulated server is from this research's own count probe, whose shell substitution failed to
strip `process.kill(…,"SIGSTOP")`, so it stopped pid 7 of that throw-away container; it shows the old lookup does
match under emulation.)

Old lookup, count-only intent, run in both containers: `pplookup-arm64 … exit=1` (no entry ends in `server.js`),
`pplookup-amd64 … exit=0`. This reproduces the CI failure text "no /proc entry ending in server.js" natively.

Inference, not observed on amd64 hardware: native amd64 behaves like native arm64 here, because the rewrite is
Node/libuv overwriting the argv area in the process's own memory (architecture-independent), and the `Deploy` run's
failure on `ubuntu-latest` amd64 matches the arm64 result.

### Health probe and `docker exec` processes (pid namespace view)

A healthcheck command that writes the whole process table to `/tmp/pp` (read back with `docker exec … cat`), with
`Healthcheck.Test` = `["CMD-SHELL","node -e …"]` — the same form `--health-cmd "node -e '$health_js'"` produces:

```
native arm64:
1 ppid=0 comm=docker-init cmdline="/sbin/docker-init\u0000--\u0000node\u0000server.js\u0000" self=false
19 ppid=0 comm=sh cmdline="/bin/sh\u0000-c\u0000node -e \"const fs=…" self=false
25 ppid=19 comm=node cmdline="node\u0000-e\u0000const fs=require(…" self=true
7 ppid=1 comm=next-server (v cmdline="next-server (v\u0000" self=false
rosetta amd64:
1 ppid=0 comm=docker-init …
19 ppid=0 comm=sh cmdline="/bin/sh\u0000-c\u0000node -e …" self=false
25 ppid=19 comm=node cmdline="node\u0000--no-opt\u0000-r\u0000/proc/.reset\u0000-e\u0000…" self=true
7 ppid=1 comm=next-server (v1 cmdline="node\u0000--no-opt\u0000-r\u0000/proc/.reset\u0000server.js\u0000" self=false
```

- Exec'd processes (`docker exec`, the healthcheck's `/bin/sh`) have ppid `0` in the container's pid namespace (their
  parent lives outside it). Observed in both architectures.
- The probe `node` is not exec'd over the shell: `/bin/sh -c` (dash) forks it, so its ppid is the shell's pid (`19`),
  never `1`.
- `/proc/self` and `/proc/thread-self` are symlinks to the reader's own pid (`/proc/self -> 57`), so reading
  `/proc/self/stat` yields the reader's own ppid (`0` or the shell's), never `1`; a non-pid entry such as `self` cannot
  match. Non-numeric `/proc` files (`cpuinfo`, …) have no `stat` child and fall into the existing `catch{}`.
- Rosetta adds no extra process: under emulation the table is the same three or four pids, only `exe` and
  `cmdline`/`comm` differ.

### Candidate evaluation

| Candidate | Native | Rosetta | Verdict |
|---|---|---|---|
| Last cmdline arg `server.js` (today) | no match (`next-server (v\0`) | match | Rejected: the CI failure |
| Match either cmdline form (`next-server (v…` or last arg `server.js`) | match | match | Rejected: the native form is a truncation of Next's title to the original argv length (14 chars + NUL here); a longer argv (extra node flags) or a Next change alters it, and the test would still pin a Next-internal string |
| `/proc/<pid>/comm` prefix `next-server` | `next-server (v` | `next-server (v1` | Rejected as primary: works, but depends on Next's `process.title` (an internal detail of `startServer`); usable only as an extra guard |
| `/proc/<pid>/exe` | `/usr/local/bin/node` | `/run/rosetta/rosetta` | Rejected: differs between the two, and the exec'd probe is also `/usr/local/bin/node` |
| **ppid == 1, pid != 1 (`/proc/<pid>/stat`)** | pid 7 only | pid 7 only | **Chosen**: independent of Next, Rosetta and argv; holds as long as the container runs `--init` and the server is docker-init's only child |
| Drop `--init`, server is PID 1 | — | — | Rejected: SIGKILL sent to a pid namespace's init from inside that namespace is ignored (kernel rule, not tested here), so the health command could not kill a hung server; it would widen the change to `PORTAL_FLAGS` and its pinning tests |

### Kill test with the chosen criterion (executed)

Scratch script (not committed) ran, per architecture, a container with the smoke's flags and health flags
(`--health-interval 30s --health-start-period 20s --health-start-interval 2s --health-timeout 5s --health-retries 3`)
and these candidates:

```
health_js: … if(n>=3)for(const d of fs.readdirSync("/proc"))try{const s=fs.readFileSync("/proc/"+d+"/stat","utf8");if(d!=="1"&&s.slice(s.lastIndexOf(")")+2).split(" ")[1]==="1")process.kill(+d,"SIGKILL")}catch{}process.exit(1)} …   (rest identical to today's health_js)
stop_js:   const fs=require("fs");let k=[];for(const d of fs.readdirSync("/proc"))try{const s=fs.readFileSync("/proc/"+d+"/stat","utf8");if(d!=="1"&&s.slice(s.lastIndexOf(")")+2).split(" ")[1]==="1")k.push(+d)}catch{}if(k.length!==1){console.log("matched="+k);process.exit(1)}process.kill(k[0],"SIGSTOP");console.log("stopped pid="+k[0])
```

Output:
```
pplookup-kill-arm64: health=healthy
stopped pid=7
pplookup-kill-arm64: stop_js exit=0
pplookup-kill-arm64: exited after 102s code=137 health=unhealthy
pplookup-kill-amd64: health=healthy
stopped pid=7
pplookup-kill-amd64: stop_js exit=0
pplookup-kill-amd64: exited after 102s code=137 health=unhealthy
```

So with this criterion the image smoke's kill step would have passed natively (arm64 observed; amd64 native inferred,
see above), and the ci-local (Rosetta) run exercises the same predicate on the same process tree, so its proof
transfers. The candidate `health_js` has no `'` and keeps the wrapper/smoke quoting (`--health-cmd "node -e '$health_js'"`).

### Residual edge case (inferred, not observed)

- An orphan reparented to docker-init (the subreaper) would also have ppid 1. The only plausible source is a probe
  `node` whose `/bin/sh` parent was killed by Docker's `--health-timeout 5s` while the child lived on. The probe aborts
  its own fetch at 4 s, so this needs a stalled probe. Effect on `health_js`: it would SIGKILL that stale probe too
  (harmless; the server is still killed). Effect on a strict `stop_js` (`k.length!==1`): a spurious smoke failure
  with `matched=<pids>` printed — loud, not silent. Not observed in the runs above (the server had no children; the
  Next 16 standalone server spawned none during the checks).

### Making the lookup testable by execution

The JS is inline in two shell files and hard-codes `"/proc"` and `"/tmp/hc"`. A Vitest test can execute the real
bytes: extract `health_js` / `stop_js` with the existing regexes, assert each of `"/proc"` and `"/tmp/hc"` occurs once,
replace them with a fixture directory and a temp counter file, prepend a preamble that records `process.kill` calls
instead of signalling and makes `fetch` reject, run it with `node -e`, and assert the recorded pids. Fixture `/proc`
trees (plain directories with `stat` and `cmdline` files, plus a `self` entry and a non-pid file) mirroring the four
tables above:
- native: `1 (docker-init) S 0 …`, `7 (next-server (v) S 1 …` with cmdline `next-server (v\0`, `19 (sh) S 0 …`,
  `25 (node) S 19 …`;
- emulated: the same with `7 (next-server (v1) S 1 …` and cmdline `node\0--no-opt\0-r\0/proc/.reset\0server.js\0`;
- `docker exec` context: the reader with ppid 0, no shell.
Expected: kill exactly `[7]` in each; nothing below the third failure; `stop_js` exits 1 with zero or two ppid-1
children. A deliberate break (revert to the last-argument predicate) must turn the native fixture red — the gap the
grep tests could not catch.

## Code References

- `deploy/systemd/ai-digest-run.sh` `mode_portal` — `health_js` (lookup to replace); `PORTAL_FLAGS` (`--init`).
- `scripts/image-smoke.sh` portal section — `portal_flags`, `health_js` (byte-identical copy), `stop_js` and its
  `fail "cannot stop the portal server process (no /proc entry ending in server.js)"` message, the 137 wait.
- `deploy/systemd/ai-digest-run.test.ts` — tests "PORTAL_FLAGS, the health command and the health flags equal the image
  smoke's exactly (impl-review)", "runs the portal under --init …", "finds the server by its last argument, never PID 1 …".
- `node_modules/next/dist/server/lib/start-server.js` `startServer` — the `process.title` assignment.
- `Dockerfile` stage `runtime` — `ADD … yt-dlp_linux` (amd64-only binary: blocks a full native arm64 smoke).

## Architecture Insights

- The portal's process tree is fixed by `--init`: docker-init (PID 1) → server; every exec'd process (health, `docker
  exec`) enters with ppid 0. "Child of PID 1" is a property of the container layout the repo already pins with a test,
  not of Next or the CPU emulation.
- ci-local can prove cmdline-independent behaviour only; this change removes the one cmdline dependency the portal
  kill path had.

## Historical Context (from prior changes)

- `context/archive/2026-11-13-portal-backup-watch/reviews/impl-review.md` F1: "under Docker Desktop's Rosetta emulation
  the server's cmdline is `node --no-opt -r /proc/.reset server.js`" — supported (observed again here). "Natively the
  cmdline is `node server.js`, so production would have worked" — contradicted (natively it is `next-server (v`).
  "docker-init's cmdline also ends with `server.js`" — supported.
- `context/archive/2026-11-13-portal-backup-watch/plan.md` (impl-review addendum and the risks list): the lookup
  "assumes the server is the only `node server.js` in the container" — partial: the server is the only child of PID 1
  (supported), but natively its cmdline is not `node server.js` (contradicted).

## Related Research

- `context/archive/2026-11-13-portal-backup-watch/research.md` — the original OB-15 hung-portal design.

## Open Questions

- Native amd64 itself is not observed before merge; the authoritative native proof remains the `Deploy` `build` smoke
  after the merge (handoff § 5). The arm64 portal-section run above is the closest pre-merge evidence.
- Whether the plan adds a portal-only native run to any gate: a full `scripts/image-smoke.sh` on an arm64 image stops
  at `yt-dlp does not run`, so a pre-merge native check would be a scratch run of the portal section (as here) recorded
  in the plan's Progress, not a repo change — unless the plan chooses to add a portal-only mode to the smoke (a
  contract change, not needed for the fix).

## Proposed phase shape (input for `/10x-plan`)

1. **Phase 1 — Driver: tdd.** Executable lookup tests in `deploy/systemd/ai-digest-run.test.ts` against fixture `/proc`
   trees (native `next-server (v` and Rosetta `node --no-opt -r /proc/.reset server.js` layouts, probe `sh`/`node`,
   `docker exec` reader, `self` entry), red on today's predicate; then the ppid predicate in `health_js` of both
   `mode_portal` and `scripts/image-smoke.sh` (kept byte-identical, the pin test stays), and in `stop_js` (exactly one
   match, new `fail` text without "ending in server.js"); replace the two grep tests that pin `server.js`/`a[a.length-2]`.
2. **Phase 2 — Driver: impl** (verification only, may fold into phase 1): native arm64 build of the branch, scratch run
   of the smoke's portal section with the committed `health_js`/`stop_js` (expect `stopped pid=7`, exit 137), plus
   `scripts/image-smoke.sh` on the amd64 build (Rosetta). No rendered UI, no routes; `Full e2e in phase gate: no`.
