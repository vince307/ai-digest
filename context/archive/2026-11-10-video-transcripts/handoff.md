# Handoff — `video-transcripts` (slice S-03)

Written by the impl-review step (`/10x-impl-review video-transcripts`, run `2026-11-10-s03-s04`). The review found and fixed one CRITICAL in `af7ff72`: auto-dubbed videos list one `asr` track per dub, so with `audio_language` NULL the primary stored a dub's language. The fix was proven live, 15/15 correct on a copy of the author's data. Verdict `MERGE: CLEAR`; the ship step must check that rows 5.8 and 5.9 show up in the `ci-local` logs.

## 1. State

| | |
|---|---|
| Branch | `feat/video-transcripts`, cut from `main` at `f7d0d4753d79bf33daaf26a84e841912da4dc695` |
| Commits | `6fd4d33`..HEAD: P1 `1c1be31`, P2 `eaa201c`, P3 `9515408`, P4 `bc91c10`, P5 `3b7bc87`, review fix `af7ff72`, plus docs commits (last: `docs(video-transcripts): impl review`) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-10-s03-s04/run-log.md (ship step pushes after this archive commit) |
| `change.md` status | `archived` (ship step, `/10x-archive video-transcripts`) |
| `## Progress` rows remaining | 5: 5.8, 5.9 (`[reviewer] (CI at ship)`), 5.10, 5.11, 5.12 (`[human]`) |
| Working tree | clean after the review commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/transcripts/primary.ts` | `captionTracks` (new, used by `observingFetch` and `inlineTracks`): flags the first caption of `audioTracks[defaultAudioTrackIndex]` as `defaultAudio` |
| `src/core/transcripts/text.ts` | `CaptionTrack.defaultAudio`; `pickTrack` order: audio language → default-audio caption → `asr` → first |
| `src/core/transcripts/doc-shaped-samples.ts` | `playerBody({ defaultCaption })` builds the dubbed shape observed live |
| `src/core/transcripts/text.test.ts`, `primary.test.ts` | 1 + 2 dubbed-video cases (InnerTube and watch-page paths) |
| `src/core/run-probe-transcripts.ts`, `.test.ts`, `src/core/run-transcripts.ts` | `proxyReportFromEnv(env, command)`: `transcripts` warns under its own name; 1 test |
| `src/core/collect.ts` | variable `lengths` → `videoFacts` (seam) |
| `AGENTS.md` | `transcripts` exit codes corrected; default-audio track choice documented |
| `context/changes/video-transcripts/reviews/impl-review.md` (new) | review report, ends `MERGE: CLEAR — …` |
| `context/changes/video-transcripts/follow-ups/review-fixes.md` | follow-up 6 rewritten (cause + fix), 9–12 added (12 `Trigger:` lines) |
| `plan.md`, `change.md` | rows 1.5, 2.5, 3.5, 4.5, 5.2, 5.6, 5.7 ticked; status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint` / typegen + `tsc --noEmit` / `pnpm build` | OK / OK / OK (after `af7ff72`) |
| `vitest run --passWithNoTests` | before fixes (`d95f453`): 28 files / 523 tests. After `af7ff72`: 28 files / 527 tests. Against the baseline of 24 files / 461 tests that is +4 files and +66 tests; the review adds 4 tests |
| `validate-rule-files.sh` | PASS (12 files, 102 paths, 0 missing) |
| Red before the fix | the 3 new dubbed-video cases failed (`expected 'bn' to be 'en'`, `expected 1 to be 2`, `'[00:28] text-bn' to contain 'text-en'`) |
| Deliberate break (fix) | removed `tracks.find((t) => t.defaultAudio)` from `pickTrack` → 3 failed. Restored → 35 passed. Meta-check: the `primary.test.ts` cases also failed before `captionTracks` existed, so they test the `audioTracks` parsing and not only the flag |
| Deliberate break (Phase 4 tdd evidence re-executed) | `BLOCKED_STREAK_LIMIT` 3 → 99 → the stop case went red; restored |
| Migration 0002 on data | `sqlite3 -readonly data/ai-digest.db .backup <tmp>` (v1, 350 items), then branch `openDatabase` → `user_version 2`, `foreign_keys 1`. Counts and checksum identical; `audio_language` NULL 350/350; `transcripts` empty. `data/ai-digest.db` mtime 1794016131, unchanged throughout |
| Live, read-only InnerTube player answer | `1v7ldJiyH-Y`: 19 `asr` tracks, `bn` first; `defaultAudioTrackIndex` → `en-US.4` → caption `en`. `qIWB1yMsqRo`: 21 `asr` tracks, `ar` first; default → `en` |
| Live `AI_DIGEST_ROOT=<tmp copy> pnpm run transcripts` (fixed code) | `ok=15`, all others 0. All primary, attempts 1. `en` ×14, `pl` ×1. The five former `ar`/`bn` are now `en`. `track_kind=asr`, lines `[mm:ss]` |
| Live fallback in `ai-digest:local` (`fetchFallback` script) | `ANeMTAvDlxs` pl → `ok pl 23753` (= primary). `1v7ldJiyH-Y` lang null → `ok lang=ml` (wrong). yt-dlp writes 19 `xx-orig.vtt` files and reports `language=bn` (follow-up 9) |
| Hook bypass | none (no `--no-verify`; `.claude/settings.json`/hooks unchanged since before the run) |
| E2E | off (contract) |
| Accounts | single-user CLI: two-account checks not applicable |

