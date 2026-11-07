---
change_id: first-video-fetch-review
title: Fix the code-review findings on the first video fetch
status: archived
created: 2026-11-07
updated: 2026-11-07
archived_at: 2026-11-07T15:58:32Z
---

## Notes

Non-roadmap fix change: there is no roadmap row, so no roadmap status is edited. It fixes the code merged with S-01 (`first-video-fetch`, archived in `context/archive/2026-11-07-first-video-fetch/`). Checked against `feat/first-video-fetch-review`, cut from `main` at `e73e5a8`.

### Source of this change (verbatim from the run contract)

> Source of this change (a non-roadmap fix): code-review of PR #4, 2026-11-07, run by the maintainer after S-01 merged (e73e5a8). In scope: (1) private/deleted videos from the uploads playlist get no `videos.list` entry, are stored `pending` and re-queried forever (`collect.ts` `collectChannel`, `lengthOf`); (2) an empty uploads playlist throws `empty_uploads` (`client.ts` `listUploads`), failing the channel and the whole run every week; (3) `sources.yaml`, `data/` and `.env` resolve from `process.cwd()` (`run-fetch.ts`, `cli.ts`), so cron started elsewhere exits 2 — maintainer's decision: anchor to the repo root in code; minor: (4) `isTooOld` treats an unparseable date as fresh (`filter.ts`); (5) `report.resolved` counts even when `resolvePending` changed no row (`collect.ts`, `db/items.ts`); (6) the zero-length-means-unknown rule lives in both `lookupLengths` (`client.ts`) and `decideByLength` (`filter.ts`); (7) `knownIds` prepares a statement per call and queries once per id (`db/items.ts`). Out of scope (maintainer): ISO week/year durations, `redact` form-encoding, the English message of commit c0beb12.

### Claims against the repo

Every finding is a claim, checked by reading the code now (file and symbol).

