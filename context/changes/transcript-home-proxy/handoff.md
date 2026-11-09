# Handoff — `transcript-home-proxy` (slice F-03)

Written by the `/10x-new` step of run `2026-11-09-f02-f03`. The change identity exists (`change.md`, status `new`) with the contract's Change 2 requirements, the roadmap-claim corrections (10 rows) and the triggered follow-ups with a scope take. The next agent must not get wrong: Node's global `fetch` does not use `HTTPS_PROXY` by itself (the `youtube-transcript` path needs an explicit proxy-aware `fetch` or a verified `NODE_USE_ENV_PROXY`), and the proxy value (it may carry credentials for the paid fallback) is never printed, never in the image, never from caller arguments.

## 1. State

| | |
|---|---|
| Branch | `feat/transcript-home-proxy`, cut from `main` at `be799a5` |
| Commits | 1 on top of `main` (`docs(transcript-home-proxy): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below staged) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/transcript-home-proxy/change.md` | change identity: contract Change 2 requirements, maintainer's order (F-02 human steps first, re-probe post-deploy), roadmap claim / repo now / correction table (10 rows), migration verdict (none), triggered follow-ups incl. PR #17 audit P1-P9 with scope take, `## Autonomous decisions` |
| `context/changes/transcript-home-proxy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/transcript-home-proxy` |
| change-id kebab-case + uniqueness (`context/changes/`, `context/archive/*-transcript-home-proxy`) | ok, no collision |
| `grep -n "Trigger:" context/archive/*/follow-ups/review-fixes.md` filtered for F-03 / proxy / S-03 / probe / § 12 | 5 entries (server-transcript-probe #1-#4, first-video-fetch ToS) + vps-agent-ops #2 (`--js-runtimes`, Trigger F-01, still unanswered); listed in `change.md` |
| `git fetch` + `git show origin/docs/observability-audit-2026-11-08-pending-f01:context/audits/observability/2026-11-09_0022-probe-transcripts-ci-local-recovery.md` | read; probe findings P1-P4 MEDIUM, P5-P9 LOW |
| `grep -rn -i proxy src deploy Dockerfile docker scripts .github` | no proxy handling anywhere (baseline for research) |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research transcript-home-proxy`

## 5. Open

- Research questions (`change.md` corrections 1, 2, 7, 8): does Node `22.22.3` (Dockerfile `node:22.22.3-bookworm-slim`) support `NODE_USE_ENV_PROXY=1` for global `fetch`, else `undici` `EnvHttpProxyAgent`/`ProxyAgent` as a dependency, injected where `defaultRunProbeTranscriptsDeps` builds `primary`; does yt-dlp `2026.10.26` honour `HTTPS_PROXY` env (vs `--proxy`), and does `--js-runtimes node` (`docker/yt-dlp.conf`) fetch remote components that the proxy must allow; can a bridge-network container reach a tailnet 100.x address / resolve MagicDNS; `-e` vs `--env-file` (value visible in `ps`/`docker inspect`); `NO_PROXY`; how a proxy-down failure classifies (`error`, not `blocked`); how to prove both mechanisms offline with a local fake proxy (CONNECT) in Vitest.
- `ad-ops-root` `cmd_probe_transcripts`: root-owned proxy file (path, owner/mode check, strict validation), missing file = no proxy, probe prints `proxy=none|set` (never the value). Keep it out of `deploy.env` (owned by `ad-deploy-root` `cmd_deploy`).
- Follow-ups in scope: server-transcript-probe #1 (closed by this slice at archive); audit P1 (`probeFallback` timeout before `BLOCKED`), P2 (`probePrimary` `ok` hides InnerTube block), P3 (`cmd_probe_transcripts` exit 1 for infrastructure); lean in P4, P8. Out (carry forward, Trigger S-03): P5-P7, P9; server-transcript-probe #2, #4; first-video-fetch ToS. `--js-runtimes` evidence = `[human]` re-probe.
- `[human]` rows to come (owner: maintainer, after merge, after `deploy/README.md` § 13 steps 1-7): home device (Raspberry Pi in the tailnet, tinyproxy on the Tailscale address, allow only the server, Tailscale ACL), writing the proxy file on the server as root, ops re-install (§ 3) for the new `ad-ops-root`, new image via `Deploy` (or § 6 manual pull), `ssh ad-ops probe-transcripts` through the proxy and the § 12 result row, then `/10x-prd` / `/10x-roadmap` close-outs.
- Archive rule: F-03 → `in-progress` (not `done`), S-03 stays `proposed`; plan needs an "Archive handling (roadmap)" section.
- Migration: none expected (profile § 4).

## 6. Autonomous decisions

- Next step `/10x-research` over the skill's default `/10x-plan` (and the roadmap Backlog's "Run `/10x-plan`"): fixed by the step prompt; the proxy mechanics per mechanism need evidence. Would change: nothing in this run.
- No roadmap edit at identity time: `/10x-new` does not touch the roadmap; archive sets `in-progress`. Would change: an orchestrator instruction.
- Contract Change 2 recorded verbatim as binding; file path, env set and `fetch` mechanism left to research + plan. Would change: research proving a bridge container cannot reach the tailnet (then a recorded decision on the container's network).
- Proxy value never printed (`proxy=none|set`): paid fallback carries credentials. Would change: plan limiting the validator to credential-less `http://<tailnet-ip>:<port>`.
- Follow-up scoping as in `change.md` § Follow-ups: P1-P3 in because the re-probe that closes OQ2 is read through them and the code is edited anyway (one ops re-install). Would change: plan sizing them beyond a phase each.
- Clipboard copy of the next command skipped (unattended run).
