---
change_id: server-transcript-probe
title: Server transcript probe
status: archived
created: 2026-11-08
updated: 2026-11-08
archived_at: 2026-11-08T23:17:13Z
---

## Notes

**Roadmap foundation F-01** (`### F-01` in `context/foundation/roadmap.md`): know whether the primary and the fallback transcript mechanisms fetch transcripts of a few real videos **from the target server**, and record the result (PRD FR-004, Open Question 2). Run `2026-11-08-pending-f01`, change 2 (`context/runs/2026-11-08-pending-f01/agent-contract.md`, Run-specific notes § Change 2).

**The run cannot reach the outcome alone.** It builds the probe and the runbook steps; the server result exists only after the maintainer re-installs ops, pulls a new image, runs the probe and records the output. Hence the roadmap rule from the contract: at archive F-01 becomes `in-progress` (Backlog Handoff note: „kod sondy scalony; czeka na uruchomienie na serwerze i zapis wyniku ([human])”), never `done`; S-03 stays `blocked`.

Checked on `feat/server-transcript-probe` at `9b34a36` (= `main`) on 2026-11-08.

### Roadmap claims against the repo

Every line of the `### F-01` block and its table rows was written on 2026-11-06, before S-01, S-02, `vps-agent-ops`, `ci-local` and its two follow-up fixes shipped.

| Roadmap claim (plan time) | Repo now | Correction |
|---|---|---|
| Outcome: primary and fallback fetch transcripts of a few real videos from the target server, result recorded | No transcript code anywhere in `src/core/` (`grep -i transcript` finds nothing); `youtube-transcript` is not in `package.json`; `items` (`0001_items.sql`) has no `transcript_status` | **1.** Both mechanisms are built from scratch as probe code. The outcome splits in two: the run delivers a runnable probe + runbook; the server result and its record are `[human]` rows. Where the result is recorded is a plan decision (contract) |
| Prerequisites: — | F-01 actually needed agent access and an image with yt-dlp; both shipped in `vps-agent-ops` (archived 2026-11-08: `deploy/ops/`, `Dockerfile`, `scripts/image-smoke.sh`) | **2.** Prerequisite met, not listed. The roadmap edit is `/10x-roadmap`'s (follow-up `vps-agent-ops` #5, Trigger `/10x-roadmap`); not edited here |
| Parallel with: S-01, S-02 | S-01 and S-02 are `done` | **3.** Nothing runs in parallel now; F-01 is the next roadmap item and gates S-03 and F-02 |
| Blockers: — | Server install: ops account, alias `ad-ops`, image `9379ef3` pulled, `APP_TAG` recorded (runbook § 3–§ 9 done). Runbook § 7 (secrets, data dir) is open | **4.** No blocker for the probe: it runs without secrets (no `YOUTUBE_API_KEY`, no `CLAUDE_CODE_OAUTH_TOKEN`) and needs no data dir. A new image is needed, though: the server runs `9379ef3`, which has no probe code |
| Risk: "wymaga dostępu autora do serwera" | The run reaches the server only through `ssh ad-ops help` / `status` (contract); `probe-transcripts` is allow-listed but is a stub (`cmd_probe_transcripts` in `deploy/ops/ad-ops-root` exits 1 "not available until F-01"; the arg-check case rejects any argument with exit 2) | **5.** Still true. The real body replaces the stub; the run never calls `ssh ad-ops probe-transcripts` itself |
| Unknown: what if both mechanisms fail on the server (Owner: autor, Block: no) | No answer on disk (PRD Non-Goals park own audio transcription) | **6.** Stays open; the probe's output must be detailed enough (per mechanism, per video, error class) for the author to decide. Not answered by this change |
| Backlog Handoff: "Ready for /10x-plan: yes — Run `/10x-plan server-transcript-probe`" | The mechanisms' current behaviour against YouTube, the image contents and the ad-ops constraints need evidence first | **7.** Next step is `/10x-research` (step prompt), not `/10x-plan` |
| Baseline (2026-11-06): backend absent, deploy/infra absent | Engine in `src/core/` (`cli.ts`: `fetch`, `add-source`), SQLite + migration `0001`; Dockerfile, `Image` workflow (dispatch-only), ad-ops account, local CI `scripts/ci-local.sh` (status `ci-local`) | **8.** The probe is a new CLI command next to `fetch`/`add-source` (or a dedicated entry point) inside the existing image; it goes through the existing gate (`ci-local`: `gate`, `ops-check`, `image`) |
| `## At a glance` F-01 status `ready` | — | **9.** Not changed by this step (`/10x-new` does not touch the roadmap; `/10x-plan` sets `planning`, the archive step sets `in-progress` per contract) |

### Primary and fallback mechanisms — what the PRD/plan mean, what exists

| | Source | What it is | In the repo now |
|---|---|---|---|
| Primary | `ai-digest-2-PLAN.md` § 2 (`transcript.ts` row), § 7 deps; shape-notes `## Forward: tech-stack` | `youtube-transcript` npm package: fetches the video's caption track (watch page / caption endpoint) in Node | **Nothing.** Not a dependency, no code. Whether the package still works against YouTube today (it scrapes undocumented endpoints) is a research question; an equivalent in-house fetch is a candidate if it does not |
| Fallback | plan § 2: `yt-dlp --write-auto-sub --skip-download`, parse the VTT; § 6: "keep it updated monthly" | `yt-dlp` CLI writing subtitles only | **Binary present in the image:** `yt-dlp_linux` `2026.10.26`, pinned by sha256 (`Dockerfile`, `ADD --checksum`), `/etc/yt-dlp.conf` = `--js-runtimes node` (`docker/yt-dlp.conf`); `scripts/image-smoke.sh` checks version and conf. Not installed on the Mac; no engine code calls it; no VTT parser. Open (follow-up below): ffmpeg for subtitle-only, `--js-runtimes node` against YouTube from a datacenter IP |
| Recording | PRD FR-014 (keep transcripts), plan § 2 (`data/transcripts/<videoId>.txt`) | S-03's job | Out of scope here: the probe stores no transcript and writes no DB row; it reports per mechanism / per video (ok + length, or error class) |

