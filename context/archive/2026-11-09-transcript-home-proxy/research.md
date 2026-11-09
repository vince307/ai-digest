---
date: 2026-11-09T22:24:03+01:00
researcher: Claude (autonomous run 2026-11-09-f02-f03, research step)
git_commit: 2b44de06484128e1bc0ebd2c62e12cf839cae211
branch: feat/transcript-home-proxy
repository: ai-digest
topic: "How do both transcript mechanisms honour a home proxy given only to the probe container, and how is that proven offline?"
tags: [research, transcripts, proxy, youtube-transcript, yt-dlp, ad-ops-root, docker, tailscale, tinyproxy]
status: complete
last_updated: 2026-11-09
last_updated_by: Claude (autonomous run 2026-11-09-f02-f03, research step)
---

# Research: transcript home proxy (F-03)

**Date**: 2026-11-09T22:24:03+01:00
**Researcher**: Claude (autonomous run 2026-11-09-f02-f03, research step)
**Git Commit**: `2b44de0` (branch tip; = `main` `be799a5` + the change-identity commit)
**Branch**: `feat/transcript-home-proxy`
**Repository**: ai-digest

## Research Question

Derived from `change.md` (corrections 1, 2, 3, 7, 8, 9; follow-ups P1-P4, P8) and the run contract § Change 2:

- (a) Node version in the image; does `NODE_USE_ENV_PROXY=1` make global `fetch` honour `HTTPS_PROXY` there, vs undici `EnvHttpProxyAgent`/`ProxyAgent`; how `youtube-transcript` 1.3.1 does HTTP.
- (b) yt-dlp proxy: env vs `--proxy` vs `/etc/yt-dlp.conf`; precedence; CONNECT for https; do the JS-challenge components need network.
- (c) Can a default-bridge container reach a tailnet 100.x address; MagicDNS; how to prove it on the server.
- (d) Root-owned proxy file: format, strict validation in `ad-ops-root`, how it reaches only the probe container, never printed.
- (e) Offline proof in Vitest (fake CONNECT proxy) and what audit P1/P2/P3 (+P4/P8) change.
- (f) The home device: proxy software on a Raspberry Pi, allow-list, listen on the tailnet address only.

## Summary

