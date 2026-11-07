# Handoff — `first-video-fetch-review` (slice non-roadmap fix)

Written by the `/10x-tdd` step for Phase 2 (dead ids and empty channels). Phase 2 is committed (`dd5bd06`) and green; Phase 3 is untouched. The one thing the next agent must not get wrong: Phase 3 tests must never read the repo's real `.env` or write the repo's `data/` (use `AI_DIGEST_ROOT` on a temporary directory).

## 1. State

| | |
|---|---|
| Branch | `feat/first-video-fetch-review`, cut from `main` at `e73e5a8` |
| Commits | plan-review state, `c5a2796` (p1), `dd5bd06` (p2) and this step's docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 12 (`grep -c '^- \[ \]' plan.md`); rows 2.1–2.8 ticked with `dd5bd06` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/youtube/client.ts` | `lookupLengths` returns only ids present in `items` (absent = Map miss; `"unknown"` = present, no usable length); `playlistSchema` has optional `pageInfo.totalResults`; `listUploads` returns an empty list on `totalResults === 0` only |
| `src/core/db/items.ts` | `ItemStore.deletePending(id)` (prepared, pending rows only) |
| `src/core/collect.ts` | explicit absence handling: fresh absent id skipped (`unavailable`), pending absent id deleted (`removed`), guard for 2+ ids with an empty lookup, new report fields and log/warn lines |
| `src/core/youtube/doc-shaped-samples.ts` | `playlistBody(videos, nextPageToken?, totalResults?)` emits `pageInfo` |
| `src/core/youtube/client.test.ts`, `db/db.test.ts`, `collect.test.ts`, `run-fetch.test.ts` | New tests (describe "collect: dead ids and empty channels", `deletePending`, `listUploads` empty cases, `lookupLengths` absence, runFetch `totalResults 0` exit 0) and changed old-behaviour tests |
| `context/changes/first-video-fetch-review/plan.md` | rows 2.1–2.8 ticked |
| `context/changes/first-video-fetch-review/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/first-video-fetch-review` |
| First RED (sandbox disabled), 11 failures | e.g. `AssertionError: expected false to be true` for `deletePending("p")` (a stub returning `false` was added to `items.ts` so the symbol existed); `expected 'ok' to be 'failed'` for the 2-pending-ids empty-lookup test; `expected [ 'a', 'b' ] to deeply equal [ 'a' ]` for `lookupLengths`; `YouTubeError: playlist UU1 returned no items` for `totalResults: 0`; `expected [ { id: 'ghost', …(5) } ] to deeply equal []` for the fresh absent id |
| GREEN / REFACTOR | After the production edits 2 old-behaviour tests failed (pending rows seeded with no length entry are no longer stored); fixed by seeding `len(id, 0)`; no further refactor needed |
| `pnpm lint` / `tsc --noEmit` / `pnpm build` | OK / OK / OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 107 tests in 8 files (baseline 85, after p1 97, +10 in this phase) |
| E2E | Skipped: E2E=off, `Full e2e in phase gate: no` |
| Deliberate break 1 | `lookupLengths` seeded with `"unknown"` for every id: 7 red (dead-row, removed, ghost, guard, semantics table, 2 client tests), restored |
| Deliberate break 2 | `listUploads` accepting any empty `items`: 3 red (`totalResults > 0`, no `pageInfo`, collect "uploads come back empty"), restored |
| Meta-check | The dead-row test reads the `items` table through a separate read-only connection (`statusOf`), so it proves the row left the database, not only the `removed` counter; break 1 also turns the guard test red because the seeded ids make `lengths.size` non-zero, i.e. the guard depends on absence being a Map miss. |
| Isolation | no `loadEnvFile`/`defaultRunFetchDeps` in tests; `data/ai-digest.db` mtime 1794016131 before and after |
| Hooks | No hook complaints |

## 4. Next command

`/10x-tdd first-video-fetch-review phase 3`

## 5. Open

- `plan.md` `## Known risks` 1–3 stay open; manual rows: 3.10 `[reviewer]` live fetch on a temporary root, 3.11 `[human]` drop `cd` from the cron line after merge, 3.12 `[human]` confirm deletion and malformed-date decisions.
- Phase 3 follow-ups to write in `context/changes/first-video-fetch-review/follow-ups/review-fixes.md`: zero-upload channel answering 404 (`listUploads`), S-05 re-entry `seen_at` and stuck premiere (FR-013), cron `cd` (F-02).
- Run Vitest and `git commit` with the Bash sandbox disabled.

## 6. Autonomous decisions

- **Mixed phase.** No inline scaffolding beyond a temporary `deletePending` stub for RED; phase keeps `Driver: tdd`.
- **Dead-row test split in two.** One test checks the premiere stays and its `seen_at` is untouched, another checks `removed: 1` and the log line; both read the `items` table.
- **Old tests adapted.** Rows seeded as `pending` now need a present zero-length entry (`len(id, 0)`), since an absent fresh id is no longer stored; the semantics table dropped `missing` (added 7, pending 3, `unavailable` 1).
- **Warn line.** `<handle>: N unavailable, M removed (absent from videos.list)`.
- **Commit.** Chose `fix(...)` with the Polish title; staged by path; Progress shas in a follow-up docs commit.
- **Lessons file.** Absent; nothing applied.