| # | Claim | Repo now | Correction |
|---|---|---|---|
| 1 | Private/deleted videos get no `videos.list` entry, are stored `pending` and re-queried forever | Holds. `lookupLengths` (`src/core/youtube/client.ts`) seeds every id with `"unknown"` and only overwrites ids present in the response; `lengthOf` in `collectChannel` (`src/core/collect.ts`) falls back to `"unknown"`; `decideByLength` (`src/core/filter.ts`) maps it to `pending`; `pendingIds` (`src/core/db/items.ts`) returns every pending row of the channel on every run, with no age or attempt limit. A pending row older than `max_age_days` is also never retired. That such ids are really absent from `videos.list` and how `playlistItems` presents them (title, missing `videoPublishedAt`) is documented behaviour, not yet observed in `src/core/youtube/recordings/` | None to the claim. Research must confirm the API shape; the fix must still let premieres and live streams stay `pending` until they get a length |
| 2 | An empty uploads playlist throws `empty_uploads`, failing the channel and the whole run every week | Partly. `listUploads` throws `YouTubeError` reason `empty_uploads` on a 2xx with no items, and `client.test.ts` pins it. But `collect` catches per channel: the other channels are still collected and stored; the run exits 1 (`runFetch` in `src/core/run-fetch.ts`), it does not abort. "Every week" is "every run" (manual now, daily per FR-003 later). This was a deliberate S-01 decision (archived `plan.md`, decision "Empty uploads", test-plan Risk #4), whose reversal condition was "S-02 needing to accept new empty channels" | **1.** The run is not failed as a whole; it exits 1 while the other channels succeed. **2.** The fix must keep Risk #4's protection: a channel that legitimately has no uploads must be distinguishable from a broken response (e.g. `bad_response` stays a failure). Research must also check whether YouTube answers an empty uploads playlist with `items: []` or with HTTP 404 `playlistNotFound` — only the first is handled by this claim |
| 3 | `sources.yaml`, `data/` and `.env` resolve from `process.cwd()`, so cron started elsewhere exits 2 | Holds. `defaultRunFetchDeps` (`src/core/run-fetch.ts`) sets `cwd: process.cwd()`; `runFetch` joins `sources.yaml` and `data/` onto it; `main` in `src/core/cli.ts` calls `process.loadEnvFile()` with no path, so `.env` is read from the cwd. Started elsewhere, `loadSources` throws on the missing file (exit 2), or without `.env` the key is missing (exit 2). Precedent for anchoring exists: `defaultMigrationsDir` in `src/core/db/open.ts` uses `import.meta.url` | None. Maintainer's decision: anchor in code, not a `cd` in the cron line. **Hazard for the plan:** the repo has a real `.env` (with `YOUTUBE_API_KEY`), `sources.yaml` and `data/`. The `real entry point under tsx` tests in `src/core/run-fetch.test.ts` spawn `cli.ts` with `cwd` set to a temp dir and expect exit 2 and no database; once anchored, they would load the real key, call YouTube and write the real `data/`. The anchor needs a test-only override, or those tests change |
| 4 | `isTooOld` treats an unparseable date as fresh | Holds. `Date.parse` returns `NaN`, `now - NaN > limit` is `false`. Input is `playlistSchema` `publishedAt: z.string()` (any string) in `client.ts`. Effect: the video is looked up and filtered by length instead of `too_old` | None |
| 5 | `report.resolved` counts even when `resolvePending` changed no row | Holds. `resolvePending` returns `void`; its `UPDATE … AND filter_status = 'pending'` can change 0 rows; `collectChannel` increments `report.resolved` unconditionally. Reachable only when the row stops being pending between `pendingIds` (read before the network calls) and the transaction, i.e. an overlapping run | None; the impact is a wrong count, not wrong data |
| 6 | The zero-length-means-unknown rule lives in both `lookupLengths` and `decideByLength` | Holds. `lookupLengths` skips `seconds === 0` (and non-`none` `liveBroadcastContent`), leaving `"unknown"`; `decideByLength` also maps `seconds === 0` to `pending` | None |
| 7 | `knownIds` prepares a statement per call and queries once per id | Holds. `knownIds` in `createItemStore` calls `db.prepare` inside the method (once per call, not per id) and runs `lookup.get` per id. At most 50 ids per channel per run | None; performance is not at stake, it is consistency with the other statements prepared once in `createItemStore` |

Confirmed: 3, 4, 5, 6, 7 and 1 (API shape still to observe). Partly refuted: 2 (the run is not aborted; the throw was a deliberate Risk #4 decision).

### PRD requirements and test-plan risks touched

| # | PRD (`context/foundation/prd.md`) | Test plan (`context/foundation/test-plan.md` §2) |
|---|---|---|
| 1 | FR-003 (collecting), FR-013 (no endless retry) | Risk #3 (an item returns without end), Risk #2 (premiere must not be lost while retiring dead ids) |
| 2 | FR-001, FR-003; NFR "one item's error still delivers" in spirit | Risk #4 ("an empty list means no news" — must challenge) |
| 3 | FR-003 automatic daily run, FR-012 | Risk #1 (run from a schedule in a stripped environment), Risk #7 (the anchored `.env` must not leak; tests must not read the real key) |
| 4 | FR-001 (max-age filter) | Risk #4 (external format change silently accepted) |
| 5 | FR-003 | Risk #2 (report must say what really happened) |
| 6 | FR-001 (min-length filter) | none directly; maintainability |
| 7 | FR-003 | none directly |

### Migration (profile § 4)

**Not expected by default.** Findings 2–7 touch no schema. Finding 1 can be fixed without a migration (retire dead pending ids into an existing status, or bound the lookup by `published_at`, which already exists). Only if the plan adds a new `filter_status` value (e.g. `unavailable`) is a migration needed: `0002_*.sql` rebuilding `items`, because SQLite cannot alter the `CHECK` in `0001_items.sql`, with a proof test on a populated table (profile § 4 rule).

### Open follow-ups this change touches

From `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md`:

| Entry | Trigger | Touched by | Take on scope |
|---|---|---|---|
| Check what the first live run did not show | first `upcoming`/`live` video, or S-02 | Findings 1, 4, 6: it names `playlistSchema` (`publishedAt` accepts any string, `resourceId.videoId` required but unused) and `lookupLengths` | **In scope:** tighten `playlistSchema` `publishedAt` together with finding 4. **Out:** the `redact` encoding part (maintainer's out-of-scope list) and the unobserved `upcoming`/`live` durations and 50-id batch (need a live run; stay open) |
| Digest membership and `pending` rows | S-05 | Finding 1 changes how pending rows end, and `resolvePending` | **Out of scope**, but the fix must not make it worse: retiring a dead pending id must not touch `seen_at`; note for S-05 if a new status appears |
| Stale handle cache | S-02 | Finding 3 moves where `data/channels.json` resolves | **Out of scope:** only its path changes, not its expiry |
| Test plan status | `/10x-test-plan --refresh` | New tests in this change | **Out of scope:** owned by the skill, not hand-edited |
| `baseline.sh` resets the database | adding a DB gate / `DB_LOCAL_RESET` | Finding 3 anchors `data/` to the repo root, so tests that spawn the real entry point could touch `data/ai-digest.db` | **In scope as a constraint only:** no test may resolve to the repo's `data/` |

Not touched: data retention (S-04), `better-sqlite3` prebuild (F-02), YouTube terms for `yt-dlp` (S-03).

### Design binding (profile § 6)

None: phase 1 has no UI; no `DESIGN-GAP` applies.

## Autonomous decisions

- **Next step.** Chosen: `/10x-research first-video-fetch-review` (fixed by the step prompt). Rejected: the skill's default `/10x-plan` and `/10x-frame`. Why: finding 1 and 2 depend on API behaviour not in the recordings, and finding 3 collides with the entry-point tests. Would change the answer: nothing; the prompt fixes it.
- **Finding 2 recorded as partly refuted, still in scope.** Chosen: keep it in scope with the correction that the run is not aborted and Risk #4 protection must stay. Rejected: dropping it as "deliberate in S-01". Why: the maintainer listed it in scope, and the S-01 decision named its own reversal condition. Would change the answer: the maintainer reaffirming the S-01 behaviour.
- **Finding 3 anchoring.** Chosen: anchor in code, as the maintainer decided; flag the test hazard for research. Rejected: a `cd` in the cron line (maintainer's rejection). Would change the answer: nothing within this change.
- **Migration.** Chosen: "not expected by default; required only for a new `filter_status` value". Why: the claim can be fixed with existing columns; research picks. Would change the answer: research showing dead ids must stay distinguishable from `too_old` for S-05 or FR-014.
- **Follow-up scope.** Chosen: take `playlistSchema` `publishedAt` into scope with finding 4; leave the rest open. Why: same symbol, same risk, small. Would change the answer: the maintainer narrowing scope to the seven findings only.
- **Title in English.** Chosen: English, like the archived `change.md`. Why: context documents in this repo are English; user-facing text is Polish. Would change the answer: nothing.
