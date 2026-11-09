<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Transcript home proxy (F-03)

- **Plan**: context/changes/transcript-home-proxy/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-09
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings (both fixed), 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (F1 drift fixed) |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS (F4 observation) |
| Success Criteria | PASS (real path pending [human], F2) |

## Suites re-run by the reviewer (branch `feat/transcript-home-proxy`, head before fixes `a342b44`)

| command | result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 23 files / 441 tests passed = baseline 22 / 395 + 1 file (`proxy.test.ts`) + 46 tests (441 − 395 = 46; 23 − 22 = 1) |
| `pnpm build` | exit 0 |
| shellcheck (AGENTS.md set incl. `ad-deploy*`) | exit 0, no output |
| `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | exit 0; `PASS: probe-transcripts without APP_TAG exits 3 before docker`, `PASS: installer creates no transcript-proxy file`, `PASS: probe-transcripts proxy file: root-owned accepted, foreign owner and symlink refused with exit 3, value never printed`, `ALL PASSED` |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | build exit 0; smoke exit 0, `PASS: probe-transcripts through a fake proxy: both mechanisms CONNECT www.youtube.com:443, proxy=set, no credentials in output`, `ALL PASSED`; afterwards `docker network ls`/`docker ps -a --filter name=ad-smoke-px` empty |
| E2E | off (profile § 11) |

The fix commit `9f52421` changes only `deploy/README.md` prose (no code, no test input), so the suites above stand for it.

## Deliberate breaks re-executed

| break | result | restored |
|---|---|---|
| A. remove the userinfo scrub line in `sanitizeDetail` (`src/core/transcripts/types.ts`) | `run-probe-transcripts.test.ts` red: `sanitizeDetail scrubs userinfo of a URL and keeps host and port` (1 failed / 14) — confirms the Phase 1 tdd RED evidence: the test fails without the production code | yes, `git status` clean |
| B. drop `BASH_REMATCH[2] > 127` from the tailnet-range check in `read_proxy_file` (`deploy/ops/ad-ops-root`) | `ad-ops.test.ts` red: `refuses an address just above the tailnet range with exit 3 before docker, without printing the value` | yes |
| C. drop `cleanup;` from the single EXIT trap (`ad-ops-root`) | `ad-ops.test.ts` red on 5 cases (the three valid-file env-file cases, `never removes the lock file and removes stale temp files under the lock`, `container exit 1 with both summary lines…`) | yes |

Meta-check: B proves the validator test exercises the numeric range, not only the regex; C proves temp-file removal is asserted on the real exit path. Bash EXIT-trap behaviour under signals checked directly: `trap … EXIT` runs on TERM (143), HUP (129), INT (130); only SIGKILL skips it, covered by the stale-file `find … -delete` under the lock.

## Security review (contract checklist)

- `read_proxy_file`: symlink checked first (`[[ -L ]]`), regular file, owner uid 0 via `find -user` (dry-run: invoking uid; sudo resets env so dry-run is unreachable on the server), no group/other bits, ≤ 512 bytes, exactly one line (second `read` must hit EOF), strict grammar: userinfo `[A-Za-z0-9._~-]`, host IPv4 in 100.64.0.0/10 or lowercase DNS name with alphabetic TLD, port 1-65535 without leading zero. No `=`, quote, whitespace, `%`, newline or CR can pass, so no injection into the docker env-file. Reasons are a fixed list; the value never appears in a message.
- Env-file: `umask 077` + `mktemp` in `$APP_DIR`, written with `printf` builtins (value never in argv/`ps`), only `--env-file <path>` in the DRY argv; removed through `cleanup` called from the one EXIT trap; stale files removed under `flock`; lock file never unlinked. `PROXY_VALUE` cleared after write and in `status`.
- Proxy reaches only the probe container: no bare `-e K`, docker CLI env untouched, `--pull never`, nothing in `Dockerfile`/`docker/`/`install-ops.sh` (smoke's `image env` check now also refuses baked proxy vars); Docker-wide `proxies` covered by § 14 step 2.
- Engine: reads only `none|set`; every row detail goes through `sanitizeDetail` (userinfo scrub); the warning line is fixed text. Top-level `cli.ts` catch is unscrubbed (F3, observation).
- Known-risk yt-dlp `host='…', port=…` on TCP refusal: credentials are not part of that message and `sanitizeDetail` scrubs `://user:pass@` regardless; the runbook now tells the maintainer to replace host:port before pasting into the repo (F1).
- Vitest offline: `proxy.test.ts` deletes every `*_proxy` spelling (`/_proxy$/i`), `NODE_USE_ENV_PROXY`, `NODE_OPTIONS`; the guard child must reach the fake proxy before the probe child is spawned; the fake proxy 403s every CONNECT; `yt-dlp` is a PATH stub. Other cases inject `fetch`/spawn stubs.

## Findings

