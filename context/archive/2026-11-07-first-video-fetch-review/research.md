---
date: 2026-11-07T16:31:45+01:00
researcher: Claude (10x-research step, autonomous run 2026-11-07-fetch-review-fix)
git_commit: 9197187
branch: feat/first-video-fetch-review
repository: ai-digest
topic: "first-video-fetch-review: dead pending ids, empty uploads, repo-root anchoring, minor review findings, phase shape"
tags: [research, youtube, collect, filter, sqlite, cli, first-video-fetch-review]
status: partial
last_updated: 2026-11-07
last_updated_by: Claude (10x-research step)
---

# Research: `first-video-fetch-review`

**Date**: 2026-11-07T16:31:45+01:00
**Researcher**: Claude (10x-research step, autonomous run 2026-11-07-fetch-review-fix)
**Git Commit**: 9197187 (`docs(first-video-fetch-review): tożsamość zmiany (autonomous run)`, on top of `main` at `e73e5a8`)
**Branch**: feat/first-video-fetch-review
**Repository**: ai-digest

Status is `partial` for one reason: how YouTube answers `playlistItems.list` for a channel that has **no uploads at all** was neither documented nor observable (no such channel was known). See finding 2.

## Research Question

Derived from `change.md` (claim table, PRD/test-plan mapping, migration stance) and `handoff.md` § 5:

