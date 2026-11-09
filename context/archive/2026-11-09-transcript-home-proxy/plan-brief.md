# Transcript home proxy (F-03) — Plan Brief

> Full plan: `context/changes/transcript-home-proxy/plan.md`
> Research: `context/changes/transcript-home-proxy/research.md`

## What & Why

The server's IP is blocked by YouTube (probe 8/8 `blocked`, `deploy/README.md` § 12). PRD Open Question 2 was resolved
by routing only the transcript fetching through an HTTP proxy on a home device in the author's tailnet (roadmap F-03,
FR-004; unlocks S-03). This change makes both transcript mechanisms use a proxy given to their container — and only to
that container — and proves it offline.

## Starting Point

Neither mechanism has a proxy path: global `fetch` ignores `HTTPS_PROXY` without `NODE_USE_ENV_PROXY=1`; `yt-dlp`
would read the env, but nothing sets it. `ad-ops-root` runs the probe container with no env and exits 1 for both "some
pair not ok" and "did not run". The probe misreads a timed-out block (P1) and hides a failed InnerTube call (P2).

## Desired End State

A root-owned file `/opt/ai-digest/transcript-proxy` on the server holds `http://<Pi tailnet IP>:8888` (or a paid
`http://user:pass@host:port`). `ad-ops-root` validates it and passes it through a root-only temporary `--env-file` to the
probe container only; the probe prints `proxy_file=` / `proxy=` (`none|set`), never the value; exit 3 means "did not
run". A Vitest test and the image smoke show both mechanisms sending `CONNECT www.youtube.com:443` to a fake proxy.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| `fetch` proxy | `NODE_USE_ENV_PROXY=1` in the container env | Works on Node 22.22.3 in-image, no dependency, no HTTP-path code | Research |
| Experimental warning | `NODE_OPTIONS=--disable-warning=UNDICI-EHPA` | Silences only that code; fallback: accept it on stderr | Plan |
| Delivery | root-only temp `--env-file`, never `-e`, never argv/image | Value stays out of `ps`, DRY lines and the docker CLI env | Contract / Research |
| Grammar | tailnet IPv4 or hostname, optional `user:pass@`, `http://` only | Paid fallback „przez to samo ustawienie” (PRD) without another re-install | Plan |
| Credential location | the proxy file (0600), not `secrets.env` | Contract fixes one root-owned file; `[human]` confirm row | Plan |
| Exit codes | 0 ok / 1 some pair not ok / 2 usage / 3 did not run | Audit P3: legible re-probe | Research / Plan |
| Concurrency | `flock` + `docker rm -f ad-ops-probe` | Stale container no longer blocks; no concurrent kill (P8) | Plan |
| Offline proof | Vitest `tsx` child + fake proxy (guard first); image smoke on `--internal` network | Real binaries proven without egress | Research / Plan |

## Scope

**In scope:** `src/core/transcripts/*`, `src/core/run-probe-transcripts.ts`, `deploy/ops/ad-ops-root` + tests,
installer container test, `scripts/image-smoke.sh`, `deploy/README.md` §§ 12, 14, `AGENTS.md`, follow-ups.

**Out of scope:** the Pi, the server file, ops re-install, the server image, the re-probe (`[human]`); `Dockerfile`,
`yt-dlp.conf`, installer behaviour; transcript storage and P5-P7/P9 (S-03); migrations.

## Architecture / Approach

server file → `ad-ops-root` (validate, never print) → `--env-file` (5 lines) → probe container → Node `fetch`
(env switch) and `yt-dlp` (inherited env) → `CONNECT` via tailnet → tinyproxy on the Pi → YouTube.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Engine (tdd) | `proxy=` header, cause in detail, scrub, P1, P2, fake-proxy CLI test | Test leaking a real request (guard child) |
| 2. `ad-ops-root` (tdd) | File → env-file, exit 3, P4, P8, `status`; Ubuntu root-ownership proof | Value in argv/logs; second EXIT trap |
| 3. Image smoke (impl) | Both real mechanisms through a fake proxy, no egress | Leftover network/containers |
| 4. Runbook + sweep (impl) | § 14 human steps, § 12 codes, follow-ups, seam sweep, `[human]` rows | Step order wrong for the maintainer |

**Prerequisites:** F-01 done; Docker locally. **Estimated effort:** ~4 implement sessions; the outcome waits on 8
`[human]` rows, after F-02's § 13 steps.

## Open Risks & Assumptions

- Bridge container → tailnet egress on the server is inferred, not observed (`[human]` one-liner first).
- `NODE_USE_ENV_PROXY` is experimental; a Node change is a follow-up trigger.
- The home IP may get blocked too; the paid fallback is a file edit.

## Success Criteria (Summary)

- Offline: both mechanisms CONNECT through a fake proxy (Vitest + image smoke); the value never appears in output.
- No file on the server = today's behaviour plus `proxy_file=none`; an invalid file = exit 3 before docker.
- At archive F-03 is `in-progress` (S-03 `proposed`) until the re-probe through the proxy is green.
