<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Video transcripts (S-03)

- **Plan**: context/changes/video-transcripts/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-10
- **Verdict**: APPROVED (after the fixes in `af7ff72`)
- **Findings**: 1 critical (fixed), 4 warnings (2 fixed, 2 to follow-ups), 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (after F2 fixed) |
| Scope Discipline | PASS |
| Safety & Quality | PASS (after F1 fixed; F4/F5 carried) |
| Architecture | PASS |
| Pattern Consistency | WARNING (F3 fixed; O-items) |
| Success Criteria | PASS |

## Verification (re-run by the reviewer)

Baseline (contract, main `f7d0d47`): lint OK; typecheck OK; unit 24 files / 461 tests; build OK.

| Check | Result |
|---|---|
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK (one TS18048 in my own new sample builder, fixed before commit) |
| `vitest run --passWithNoTests` on `d95f453` (before fixes) | 28 files / 523 tests = baseline + 4 files, + 62 tests |
| same after `af7ff72` | 28 files / 527 tests = baseline + 4 files, + 66 tests (review adds 4: 1 `text.test.ts`, 2 `primary.test.ts`, 1 `run-probe-transcripts.test.ts`) |
| `pnpm build` | OK |
| `validate-rule-files.sh` | PASS (12 files, 102 paths, missing 0) → row 5.2 ticked |
| Deliberate break 1 (review fix) | `tracks.find((t) => t.defaultAudio)` removed from `pickTrack` → 3 failed / 32 passed in `text.test.ts`+`primary.test.ts`; restored → 35 passed. Meta-check: the two `primary.test.ts` cases also failed before `captionTracks` existed (red run before the fix: `expected 1 to be 2`, `'[00:28] text-bn' to contain 'text-en'`), so they prove the parsing of `audioTracks`, not only the hand-set flag |
| Deliberate break 2 (Phase 4, tdd RED re-executed) | `BLOCKED_STREAK_LIMIT` 3 → 99 → `stops after 3 blocked videos in a row…` red (1 failed); restored |
| Migration 0002 on data | `sqlite3 -readonly data/ai-digest.db .backup <tmp>` (user_version 1, 350 items: 15 accepted, 331 too_old, 4 too_short), branch `openDatabase` on the copy → `user_version 2`, `foreign_keys 1`; per-status counts and a checksum over title/url/duration identical before/after; `audio_language` NULL on 350/350; `transcripts` empty. `data/ai-digest.db` mtime 1794016131 before and after every step |
| Hook bypass | none: no `--no-verify` in the branch log; `.claude/settings.json` and hooks untouched (mtimes Oct 10 / Nov 6-7, before the run) |
| Accounts | single-user CLI, no accounts: the two-account checks do not apply |

Live runs (sandbox disabled, Mac, home IP, `proxy=none`, temp root `/private/tmp/claude-501/ir-live`, copy of the db):
- InnerTube ANDROID player, read-only, 4 videos: `1v7ldJiyH-Y` 19 tracks all `asr` (`bn` first), `audioTracks` 19 dubs, `defaultAudioTrackIndex` 15 = `en-US.4`, its `captionTrackIndices[0]` = 2 = `en`; `qIWB1yMsqRo` 21 `asr` tracks (`ar` first), default `en-US.4` → index 3 = `en`; `TFCDWrEBaFM`, `ANeMTAvDlxs` one `asr` track each.
- `AI_DIGEST_ROOT=<tmp> pnpm run transcripts` with the fixed code (all `audio_language` NULL): `15 videos waiting`; summary `ok=15 no_captions=0 unavailable=0 age_restricted=0 blocked=0 error=0`; all `mechanism=primary attempts=1`; `lang=en` ×14, `pl` ×1 (`ANeMTAvDlxs`); the five former `ar`/`bn` (`qIWB1yMsqRo`, `BlbxhsItZPg`, `YHKuUjicB3M`, `RYIV5E2Xq60`, `1v7ldJiyH-Y`) now `en`; `1v7ldJiyH-Y` chars 22816 = the Phase 5 run with `audio_language='en'` set by hand. Stored rows `track_kind=asr`, text starts `[00:00] `.
- Fallback in `ai-digest:local` (yt-dlp in the image, one-off `tsx` script calling `fetchFallback`): `ANeMTAvDlxs` lang `pl` → `ok lang=pl chars=23753` (= primary 23753, ratio 1.0); `1v7ldJiyH-Y` lang null (`.*-orig`) → `ok lang=ml chars=28187` — wrong language (F4). `yt-dlp --sub-langs '.*-orig'` on that video writes 19 `xx-orig.vtt` files and reports `language=bn`.