- **(a)** The image runs Node `22.22.3` (`Dockerfile`, both stages `FROM node:22.22.3-bookworm-slim`; `.nvmrc` `22`). Observed on Node 22.22.3 (local, same version) and inside `ai-digest:local`: with `NODE_USE_ENV_PROXY=1` + `HTTPS_PROXY`, global `fetch` sends `CONNECT www.youtube.com:443` to the proxy, carries `Proxy-Authorization` when the URL has `user:pass@`, honours `NO_PROXY`, works under `tsx`, and prints one `[UNDICI-EHPA] … experimental` warning on stderr. Without the variable `HTTPS_PROXY` is ignored (direct DNS lookup). `youtube-transcript` 1.3.1 uses `config?.fetch ?? fetch` at all three call sites (`fetchViaInnerTube`, `fetchViaWebPage`, `fetchTranscriptFromTracks`), and `probePrimary` already passes its `observingFetch` wrapper around the injected global `fetch`, so the env switch reaches every request with no code change in the HTTP path and no new dependency.
- **(b)** yt-dlp `2026.10.26` in the image reads `HTTPS_PROXY`/`https_proxy` from the environment (`[debug] Proxy map: {'https': 'http://adr-proxy:3128'}`) and tunnels with `CONNECT www.youtube.com:443`, sending credentials from the URL. `--proxy ""` on the command line overrides the env (direct). `/etc/yt-dlp.conf` holds only `--js-runtimes node`; command-line options override the system config. The binary bundles `yt_dlp_ejs-0.8.0` (the JS challenge solver), so the solver does not need a remote download by default. `defaultRunYtDlp` spawns without an `env` option, so the child inherits the container env: no yt-dlp code change is needed for the proxy itself.
- **(c)** Expected yes by standard Linux routing: Docker MASQUERADEs default-bridge egress on any non-`docker0` interface, and Tailscale routes tailnet peers via `tailscale0` (policy table 52), so the Pi sees the server's own tailnet IP as source. Not observable from this run (no server access beyond `ad-ops help|status`); it is a `[human]` check on the server. MagicDNS names are not guaranteed to resolve inside a bridge container → validate an **IP** (100.64.0.0/10) for the home proxy.
- **(d)** Recommend a one-line root-owned file `/opt/ai-digest/transcript-proxy` (`root:root`, `0600`, not a symlink) holding `http://[user:pass@]host:port`; `ad-ops-root` validates it with a strict regex, writes a root-only temp `--env-file` (`HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`, `NODE_USE_ENV_PROXY=1`) and passes only `--env-file <tmp>` to the probe's `docker run`. `-e VALUE` would put the value in the docker CLI argv (visible to `ps` for every local user) and in `ad-ops-root`'s own `DRY:` lines; `--env-file` keeps it out of both. Missing file → no proxy, `proxy=none`; invalid file → probe does not run (new exit 3), message without the value.
- **(e)** Offline proof: a Node `http` server with a `connect` handler that records `CONNECT host:port` and answers `403` — demonstrated in this step for both mechanisms (Node fetch locally and in-image; yt-dlp in-image on a `docker network create --internal` network). Vitest can do the `youtube-transcript` half (child `tsx` process with the env); the yt-dlp half needs the real binary → `scripts/image-smoke.sh` (internal network + fake proxy container) and a Vitest env-inheritance test with a stub `yt-dlp` on `PATH`. Audit fixes: P1 classify stderr before the timeout; P2 annotate `ok` rows when the InnerTube path failed; P3 exit 3 for "probe did not run"; P4 tell "no such image" from a docker error; P8 remove a stale `ad-ops-probe` first.
- **(f)** tinyproxy (Debian/Raspberry Pi OS package `tinyproxy`) is the smallest fit: `Listen <pi tailnet IP>`, `Allow <server tailnet IP>`, `ConnectPort 443`, plus a Tailscale ACL server→pi:port; systemd ordering after `tailscaled`. Runbook-level, `[human]`.

## Detailed Findings

### (a) `youtube-transcript` path and Node's env proxy

- `Dockerfile`: `FROM node:22.22.3-bookworm-slim AS deps` and `AS runtime`; `ENV NODE_ENV=production DISABLE_UPDATES=1 AI_DIGEST_ROOT=/srv/ai-digest` — no proxy variables in the image today. Local `node --version` = `v22.22.3`, `process.versions.undici` = `6.24.1`; `node --help` lists `--use-env-proxy  parse proxy settings from HTTP_PROXY/HTTPS_PROXY/NO_PROXY environment variables and apply the setting in global HTTP/HTTPS clients`.
- `node_modules/youtube-transcript/dist/esm/index.js` (1.3.1, `package.json` `"youtube-transcript": "1.3.1"`): `YoutubeTranscript.fetchTranscript` calls `fetchViaInnerTube` (POST `INNERTUBE_API_URL`) and, when that returns `undefined`, `fetchViaWebPage` (`/watch`), then `fetchTranscriptFromTracks`; each uses `const fetchFn = config?.fetch ?? fetch`. `fetchViaInnerTube` wraps everything in `try { … } catch { return undefined }` and returns `undefined` on `!resp.ok` — so a transport error (proxy down/refused) on the InnerTube call is swallowed and the watch-page call is tried; that second call's error surfaces.
- `src/core/transcripts/primary.ts` `probePrimary` passes `fetch: observed` (`observingFetch(deps.fetch, …)`); `src/core/run-probe-transcripts.ts` `defaultRunProbeTranscriptsDeps` passes the global `fetch`. Therefore enabling Node's env proxy for the process routes every library request through the proxy.
- **Observed experiment (this step, scratchpad, not committed)**: fake proxy = `http.createServer` + `server.on("connect")` logging `CONNECT <url> auth=<yes|no>` and answering `HTTP/1.1 403 Forbidden`. Results on Node 22.22.3:
  - `NODE_USE_ENV_PROXY=1 HTTPS_PROXY=http://u:p@127.0.0.1:<port>` → proxy saw `CONNECT www.youtube.invalid:443 auth=yes`; `fetch` rejected `fetch failed`, cause a `DOMException` "Request was cancelled." (cause code `0`).
  - Same with `HTTP_PROXY` for an `http://` URL → `CONNECT plain.invalid:80` (undici tunnels plain HTTP with CONNECT too).
  - `HTTPS_PROXY` without `NODE_USE_ENV_PROXY` → `ENOTFOUND` (direct, proxy ignored).
  - `NO_PROXY=www.youtube.invalid` → direct (`ENOTFOUND`), proxy not contacted.
  - Under `node_modules/.bin/tsx` (the image `ENTRYPOINT`) → `CONNECT www.youtube.invalid:443`.
  - Proxy port closed → `fetch failed`, cause `ECONNREFUSED`.
  - Each process with the variable prints `(node:…) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental` on stderr (suppressed by `--no-warnings` / `NODE_NO_WARNINGS=1`).
  - In-image (`ai-digest:local`, `--network adr-px` internal, `-e NODE_USE_ENV_PROXY=1 -e HTTPS_PROXY=http://adr-proxy:3128`): proxy log `CONNECT www.youtube.com:443 auth=no`, `fetch failed` "Request was cancelled.".
