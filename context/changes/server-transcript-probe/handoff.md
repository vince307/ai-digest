# Handoff — `server-transcript-probe` (slice F-01)

Written by the `/10x-research` step of run `2026-11-08-pending-f01`: `research.md` answers the mechanism, execution, output, record-place and phase-shape questions with local evidence. The next agent must not claim a server result: every proof so far is from the Mac (residential IP); only the maintainer's `ssh ad-ops probe-transcripts` answers F-01.

## 1. State

| | |
|---|---|
| Branch | `feat/server-transcript-probe`, cut from `main` at `9b34a36` |
| Commits | 2 on the branch after this step: `docs(server-transcript-probe): tożsamość zmiany (autonomous run)`, `docs(server-transcript-probe): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |
| Roadmap | F-01 still `ready` (not edited; `/10x-plan` sets `planning`, archive sets `in-progress`, never `done`) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/server-transcript-probe/research.md` | research: `youtube-transcript@1.3.1` internals and classification trap, yt-dlp subtitle-only flags (no ffmpeg), hardened `docker run` shape, output/exit contract, result record place (`deploy/README.md` § 12), 4 fixed probe videos, test/smoke changes, 4-phase proposal |
| `context/changes/server-transcript-probe/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/server-transcript-probe/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/server-transcript-probe` |
| registry `youtube-transcript` latest | `1.3.1`, 2026-04-25, no deps (also read: `youtube-transcript-plus` 2.0.3, `youtube-caption-extractor` 1.10.3, `youtubei.js` 18.3.0) |
| `youtube-transcript@1.3.1` on the Mac host, 3 videos (scratchpad install, `NODE_USE_ENV_PROXY=1`) | 3/3 OK via InnerTube `ANDROID` player → `/api/timedtext`: `eifcDbiHfFw` pl 104 668 chars, `TFCDWrEBaFM` en 48 420, `jNQXAC9IVRw` en 212 |
| `yt-dlp` in `ai-digest:local` (amd64, 2026.10.26, no ffmpeg), subtitle-only | pl auto, en manual, en auto all written as VTT; ffmpeg warning only; exit 0. No-subs case: exit 0 + "There are no subtitles for the requested languages". Unavailable id: exit 1 |
| Hardened container (`--read-only`, `/tmp` tmpfs `exec` 256m, `--cap-drop ALL`, `no-new-privileges`) | yt-dlp OK; tsx engine starts (`fetch` → ENOENT sources.yaml, exit 2). Non-exec tmpfs → exit 127; 64m tmpfs → PyInstaller extract error |
| `--list-subs` on 7 candidate videos | 4 chosen (`eifcDbiHfFw`, `Vce4cD_5XW0`, `TFCDWrEBaFM`, `jNQXAC9IVRw`); no captionless public video found |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed; baseline on main inherited, unverified (`9b34a36`: 16 test files, 301 tests) |

## 4. Next command

`/10x-plan server-transcript-probe`

## 5. Open

For the plan (details in `research.md` Open Questions):
- Classify from the responses the injected `fetch` sees (`playabilityStatus` `LOGIN_REQUIRED`, 429/403, captcha), not from `youtube-transcript`'s error class: `YoutubeTranscript.fetchViaInnerTube` swallows failures and `fetchViaWebPage` then reports "Transcript is disabled".
- yt-dlp: success = a `.vtt` exists (exit 0 also when no subs); `--ignore-no-formats-error` need unverified.
- `cmd_probe_transcripts` in `deploy/ops/ad-ops-root`: timeout cleanup of a named container; `deploy/ops/ad-ops` `MAX_WORDS` comment (video ids no longer argv).
- `deploy/ops/ad-ops.test.ts` docker stub returns one exit code for `image inspect` and `run` — the plan picks how to distinguish.
- Blocked fixtures cannot be recorded from a residential IP: doc-shaped samples, marked as such.
- Carried unknown: what if both mechanisms fail on the server (author's call; not this change).

Human checklist (future `[human]` Progress rows, maintainer only):
- [ ] Dispatch `Image` on merged `main` (`gh workflow run Image --ref main`).
- [ ] Server: pull the new image, update `APP_TAG` in `/opt/ai-digest/deploy.env` (`deploy/README.md` § 6).
- [ ] Server: re-install ops from merged `main` (`deploy/README.md` § 3).
- [ ] Mac: `ssh ad-ops probe-transcripts`; record the output in `deploy/README.md` § 12 (results table, recommended); resolve PRD Open Question 2 / roadmap F-01 through their skills.

Follow-ups: `context/archive/2026-11-08-vps-agent-ops/follow-ups/review-fixes.md` #2 (Trigger F-01) — ffmpeg part answered (not needed), server part open; `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` "YouTube terms…" stays S-03's.

## 6. Autonomous decisions

- **Primary library.** Chosen: `youtube-transcript@1.3.1` exact pin. Rejected: `youtube-transcript-plus` (kept as replacement), `youtubei.js` (16 MB), in-house InnerTube. Why: plan § 2 choice, zero deps, injectable `fetch`, works locally today. Would change: the server probe showing it blocked while another client path works, or a 1.3.x break.
- **Result record place.** Chosen (recommended to the plan): `deploy/README.md` § 12 with a results table. Rejected: a file in the change dir (archived read-only before the maintainer runs the probe), hand-editing PRD/roadmap (skill-owned), a new `context/evidence/`. Would change: the maintainer preferring another tracked location.
- **Probe videos.** Chosen: 2 pl + 2 en, all with captions, original language per video. Rejected: a captionless video (none found among 7 checked; class covered by fixtures). Would change: a verified captionless public video turning up.
- **Local proof scope.** Ran both mechanisms on the Mac (primary on host, fallback in `ai-digest:local`), read-only; no server contact, no image build. Would change: nothing in this run (contract).
- **No subagents.** Research done inline: the scope was a handful of files plus live checks that needed one coordinated sandbox/Docker context. Would change: a wider codebase sweep.
- **Clipboard copy of the next command skipped** (unattended run). Would change: an interactive session.