## Findings

### F1 — Wrong-language transcript for auto-dubbed videos with unknown audio language

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/transcripts/text.ts `pickTrack`; src/core/transcripts/primary.ts `observingFetch`, `inlineTracks`
- **Detail**: Orchestrator focus. `pickTrack`/`fetchPrimary` follow the plan's rule literally (audio language, else the `asr` track, else the first), and the track kinds are not lost on either path. The rule itself is wrong for this data: the author's English channels publish auto-dubbed videos, whose player answer lists one `asr` track per dub, sorted by display name, so "the asr track" is the first dub (`ar`, `bn`). Every legacy item has `audio_language` NULL, so the first real run (row 5.12) would have stored Arabic/Bengali text for 5 of 15 videos — an unmet outcome. The answer carries the disambiguation: `audioTracks[defaultAudioTrackIndex].captionTrackIndices[0]` is the original audio's caption track.
- **Fix**: `captionTracks` (one helper for the InnerTube answer and the inline watch-page player) flags that track `defaultAudio`; `pickTrack` order becomes audio language → default-audio caption → `asr` → first. Tests: `text.test.ts` dubbed case, `primary.test.ts` dubbed case on InnerTube and on the watch-page path; sample builder `playerBody({ defaultCaption })` labelled with the live observation. Rejected: backfilling `audio_language` through the Data API (needs `YOUTUBE_API_KEY` in a command that needs none, and the plan excluded backfill; the evidence shows the track list alone suffices for primary).
  - Strength: proven live: 15/15 correct languages on the author's data copy.
  - Tradeoff: relies on `defaultAudioTrackIndex` being the original audio.
  - Confidence: HIGH — two dubbed videos inspected, default = `en-US.4` (the original) though a `pl.10` dub exists and the request came from a Polish IP.
  - Blind spot: whether YouTube ever defaults to a viewer-language dub (other client, `hl`, or server IP); follow-up 6.
- **Decision**: FIXED — `af7ff72`

### F2 — AGENTS.md misstates the `transcripts` exit codes

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md (`pnpm run transcripts` command line)
- **Detail**: Said "Exit 0 all processed videos ok … 1 some video not ok"; `runTranscripts` exits 1 only for `blocked`/`error` (plan), and 2 also when the database cannot open.
- **Fix**: Reworded; also documents the default-audio track choice.
- **Decision**: FIXED — `af7ff72`

### F3 — `transcripts` prints a proxy warning naming `probe-transcripts`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/run-probe-transcripts.ts `proxyReportFromEnv`; src/core/run-transcripts.ts `defaultRunTranscriptsDeps`
- **Detail**: The shared helper hard-coded the command name in its warning.
- **Fix**: `proxyReportFromEnv(env, command = "probe-transcripts")`; `transcripts` passes its own name; test added. Probe output unchanged.
- **Decision**: FIXED — `af7ff72`

### F4 — Fallback with unknown language on a dubbed video keeps an arbitrary dub

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/transcripts/fallback.ts `fetchFallback` (`.*-orig`, longest file wins); src/core/transcripts/chain.ts `runChain`
- **Detail**: Live: `lang=ml` for an English video. Reached only when `audio_language` is NULL and primary failed before it saw a track list — not on the author's first local run (primary 15/15 `ok`), but likely on the server (S-07) for legacy rows, where primary is often blocked.
- **Fix A ⭐ Recommended**: backfill `audio_language` for NULL accepted items in `fetch` via `lookupVideos` (1 quota unit per 50 ids).
  - Strength: fixes both mechanisms and S-05's `language` at the source.
  - Tradeoff: touches `fetch`/collect, beyond this slice's plan ("no backfill").
  - Confidence: MED — depends on `defaultAudioLanguage` being set by these channels.
  - Blind spot: field presence for the dubbed channels not observed (no API call made).
