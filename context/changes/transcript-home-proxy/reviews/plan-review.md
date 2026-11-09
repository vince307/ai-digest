<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Transcript home proxy (F-03) Implementation Plan

- **Plan**: context/changes/transcript-home-proxy/plan.md
- **Mode**: Deep (code checked inline; no sub-agent — the claims were few and the files small)
- **Date**: 2026-11-09
- **Verdict**: SOUND after triage (REVISE before: 1 critical, 4 warnings)
- **Findings**: 1 critical, 4 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, F4, F5 — fixed in plan / Known risks) |
| Plan Completeness | WARNING (F1 — fixed; F3 — fixed) |

## Grounding

Grounding: 9/9 paths ✓ (`src/core/transcripts/{primary,fallback,types}.ts`, `src/core/run-probe-transcripts.ts`,
`deploy/ops/{ad-ops-root,ad-ops.test.ts,install-ops.test.sh,install-ops.sh}`, `scripts/image-smoke.sh`),
symbols ✓ (`probePrimary`, `observingFetch`, `classify`, `probeFallback` `timedOut` before `BLOCKED`, `defaultRunYtDlp`
`spawn` without `env`, `sanitizeDetail`, `runProbeTranscripts` header + `summary mechanism=` lines,
`cmd_probe_transcripts`, `cmd_status`, the single `trap … EXIT`, `install-ops.test.sh` `exits 1 before docker`),
brief↔plan ✓, Progress↔Phase ✓ (6/8/5/14 rows, one `## Progress`, no checkboxes in phase bodies),
`Driver:` + `Full e2e in phase gate: no` ×4 ✓ (tdd, tdd, impl, impl — implementation absent for 1 and 2, verified in code;
3 is a Docker shell smoke, 4 docs; no `e2e`).

Checks the step prompt named:
- **Follow-ups triggered by this slice** (`grep Trigger:` over `context/archive/*/follow-ups/`): `server-transcript-probe`
  #1 (answered, closed at archive), #3 + `vps-agent-ops` #2 (`--js-runtimes node`, `[human]` re-probe row 4.12), audit
  P1-P4, P8 in; P5-P7, P9 carried (Trigger S-03); `gated-server-deploy` follow-ups do not name F-03 (the
  "reduced-env smoke" one is triggered by `job_image`, which this plan does not touch). All covered.
- **F-02 conflict**: none. `ad-deploy-root` rewrites only `deploy.env` (via `deploy.env.tmp`) and prunes images other than
  `APP_TAG`/`PREV_TAG`; no glob or delete in `$APP_DIR` touches `transcript-proxy` or `.probe-env.*`. `scripts/prod-common.sh`
  `app_tag_of` and `prod-verify.sh` parse `ad-ops status` by key, so a new `proxy_file=` line is harmless, and
  `image_present=unknown` on a docker error makes `prod-verify.sh` fail closed (correct).
- **ad-ops-root hardening**: plan keeps `SAFE_PATH`, sudo env reset, the fixed argv, `%q` DRY lines and the one EXIT
  trap; dry-run relaxing the owner check to the invoking uid matches the existing root-check bypass (unreachable
  through sudo).
- **Env-file injection**: grammar allows only `[A-Za-z0-9._~-]` userinfo, 100.64/10 IPv4 or lowercase DNS host, numeric
  port, optional `/`; no `=`, `#`, quotes, whitespace, `%`, CR/LF — `--env-file` takes the value literally, so one
  validated line cannot inject a second variable. Bash `=~` without REG_NEWLINE anchors to the whole string.
- **Product decisions vs PRD**: credentials in the proxy file (deviates from `shape-notes.md`, not the PRD), hostnames
  accepted for the paid fallback, exit 3 — all named in `[human]` row 4.14. Not overturned.

## Findings

### F1 — Hardening-string seam check cannot pass on `ad-deploy-root`

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 — Success Criteria, seam sweep
- **Detail**: The check `rg -c -F -- "--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges"` over `ad-deploy-root` finds 0: its `smoke` `hard=` array writes `--tmpfs "/tmp:rw,…,size=256m"` (quoted) and breaks the line before `--cap-drop ALL`. The implementer would have to edit an out-of-scope file (and the Scope check forbids it) or fail the gate.
- **Fix**: Literal check only on `ad-ops-root` and `image-smoke.sh`; a separate `--tmpfs "/tmp:…"` check for `ad-deploy-root`.
- **Decision**: FIXED (plan Phase 4 Automated Verification)

### F2 — Removing the flock lock file reopens a two-probe race

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Cleanup and the existing trap
- **Detail**: The plan removed "temp files and the lock" in the EXIT cleanup. Unlinking a flock file lets a caller that opened the old inode and a new caller on a fresh inode both hold "the" lock; then two probes share the name `ad-ops-probe` and the second's `docker rm -f` kills the first. `ad-deploy-root` `cmd_deploy` keeps `.deploy.lock` for this reason.
- **Fix**: Never remove `.probe.lock`; Phase 2 case (7) asserts it persists.
- **Decision**: FIXED