## 4. Next command

`none — shipped` (ship step: archive, push, PR, CI, merge, deploy; results in `context/runs/2026-11-10-s03-s04/run-log.md`). Rows 5.8/5.9 are ticked in the archived plan from the `ci-local` logs of the PR head.

## 5. Open

- Ship: row 5.8, where `scripts/ci-local.sh --log <PR head sha> gate` should show `Test Files 28 passed (28)` and no `Test Files .*failed`. Row 5.9, where `scripts/ci-local.sh --log <PR head sha> image` should show `PASS: probe-transcripts offline: 8 error rows, exit 1` and `ALL PASSED`.
- `[human]` rows: 5.10 (ToS risk, then PRD), 5.11 (SQLite storage and the 48 h retry), 5.12 (first real `pnpm run transcripts` on `data/`). Follow-up 6 no longer blocks 5.12.
- Follow-ups in `follow-ups/review-fixes.md`:
  - 9: `fetchFallback` `.*-orig` on dubbed videos (`Trigger: S-07`).
  - 10: `runTranscripts` batch exceptions and unbounded `error` runs (S-08/S-07).
  - 11: `scrubUserinfo` misses scheme-less proxy credentials (S-07).
  - 12: `runChain` detail cap (S-08).
- Temp dirs that were not removed (`rm -rf` is denied): `/private/tmp/claude-501/ir-live`, `ir-fb`, `ir-mig.ts`, `live-tracks`. The earlier `.../scratchpad/live` is also still there.
- No DESIGN-GAP.

## 6. Autonomous decisions

- **Ship step: archive despite 5 pending Progress rows (0 automated, 5 manual).** Chosen: `Continue archiving (Recommended)`. Why: 5.8/5.9 are `[reviewer] (CI at ship)` rows proven from the `ci-local` logs after the push; 5.10-5.12 are `[human]` rows, a post-run checklist for the product owner (listed in the PR body), not a blocker. SHA history: no repointing; the slice merges with a merge commit, so the phase SHAs reach `main` unchanged. Rows ticked `— impl-review` have no sha suffix by design (review evidence). Would change: a `[human]` row reversed by the owner (then a new change).

- **F1 severity: CRITICAL, fixed in this slice.** Why: the first real run (5.12) would store Arabic/Bengali text for 5 of 15 videos. Rejected: carrying it as a follow-up. Would change: nothing, the evidence is direct.
- **Fix via track choice, not an `audio_language` backfill.** Why: the player answer already marks the original audio, which needs no API key and no change to `fetch`, and the plan excluded a backfill. Rejected: a Data API lookup inside `transcripts`. Would change: YouTube defaulting to a viewer-language dub (other client or region), or the S-07 fallback needing the language (follow-up 9, Fix A).
- **F4 fallback deferred (`Trigger: S-07`).** Why: it is reached only when primary fails before the track list and `audio_language` is NULL. That never happened on the author's local run (primary 15/15). Would change: a local primary failure on a legacy dubbed row.
- **F2, F3, the `collect.ts` rename: fixed (cheap). F5, O1, O2 carried; O3–O5 accepted.** Would change: a maintainer wanting stricter batch error handling before S-08.
- **The temporary fallback script ran in the existing `ai-digest:local` image** (built 2026-11-10 21:41, fallback code unchanged since). Rejected: a rebuild. Would change: a change to `fallback.ts`.
- **Commits**: `fix(video-transcripts): ścieżka napisów oryginalnego audio dla filmów z dubbingiem, poprawki z impl review` (`af7ff72`) and `docs(video-transcripts): impl review`.