- **Fix B**: carry primary's observed default-audio track to the fallback on failure.
  - Strength: no API key needed.
  - Tradeoff: useless when primary is blocked before the player answer (the server case).
  - Confidence: MED.
  - Blind spot: none significant.
- **Decision**: DEFERRED — follow-up 9 (`Trigger: S-07`)

### F5 — Batch errors and unbounded `error` runs

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/run-transcripts.ts `runTranscripts` (batch loop)
- **Detail**: An exception inside the loop (e.g. `SQLITE_BUSY`) exits 2 through `cli.ts` after rows were written, without a summary; no streak stop for `error`, no per-run cap.
- **Fix**: catch around the loop → summary + exit 1; add an `error` streak / cap with S-08's attempt limit.
- **Decision**: DEFERRED — follow-up 10 (`Trigger: S-08 / S-07`)

### O1 — Scheme-less proxy credentials are not scrubbed

- **Severity**: OBSERVATION · **Location**: src/core/transcripts/types.ts `scrubUserinfo` · **Decision**: follow-up 11 (`Trigger: S-07`)

### O2 — Chain detail cap can cut off the fallback half

- **Severity**: OBSERVATION · **Location**: src/core/transcripts/chain.ts `runChain` · **Decision**: follow-up 12 (`Trigger: S-08`)

### O3 — Probe output changes in two edge cases

- **Severity**: OBSERVATION · **Location**: src/core/transcripts/fallback.ts classifier (shared), primary.ts `classify`
- **Detail**: a signal-killed yt-dlp now says `signal SIGKILL` (was `exit null`, audit P6, intended); an age reason without "Sign in" ("inappropriate for some users" only) now reads `blocked` in the probe. Neither affects the `summary mechanism=` format or normal rows; `image` CI keeps `PASS: probe-transcripts offline` (row 5.9). **Decision**: ACCEPTED.

### O4 — Naming seams

- **Severity**: OBSERVATION · **Location**: src/core/collect.ts (`lengths` held `VideoFacts` → renamed `videoFacts`, fixed in `af7ff72`); src/core/transcripts/fallback.ts `defaultFallbackDeps` temp prefix `ad-probe-` used by production too; primary.ts `probePrimary` builds its `Observation` inline next to `newObservation()`. **Decision**: first FIXED, the other two ACCEPTED (cosmetic).

### O5 — Single-id mode re-attempts final non-ok rows

- **Severity**: OBSERVATION · **Location**: src/core/run-transcripts.ts single-id branch · **Detail**: `unavailable` / old `no_captions` are retried on an explicit id; reasonable for a manual command, not in the plan. **Decision**: ACCEPTED.

## Rows

- Ticked by the reviewer: 1.5 (0002 forward-only, no BEGIN/COMMIT, gap-free, CHECKs = `TranscriptStatus`; tests use `mkdtemp` roots only), 2.5 (`client.recorded.test.ts` imports `./recordings/videos.json`; no recording changed in the branch diff), 3.5 (age-gate sample labelled "wording NOT observed live"; recordings unedited; `summary mechanism=` line unchanged), 4.5 (`runTranscripts` opens only `join(root, "data", "ai-digest.db")`, batch prints status lines only, no `process.env` write), 5.2 (PASS), 5.6, 5.7 (live above; the `.*-orig` observation recorded in follow-up 9).
- Left for ship: 5.8 — `scripts/ci-local.sh --log <PR head sha> gate` must show `Test Files 28 passed (28)` and no `Test Files .*failed`; 5.9 — `scripts/ci-local.sh --log <PR head sha> image` must show `PASS: probe-transcripts offline: 8 error rows, exit 1` and `ALL PASSED`.
- Left for the maintainer: 5.10, 5.11, 5.12 (5.12 no longer blocked by follow-up 6).
- Seam check: follow-ups now carry 12 `Trigger:` lines (row 5.1 counted 8 before the review added 9-12).

MERGE: CLEAR — the critical wrong-language track choice is fixed and proven live on the author's data copy (15/15 correct), every suite is green (baseline + 4 files, + 66 tests), migration 0002 keeps all 350 rows; remaining warnings are carried with triggers.