- Classification consequence: a proxy refusal or outage reaches `classify` in `probePrimary` as a thrown `TypeError("fetch failed")` with no HTTP status recorded in `obs.httpStatuses` (CONNECT happens below `fetch`), so today it becomes `result=error detail="fetch failed"` — correctly not `blocked`, but not legible. The plan should put the cause (`err.cause?.code ?? err.cause?.message`) in `detail` (e.g. `fetch failed: ECONNREFUSED`), still through `sanitizeDetail`.
- Alternatives weighed: `undici` npm `EnvHttpProxyAgent`/`ProxyAgent` via `setGlobalDispatcher` or a per-call `dispatcher` — works on any Node but adds a dependency whose version must stay compatible with Node's bundled undici `6.24.1` (see § External sources). `NODE_USE_ENV_PROXY` needs no dependency and no code in the HTTP path; its "experimental" status is the cost. Recommendation: env switch; the engine reads `process.env` only to report `proxy=none|set` (never the value) and to warn when `HTTPS_PROXY` is set without `NODE_USE_ENV_PROXY=1` (a misconfiguration that would silently go direct).

### (b) yt-dlp

- `src/core/transcripts/fallback.ts` `probeFallback` passes a fixed argv (no `--proxy`); `defaultRunYtDlp` calls `spawn("yt-dlp", args, { stdio: [...] })` without `env`, so the child inherits `process.env`. `docker/yt-dlp.conf` → `/etc/yt-dlp.conf` = `--js-runtimes node`.
- **Observed in-image** (`ai-digest:local`, internal network `adr-px`, fake proxy container `adr-proxy:3128`, URL `https://www.youtube.com/watch?v=dQw4w9WgXcQ` never reached):
  - `-e HTTPS_PROXY=http://u:p@adr-proxy:3128` → 8× `CONNECT www.youtube.com:443 auth=yes` (retries); last line `ERROR: [youtube] …: Unable to download API page: ('Unable to connect to proxy', OSError('Tunnel connection failed: 403 Forbidden')) (caused by ProxyError(…))`.
  - lowercase `-e https_proxy=…` → same, `auth=no`.
  - `--proxy ""` with `HTTPS_PROXY` set → direct (`Failed to resolve 'www.youtube.com'`), proxy not contacted: the flag wins over env.
  - `-v` → `[debug] System config "/etc/yt-dlp.conf": ['--js-runtimes', 'node']`, `Optional libraries: … yt_dlp_ejs-0.8.0`, `JS runtimes: node-22.22.3`, `Proxy map: {'https': 'http://adr-proxy:3128'}`. Note: `-v` prints the proxy URL in full — the probe must never add `-v`.
  - Proxy port closed → `ERROR: … ('Unable to connect to proxy', NewConnectionError("HTTPSConnection(host='adr-proxy', port=9): … [Errno 111] Connection refused"))` (host and port appear, credentials did not in this run).