### Migration (profile § 4)

**None expected.** The probe is read-only against YouTube and writes neither `data/` nor the database; `transcript_status` and transcript storage belong to S-03. Would change: the plan deciding to persist probe results in SQLite (unlikely; a file record is the expected shape).

### Design binding (profile § 6)

None: no UI (phase 1 CLI). Probe output is operator text; user-facing Polish rules apply only if the plan makes it user-facing.

### What the run can deliver vs. what only the maintainer can

**Run (code + runbook, proven locally):**
- Engine-side probe: both mechanisms on a fixed list of real public video ids kept in the repo (verified live, read-only), per-video/per-mechanism result, exit code contract; unit tests with fakes/recordings.
- `cmd_probe_transcripts` in `deploy/ops/ad-ops-root`: a fixed `docker run --rm` of the `APP_TAG` image running the probe command; no free-form arguments from the caller (the shim passes words; the root script keeps rejecting any); bounded runtime; updated `help`, `deploy/ops/ad-ops.test.ts`, `deploy/ops/install-ops.test.sh`, shellcheck.
- Image: whatever the primary mechanism needs (prod dependency), smoke extended in `scripts/image-smoke.sh`; local `docker build --platform linux/amd64` + a probe run in the container.
- Local proof from the Mac (residential IP) of both mechanisms on the real videos, `allowed_domains`-scoped — proves the code, **never** a server result.
- Runbook `deploy/README.md`: new section with the maintainer's steps, and § 8's `probe-transcripts` expectation updated.

**Maintainer only (`[human]` Progress rows):**
1. After merge: dispatch `Image` on `main` (`gh workflow run Image --ref main`; the run never dispatches it, never logs in to GHCR).
2. On the server as root: pull the new image, update `APP_TAG` in `/opt/ai-digest/deploy.env` (runbook § 6).
3. Re-install ops from merged `main` (`rsync` `deploy/` + `install-ops.sh`, runbook § 3) so `ad-ops-root` carries the real probe.
4. Run `ssh ad-ops probe-transcripts` from the Mac and record the result where the plan says; answer Open Question 2 (PRD / roadmap via their skills) and decide S-03's unblock.

### Follow-ups triggered by this slice

Grep of `context/archive/*/follow-ups/review-fixes.md` for `Trigger:` naming F-01 / server-transcript-probe / probe:

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-08-vps-agent-ops` #2 "Real body of `probe-transcripts`": replace the stub with a fixed `docker run --rm` of the `APP_TAG` image with validated video ids as argv; confirm whether subtitle-only yt-dlp needs ffmpeg and whether `--js-runtimes node` works against YouTube from the server | F-01 | **In scope, core of this change.** One deviation: the contract fixes the ids in the repo and forbids free-form caller arguments, so the ids are not argv from `ssh`; they live in the image (or as a fixed list in `ad-ops-root`; plan decides). ffmpeg: research (local container proof). `--js-runtimes node` from the server: only the maintainer's run can answer |

Adjacent, not matched by trigger:
- `2026-11-07-first-video-fetch` "YouTube terms for `yt-dlp` and page access" (Trigger: S-03) — the probe is the first transcript work; research should note what it can read, but the decision stays with S-03.
- `2026-11-08-vps-agent-ops` #5 "Roadmap F-01 prerequisite" (Trigger: `/10x-roadmap`) — see correction 2; not touched.
- `2026-11-08-vps-agent-ops` #6 engine uid 1000 on the shared VPS (Trigger: F-02) — the probe container also runs as `node` (1000) but mounts nothing, so no shared-owner data; stays F-02's.

## Autonomous decisions

- **Next step.** Chosen: `/10x-research server-transcript-probe`. Rejected: `/10x-plan` (skill default and roadmap Backlog Handoff), `/10x-frame`. Why: the step prompt fixes it, and the primary mechanism's current viability, ffmpeg needs, the image dependency and the ad-ops arg rules need evidence before a plan. Would change: nothing within this run.
- **Title.** Chosen: `Server transcript probe` (from the change-id; no intent argument was passed). Would change: an intent string in the invocation.
- **Roadmap status.** Chosen: no roadmap edit in this step. Rejected: setting F-01 to `planning`/`in-progress` now. Why: `/10x-new` does not edit the roadmap, and the repo's precedent (`3bf2181`, `docs(add-source-command): plan`) has `/10x-plan` set `planning`; the contract fixes `in-progress` at archive. Would change: the orchestrator instructing a status edit at identity time.
- **Probe ids not taken from the caller.** Chosen: fixed list in the repo, no caller arguments, overriding follow-up #2's "validated video ids as argv". Why: the contract (Change 2) says so; it also keeps the `ad-ops` surface free of input. Would change: the maintainer asking for ad-hoc ids on the server.
- **Language.** English change artifacts (worked examples are English); runbook additions in Polish. Would change: a rule asking for Polish change artifacts.
