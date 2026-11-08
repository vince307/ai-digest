# Handoff — `server-transcript-probe` (slice F-01)

Written by the `/10x-tdd` Phase 1 step of run `2026-11-08-pending-f01`: Phase 1 is committed (`6ae268a`), rows 1.1–1.8 ticked, 1.9 `[reviewer]` left. Phase 2 must record that `--ignore-no-formats-error` makes yt-dlp exit 0 on an unavailable video (see §5), and nobody may claim a server result.

## 1. State

| | |
|---|---|
| Branch | `feat/server-transcript-probe`, cut from `main` at `9b34a36` |
| Commits | 4 docs + `6ae268a` (Phase 1) + a docs commit for sha suffixes and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing`-equivalent: unchanged file (`plan_reviewed`); not edited by this step |
| `## Progress` rows remaining | 23 (`grep -c '^- \[ \]' plan.md`): Phase 1 only 1.9 `[reviewer]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/transcripts/types.ts` | `ProbeClass`, `ProbeResult`, `ProbeVideo`, `sanitizeDetail` |
| `src/core/transcripts/primary.ts` | `probePrimary`: observing `fetch`, classification blocked → unavailable → no_captions → error |
| `src/core/transcripts/fallback.ts` | `probeFallback`, `vttText`, `defaultRunYtDlp` (spawn, no shell), `defaultFallbackDeps` |
| `src/core/transcripts/probe-videos.ts` | `PROBE_VIDEOS` (4 fixed ids) |
| `src/core/transcripts/doc-shaped-samples.ts` | doc-shaped builders (header says they are not recordings) |
| `src/core/transcripts/recordings/` | player JSON x2, scrubbed timedtext XML x2, scrubbed VTT x2, yt-dlp logs x3 |
| `src/core/transcripts/{primary,fallback}.test.ts`, `src/core/run-probe-transcripts.test.ts` | 11 + 10 + 7 = 28 tests |
| `src/core/run-probe-transcripts.ts` | `runProbeTranscripts`, `defaultRunProbeTranscriptsDeps` |
| `src/core/cli.ts`, `package.json`, `pnpm-lock.yaml`, `AGENTS.md` | command dispatched before root/.env; `youtube-transcript` 1.3.1 exact; script; docs |
| `plan.md`, `handoff.md` | Progress rows, this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/server-transcript-probe` |
| RED (stubs exporting wrong values, sandbox off) | 28 failed, all assertions, e.g. runner `AssertionError: expected undefined to be 'probe-transcripts: 4 videos x 2 mecha…'`, fallback `expected 'error' to be 'ok'` |
| GREEN | first run 27/28; the miss was a real bug the recording exposed: yt-dlp prints `[info] There are no subtitles…` on STDOUT, my spawn ignored stdout. Fixed (stdout+stderr collected), recordings stored as `ytdlp-*.log.txt` (stdout+stderr). Then 28/28 in 3 files |
| Break (a): drop observation precedence, classify from library error class | red: `LOGIN_REQUIRED … -> blocked` AND `429 … -> blocked` (plan guessed 429 might stay green: it does not, the library throws VideoUnavailable there). Meta-check: the LOGIN_REQUIRED test is red because the library says "disabled" while the player said LOGIN_REQUIRED, i.e. it proves the trap fix, not just a blocked mapping. Restored |
| Break (b): exit 0 without `.vtt` → ok | red: no-subs, unavailable, empty-VTT tests. Restored |
| Break (c): raw control characters kept in `detail` | red: runner sanitising test and the one-line transport test. Restored |
| `vitest run` after restore | 28 passed in 3 files |
| Full gate: `pnpm lint` / `next typegen && tsc --noEmit` / vitest / `pnpm build` | all OK; vitest 19 files, 329 tests (baseline 16 / 301, delta +3 files, +28 tests); frozen offline install OK |
| `validate-rule-files.sh` | PASS (missing: 0) |
| Mac run `pnpm run probe-transcripts` (residential IP, not a server result) | youtube-transcript ok x4 (`eifcDbiHfFw` 104668 chars, `Vce4cD_5XW0` 12920, `TFCDWrEBaFM` 48420, `jNQXAC9IVRw` 212); yt-dlp `error` x4 "spawn yt-dlp ENOENT"; exit 1 |
| Probe video ids, live read-only GET (`www.youtube.com`) | oEmbed 200 for all four: `eifcDbiHfFw` "AI w terminalu – Claude Code Deep Dive", `Vce4cD_5XW0` "MVP w Claude Code - Context Engineering…", `TFCDWrEBaFM` "How Claude Fixes It's Own Code", `jNQXAC9IVRw` "Me at the zoo"; InnerTube player OK with tracks for `eifcDbiHfFw` (pl asr) and `jNQXAC9IVRw` (en, de) |
| Full e2e | skipped: phase says `Full e2e in phase gate: no`, Phase 1 has no UI and the repo has no E2E |
| Hooks | no output on edit / commit |

## 4. Next command

`/10x-implement server-transcript-probe phase 2`

## 5. Open

- Phase 2 (yt-dlp in the image): recording from `ai-digest:local` showed that with `--ignore-no-formats-error` an UNAVAILABLE video exits 0 and only WARNs `This video is unavailable` (research said exit 1 without the flag). `probeFallback` matches `UNAVAILABLE` before the no-subs rule, so it classifies correctly; the Phase 2 local run should confirm the real flow.
- `defaultRunYtDlp` and `defaultRunProbeTranscriptsDeps` are not unit tested (thin glue; Phase 2's container run covers them). The Mac run exercised spawn failure only (yt-dlp absent).
- Recorded timedtext/VTT are truncated to the first cues (24 / 6 / 8 / 6) and scrubbed; chars asserted from the scrub count.
- 1.9 `[reviewer]` open. Human checklist (Phase 3, maintainer only): 3.11 dispatch `Image` on merged main; 3.12 server pull image + `APP_TAG`; 3.13 re-install ops; 3.14 `ssh ad-ops probe-transcripts` and record in `deploy/README.md` § 12; 3.15 resolve PRD Open Question 2 and roadmap through their skills.
- Follow-ups: Phase 3 writes `follow-ups/review-fixes.md`. Archive keeps F-01 `in-progress` (`plan.md` `## Archive handling (roadmap)`).

## 6. Autonomous decisions

- **TDD gate: implementation absent** (grep: no `transcripts/`, no `probe-transcripts`) → stayed `Driver: tdd`; no redirect.
- **Mixed phase** (pinned dependency, script, AGENTS.md are scaffolding): TDD the logic, scaffolding inline. Would change: nothing.
- **Manual gate / next-phase / commit message / dirty paths**: manual row 1.9 is `[reviewer]`, left unticked; committed the planned set only, proposed message accepted; stopped after Phase 1.
- **`RunProbe`/adapters take stdout+stderr in the `stderr` field** (name kept from the plan). Rejected: renaming to `log` (churn across tests). Would change: confusion in Phase 3 docs.
- **Detail wording**: no_captions details say `suspect`; a timeout says `timeout …`; a watch page without player response says `watch page without player response (status=<n>, host=<h>)` (plan-review F1).
- **Recordings use `[scrubbed]` per text node and are truncated** to a few cues; rejected: full-size fixtures (687 KB, third-party text).