- Classification consequence: `BLOCKED` in `fallback.ts` = `/Sign in to confirm|not a bot|HTTP Error 429|HTTP Error 403/i`; the proxy texts `Tunnel connection failed: 403 Forbidden` and `Connection refused` do not match it, so proxy faults land in the final `error` branch with `lastErrorLine` as detail — correct class. The plan should (1) add a regex test pinning that `Unable to connect to proxy` → `error` (never `blocked`, since tinyproxy's own denial is a CONNECT 403), and (2) scrub `scheme://user:pass@` from any detail in `sanitizeDetail` (defence in depth; the paid fallback has credentials).
- Recommendation: env only; no `--proxy` in argv (would put the value in `ps` inside the container and in the argv test) and nothing in `/etc/yt-dlp.conf` (it is in the image; contract forbids the address there).

### (c) Container → tailnet reachability

- Server side today: `deploy/ops/ad-ops-root` `cmd_probe_transcripts` runs `docker run --rm --name ad-ops-probe --pull never --read-only --tmpfs … --cap-drop ALL --security-opt no-new-privileges --memory 1g --pids-limit 256 "$IMAGE:$tag" probe-transcripts` — default bridge network, no `-e`/`--env-file`. The server is in the tailnet (runbook `deploy/README.md` § 4, § 13: `ad-ops`/`ad-deploy` are reached over Tailscale).
- Inference (standard behaviour, external sources below): bridge egress is NATed (`MASQUERADE` for the bridge subnet leaving via any interface other than `docker0`), the routing decision for 100.x peers picks `tailscale0` (Tailscale's policy table), so packets leave as the server's tailnet IP — which is what the Pi's `Allow` and the Tailscale ACL must name. Known pitfall: Tailscale's `ts-forward` chain / firewall mode (iptables vs nftables) on the host; not observable here.
- MagicDNS: the container gets a resolver derived from the host's; `100.100.100.100` is not guaranteed there → the validator accepts an IPv4 in 100.64.0.0/10 for the home proxy (no DNS needed: the CONNECT target hostname is resolved by the proxy).
- `--network host` rejected (contract: hardened probe); `--add-host` irrelevant (IP needs no name).
- `[human]` proof on the server (root, after the image is there): run the probe with the file in place — a reachability fault shows as `error … ECONNREFUSED|ETIMEDOUT|Unable to connect to proxy` on every row; or the one-liner `docker run --rm --pull never --entrypoint node <image> -e "require('net').connect(<port>,'<pi-ip>').on('connect',()=>{console.log('ok');process.exit(0)}).on('error',e=>{console.log(e.code);process.exit(1)})"`.

### (d) Proxy file and `ad-ops-root`

- `ad-ops-root` conventions to mirror: `read_tag` reads `deploy.env` as data, never sources it, prints only validated values; `run` prints `DRY:` + `%q` argv to fd 3 in dry-run; `audit` logs only command + exit to `logger -t ad-ops`; sudo resets env, `AD_OPS_APP_DIR` overrides the dir in tests (`deploy/ops/ad-ops.test.ts`, `describe("probe-transcripts")`, stub docker via `AD_OPS_TEST_PATH`).
- Proposed shape (plan decides names):
  - File `$APP_DIR/transcript-proxy` (separate from `deploy.env`, which `ad-deploy-root` `cmd_deploy` rewrites). Absent → `proxy=none`, today's `docker run` unchanged. Present → must be a regular file, not a symlink, owner root, mode without group/other write (`0600` advised: credentials), exactly one non-empty line.
  - Validation regex (bash `=~`): `^http://([A-Za-z0-9._~%-]+:[A-Za-z0-9._~%-]+@)?(100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.[0-9]{1,3}\.[0-9]{1,3}|[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+):[0-9]{1,5}/?$` + port 1-65535 numeric check (+ octets ≤ 255). Scheme `http` only (the proxy hop; HTTPS to YouTube is tunnelled by CONNECT). A public hostname branch exists only for the paid fallback; plan may drop it until needed (then `proxy=` may print host:port).
  - Invalid → `probe-transcripts: invalid $APP_DIR/transcript-proxy (deploy/README.md § 12)` on stderr, exit 3, value never echoed.
  - Delivery: `mktemp` in a root-only place (`/run` or `$APP_DIR`, `umask 077`), lines `HTTPS_PROXY=<v>`, `HTTP_PROXY=<v>`, `NO_PROXY=localhost,127.0.0.1`, `NODE_USE_ENV_PROXY=1`, `trap` removal; `docker run … --env-file <tmp>`. Docker's `--env-file` takes values literally (no quote processing), so a single validated line is safe. `docker inspect` still shows `Config.Env` while the container exists (root/docker group only; `--rm` removes it).
  - Output: `ad-ops-root` prints `proxy=none|set` next to `app_tag=`; the engine prints the same from its env in the header — the engine line proves the container got it.
- Docker itself gets no proxy: nothing writes `/etc/systemd/system/docker.service.d/*` or `~/.docker/config.json` `proxies`; `--pull never` means the daemon fetches nothing for the probe. `install-ops.sh` `ensure_dir "$APP_DIR" 755 root:root` already creates the directory; the installer must not create or write the proxy file.

### (e) Offline proofs and audit fixes

- Vitest, primary: a test spawns `node_modules/.bin/tsx` (pattern: `src/core/run-fetch.test.ts` `describe("real entry point under tsx")`, `spawnSync` with an explicit `env`) on a tiny script or `src/core/cli.ts probe-transcripts`, with `NODE_USE_ENV_PROXY=1`, `HTTPS_PROXY=http://127.0.0.1:<fake>` and no `NO_PROXY`; the fake proxy (in the test process; async spawn so the server can answer) records `CONNECT www.youtube.com:443` and answers 403, so nothing leaves the machine; assert the recorded CONNECTs, `result=error` (not `blocked`), detail with the cause, `proxy=set`, and that the value (with `user:pass`) never appears in stdout/stderr. Must run with the sandbox disabled (contract: tsx IPC `listen EPERM`).
- Vitest, yt-dlp: no yt-dlp on the Mac (`which yt-dlp` → not found) and none in the gate container presumably → (1) a test of `defaultRunYtDlp` with a stub `yt-dlp` shell script first on `PATH` that writes its `HTTPS_PROXY` to a temp file (proves env inheritance and that argv carries no proxy); (2) real binary through the proxy in `scripts/image-smoke.sh` (ci-local job `image`, host Docker): `docker network create --internal`, fake proxy container from the same image (`--entrypoint node -e '<inline server>'`), probe-hardened run of `yt-dlp` and of `probe-transcripts` with the env, assert the proxy log has `CONNECT www.youtube.com:443` for both mechanisms; remove network/containers in a `trap`. Shown to work in this step by hand.
- P1 (`fallback.ts` `probeFallback`): move `if (outcome.timedOut)` after the `BLOCKED`/`UNAVAILABLE` stderr checks; a blocked+timed-out run → `blocked` with detail `<last ERROR line>; timeout after 90000 ms`; a plain timeout → `error` detail `timeout after 90000 ms` + last `ERROR:`/`WARNING:` line (proxy stalls show there). Update test `a timed out run -> error 'timeout'`; add `timeout + 429 stderr -> blocked`.
- P2 (`primary.ts` `probePrimary` success branch): when `obs.httpStatuses` has no 2xx on `/youtubei/v1/player` or `obs.playability` has a `player` entry other than `OK`, add `detail="innertube <status|LOGIN_REQUIRED|no response>; path=watch"`; `ok` stays `ok`. Do not widen `BLOCK_REASON` (S-03 follow-up).
- P3 (`ad-ops-root` `cmd_probe_transcripts`): exit 0 all ok; 1 only when the container exited 1 **and** printed two `summary` lines (count via `tee` to a root-only temp file or a counting pipe under `pipefail`); 3 for every "did not run": no/invalid `APP_TAG`, image absent, docker error, invalid proxy file, 124, 137, any other container code, crash without summaries. `ad-ops` help and runbook § 12 list the codes. Tests in `deploy/ops/ad-ops.test.ts` change from `exit 1` to `3` in those branches.
- P4: capture `docker image inspect` stderr; `No such image` → "not present; pull it" (exit 3); anything else → first stderr line + exit 3; `cmd_status` `image_present=unknown` on docker error.
- P8: `run docker rm -f ad-ops-probe >/dev/null 2>&1 || true` before `docker run` (accepting that it would stop a concurrent probe; alternative: refuse with exit 3 when `docker ps -q -f name=^ad-ops-probe$` is non-empty — plan decides).

### (f) Home device (runbook, `[human]`)

- tinyproxy on Raspberry Pi OS (`apt install tinyproxy`, service `tinyproxy`, config `/etc/tinyproxy/tinyproxy.conf`): `Port 8888`, `Listen <pi tailnet IP>`, `Allow <server tailnet IP>` (only), `ConnectPort 443` (CONNECT only to 443; youtube-transcript and yt-dlp use https only — observed CONNECTs were all `:443`), `MaxClients` small, `LogLevel Info`, no `Upstream`. Binding to a Tailscale IP fails if `tailscale0` is not up at boot: systemd drop-in `After=tailscaled.service` + `Wants=`, or `Restart=on-failure`. Tailscale ACL: allow `server → pi:8888` only. Squid / 3proxy rejected: heavier, same result.
- Verification from the server ([human]): the probe itself; plus a CONNECT from a non-allowed tailnet host must get 403.

## Code References

- `Dockerfile` — `FROM node:22.22.3-bookworm-slim` (both stages); `ENV` block; `COPY docker/yt-dlp.conf /etc/yt-dlp.conf`; `YTDLP_VERSION=2026.10.26`.
- `docker/yt-dlp.conf` — `--js-runtimes node`.
- `node_modules/youtube-transcript/dist/esm/index.js` — `fetchTranscript`, `fetchViaInnerTube` (`catch { return undefined }`), `fetchViaWebPage`, `fetchTranscriptFromTracks`; `config?.fetch ?? fetch`.
- `src/core/transcripts/primary.ts` — `probePrimary`, `observingFetch`, `classify`, `BLOCK_REASON`.
- `src/core/transcripts/fallback.ts` — `probeFallback` (`timedOut` branch before `BLOCKED`), `BLOCKED`, `lastErrorLine`, `defaultRunYtDlp` (`spawn` without `env`).
- `src/core/transcripts/types.ts` — `sanitizeDetail` (200 chars).
- `src/core/run-probe-transcripts.ts` — `defaultRunProbeTranscriptsDeps` (global `fetch`), `runProbeTranscripts` (header line, exit 0/1/2), `row`.
- `src/core/cli.ts` — `probe-transcripts` dispatched before root/.env.
- `deploy/ops/ad-ops-root` — `read_tag`, `run`, `audit`, `cmd_status`, `cmd_probe_transcripts`.
- `deploy/ops/ad-ops.test.ts` — `describe("ad-ops-root")` › `describe("probe-transcripts")` (dry-run argv assertion with `HARDENED`).
- `deploy/ops/install-ops.sh` — `ensure_dir "$APP_DIR" 755 root:root`.
- `scripts/image-smoke.sh` — `hard=(--network none …)`, offline probe check (8 error rows, exit 1), image env assertions.
- `src/core/run-fetch.test.ts` — `describe("real entry point under tsx")` (`spawnSync(tsx, …, { env })` pattern).
- `deploy/README.md` — § 12 (probe, exit codes, results table), § 13 (Deploy human steps).

## External sources

Collected by a read-only sub-agent in this step; UNCONFIRMED = no primary statement found.

- **Node env proxy.** `doc/api/cli.md` on the v22.x branch (github.com/nodejs/node): `NODE_USE_ENV_PROXY` and `--use-env-proxy` "added: v22.21.0" (v24.0.0 / v24.5.0 on v24.x), Stability 1.1 (Active development). `CHANGELOG_V22`: "http: support http proxy for fetch under `NODE_USE_ENV_PROXY` (#57165)". nodejs.org/api/http.html#built-in-proxy-support: lowercase `http_proxy`/`https_proxy`/`no_proxy` take precedence over uppercase when both are set; `NO_PROXY` accepts `*`, `.example.com`, IPs, ranges, `host:port`. Consistent with the observed behaviour on 22.22.3 above.
- **undici.** `ProxyAgent`, `EnvHttpProxyAgent` (Stable), `setGlobalDispatcher`, per-request `dispatcher`; README: the global dispatcher is shared with Node's bundled undici. undici.nodejs.org best-practices: mixing npm undici with built-in fetch "may behave differently across Node.js and undici versions". UNCONFIRMED (third-party reports): npm undici v8 `ProxyAgent` as `dispatcher` to Node 22 built-in fetch fails with `UND_ERR_INVALID_ARG`. Supports rejecting the dependency.
- **yt-dlp.** README `--proxy`: "Pass in an empty string (--proxy "") for direct connection". `yt_dlp/YoutubeDL.py` (`proxies`): `--proxy` → `{'all': …}`, otherwise `urllib.request.getproxies()` (http_proxy/https_proxy/no_proxy, any case); `no_proxy` via `proxy_bypass_environment` in `yt_dlp/utils/networking.py` `select_proxy`. Config precedence from source: `Config.all_args` yields system config first and the command line last; last value wins. Wiki EJS: "`yt-dlp-ejs` is bundled with these executables" (incl. `yt-dlp_linux`); remote components only with `--remote-components ejs:github` (opt-in); Deno is the default runtime, node must be enabled (our `--js-runtimes node`).
- **Docker / Tailscale.** docs.docker.com bridge driver: "Uses masquerading to give containers external network access" (`enable_ip_masquerade` default true); packet-filtering page: IP forwarding on, FORWARD policy drop with Docker's accept rules. tailscale.com netfilter-modes: "Traffic from the CGNAT range (100.64.0.0/10) that does not arrive through the tailscale0 interface is dropped" (source-based; a 172.17 source going out to 100.x is not that case). Firewall mode default iptables (`TS_DEBUG_FIREWALL_MODE`). UNCONFIRMED: no Tailscale doc states bridge→tailscale0 egress works; GitHub issue tailscale/tailscale#7382 (closed after upgrade, no root cause). MagicDNS inside containers failing: forum-only (UNCONFIRMED) → IP-only validation.
- **tinyproxy** (`docs/man5/tinyproxy.conf.txt.in`): `Listen` one address; with any `Allow`/`Deny` line the default is deny; `ConnectPort`: no line = all ports, listed lines restrict, `0` disables CONNECT; `BasicAuth user password`; `MaxClients`; `Timeout`; `LogLevel`. Debian package `tinyproxy` (bookworm/trixie); its `tinyproxy.service` has `After=network.target` only — not ordered after `tailscaled` → drop-in `After=tailscaled.service` (+ wait for the address) or `Restart=on-failure`; binding failure before `tailscale0` has the address is reported for Docker/sshd on the Tailscale forum (UNCONFIRMED for tinyproxy).
- **docker run env.** CLI reference: `--env-file` "Read in a file of environment variables", `<variable>=value`, `#` comments; bare `-e VAR` passes the value from the CLI's own environment (not in argv — but then the docker CLI process itself carries `HTTPS_PROXY`, which the contract's "Docker itself gets no proxy" argues against; `--env-file` avoids both). UNCONFIRMED in Docker docs (true by mechanism): `-e K=V` visible in host `ps`; both forms visible in `docker inspect` `Config.Env`.

## Architecture Insights

- The proxy is a property of the container environment, not of the engine: both mechanisms already take their transport from the process (global `fetch` dispatcher, yt-dlp env). The engine only reports it and fails legibly.
- `ad-ops-root` remains the only place that turns server state into container input; the new file follows `deploy.env`'s "data, never sourced, validated before use" rule, and its value follows profile § 7 (secret: never printed).
- Each `ad-ops-root` change costs a maintainer ops re-install (`deploy/README.md` § 3), so P3/P4/P8 batch with the proxy change.

## Historical Context (from prior changes)

- `context/archive/2026-11-08-server-transcript-probe/follow-ups/review-fixes.md` #1 (both blocked → options) — answered by this slice (proxy).
- `context/archive/2026-11-08-vps-agent-ops/follow-ups/review-fixes.md` #2 / probe #3 (`--js-runtimes node` from the server) — partially answered here: the solver is bundled (`yt_dlp_ejs-0.8.0`), runtime `node-22.22.3` detected in-image; success on real challenges still needs the `[human]` re-probe.
- PR #17 audit (`origin/docs/observability-audit-2026-11-08-pending-f01:context/audits/observability/2026-11-09_0022-probe-transcripts-ci-local-recovery.md`, § 5 Obszar 1, § 6 order): P1+P2 "before the first server run", P3+P4+P5 in `cmd_probe_transcripts`, P8 "przy okazji".
- `deploy/README.md` § 12 "Wyniki": 2026-11-09 server run, 8/8 `blocked`, exit 1 (`app_tag` `2853e38…`).

## Related Research

- Not applicable beyond the archived `server-transcript-probe` research (mechanism choice); no other proxy research exists.

## Proposed phases (for `/10x-plan`)

1. **Engine: proxy-aware probe + legible failures** (Driver: tdd) — `proxy=none|set` in the probe header, warning when `HTTPS_PROXY` without `NODE_USE_ENV_PROXY`, fetch-cause in `detail`, credential scrub in `sanitizeDetail`, P1 (`probeFallback` order), P2 (`ok` annotation). Vitest: fake CONNECT proxy + tsx child for the primary; stub `yt-dlp` env inheritance.
2. **`ad-ops-root`: proxy file → probe container only + exit codes** (Driver: tdd) — file checks/validation, temp `--env-file`, `proxy=` line, P3 exit 3, P4, P8; dry-run tests in `deploy/ops/ad-ops.test.ts` (value never in out/err/DRY lines; absent file = today's argv), shellcheck, installer container test unchanged.
3. **Image smoke through a fake proxy** (Driver: impl) — `scripts/image-smoke.sh`: internal network + fake proxy container, both mechanisms CONNECT through it, no `*_PROXY` baked into the image env.
4. **Runbook + `[human]` rows** (Driver: impl) — `deploy/README.md`: home device (tinyproxy, ACL, systemd ordering), proxy file on the server, ops re-install, new image via `Deploy`/§ 6, re-probe and a `Proxy` column in § 12 "Wyniki", exit-code table; "Archive handling (roadmap)" (F-03 → `in-progress`, S-03 `proposed`).

## Open Questions

- Server-side reachability bridge → tailnet (c) and real-challenge success of `--js-runtimes node` — `[human]` re-probe only.
- Whether the validator accepts the paid-fallback form (`user:pass@public-host`) now or later — product choice for the plan; the research supports either.
- `NODE_USE_ENV_PROXY` is marked experimental in Node 22.22.3 (runtime warning observed); a Node upgrade must re-run the proxy test (it is in the suite).
