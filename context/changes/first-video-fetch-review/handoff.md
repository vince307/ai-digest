# Handoff — `first-video-fetch-review` (slice non-roadmap fix)

Written by the `/10x-new` step. The change folder exists with `change.md` (status `new`): the source verbatim, a claim table for all seven findings, PRD/test-plan mapping, migration stance and the touched follow-ups. The one thing the next agent must not get wrong: anchoring paths to the repo root (finding 3) makes the `real entry point under tsx` tests in `src/core/run-fetch.test.ts` read the repo's real `.env` (it holds `YOUTUBE_API_KEY`), call YouTube and write the real `data/` unless the anchor gets a test-only override.

## 1. State

| | |
|---|---|
| Branch | `feat/first-video-fetch-review`, cut from `main` at `e73e5a8` |
| Commits | 1 on top of `e73e5a8`: `docs(first-video-fetch-review): tożsamość zmiany (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a: no `plan.md` yet |
| Working tree | clean after the commit (only the two files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/first-video-fetch-review/change.md` | Identity, verbatim source, claim table (claim / repo now / correction), PRD + test-plan mapping, migration stance, touched follow-ups, autonomous decisions |
| `context/changes/first-video-fetch-review/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/first-video-fetch-review` |
| Code reading of `collectChannel`, `lengthOf` (`collect.ts`), `listUploads`, `lookupLengths`, `playlistSchema` (`client.ts`), `defaultRunFetchDeps`, `runFetch` (`run-fetch.ts`), `main` (`cli.ts`), `isTooOld`, `decideByLength` (`filter.ts`), `knownIds`, `resolvePending` (`db/items.ts`), `0001_items.sql` | Claims 1, 3–7 hold; claim 2 holds only partly (see `change.md`) |
| Lint / typecheck / Vitest / build | Not run: docs-only step, no code changed. Baseline on `main` at `e73e5a8` per the contract (85 tests in 8 files) is inherited, unverified |

## 4. Next command

`/10x-research first-video-fetch-review`

## 5. Open

- Research must establish how `playlistItems.list` presents private/deleted videos and whether `videos.list` omits them (finding 1; `lookupLengths` in `src/core/youtube/client.ts`), and whether an empty uploads playlist comes back as `items: []` or HTTP 404 `playlistNotFound` (finding 2; `listUploads`). The recordings in `src/core/youtube/recordings/` show neither.
- Finding 1's fix must keep premieres and live streams `pending` until they have a length (test-plan Risk #2) and must not change `seen_at` (follow-up "Digest membership and `pending` rows", Trigger S-05).
- Finding 2's fix must keep test-plan Risk #4's protection; it reverses the archived S-01 decision "Empty uploads" (`context/archive/2026-11-07-first-video-fetch/plan.md`), and `client.test.ts` test "a 2xx with empty items from listUploads is empty_uploads" pins the old behaviour.
- Finding 3: anchor via `import.meta.url` like `defaultMigrationsDir` in `src/core/db/open.ts`; `RunFetchDeps.cwd` stays injectable; the entry-point tests need an override so no test touches the real `.env` or `data/` (Risk #7, follow-up on `baseline.sh`).
- Migration: not expected unless the plan adds a `filter_status` value (then `0002_*.sql` table rebuild plus a populated-table proof test).
- Follow-up "Check what the first live run did not show" (archived `follow-ups/review-fixes.md`): `playlistSchema` `publishedAt` taken into scope with finding 4; the rest stays open.
- Run Vitest with the Bash sandbox disabled (tsx IPC `listen EPERM` otherwise).

## 6. Autonomous decisions

- **Finding 2 partly refuted but kept in scope.** Chosen: keep, with the correction that the run exits 1 rather than aborting, and that Risk #4 protection stays. Rejected: dropping it as deliberate S-01 behaviour. Why: the maintainer put it in scope and the S-01 decision named its own reversal. Would change the answer: the maintainer reaffirming the S-01 behaviour.
- **Migration stance.** Chosen: not expected by default. Why: existing columns can retire dead pending ids. Would change the answer: research showing dead ids must be distinguishable from `too_old` (S-05, FR-014).
- **Follow-up scope.** Chosen: `playlistSchema` `publishedAt` in scope; `redact` encoding out (maintainer's out-of-scope list); live-only observations stay open. Would change the answer: the maintainer narrowing scope to the seven findings only.
- **No roadmap edit.** Chosen: none. Why: non-roadmap change, no matching row. Would change the answer: a roadmap row being added for it.
- **Lessons file.** Absent in the foundation folder; nothing applied. Would change the answer: the file existing.
- **Next command.** `/10x-research` as fixed by the step prompt, over the skill's default `/10x-plan`. Would change the answer: nothing.
