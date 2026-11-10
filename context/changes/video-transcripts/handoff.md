# Handoff — `video-transcripts` (slice S-03)

Written by the research step (`/10x-research video-transcripts`, run `2026-11-10-s03-s04`). `research.md` answers the seven unknowns from `change.md` with sources and proposes a 5-phase plan; no product code yet. Do not miss one trap when planning: `youtube-transcript` 1.3.1 `parseTranscriptXml` returns `offset` in ms for srv3 but in seconds for the classic XML, so timestamps need format detection.

## 1. State

| | |
|---|---|
| Branch | `feat/video-transcripts`, cut from `main` at `f7d0d4753d79bf33daaf26a84e841912da4dc695` |
| Commits | 2 on the branch (`6fd4d33` identity; this step `docs(video-transcripts): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/video-transcripts/research.md` | Source-backed answers: language, storage, status vocabulary, VTT de-dup, probe reuse, command shape, ToS; migration shape; proposed phases |
| `context/changes/video-transcripts/change.md` | Frontmatter only: `status: preparing`, `updated: 2026-11-10` (helper) |
| `context/changes/video-transcripts/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/video-transcripts` |
| Migration experiment (node + better-sqlite3 on a temp file in `$TMPDIR`, `BEGIN … ROLLBACK`, file removed) | `foreign_keys` default 1 (SQLite 3.53.4); `ALTER TABLE items ADD COLUMN audio_language` kept the row (NULL); orphan `transcripts` insert → `FOREIGN KEY constraint failed`; `ok` without text → CHECK failed; after rollback `items` columns unchanged. `data/` not touched |
| YouTube ToS fetch (exa, `youtube.com/static?template=terms`) | read; Terms dated 2023-12-15, restrictions 1–3 quoted in research |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed. Baseline inherited, unverified: `f7d0d47` lint OK; typecheck OK; unit 24 files / 461 tests; build OK |

## 4. Next command

`/10x-plan video-transcripts`

## 5. Open

- Recommendations the plan must adopt or overturn (all in `research.md` Summary):
  - SQLite table `transcripts` instead of plan § 2's `data/transcripts/<id>.txt`.
  - `items.audio_language` filled from `snippet.defaultAudioLanguage` in `src/core/youtube/client.ts` `lookupLengths`.
  - Statuses `ok|no_captions|unavailable|age_restricted|blocked|error` + `attempts`.
  - `no_captions` retryable for 48 h after `published_at`.
  - New command `transcripts [<videoId>]`, not a step in `runFetch`.
- Migration: `src/core/db/migrations/0002_transcripts.sql` (ALTER `items` + CREATE `transcripts`) → populated-table proof test in `src/core/db/db.test.ts` style (profile § 4).
- Unverified, for the plan's manual row:
  - age-gate wording (no sample in `src/core/transcripts/doc-shaped-samples.ts`);
  - yt-dlp `--sub-langs ".*-orig"` for an unknown language;
  - yt-dlp not on the Mac's PATH (use the image or install it).
- In-scope follow-ups:
  - age gate in `classify` / `BLOCK_REASON` and fallback `BLOCKED`;
  - P6 `signal` in `defaultRunYtDlp`;
  - userinfo scrub in the `src/core/cli.ts` `main` rejection handler;
  - VTT de-dup in `vttText`;
  - ToS note.
- Carried, not this slice: env-file for the engine container (S-07), audit P5/P7/P9, `youtube-transcript-plus`.
- ToS: PRD OQ2 covers the blocking risk, not the ToS text. An explicit PRD line is the author's call (`/10x-prd`).
- No DESIGN-GAP (no UI).

## 6. Autonomous decisions

- **Storage = SQLite table** over files (plan § 2). Why: atomic status+attempts+text upsert, phase-2 search over transcripts (plan § 8), FR-014 names no medium. Would change: the author wanting raw files for external tools, or a size problem (not expected: ~100k chars a video).
- **Language from Data API `defaultAudioLanguage`**, stored at collect, with the ASR-track language and then the first track as fallbacks. Rejected: a Data API call at transcript time (needs the key, more quota); the tracks only (loses the uploader's hint). Would change: live data showing `defaultAudioLanguage` mostly absent or wrong.
- **Timestamped text** (`[mm:ss] line`) over plain text. Why: plan § 4 `highlights` require timestamps (S-04). Would change: S-04 dropping highlights.
- **`no_captions` 48 h window** over final-at-once. Why: ASR captions appear after upload, and the daily fetch catches fresh videos. Would change: the author preferring S-08's limit to handle it.
- **New `transcripts` command** over a `runFetch` step. Why: fetch's exit semantics and daily cadence; plan § 7 step 3 names a transcript command. Would change: S-07 wanting one entry point (it can compose).
- **ToS non-blocking.** Why: the maintainer's standing choice in PRD OQ2, personal non-commercial use, minimal volume. Would change: the author deciding otherwise.
- **5 phases** (4 tdd + 1 impl), none touching UI/routes. Would change: the plan merging phases 1–2 if the language column moves.
- Research done in the main context without sub-agents: the scope sat in ~10 files already named by `change.md`.