### F3 — Smoke proves the `youtube-transcript` proxy hop only negatively

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 3 — Smoke
- **Detail**: The proxy log count (≥ 8 `CONNECT www.youtube.com:443`) is satisfied by yt-dlp alone (research (b): 8 CONNECTs per video through retries), and the `youtube-transcript` check was "not ENOTFOUND/EAI_AGAIN". Whether a direct call on a `--internal` network yields ENOTFOUND depends on the Docker version's embedded-DNS forwarding, so the meta-check (a) could stay green with the switch dropped.
- **Fix**: Positive assertion: `youtube-transcript` rows carry the CONNECT-403 cause (`fetch failed: Request was cancelled.`, observed in-image in research (a)), pinned identically in `proxy.test.ts` (Phase 1).
  - Strength: proves the hop per mechanism regardless of Docker DNS behaviour.
  - Tradeoff: couples the smoke to an undici error string (one place to update on a Node change; the Node-change follow-up already re-runs both).
  - Confidence: HIGH — the string was observed both locally and in `ai-digest:local`.
  - Blind spot: the GitHub runner's Docker not observed (same image, same Node, so same string).
- **Decision**: FIXED

### F4 — "Never the value" overstates: yt-dlp can print the proxy host:port

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Never the value; Phase 1/3 tests
- **Detail**: Research (b) observed yt-dlp's connect-refused error `HTTPSConnection(host='adr-proxy', port=9) … Connection refused`; `lastErrorLine` puts it in the row detail. Credentials did not appear, and `sanitizeDetail` scrubs `://user:pass@`. Neither the Vitest stub nor the smoke (403 path) exercises this, so the plan's claim was untested and partly false.
- **Fix**: Plan now states precisely: credentials never printed; host:port may appear in a yt-dlp connection-refused row — accepted in Known risks, § 14 says to check a row before pasting it into § 12.
- **Decision**: FIXED (wording + Known risks)

### F5 — Docker CLI proxy injection could override the env-file and reach every container

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 / Phase 4 § 14 step 2
- **Detail**: A `proxies` block in root's `~/.docker/config.json` (or Docker Desktop's proxy setting) makes the docker CLI add upper- and lowercase proxy variables to every container. Lowercase wins in Node and yt-dlp (plan Key Discoveries), so it would override the env-file's uppercase lines and break "only the probe container". Nothing in the repo writes such a config, and the server state is not observable from the run.
- **Fix**: Known risks entry + § 14 step 2 checks `/root/.docker/config.json` has no `proxies` key. (Alternative considered: also write lowercase lines into the env-file — rejected for now: it changes the "five lines" contract everywhere, and it would not stop the injection into other containers, which is the real breach.)
- **Decision**: FIXED (Known risks + runbook step)

### F6 — Env-file writing and stale temp files

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details
- **Detail**: The value must reach the env-file through bash builtins (an external `printf`/`tee` would carry it in argv, visible in `ps`). A SIGKILL of `ad-ops-root` leaves `.probe-env.*` (root 0600, same secret as the source file — no new exposure, just litter); `set -f` means a glob `rm` silently does nothing.
- **Fix**: Plan now requires builtins and a `find … -name '.probe-env.*' -delete` under the lock; Phase 2 case (7) seeds a stale file.
- **Decision**: FIXED

### F7 — `NODE_OPTIONS=--disable-warning=UNDICI-EHPA` verified

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Known risks / handoff § 5
- **Detail**: Ran at review on Node v22.22.3 (offline, `HTTPS_PROXY=http://127.0.0.1:9`, inherited proxy vars removed): with the flag in `NODE_OPTIONS` no `[UNDICI-EHPA]` line, without it the warning prints; `fetch failed`, cause `ECONNREFUSED`. Under `tsx` not checked (sandbox `listen EPERM`); Phase 1 does.
- **Fix**: Recorded in Known risks; the fallback stays.
- **Decision**: RECORDED

### F8 — Security properties hold as planned

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phases 1-3
- **Detail**: `--env-file` keeps the value out of argv/`ps`, DRY and audit lines (audit logs only `$command $args`, args are refused); the docker CLI process never has the proxy in its env (sudo resets env; no bare `-e K`); `--pull never` means the daemon fetches nothing; the smoke's `--internal` network has no gateway; the Vitest guard child stops before the probe child when the switch is broken, the fake proxy answers 403 to every CONNECT, and the yt-dlp side is a stub, so the suite never reaches a real host.
- **Fix**: none.
- **Decision**: RECORDED

VERDICT: PROCEED — the approach is sound and grounded in code; one unpassable seam check and four blind spots were fixed in plan.md, the rest recorded.
