# Handoff — `first-video-fetch` (slice S-01)

Written by the `/10x-tdd` Phase 3 step. Phases 1 (8ba0bc1), 2 (1598930) and 3 (f63004e) are committed; Phase 4 is untouched. The next agent must remember that nothing YouTube was probed: all API shapes rest on Google's documentation and `doc-shaped-samples.ts`, so green tests do not prove a video was ever collected.

## 1. State

| | |
|---|---|
| Branch | `feat/first-video-fetch`, cut from `main` at `96ce583` |
| Commits | Phase 1 8ba0bc1; Phase 2 1598930; Phase 3 f63004e; plus handoff docs commits; range `96ce583..HEAD` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 13 (9 automated in Phase 4, 4 `[human]`); rows 3.1 to 3.6 ticked with f63004e |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/youtube/client.ts` | `createYouTubeClient`, `YouTubeClient`, `YouTubeError` (no `cause`, key redacted), zod-validated three endpoints |
| `src/core/youtube/client.test.ts` | 14 tests: requests, host, no headers, failures, redaction |
| `src/core/youtube/channel-cache.ts` (+ `channel-cache.test.ts`) | `createChannelCache(path, warn)`, atomic write, corrupt file = empty + warning |
| `src/core/youtube/doc-shaped-samples.ts` | `channelsBody`, `playlistBody`, `videosBody` builders; header says doc-shaped, not recorded |
| `src/core/collect.ts` (+ `collect.test.ts`) | `collect`, `CollectDeps`, `CollectReport`, `ChannelReport`; 15 integration tests on a real temporary SQLite file |
| `context/changes/first-video-fetch/plan.md`, `handoff.md` | Progress rows 3.1 to 3.6, this handoff |

Earlier phases' artifacts (`src/core/db/*`, `src/core/filter.ts`, `src/core/config/sources.ts`, `sources.yaml`, `vitest.config.ts`) are unchanged.

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/first-video-fetch` |
| RED (stubs returning wrong values, no missing modules) | client: 14 failed, first assertion `AssertionError: expected { Object (channelId, uploadsPlaylistId) } to deeply equal { channelId: 'UC123', …(1) }`; collect: 14 of 15 failed, first `AssertionError: expected {} to deeply equal { atLimit: 'accepted', …(7) }`; cache: 1 failed |
| GREEN | `vitest run`: 67 passed (baseline 37 after Phase 2, delta +30: 14 client, 15 collect, 1 cache). Two collect tests failed first on my own test mistakes (a fixture leaving pending rows; asserting a reason code the message did not contain) and were fixed in the tests, not the code |
| Deliberate break 1 | `listUploads` returns an empty list on any error: 5 red, including "channel B returning 500 keeps channel A's rows..." and "non-2xx throws". Restored |
| Deliberate break 2 | `redact` made identity: 3 red (both redaction tests plus the all-channels-fail test that scans reasons and logs). Restored |
| Deliberate break 3 | `inTransaction` made `fn => fn()` in `src/core/db/items.ts`: 2 red, "a store failure mid-channel rolls back only that channel" and the Phase 1 store rollback test. Restored |
| Meta-check | Redaction: the test asserts the fake's thrown error and the request URL really contain the key, so the test is not vacuous. Rollback: break 3 also reddens the Phase 1 store test, so the rollback itself is proven in the store, and the collect test proves `collect` writes through `inTransaction`. Failed-channel: with break 1 only the isolation tests fail, so they prove the error path, not the happy path |
| `pnpm lint`, `pnpm exec tsc --noEmit --pretty false`, `vitest run --passWithNoTests`, `pnpm build` | all PASS (67 tests), run with the sandbox disabled |
| E2E | Skipped: phase says `Full e2e in phase gate: no` |
| Local DB reset | Not applicable (tests use temporary files) |
| Hooks | no complaints requiring a fix |

YouTube was not probed: no YouTube or Data API request was made, in code or verification. The endpoints (`channels.list?forHandle=`, `playlistItems.list`, `videos.list`), field names (`contentDetails.relatedPlaylists.uploads`, `contentDetails.videoPublishedAt`, `snippet.liveBroadcastContent`, `contentDetails.duration`) and the `error.errors[].reason` shape rest on Google's published documentation, not on any live response. No other external identifiers were committed.

## 4. Next command

`/10x-implement first-video-fetch phase 4`

## 5. Open

Human checklist, all in `plan.md` `## Progress` under Phase 4:

- 4.10 `[human]` Accept or refuse a Google Cloud project and `YOUTUBE_API_KEY`, before merging the PR. This departs from plan §2 (RSS) and plan §3 (page regex). Without the key, config validation, migrations and offline tests work and `pnpm run fetch` exits 2, but no videos are collected.
- 4.11 `[human]` First live run, twice; check key access, ordering, and `duration` for `upcoming` and `live` videos.
- 4.12 `[human]` Record real responses to replace `src/core/youtube/doc-shaped-samples.ts` (test plan §2 Risk #4 anti-pattern).
- 4.13 `[human]` Decide data retention (Developer Policies III.E.4) against FR-014 before S-04.

- **Unverified channel handles.** The 7 handles in `sources.yaml` come from `ai-digest-2-PLAN.md` §3 and were NOT verified against a live source (YouTube is not probed in this slice). The 4.11 live run is the check (via `channels.list?forHandle=`).

Carried risks, also in `plan.md` `## Known risks`:

- **Outcome not proven live.** The PR must say that all automated rows can be green with no video ever collected.
- **Installs in Phase 1.** Resolved: installs ran with the sandbox disabled and were not denied.
- **Unproven until Phase 4.** `import.meta.url` migration paths under `tsx` (`openDatabase` in `src/core/db/open.ts`, row 4.3). `better-sqlite3` under Vitest and the types package are now proven.
- **S-05 boundary.** A `pending` row resolved later keeps its first `seen_at`, `title` and `published_at`. Phase 4 writes the `Trigger: S-05` follow-up to `follow-ups/review-fixes.md`.
- **Stale handle cache.** `data/channels.json` never expires; deleting it is the remedy.
- **Roadmap wording.** `## Streams` row A against `### S-01` is unchanged, as `change.md` records. The `Unknowns` line in `### S-01` still reads open; `/10x-roadmap` owns it.
- **Test plan.** §3 Phase 1 status and §6 stay unchanged until their skill runs; Phase 4 writes the follow-up.

No `DESIGN-GAP`s. The follow-ups file is created by Phase 4.

## 6. Autonomous decisions

- **Triage.** Chosen: decide every finding in place, following the step prompt's rule. Rejected: the skill's `AskUserQuestion` rounds. Why: the contract forbids them. Would change the answer: an attended run.
- **Data API instead of RSS.** Chosen: keep it and leave the decision in row 4.10, now tied to the merge. Rejected: overturning it, or building both paths. Why: it is not clearly wrong, the PRD does not name RSS, and length needs the key anyway. Would change the answer: the maintainer refusing a key.
- **`pending` boundary (F3).** Chosen: known risk plus a `Trigger: S-05` follow-up. Rejected: a new column or refreshing metadata now. Why: S-01 has no reader, and S-05's boundary is not designed. Would change the answer: S-05 being planned before this ships.
- **Empty uploads (F2).** Chosen: channel failure. Rejected: treating it as no news. Why: test-plan Risk #4. Would change the answer: S-02 needing to accept new empty channels.
- **Severity of F1 to F6.** Chosen: WARNING, with no CRITICAL. Why: none makes the plan fail to work as written, and the mechanical, driver and YouTube-access checks all passed. Would change the answer: a live run showing the API contract differs from the documentation.
- **Phase shape (F8).** Chosen: keep 4 phases and all drivers. Rejected: reordering around a user-visible first phase, or splitting Phase 3. Why: each phase ends green with its own proof, and no risk gets cheaper. Would change the answer: Phase 3 returning `NEEDS_CONTINUATION`.
- **No sub-agent.** Chosen: run the skill's codebase verification inline. Rejected: dispatching one. Why: the repo is the untouched template, so the checks were a few reads. Would change the answer: a larger codebase.
- **Registry reads.** Chosen: `npm view` with a temporary cache, because the default npm cache was not writable in the sandbox. Why: read-only metadata, nothing installed, so it does not route around the earlier install denial. Would change the answer: a rule against registry reads.
- **Language.** Chosen: English artifacts, following the earlier steps. Would change the answer: the maintainer asking for Polish.
- **Phase 1 execution mode.** Chosen: implement in this context, not a subagent (the skill's exec-mode and commit-message questions decided in place; commit message approved as proposed, in Polish). Rejected: delegation. Why: small phase. Would change the answer: a much larger phase.
- **Progress sha.** The code commit 8ba0bc1 also carried the ticked rows (without sha) and `change.md`; the sha was appended in the following docs commit, as the contract allows.
- **Test count.** 12 store tests against the minimum of 7, covering migrations, WAL, CHECK, duplicate, rollback, and both `resolvePending` cases.
- **Phase 2 driver.** `Driver: tdd` kept; the gate found no implementation. Scaffolding (installing `yaml`/`zod`, writing `sources.yaml`) was done inline, not as a redirect. Manual-confirmation, how-to-proceed, commit-message and dirty-paths prompts decided in place: commit the planned set only, message as proposed, stop after this phase.
- **Tests beyond the minimum.** 25 new tests against 15 required; durations and boundaries are table-driven.
- **Config strictness.** `youtube` requires at least one entry and nested objects are strict (unknown keys rejected); the plan only demanded this at top level. Rejected: lenient nested keys. Would change the answer: S-02 needing extra per-channel fields.
- **`sources.yaml` comment.** Changed the Shorts comment to "a length filter, it does not detect Shorts", per the plan.
- **Progress sha.** Rows ticked in the code commit without sha, sha appended in the handoff commit.
- **Phase 3 driver.** `Driver: tdd` kept; the gate found no implementation, so no redirect. Inline scaffolding named: `doc-shaped-samples.ts` (test fixtures builders) and the stub files used to reach an assertion-level RED. Manual-confirmation, how-to-proceed, commit-message and dirty-paths prompts decided in place: commit the planned set only, message as proposed, stop after this phase.
- **Tests beyond the minimum.** 30 new tests against 8 + 8 + cache required. Would change the answer: nothing.
- **Reason text for empty uploads.** `ChannelReport.reason` is the error message ("playlist X returned no items"), not the machine code; `YouTubeError.reason` carries `empty_uploads`. Rejected: prefixing the code in the message. Would change the answer: Phase 4 output needing a code.
- **Unknown handle.** `resolveHandle` empty result throws reason `handle_not_found` naming the handle; a failed channel is not cached.
- **Duration storage.** Only `accepted` and `too_short` rows store `duration_sec`; `pending` and `too_old` store null. Would change the answer: S-05 wanting the zero/live value kept.
- **Progress sha.** Rows ticked in the code commit without sha, sha appended in the handoff commit.
