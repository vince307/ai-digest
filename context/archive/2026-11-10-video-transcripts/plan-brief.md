# Video transcripts (S-03) — Plan Brief

> Full plan: `context/changes/video-transcripts/plan.md`
> Research: `context/changes/video-transcripts/research.md`

## What & Why

Roadmap S-03 (PRD FR-004, FR-014): fetch the transcript of a collected video with a fallback mechanism, keep it as
an archive, and mark a video without one so the next run knows whether to retry. S-04 summarises from what this
slice stores.

## Starting Point

Both mechanisms exist only as the F-01 probe (`probePrimary`, `probeFallback`), which takes a fixed language and
throws the text away. Collected items carry no language and no transcript state; the CLI has no transcript command.
The fallback's VTT text repeats each line ~3×, and an age gate reads as `blocked`.

## Desired End State

`pnpm run transcripts` works through waiting accepted videos one by one (primary, then `yt-dlp`), storing one row per
video in table `transcripts`: status, attempts, mechanism, language and `[mm:ss]` lines. `pnpm run transcripts <id>`
prints one video's text. New items keep `audio_language` from the Data API. The probe behaves exactly as before.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Storage | SQLite table `transcripts` (FK, cascade) | Atomic status+attempts+text, phase-2 search; deviates from plan § 2 files → `[human]` row | Research |
| Statuses | `ok, no_captions, unavailable, age_restricted, blocked, error` + `attempts` | Final vs retryable; S-08 limits `attempts` without a migration | Research |
| `no_captions` | retried while < 48 h after publication | ASR captions appear after upload → `[human]` confirm row | Research |
| Language | `items.audio_language` from `defaultAudioLanguage`, then ASR track, then first track | Zero extra quota; ASR runs in the spoken language | Research |
| Text | `[mm:ss] line`, srv3 ms vs classic seconds by observed format | S-04 highlights need timestamps | Research |
| Chain | fallback on any non-`ok`; merge `ok > unavailable=age_restricted > blocked > no_captions > error` | FR-004; retryable beats a weak final | Plan |
| Safety | `ok` never overwritten; 3 consecutive `blocked` stop the batch | No lost text; a blocked IP is a loud signal (risk #4) | Plan |
| Command | `transcripts [<videoId>]`, exit 0/1/2, not a `fetch` step | Fetch's exit semantics; S-07 composes | Research |
| Probe | unchanged (`vttText` kept, `age_restricted` → `blocked` in its output) | § 12 rows and `ad-ops-root` parsing stay valid | Plan |
| ToS | accepted personal, non-commercial risk | Owner's product call → `[human]` row, PRD via `/10x-prd` | Research |

## Scope

**In scope:** migration `0002`, transcript store, language at collect, production fetchers, VTT de-dup, age gate,
P6 `signal`, `transcripts` command, top-level userinfo scrub, `AGENTS.md`, follow-ups, live check on a copy.

**Out of scope:** server run and env-file (S-07), attempt limit (S-08), P5/P7/P9, backfill of old rows,
`youtube-transcript-plus`, any change to the probe's output, PRD edit.

## Architecture / Approach

`collect` → `items.audio_language` → `waitingVideos` → `fetchPrimary` (observed tracks, format) → `fetchFallback`
(`yt-dlp`, `parseVtt`) → merge → `recordAttempt` → `transcripts` row.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Schema + store (tdd) | `0002`, populated-table proof, `TranscriptStore` | A statement failing only on data |
| 2. Language at collect (tdd) | `lookupVideos`, `audio_language` written | Missing one of two write paths |
| 3. Production fetchers (tdd) | Text, track choice, timestamps, de-dup, age gate, P6 | Changing probe behaviour |
| 4. `transcripts` command (tdd) | Chain, merge, batch/single, exit codes, scrub | Overwriting an `ok` row |
| 5. Docs + live + sweep (impl) | `AGENTS.md`, 8 follow-ups, live run on a copy, seam sweep | Touching `data/` |

**Prerequisites:** F-03, S-01 done; Docker for the image fallback check. **Estimated effort:** 5 implement sessions;
3 `[human]` rows after ship.

## Open Risks & Assumptions

- Age-gate wording and `.*-orig` are unobserved (doc-shaped sample, live row, follow-ups).
- The library picks manual vs ASR within one language; `track_kind` records which.
- YouTube Terms forbid automated access; accepted pending the owner's confirmation.

## Success Criteria (Summary)

- Vitest: baseline 24 files + 4, all green; probe tests unedited and green.
- Live on a temporary root: `ok` rows with `[mm:ss]` text for a `pl` and an `en` video; fallback text ~1×, not ~3×.
- `data/ai-digest.db` untouched by the run.
