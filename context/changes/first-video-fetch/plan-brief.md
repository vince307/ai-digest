# First Video Fetch — Plan Brief

> Full plan: `context/changes/first-video-fetch/plan.md`
> Research: `context/changes/first-video-fetch/research.md`

## What & Why

The operator lists YouTube channels and filters in `sources.yaml`, runs `pnpm run fetch`, and new videos land in SQLite with no duplicates, no silent loss and no digest. This is roadmap S-01: the first engine code, the first data write, and the answer to PRD Open Question 3 on where video length comes from.

## Starting Point

An untouched Next.js template: no `src/core/`, CLI, database, test runner or config. Research observed no working feed and no Data API response, so API behaviour here rests on Google's documentation.

## Desired End State

`pnpm run fetch` records every video seen with a `filter_status` and prints a per-channel summary. A second run adds zero rows. A failed channel keeps the others' rows and makes the command exit non-zero. All of this is proven offline. A live run waits for the maintainer's key.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| ---- | ---- | ---- | ---- |
| Length source | Data API `videos.list` | Documented and free; scraping is undocumented and `yt-dlp` depends on F-01 | Research |
| Listing source | `playlistItems.list`, not RSS (departs from plan §2) | The key is needed anyway, and RSS failed on all 14 requests in one probe (cause not established) | Research |
| Handle resolution | `channels.list?forHandle=`, not the regex (departs from plan §3) | The regex followed the wrong channel on 2 of 7 pages | Research |
| Unknown length | Stay `pending`, decide on a later fetch, never age into `too_old` | A permanent verdict on a premiere would lose the video (Risk #2) | Research |
| Failed channel | Writes nothing, exits 1, others kept | One simple rule; the next fetch is the retry | Plan |
| First page only | 50 uploads, with a `truncated` warning | Overflow is unlikely within 10 days, and ordering is unverified live | Plan |
| Boundaries | Exactly 180 s accepted; exactly 10 days not too old | Fixed in the plan's semantics table, so tests do not copy the code | Plan |
| Migrations | Applied by `openDatabase` at CLI start | No step can run on a stale schema | Research |
| Phase 1 driver | `impl`, not research's `tdd` | Scaffolding and migrations are `impl`; no test leads before the runner exists | Plan |

No decision goes against the PRD's literal text; FR-001 and FR-003 are delivered in part, as `change.md` records.

## Scope

**In scope:**

- `sources.yaml` and its validation, including an ignored `blogs` key
- `items` table and migration runner
- Data API client and handle cache
- `collect`, `pnpm run fetch`, exit codes
- `.env.example`, `AGENTS.md`, profile update

**Out of scope:**

- Blogs, scheduling, `add-source`, transcripts, summaries, digests
- RSS, scraping, `yt-dlp`, retries inside a run, paging past 50

## Architecture / Approach

`cli.ts` loads `.env`, `sources.yaml` and the key, then opens `data/ai-digest.db` and calls `collect`. For each channel, `collect` resolves the handle (cached), lists uploads, looks up lengths, applies the pure filter, and writes in one transaction. Network, clock and logger are injected, so all tests are offline. `src/core/` never imports Next.js.

## Phases at a Glance

| Phase | Driver | What it delivers | Key risk |
| ---- | ---- | ---- | ---- |
| 1. Test runner and item store | `impl` | Vitest, `better-sqlite3`, `0001_items`, idempotent store | Driver unproven under Vitest; types may not match |
| 2. Config and filter decisions | `tdd` | `sources.yaml` contract S-02 inherits, duration parser, pure filter | Format is a contract for S-02 |
| 3. YouTube client and collection | `tdd` | Client, cache, `collect`, Risk #2 proof | Samples are doc-shaped, not recorded |
| 4. `pnpm run fetch`, docs and profile | `impl` | CLI, exit codes, `.env.example`, profile, seam sweep | Bare `pnpm fetch` runs pnpm's own command |

All four say `Full e2e in phase gate: no`.

**Prerequisites:** registry access for installs. No key is needed to finish any automated row.
**Estimated effort:** one autonomous run, 4 phases.

## Open Risks & Assumptions

- **The key is not accepted yet.** Without it, config validation, migrations and all offline tests work, and `pnpm run fetch` exits 2 naming `YOUTUBE_API_KEY`, but no videos are collected.
- **The outcome is not proven live.** Automated rows can all be green with no video ever collected; the key decision belongs before the PR merges.
- **Live behaviour is unverified:** API-key access for `playlistItems.list`, ordering, and `duration` for `upcoming` and `live` videos.
- **Data retention:** Developer Policies III.E.4 against FR-014 needs a human decision before S-04.
- **Long outage:** a channel failing for longer than `max_age_days` loses those videos by design, visibly.
- **Shorts:** a Short of exactly 180 s passes the filter.
- **S-05 boundary:** a `pending` row resolved later keeps its first `seen_at`, so digest membership must not rely on it.

## Success Criteria (Summary)

- A second `pnpm run fetch` adds zero rows, proven on a real database.
- A failed channel loses nothing elsewhere, is named in the output, and the command exits non-zero.
- The key value never appears in logs or errors, and the local gate is green with real tests.
