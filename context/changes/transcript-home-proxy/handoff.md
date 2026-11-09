# Handoff — `transcript-home-proxy` (slice F-03)

Written by the `/10x-research` step of run `2026-11-09-f02-f03`. `research.md` answers (a)-(f) with in-image experiments (fake CONNECT proxy on an internal Docker network) and primary docs; `change.md` is `preparing`. The next agent must not get wrong: global `fetch` honours `HTTPS_PROXY` only with `NODE_USE_ENV_PROXY=1` (observed on Node 22.22.3, experimental), yt-dlp honours the env by itself, and the proxy value reaches the container only through a root-only temp `--env-file` written by `ad-ops-root` — never `-e VALUE`, never argv, never printed.

## 1. State

| | |
|---|---|
| Branch | `feat/transcript-home-proxy`, cut from `main` at `be799a5` |
| Commits | 2 on top of `main` (identity; `docs(transcript-home-proxy): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the three files below staged) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/transcript-home-proxy/research.md` | research (a)-(f), external sources, audit P1-P4/P8 changes, proposed 4 phases |
| `context/changes/transcript-home-proxy/change.md` | frontmatter only: `status: new` → `preparing`, `updated` |
| `context/changes/transcript-home-proxy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/transcript-home-proxy` |
| Node 22.22.3 + fake CONNECT proxy (scratchpad, sandbox disabled, `.invalid` hosts) | `NODE_USE_ENV_PROXY=1`: `CONNECT www.youtube.invalid:443 auth=yes`; without it: direct `ENOTFOUND`; `NO_PROXY` honoured; works under `tsx`; proxy down → `ECONNREFUSED`; `[UNDICI-EHPA]` warning on stderr |
| `ai-digest:local` on `docker network create --internal adr-px` + fake proxy container | yt-dlp env (upper/lower case) → `CONNECT www.youtube.com:443`, error `Unable to connect to proxy … 403 Forbidden`; `--proxy ""` overrides env; `-v` shows `yt_dlp_ejs-0.8.0`, `Proxy map` (full URL — never use `-v`); in-image node fetch → `CONNECT www.youtube.com:443`. Network and containers removed |
| `youtube-transcript` 1.3.1 source (`node_modules/…/dist/esm/index.js`) | `config?.fetch ?? fetch` in `fetchViaInnerTube`, `fetchViaWebPage`, `fetchTranscriptFromTracks` |
| `metadata-guard.mjs mark-researched` | `changed: true` |
| Server contact | none (not needed) |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan transcript-home-proxy`

## 5. Open

- Plan decisions left open by research: proxy file name (`$APP_DIR/transcript-proxy` proposed), whether the validator accepts the paid-fallback `user:pass@public-host` now (then `proxy=set` only) or tailnet IP only (then host:port may print); P8 `rm -f` vs refuse when `ad-ops-probe` exists; where `NODE_USE_ENV_PROXY=1` lives (research: in the temp env-file with `HTTPS_PROXY`, not the image).
- Proposed phases (research § Proposed phases): 1 engine proxy reporting + legible failures + P1/P2 (tdd); 2 `ad-ops-root` proxy file → `--env-file`, exit 3 (P3), P4, P8 (tdd); 3 `scripts/image-smoke.sh` through a fake proxy on an internal network (impl); 4 runbook `deploy/README.md` §§ 12-13 + `[human]` rows + "Archive handling (roadmap)" (impl).
- Unverifiable here (`[human]`): bridge container → tailnet 100.x on the server (`ad-ops-root` `cmd_probe_transcripts`), real JS-challenge success with `--js-runtimes node`, the home Pi (tinyproxy `Listen`/`Allow`/`ConnectPort 443`, systemd `After=tailscaled.service`, Tailscale ACL), the proxy file on the server, ops re-install, new image, re-probe + § 12 row.
- Archive rule: F-03 → `in-progress`, S-03 stays `proposed`. Migration: none.
- Out of scope, carry (Trigger S-03): audit P5-P7, P9; server-transcript-probe #2, #4; first-video-fetch ToS.

## 6. Autonomous decisions

- `NODE_USE_ENV_PROXY=1` recommended over npm `undici` `EnvHttpProxyAgent`. Why: observed working on Node 22.22.3 in-image, zero dependency, library already uses the global `fetch`; undici-npm/built-in mismatch reports. Would change: a Node upgrade removing/altering the flag, or the plan needing per-request routing.
- `--env-file` from a root-only temp file over `-e K=V` and bare `-e K`. Why: `-e K=V` is in `ps` and in `ad-ops-root` `DRY:` lines; bare `-e K` puts the proxy in the docker CLI's own env (contract: Docker gets no proxy). Would change: none known.
- IP-only (100.64.0.0/10) for the home proxy. Why: MagicDNS inside bridge containers unconfirmed; CONNECT needs no client DNS. Would change: a server check that MagicDNS resolves in the container.
- Real-YouTube-free in-image experiment run with the sandbox disabled on an `--internal` network. Why: only way to observe yt-dlp's proxy behaviour without network egress. Would change: nothing.
- Research written in English (change-artifact convention); runbook text in Polish is the plan's. Clipboard copy skipped (unattended).
