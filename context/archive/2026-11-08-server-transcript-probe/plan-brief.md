# Server transcript probe (F-01) — Plan Brief

> Full plan: `context/changes/server-transcript-probe/plan.md`
> Research: `context/changes/server-transcript-probe/research.md`

## What & Why

Roadmap F-01: know whether `youtube-transcript` (primary) and `yt-dlp` subtitles (fallback) fetch transcripts of real
videos **from the target server**, and record it (PRD FR-004, Open Question 2, which blocks S-03). YouTube is reported
to block datacenter IPs; local success proves nothing about the server. The run builds a runnable probe; the
maintainer runs it on the server and records the result.

## Starting Point

No transcript code in the engine; `youtube-transcript` is not a dependency. The image already ships `yt-dlp`
2026.10.26 (no ffmpeg needed, research). `ssh ad-ops probe-transcripts` is allow-listed but a stub ("not available
until F-01"). The server runs image `9379ef3` without probe code.

## Desired End State

`pnpm run probe-transcripts` / `docker run <image> probe-transcripts` probes 4 fixed videos (2 pl, 2 en) with both
mechanisms and prints one classified line per pair (`ok`, `blocked`, `no_captions`, `unavailable`, `error`) plus
summaries; exit 0/1/2. `ssh ad-ops probe-transcripts` runs it in a fixed, hardened, time-bounded container of the
deployed image. `deploy/README.md` § 12 tells the maintainer what to do and holds the results table.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Primary library | `youtube-transcript@1.3.1`, exact pin | Zero deps, injectable `fetch`, works locally; plan § 2 choice | Research |
| Block detection | From responses seen by an observing `fetch`, not the library's error | The library reports a `LOGIN_REQUIRED` block as "transcript disabled" | Research / Plan |
| yt-dlp call | Subtitle-only, argv array, `--ignore-no-formats-error`, success = `.vtt` with text | Exit 0 also when no subtitles; the extra flag protects the one server run | Research / Plan |
| Video ids | Fixed list in `src/core/transcripts/probe-videos.ts`, no caller args | Contract: no free-form input through `ad-ops` | Contract |
| Server execution | `timeout 900 docker run --rm --name ad-ops-probe --pull never`, read-only, exec tmpfs, no caps, no mount/env | Read-only probe, no secrets, bounded, no GHCR contact | Research / Plan |
| Result record | `deploy/README.md` § 12 "Wyniki" table | Tracked, survives archive, the maintainer's surface | Research |
| Smoke | Offline (`--network none`) probe → 8 `error` rows, plus hardened `yt-dlp --version` | CI never reaches YouTube; still proves wiring and flags | Plan |
| Phases | 3 (research's runbook phase merged into the ad-ops phase) | Runbook § 8 changes truth only with the new body | Plan |
| Roadmap | F-01 `planning` now, `in-progress` at archive, never `done` by the run | Outcome needs the server result | Contract |

## Scope

**In scope:** probe engine + command + tests on scrubbed recordings and doc-shaped samples; image smoke + local
container proof from the Mac; `ad-ops-root` body, tests, installer test; runbook § 8/§ 12; follow-ups.

**Out of scope:** any server contact beyond `help`/`status`; image push/dispatch; ops re-install; transcript storage,
`transcript_status`, migration (S-03); the "both blocked" decision (author).

## Architecture / Approach

`cli.ts` → `runProbeTranscripts` → per video: `probePrimary` (library + observing `fetch`) and `probeFallback`
(`spawn yt-dlp` into a temp dir) → classified line. `ad-ops` shim → sudo → `ad-ops-root cmd_probe_transcripts` →
`docker run` of `$IMAGE:$APP_TAG probe-transcripts` → output back over ssh.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Engine probe (tdd) | Dependency, adapters, classifiers, runner, CLI, +28 tests | Fixture shapes for blocks are doc-shaped, not recorded |
| 2. Image smoke (impl) | 3 smoke checks, local amd64 build and real container run | Emulated amd64 slowness; YouTube rate limits on the Mac |
| 3. ad-ops + runbook (tdd) | Hardened probe body, +7 tests, installer test, § 12, seam sweep, `[human]` rows | Exact-argv test vs `%q` quoting differences |

**Prerequisites:** Docker on the Mac (sandbox disabled), registry access for the pin, read-only YouTube access from the Mac.
**Estimated effort:** ~3 implementation sessions plus the maintainer's server steps.

## Open Risks & Assumptions

- The unofficial API may break before the server run; the Mac comparison separates a break from a block.
- Some datacenter IPs reportedly get captions silently omitted — reported as `no_captions` with `suspect`.
- Only the maintainer's run answers F-01; until then F-01 stays `in-progress` and S-03 `blocked`.

## Success Criteria (Summary)

- Local gate, image smoke and installer test green; real Mac runs show both mechanisms working.
- `ssh ad-ops probe-transcripts` is a safe, bounded, argument-free command ready for the maintainer.
- After the `[human]` rows, § 12 holds a dated server result that resolves Open Question 2.
