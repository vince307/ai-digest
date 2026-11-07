# Handoff — `first-video-fetch` (slice S-01)

Written by the `/10x-tdd` Phase 2 step. Phases 1 (8ba0bc1) and 2 (1598930) are committed; Phases 3 and 4 are untouched. The next agent must not treat the `better-sqlite3` and Vitest setup as unproven any more, but must still verify live behaviour of the YouTube Data API (nothing YouTube was probed).

## 1. State

| | |
|---|---|
| Branch | `feat/first-video-fetch`, cut from `main` at `96ce583` |
| Commits | Phase 1 8ba0bc1; Phase 2 1598930; plus handoff docs commits; range `96ce583..HEAD` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 19 (15 automated, 4 `[human]`); rows 1.x ticked with 8ba0bc1, 2.1 to 2.4 with 1598930 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `package.json`, `pnpm-lock.yaml` | `better-sqlite3` 13.0.3 (dependency); `vitest` 5.1.0, `@types/better-sqlite3` 9.6.0 (dev) |
| `vitest.config.ts` | node environment, `include: ["src/core/**/*.test.ts"]` |
| `src/core/db/open.ts` | `openDatabase`, `migrate`, `Db` type |
| `src/core/db/migrations/0001_items.sql` | `items` table and index |
| `src/core/db/items.ts` | `createItemStore`, `ItemStore`, `NewItem`, `FilterStatus` |
| `src/core/db/db.test.ts` | 12 tests on a real temporary file |
| `package.json`, `pnpm-lock.yaml` | `yaml` 2.9.1, `zod` 4.6.7 added to dependencies (Phase 2) |
| `src/core/filter.ts` (+ `filter.test.ts`) | `parseIsoDuration`, `isTooOld`, `decideByLength`, `Length`; 17 tests |
| `src/core/config/sources.ts` (+ `sources.test.ts`) | `loadSources`, `Sources`; 8 tests incl. the tracked-file test |
| `sources.yaml` | plan §3 channels, blogs, filters |
| `context/changes/first-video-fetch/plan.md`, `change.md`, `handoff.md` | Progress rows, status, this handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/first-video-fetch` |
| `pnpm add yaml zod` (sandbox disabled) | exit 0 |
| RED (stubs returning wrong values, not missing modules) | 20 failed; first assertion: `AssertionError: expected -1 to be 933 // Object.is equality` (parseIsoDuration PT15M33S); also `expected 'pending' to be 'accepted'` |
| GREEN | `vitest run`: 37 passed (baseline 12 from Phase 1, delta +25: 17 filter, 8 config) |
| Deliberate break 1 | `>=` to `>` in `decideByLength`: only "exactly the minimum is accepted" red (1 failed, 16 passed). Restored. |
| Deliberate break 2 | `isTooOld` made inclusive (`>=`): only "exactly at the age limit is not too old" red. Restored. Meta-check: expectations come from the plan's semantics table (180 s and the 10-day boundary), written before the implementation, not copied from code; each break fails exactly the one boundary test. |
| `pnpm lint`, `tsc --noEmit`, `vitest run --passWithNoTests`, `pnpm build` | all PASS (37 tests) |
| E2E | Skipped: phase says `Full e2e in phase gate: no` |
| Local DB reset | Not applicable |
| Hooks | no complaints requiring a fix |

Not probed: YouTube and the Data API. No external identifiers verified against a live source (see §5).

## 4. Next command

`/10x-tdd first-video-fetch phase 3`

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