1. How does the Data API present a private/deleted video (`playlistItems.list`, `videos.list`), and how should the fix stop re-querying dead pending ids forever while keeping premieres and live streams `pending` (test-plan Risk #2) and leaving `seen_at` alone?
2. Is an empty uploads playlist `items: []` or HTTP 404 `playlistNotFound`, and how can "no uploads" be told apart from a broken response (Risk #4)?
3. How to anchor `sources.yaml`, `data/` and `.env` to the repo root, and how do the `real entry point under tsx` tests keep away from the real `.env` and `data/` afterwards?
4. Findings 4–7: the concrete, minimal fix for each.
5. Coarse phase shape for the plan.

## Summary

| # | Unknown | Answer | Source |
|---|---|---|---|
| 1 | `videos.list` for an id it cannot return | **HTTP 200, the id is silently left out of `items`**; no error. A batch `[real, bogus]` returned 1 item (the real one), `pageInfo.totalResults: 1`; a batch `[bogus]` returned `items: []`, `totalResults: 0`. The docs list a 404 `videoNotFound` but do not say when it fires | Live call (2 GETs); docs silent |
| 1 | Private/deleted entries in the uploads playlist (API key) | Not observed. One page (50 items) of the recorded channel's uploads with `part=status` showed `privacyStatus: public` on 50/50, 0 placeholder titles, 0 missing `videoPublishedAt`. The docs do not describe placeholder entries | Live call (1 GET); docs silent |
| 1 | Fix | **Distinguish "absent from `videos.list`" from "present without a length"**; do not store an absent fresh id, and delete a pending row whose id comes back absent. No migration. Self-healing under a bad response | Inference from code + live shape |
| 2 | Empty uploads playlist | **Unresolved for a channel with zero uploads.** A non-existent `UU…` playlist returns HTTP 404 `playlistNotFound`. The docs say nothing about empty playlists | Live call (1 GET) for the 404; docs silent |
| 2 | Fix | Accept a 2xx with `pageInfo.totalResults === 0` and no/empty `items` as "no uploads" (channel `ok`, 0 added). Keep 404 `playlistNotFound` and every other shape as a failure | Recommendation |
| 3 | Anchor | `fileURLToPath(new URL("../../", import.meta.url))` from `src/core/`, overridable by an env var (e.g. `AI_DIGEST_ROOT`) read **before** `.env` is loaded. The entry-point tests set the override to their temp dir | Code + offline checks |
| 4 | `isTooOld` NaN | Tighten `playlistSchema` dates with `z.iso.datetime()` (zod 4.6.7; accepts the recorded `…Z` form); a bad date becomes `bad_response` | Offline check |
| 5 | `report.resolved` | `resolvePending` returns `changes > 0`, like `insertItem` | Offline check (0 changes for a missing id) |
| 6 | Zero-length rule | Keep it only in `decideByLength`; `lookupLengths` stops skipping `seconds === 0` | Code |
| 7 | `knownIds` | One statement prepared in `createItemStore`, one query: `id IN (SELECT value FROM json_each(?))` | Offline check (SQLite 3.53.4 in `better-sqlite3`) |
| — | Migration | **None needed** under the recommendations | Code |
| — | Phases | 3 phases: `tdd`, `tdd`, `tdd` (see "Proposed phases") | — |

## Detailed Findings

### Evidence limits

- **Live calls.** 4 read-only GETs to `www.googleapis.com/youtube/v3/` with `YOUTUBE_API_KEY` loaded from the repo's `.env` into the process (never printed), at about 15:30 UTC+1 on 2026-11-07, from a script in the session scratchpad (outside the repo). Node needed `NODE_USE_ENV_PROXY=1` to use the sandbox's proxy; the first attempt failed locally with a transport error before reaching Google. Nothing was refused by YouTube. No youtube.com page was fetched; no User-Agent was set. Quota: 4 units.
- **Ids used.** `ANeMTAvDlxs` (first item of `src/core/youtube/recordings/playlistItems.json`), `AAAAAAAAAAA` (made up), playlist `UUAAAAAAAAAAAAAAAAAAAAAA` (made up), and the recorded uploads playlist `UUb2Y3vMeD6N4WDt5Acw7Arw` (`recordings/channels.json`). Only structure and counts were recorded.
- **Not observed.** A genuinely private or deleted video inside an uploads playlist, and a channel with zero uploads.
- **Docs read.** `developers.google.com/youtube/v3/docs/playlistItems`, `…/playlistItems/list`, `…/videos/list`. None of them describes private/deleted items or empty playlists.
- **Offline checks** ran in the scratchpad against the repo's `node_modules` (zod, `better-sqlite3`) and an in-memory database / temp dir. Nothing touched `data/`. Vitest was not run (no question here needs it).

### Finding 1 — dead pending ids

**Code path (confirmed).** `lookupLengths` (`src/core/youtube/client.ts`) seeds every requested id with `"unknown"` and overwrites only ids present in `items` whose `liveBroadcastContent` is `"none"` and whose duration parses to a non-zero value. `collectChannel` (`src/core/collect.ts`) maps a missing id to `"unknown"` through `lengthOf`, `decideByLength` (`src/core/filter.ts`) turns that into `pending`, and `pendingIds` (`src/core/db/items.ts`) re-selects every pending row of the channel on every run with no bound. So today "absent" and "upcoming / live / zero / unparseable" share one value, and a dead id can never leave `pending`.

**API shape (observed).** An id `videos.list` cannot return is dropped from `items` with HTTP 200 (two calls, above). This is the only shape the fix has to handle for a deleted or non-public video; whether YouTube ever answers 404 `videoNotFound` for a batch was not seen (the documented error exists; its trigger is undocumented). The uploads page sampled held public items only, so a private/deleted video is more likely to show up as a **pending row whose id later disappears** (premiere cancelled, video made private or deleted after the first sighting) than as a placeholder entry in the playlist. That is inference from one page of one channel.

**Options.**

| | A. New status `unavailable` | B. Absent = not stored (**recommended**) | C. Age bound on pending |
|---|---|---|---|
| What happens | Absent id → row `unavailable` (fresh insert or pending update) | Absent fresh id → not inserted, counted in the report; pending row whose id is absent → row deleted | Pending row with `published_at` older than `max_age_days` → `too_old` / no lookup |
| Migration | Yes: `0002_*.sql` rebuilding `items` (the `CHECK` in `0001_items.sql` cannot be altered) + populated-table proof test (profile § 4) | No | No |
| Premieres/live (Risk #2) | Safe: they are present in `videos.list` with `upcoming`/`live` | Safe, same reason | **Unsafe**: an upcoming premiere's date may predate the limit (its `published_at` semantics for `upcoming` were not observed) |
| Wrong/partial response (Risk #4) | A `videos.list` that wrongly drops ids retires them for good | Self-healing: fresh ids stay in the uploads page and are looked up again next run until `isTooOld` stores them as `too_old`; a deleted pending row re-enters as fresh if still listed | n/a |
| `seen_at` (follow-up "Digest membership and `pending` rows") | Unchanged | Untouched for every remaining row; a deleted row that comes back gets a new `seen_at` (it is new to the digest; note for S-05) | Unchanged |
| Cost | Schema work + S-05 must learn a 5th status | ≤ 1 extra `videos.list` call per channel per run while a dead id is still on the first uploads page and younger than `max_age_days` (`BATCH` = 50 ids per call) | — |

**Recommendation: B.** It needs no migration, keeps Risk #2 (premieres stay present-but-unknown → `pending`), and cannot lose a video permanently on a bad answer. Implementation shape:

- `lookupLengths` returns only ids present in the response (absence becomes a `Map` miss), or an explicit third `Length` value such as `"missing"`; the plan picks. `"unknown"` keeps meaning "present, no length yet".
- `collectChannel`: fresh + absent → skip insert, count `unavailable`; pending + absent → `store.deletePending(id)` (new `ItemStore` method, `DELETE … WHERE id = ? AND filter_status = 'pending'`, returning `changes > 0`), count it.
- `ChannelReport` gains a counter (e.g. `unavailable`), logged in the per-channel line, so a mass drop is visible (Risk #4 "wyraźny sygnał"). Whether "every looked-up id absent" should fail the channel is a plan decision; B does not need it for safety.
- Tests that pin today's behaviour and must change: `client.test.ts` "upcoming, live, PT0S and a missing id are unknown" (the `gone` id). New tests: absent fresh id not stored and looked up again next run; absent pending row deleted with others' `seen_at` unchanged; an `upcoming` pending row is kept.

**Out of scope, noted.** A premiere that stays `upcoming` forever (abandoned) also stays `pending` forever under A and B. PRD FR-013 (limit prób, Open Question 4) is the natural owner; it needs an attempt counter and is not in this change's findings.

### Finding 2 — empty uploads playlist

**Code path (confirmed).** `listUploads` (`src/core/youtube/client.ts`) throws `YouTubeError` reason `empty_uploads` when `items` is absent or empty on a 2xx; `collect` catches it per channel; `runFetch` (`src/core/run-fetch.ts`) returns 1 when any channel failed. Pinned by `client.test.ts` "a 2xx with empty items from listUploads is empty_uploads, not an empty list" and `collect.test.ts` "a channel whose uploads come back empty is failed and keeps its existing rows". The archived S-01 decision "Empty uploads" (`context/archive/2026-11-07-first-video-fetch/plan.md`) chose this and named its reversal condition.

**API shape.** Observed: a non-existent `UU…` playlist → HTTP 404, `error.errors[0].reason = playlistNotFound`, no `items`. Not observed: the uploads playlist of a channel with zero uploads; the docs are silent. Community reports (not checked here) commonly say such channels answer 404 `playlistNotFound` as well; this research did not verify that and records it as **unresolved**.

**Recommendation.**

- 2xx with `pageInfo.totalResults === 0` and `items` absent or `[]` → `{ videos: [], hasMore: false }`; `collectChannel` then reports the channel `ok` with 0 added. `playlistSchema` needs `pageInfo.totalResults` (the field is present on every observed `playlistItems` 2xx: the recording and the live page).
- 2xx with empty `items` but `totalResults > 0` or no `pageInfo` → stays a failure (`bad_response` or `empty_uploads`): that is the "broken response" Risk #4 asks to keep loud.
- 404 `playlistNotFound` → stays a failure. It cannot be told apart from a stale cached playlist id (follow-up "Stale handle cache", S-02) or a deleted channel, and both must be loud. If the maintainer later sees a real empty channel answer 404, the fix is a `channels.list` `part=statistics` `videoCount === "0"` check before failing, not a blanket 404 = empty.
- PRD: FR-001/FR-003 are silent on empty channels; the NFR "one item's error still delivers" argues against failing the run for a legitimate empty channel. Test-plan Risk #4 "Pusta lista znaczy brak nowości" is honoured by requiring `totalResults === 0` explicitly rather than reading any empty array as "no news".

### Finding 3 — anchoring paths to the repo root

**Code path (confirmed).** `defaultRunFetchDeps` sets `cwd: process.cwd()`; `runFetch` joins `sources.yaml`, `data/ai-digest.db` and `data/channels.json` onto `deps.cwd`; `main` in `src/core/cli.ts` calls `process.loadEnvFile()` with no path (reads `./.env` from the cwd, ignores ENOENT). The repo-wide grep for `process.cwd`, `import.meta`, `__dirname`, `loadEnvFile` in `src/` finds no other runtime path anchor; `defaultMigrationsDir` in `src/core/db/open.ts` already uses `fileURLToPath(new URL("./migrations/", import.meta.url))`.

**Options.**

| | How | Assessment |
|---|---|---|
| a. `import.meta.url` only | `const repoRoot = fileURLToPath(new URL("../../", import.meta.url))` in a module under `src/core/` | Matches `defaultMigrationsDir`; proven to resolve under `tsx` by the entry-point test "resolves the migrations directory outside Vitest". **Alone it breaks test isolation** (below) |
| b. `import.meta.url` + env override (**recommended**) | `root = env.AI_DIGEST_ROOT ?? repoRoot`; `cli.ts` loads `join(root, ".env")`; `defaultRunFetchDeps` passes `root` | The override is read from the real process env before `.env` is loaded, so it cannot come from `.env` itself. Tests and a future deployment layout can point elsewhere |
| c. `process.chdir(repoRoot)` at CLI start | One line in `cli.ts` | Rejected: hides the dependency on cwd instead of removing it, and still needs (b)'s override for the tests |
| d. `cd` in the cron line | — | Rejected by the maintainer (`change.md`) |

`RunFetchDeps.cwd` stays injectable (rename to `root` is optional; the in-process `runFetch exit codes` tests already inject a temp dir and are unaffected).

**Test hazard (confirmed) and how to keep it away.** The three `real entry point under tsx` tests in `src/core/run-fetch.test.ts` spawn `cli.ts` with `cwd: dir` (a temp dir) and an env copy without `YOUTUBE_API_KEY` (`childEnv`). Today that is what keeps them off the real `.env` and `data/`. After (a), test "exits 2 without the key…" would load the repo `.env` (which sets `YOUTUBE_API_KEY`), read the repo `sources.yaml`, open the repo `data/ai-digest.db` and call YouTube. Offline check: `process.loadEnvFile` sets variables that are not already set and keeps preset ones (`PROBE_X` stayed `preset`, `PROBE_Y` became `fromfile`), so deleting the key from `childEnv` does **not** protect against the file. With (b), `childEnv` sets `AI_DIGEST_ROOT = dir` and every path resolves inside the temp dir. Test "exits 2 on an unknown command" returns before any path is used; the migrations test does not use `cli.ts`.

**Proof tests the plan can use, offline:**

- Pure: `resolveRoot(env, moduleUrl)` returns the override when set and the repo root otherwise.
- Entry point, cwd elsewhere: spawn with `cwd` = a second temp dir, `AI_DIGEST_ROOT = dir`, `dir/.env` containing a fake key, and a **file** named `data` in `dir` so `openDatabase` fails at `mkdirSync`. Expect exit 2, stderr **not** naming `YOUTUBE_API_KEY` (proves `.env` came from the root, not the cwd), and no network (the database is opened before `collect`, see `runFetch`). Variant with an invalid `dir/sources.yaml` proves `sources.yaml` resolves from the root (the error names `Invalid <path>`).
- Keep "exits 2 without the key, names it, and creates no database" with the override set.

### Finding 4 — unparseable dates

`isTooOld` (`src/core/filter.ts`): `Date.parse("garbage")` is `NaN`, and `now - NaN > limit` is `false` (offline check), so the video counts as fresh. Input is `playlistSchema` `snippet.publishedAt: z.string()` and `contentDetails.videoPublishedAt: z.string().optional()`. Offline check with zod 4.6.7: `z.iso.datetime()` accepts `2026-11-04T18:00:09Z` (the recorded form, `recordings/playlistItems.json`) and `…09.123Z`, rejects `garbage`, `""` and `+01:00` offsets (use `{ offset: true }` if the plan wants those). Recommendation: tighten both fields in `playlistSchema` (a bad date → `bad_response`, channel failed, loud — Risk #4), and make `isTooOld` throw on `NaN` as defence in depth (silent `true` would quietly drop videos as `too_old`). This also closes the `publishedAt` part of the archived follow-up "Check what the first live run did not show".

### Finding 5 — `report.resolved`

`resolvePending` returns `void`; its prepared `UPDATE … WHERE id = ? AND filter_status = 'pending'` can change 0 rows (offline: `.run()` on a missing id gives `changes: 0`). Recommendation: return `changes > 0` like `insertItem`, and count only on `true` in `collectChannel`. Test: `db.test.ts` "resolvePending leaves a non-pending row unchanged" extends to assert `false`.

### Finding 6 — zero-length rule in two places

`lookupLengths` skips `seconds === 0` (and non-`none` `liveBroadcastContent`); `decideByLength` also maps `seconds === 0` to `pending`, with the comment "premieres and live streams report 0". Recommendation: keep the rule in `decideByLength` (pure, covered by `filter.test.ts` "zero length counts as unknown") and let `lookupLengths` report `{ seconds: 0 }`; `liveBroadcastContent !== "none"` stays a client concern (it is API vocabulary). `client.test.ts` "upcoming, live, PT0S and a missing id are unknown" changes for `zero` (and for `gone`, finding 1).

### Finding 7 — `knownIds`

`knownIds` calls `db.prepare` on every call and `lookup.get` per id (≤ 50 ids per channel per run, `BATCH`). Recommendation: prepare once in `createItemStore` and run one query, `SELECT id FROM items WHERE id IN (SELECT value FROM json_each(?))` with `JSON.stringify(ids)`; offline check returned the expected subset on `better-sqlite3`'s SQLite 3.53.4. `db.test.ts` "knownIds and pendingIds report what is stored" covers it; add an empty-array case.

### Migration (profile § 4)

None under the recommendations: B uses `DELETE` on pending rows; findings 2–7 touch no schema. A migration returns only if the plan picks option A for finding 1.

### Design binding (profile § 6)

None: no UI, no `DESIGN-GAP`.

## Code References

- `src/core/youtube/client.ts` — `lookupLengths` (seed `"unknown"`, skip zero/live), `listUploads` (`empty_uploads`), `playlistSchema` (`publishedAt: z.string()`), `get` (non-2xx → `YouTubeError` with API reason)
- `src/core/collect.ts` — `collectChannel` (`lengthOf`, fresh insert loop, pending resolve loop, `report.resolved++`)
- `src/core/filter.ts` — `isTooOld`, `decideByLength`
- `src/core/db/items.ts` — `createItemStore`: `knownIds`, `pendingIds`, `resolvePending`
- `src/core/run-fetch.ts` — `RunFetchDeps.cwd`, `defaultRunFetchDeps`, `runFetch`
- `src/core/cli.ts` — `main` (`process.loadEnvFile()`)
- `src/core/db/open.ts` — `defaultMigrationsDir` (anchoring precedent)
- `src/core/run-fetch.test.ts` — `childEnv`, describe `real entry point under tsx`
- `src/core/youtube/client.test.ts` — "upcoming, live, PT0S and a missing id are unknown", "a 2xx with empty items from listUploads is empty_uploads, not an empty list"
- `src/core/collect.test.ts` — "a channel whose uploads come back empty is failed and keeps its existing rows"
- `src/core/db/migrations/0001_items.sql` — `filter_status` `CHECK`

## Architecture Insights

- The client reports API facts; `filter.ts` owns product rules. Findings 1 and 6 both move toward that split: "absent" and "zero" become facts the client reports, and decisions live in `decideByLength` / `collectChannel`.
- `collectChannel` does all network calls before one transaction per channel; finding 1's delete fits inside that transaction.
- Risk #4 is honoured by explicit positive evidence (`totalResults === 0`, ISO dates), not by treating any empty or odd answer as "nothing new".

## Historical Context (from prior changes)

- `context/archive/2026-11-07-first-video-fetch/plan.md`, decision "Empty uploads" — supported as reasoning at the time; its reversal condition was "S-02 needing to accept new empty channels". This change reverses it for the `totalResults === 0` case only, on the maintainer's review.
- Same plan, decision "Age on first sight only; long outage" — a pending row never becomes `too_old`; still true, and option C would contradict it, which is one more reason to reject C.
- `context/archive/2026-11-07-first-video-fetch/research.md`, "Unknown length" — inferred "a video missing from the response" as unknown/pending. Contradicted in effect by finding 1: absence is now observed to be how a dead id looks, and should not share `pending` with premieres.
- Archived `follow-ups/review-fixes.md` "Check what the first live run did not show" — the `publishedAt` part is answered by finding 4; `upcoming`/`live` durations remain unobserved (stay open).

## Related Research

- `context/archive/2026-11-07-first-video-fetch/research.md` (format example and S-01 API choices)

## Proposed phases

Three coarse phases, all `tdd` (the behaviour change is small and each has a failing test that can lead it). No phase touches rendered UI or routes; every phase is `Full e2e in phase gate: no` (E2E=off).

| # | Phase | Driver | Testable result |
|---|---|---|---|
| 1 | Store and filter hygiene: `isTooOld` throws on NaN, `playlistSchema` ISO dates (4); zero-length rule only in `decideByLength` (6); `resolvePending` returns a boolean and `report.resolved` counts only real changes (5); `knownIds` prepared once, one query (7) | `tdd` | Unit tests in `filter.test.ts`, `client.test.ts`, `db.test.ts`; a bad `publishedAt` fails the channel as `bad_response` |
| 2 | YouTube edge cases: absent-from-`videos.list` distinguished from unknown; absent fresh ids not stored, absent pending rows deleted, `unavailable` counter (1); empty uploads with `totalResults === 0` is an ok channel, everything else stays a failure (2) | `tdd` | `collect.test.ts` integration on a real temp DB: dead pending id leaves after one run, premiere stays `pending`, others' `seen_at` unchanged, empty channel `ok` with exit 0, empty `items` with `totalResults > 0` still failed |
| 3 | Repo-root anchor: `resolveRoot` with `AI_DIGEST_ROOT` override, `.env` from the root, entry-point tests moved to the override, new cwd-elsewhere test (3); `AGENTS.md`/`.env.example` note on the override if the plan wants it | `tdd` | Pure `resolveRoot` test; spawned `cli.ts` from a foreign cwd reads `dir/.env` and `dir/sources.yaml`; no test reaches the repo `.env` or `data/` |

Phases 1 and 2 could merge if the plan prefers two phases; 3 stays separate because it is the only one with a test-isolation hazard.

## Open Questions

1. **Empty uploads playlist of a real zero-upload channel**: `items: []` with `totalResults: 0`, or 404 `playlistNotFound`? Unresolved (docs silent, no such channel known). The recommendation handles the first and keeps the second loud; a `[human]` row can check it when such a channel appears.
2. **Private/deleted placeholder entries in an uploads playlist read with an API key**: not observed on one page of one channel. B handles them either way (they are absent from `videos.list`).
3. **Should "every looked-up id absent" fail the channel?** Plan decision; B is safe without it.
4. **Override variable name** (`AI_DIGEST_ROOT` suggested): plan decision.
