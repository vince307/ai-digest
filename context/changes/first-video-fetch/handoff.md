# Handoff — `first-video-fetch` (slice S-01)

Written by the `/10x-research` step. Research is saved with status `partial`, because no working feed or Data API response was observed; no product code exists. The next agent must not copy plan §3's handle regex, which returned the wrong channel on 2 of 7 pages, and must not probe YouTube with spoofed or varied requests, which the auto-mode classifier denied in this step.

## 1. State

| | |
|---|---|
| Branch | `feat/first-video-fetch`, cut from `main` at `96ce583` |
| Commits | 2 including this step's `docs(first-video-fetch): research`, range `96ce583..HEAD` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` |
| `## Progress` rows remaining | n/a: `plan.md` does not exist yet |
| Working tree | clean after this step's commit; `tree-clean.sh` printed `CLEAN` before this step's edits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/first-video-fetch/research.md` | Findings on duration, listing, handle resolution, SQLite, tooling, schema, config and phase shape |
| `context/changes/first-video-fetch/change.md` | Status and date moved by `metadata-guard.mjs mark-researched`; no other change |
| `context/changes/first-video-fetch/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/first-video-fetch` |
| `curl` of the 7 plan §3 channel pages (browser `User-Agent`) | 7 × 200; regex `"channelId":"UC` gave 5 no-match and 2 wrong ids; `externalId`, canonical and RSS link agree on each page |
| `curl` of `feeds/videos.xml` for those 7 channels, two `User-Agent` values each | 13 × 404, 1 × 500, 0 entries, about 00:50 UTC. One earlier request to a guessed id also returned 404 |
| Follow-up probe varying request shape | **Denied by the auto-mode classifier (bot-check circumvention). Not retried.** Cause of the feed failures not established |
| Scratch: `pnpm add better-sqlite3 tsx vitest@5.1.0`, no workspace file | Printed `ERR_PNPM_IGNORED_BUILDS` for `esbuild@0.28.2`; exit code masked by a pipe |
| Scratch: same with `allowBuilds: { esbuild: false }` | Exit 0 |
| Scratch: load `better-sqlite3` 13.0.3 | Loads, SQLite 3.53.4, darwin; no install script; Linux prebuild present, not run |
| Scratch: `node:sqlite` under node, `tsx`, Vitest 5.1.0 | Runs, with `ExperimentalWarning` |
| `metadata-guard.mjs mark-researched` | Applied with the inspected sha256 |

Local gate (lint, typecheck, unit, build) not run: this step changes only Markdown. Baseline inherited, unverified: `main` at 96ce583, lint OK, typecheck OK, unit OK ?, build OK. No deliberate breaks: no code to protect. `better-sqlite3` was not run under Vitest. No Data API call was made: no key exists.

## 4. Next command

`/10x-plan first-video-fetch`

## 5. Open

- **Author decision: `YOUTUBE_API_KEY`.** Research answers PRD Open Question 3 with `videos.list`, which needs a Google Cloud project. Code does not wait for it; the first live run does, so the plan needs a `[human]` Progress row. See `research.md` `## Open Questions`, item 1.
- **Author decision: API data retention.** YouTube Developer Policies III.E.4 (30 days, then delete or refresh) conflicts with PRD FR-014's lasting archive for `items.title` and `items.duration_sec`. Decide before S-04. See item 2.
- **Departure from plan §2.** Research recommends `playlistItems.list` over RSS; plan §2 and `shape-notes.md` name RSS. Reversal in `research.md` `### Channel listing: RSS or uploads playlist`.
- **Unverified live.** Feed entry shape, `duration` for `upcoming` and `live` videos, `playlistItems` page size and ordering, the server's `better-sqlite3` prebuild, and `@types/better-sqlite3` 9.6.0 against runtime 13.0.3.
- **Fixtures.** Doc-shaped samples until a key exists, labelled as not recorded; test plan §2 names hand-written samples an anti-pattern for Risk #4.
- **`Profile change:` note.** Contents in `research.md` `### Proposed phases`. `change.md` row on the `better-sqlite3` native build is superseded by research.
- **Roadmap wording.** `## Streams` row A against `### S-01` is unchanged, as `change.md` records.
- No `DESIGN-GAP`s, no manual-only Progress rows yet, no follow-ups.

## 6. Autonomous decisions

- **Stopping the YouTube probes.** Chosen: accept the classifier denial, cite published sources, and mark the gap with status `partial`. Rejected: retrying in another form, or reading the feed through a third-party fetcher, because either would defeat the denial. Would change the answer: the maintainer explicitly allowing a further probe, or a live run with a Data API key.
- **Duration source.** Chosen: recommend Data API `videos.list`. Rejected: watch-page scraping (undocumented, and needs bot-check evasion) and `yt-dlp` first (depends on F-01). Why: documented, free, batched. Would change the answer: the maintainer refusing a Google project; then `yt-dlp` after F-01, or a change to the FR-001 filter.
- **Listing source.** Chosen: recommend `playlistItems.list`. Rejected: RSS as in plan §2. Why: the key is needed anyway and RSS adds a failure mode that was observed today and is reported elsewhere. Would change the answer: the author rejecting the key, or `/10x-plan` finding a reason to stay closer to plan §2.
- **SQLite driver.** Chosen: `better-sqlite3` 13.0.3. Rejected: `node:sqlite`, still experimental on Node 22. Why: prebuilt, no install script, named in plan §2 and in Next's external list. Would change the answer: no prebuild for the server's platform, or a failure under Vitest in Phase 1.
- **Phase count.** Chosen: 4 phases, 3 `tdd` and 1 `impl`. Rejected: 5–6, because the slice stays vertical with fewer. Would change the answer: the plan finding a phase too large to verify in one gate.
- **Delegation.** Chosen: no sub-agents, despite the skill's default. Why: the repo is an empty template and the work was sequential located checks and experiments. Would change the answer: real engine code to survey.
- **Language.** Chosen: English artifacts, following `change.md`. Would change the answer: the maintainer asking for Polish.
- **Clipboard and approvals.** None taken: no clipboard use, and no questions asked. Would change the answer: an attended run.