### F1 — Runbook lacked the host:port check before pasting the re-probe into the repo

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/README.md § 14 step 6
- **Detail**: Plan Known risks (plan-review F4) says "§ 14 runbook says to check a row before pasting it into § 12 Wyniki"; step 6 instead said to paste "wraz z pełnym wyjściem". A TCP refusal puts the Pi's tailnet `host='…', port=…` into a yt-dlp row, and § 12 is committed — a real address would enter the repo (the archive rule says none may).
- **Fix**: Step 6 now says to check every row and replace host/port with the placeholders before pasting.
- **Decision**: FIXED — 9f52421

### F2 — Real path not exercised: Pi proxy, server file, bridge→tailnet, tinyproxy `Allow` after NAT

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: plan rows 4.7-4.12; deploy/README.md § 14 steps 1-6
- **Detail**: Everything was proven offline only (fake proxy in Vitest, fake proxy container on an `--internal` network, dry-run `ad-ops-root`, Ubuntu container for root ownership). The run cannot reach the Pi or write the server file. In addition, § 14 step 3's one-liner proves only a TCP connect; tinyproxy's `Allow <server tailnet IP>` matching the NATed bridge source is first observable at step 6.
- **Fix**: Runbook step 3 now says `ok` proves TCP only and how to diagnose `Allow` (tinyproxy log) if step 6 shows `Tunnel connection failed: 403` / `Request was cancelled.` The maintainer's exact check ([human] 4.9 + 4.12): on the server `docker run --rm --pull never --entrypoint node ghcr.io/vince307/ai-digest:<APP_TAG> -e "<net.connect one-liner from § 14 step 3>"` prints `ok`; then from the Mac `ssh ad-ops probe-transcripts` prints `proxy_file=set`, header ending `proxy=set`, no row containing `Unable to connect to proxy` or `Request was cancelled.`, exit 0 (or 1 with only `blocked`/`no_captions` rows, which is a YouTube verdict, not a path failure).
  - Strength: puts the one unobservable assumption in front of the human with a diagnosis.
  - Tradeoff: the outcome still waits on human steps (expected; archive rule `in-progress`).
  - Confidence: HIGH — the offline proofs cover both mechanisms independently.
  - Blind spot: Docker/Tailscale firewall mode on the server (research (c) inferred).
- **Decision**: FIXED (runbook) + open [human] rows 4.7-4.14

### F3 — `cli.ts` top-level error path not scrubbed

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/cli.ts `main().then(…, (err) => console.error(err.message))`
- **Detail**: Every probe row is sanitized, and both mechanisms catch their errors, so no probe path reaches it today; the S-03/S-07 engine container with the proxy env-file could.
- **Fix**: follow-ups/review-fixes.md #6 (Trigger: S-03, S-07).
- **Decision**: RECORDED

### F4 — Hardening flags copied once more in `image-smoke.sh` (`hardpx`)

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/image-smoke.sh `hardpx=(…)` vs `hard=(--network none …)`
- **Detail**: Same flags minus `--network none`; the Phase 4 seam grep still finds the canonical string in both files. `"${hard[@]:2}"` would remove the copy.
- **Fix**: none now (would need a re-run of the smoke for a cosmetic change).
- **Decision**: RECORDED

### F5 — Guard targets `https://proxy-guard.invalid/` (`:443`), plan said `http://…` (`:80`)

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/transcripts/proxy.test.ts `guard`
- **Detail**: Equivalent proof (and closer to the probe's real HTTPS path); `.invalid` never resolves, so the switch-off case cannot leave the machine.
- **Decision**: RECORDED

### F6 — Any lowercase DNS name is accepted as proxy host

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/ad-ops-root `read_proxy_file` (`dns` regex)
- **Detail**: Plan decision for the paid fallback; only root can write the file, so it is not a trust-boundary issue. Already a [human] confirm row (4.14).
- **Decision**: RECORDED

### F7 — SIGKILL leaves the env-file until the next probe

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/ad-ops-root `cleanup`, stale `find … -delete`
- **Detail**: root 0600 in `/opt/ai-digest`, same secret as the source file; TERM/HUP/INT verified to run the EXIT trap. As planned (plan-review F6).
- **Decision**: RECORDED

## Rows

- Ticked by the reviewer: 1.5, 2.7, 4.6.
- Left for the ship step (each names the ci-local job and line): 1.6 `scripts/ci-local.sh --log <PR head sha> gate` → `Test Files .* passed`, no `Test Files .* failed`; 2.8 `… ops-check` → `^PASS: probe-transcripts without APP_TAG exits 3 before docker$` before `ALL PASSED`; 3.5 `… image` → `^PASS: probe-transcripts through a fake proxy: ` before `ALL PASSED`. Locally observed: all three lines (above).
- [human] 4.7-4.14 open (deploy/README.md § 14, after § 13).

## Hook / process checks

No `.claude/` path, `settings.json` or hook in the diff; no `--no-verify` in the branch's commit messages; no amend (fix is a new commit).

MERGE: CLEAR — all suites re-run green (23 files / 441 tests = 22 / 395 + 1 / +46, lint, typecheck, build, shellcheck, installer test, image smoke), no critical findings, both warnings fixed in the runbook; only [human] real-path rows and CI-at-ship rows remain.
