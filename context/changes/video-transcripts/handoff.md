# Handoff — `video-transcripts` (slice S-03)

Written by the Phase 1 step (`/10x-tdd video-transcripts phase 1`, run `2026-11-10-s03-s04`). Phase 1 (schema + store) is committed green; Phases 2-5 remain. Do not miss: `fetchPrimary` always makes its first library call **without** `lang` and reads tracks from both the player answer and the watch page (plan "Track choice", "Tracks on both library paths"); the probe stays unchanged.

## 1. State

| | |
|---|---|
| Branch | `feat/video-transcripts`, cut from `main` at `f7d0d4753d79bf33daaf26a84e841912da4dc695` |
| Commits | 5 on the branch: identity, research, plan, plan review, Phase 1 `test(video-transcripts): schemat i store transkryptów (p1)` (sha in the plan's Progress rows) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 28 of 32 (`grep -c '^- \[ \]' plan.md`), incl. manual row 1.5 [reviewer] |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/migrations/0002_transcripts.sql` | `items.audio_language` column + `transcripts` table (CHECKs, FK cascade, status index) |
| `src/core/db/open.ts` | `openDatabase` sets `foreign_keys = ON` explicitly |
| `src/core/db/transcripts.ts` | `createTranscriptStore`: `recordAttempt` (upsert guarded by `status <> 'ok'`), `get`, `waitingVideos(now)`, `findVideo`; exports `TranscriptRow`, `WaitingVideo` |
| `src/core/transcripts/types.ts` | added `TranscriptStatus`, `TranscriptAttempt` |
| `src/core/db/transcripts.test.ts` | new: constraints, store, selection tests |
| `src/core/db/db.test.ts` | `describe("migrations")`: version 2, populated-table proof, foreign_keys |
| `src/core/run-fetch.test.ts` | real-entry-point case now expects `user_version=2` (a consequence of 0002) |
| `context/changes/video-transcripts/plan.md`, `change.md`, `handoff.md` | rows 1.1-1.4 ticked; status; this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs for store, no `0002`) `vitest run src/core/db` | 10 failed: `AssertionError: expected +0 to be 1` (populated-table proof, `migrate` applied 0); `AssertionError: expected [Function] to throw error matching /CHECK/ but got 'no such table: transcripts'`; `AssertionError: expected false to be true` (`recordAttempt`); `SqliteError: no such column: audio_language`. A fresh-open "version 2" case was wrongly still `toBe(1)` at that run (my edit slip), fixed before GREEN; it went red/green with the migration |
| GREEN `vitest run src/core/db` | 2 files, 27 tests passed |
| Break (a) data-only `INSERT ... SELECT` appended to 0002 | populated-table proof red; fresh-open case stayed green (meta-check: the proof sees a statement that fails only on data). Restored |
| Break (b) drop `ON DELETE CASCADE` | cascade case red. Restored |
| Break (c) drop the `status <> 'ok'` guard | "never overwrites an ok row" red. Restored |
| Break (d) `>` to `>=` in the 48 h window | selection case red (the 48 h boundary). Restored |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK (no output) |
| `node_modules/.bin/vitest run --passWithNoTests` | 25 files, 473 tests passed (baseline 24 files / 461 tests, +1 file, +12 tests). First run found `run-fetch.test.ts` expecting `user_version=1`; updated to 2, rerun green |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no` |
| Local DB reset | not needed; `data/` never touched, tests use temporary files |

## 4. Next command

`/10x-tdd video-transcripts phase 2`

## 5. Open

- `[reviewer]` row 1.5: read `0002_transcripts.sql` (forward-only, no BEGIN/COMMIT, CHECKs match `TranscriptStatus`; no test opens `data/`).
- Phase 2 adds the writer of `items.audio_language` (YouTube client `defaultAudioLanguage` + `collect.ts` + `items.ts` insert); `waitingVideos` already reads the column.
- Phases 3 (fetchers; cut point in plan `## Known risks`), 4 (`transcripts` command), 5 (docs, live checks, `[human]` rows 5.10-5.12) unchanged.
- `TranscriptRow` has `status`, `attempts`, `lastAttemptAt`, `mechanism`, `language`, `trackKind`, `text`, `chars`, `detail` (camelCase); the command in Phase 4 reads it via `get`.
- No DESIGN-GAP.

## 6. Autonomous decisions

- **Manual confirmation gate, commit message, unrelated dirty paths**: decided in place, commit only the planned set, message `test(video-transcripts): schemat i store transkryptów (p1)`, stop after this phase. Would change: an interactive session.
- **Mixed-phase question**: not triggered; the whole phase is testable (`Driver: tdd` kept). The `openDatabase` pragma line and `types.ts` additions were done inline as scaffolding.
- **Stub-first RED**: `transcripts.ts` stub returned empty values so the red run showed assertion failures, not a missing module.
- **`run-fetch.test.ts` edited** (not in the plan's file list): its subprocess case pinned `user_version=1`, which 0002 legitimately changes. Rejected: leaving it red. Would change: none.
- **Break (d) executed as `> julianday(?)` to `>= julianday(?)`** plus a harmless `OR 0`; red for the 48 h boundary case regardless.
