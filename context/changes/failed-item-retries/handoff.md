# Handoff — `failed-item-retries` (slice S-08)

Written by the `/10x-research` step of autonomous run `2026-11-11-s05-s08-s06`. `research.md` answers the attempt
model, migration shape, digest path, 429 handling and the floor count; no plan or code yet. The next agent must not
count `auth`/`limit` summarise outcomes as item attempts, and must not change the `digest_items.section` CHECK
without the populated-v4 rebuild proof (research recommends not changing it at all).

## 1. State

| | |
|---|---|
| Branch | `feat/failed-item-retries`, cut from `main` at `57c75ca` |
| Commits | 2 on the branch: change identity, `docs(failed-item-retries): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/failed-item-retries/research.md` | Research: attempt model per stage, migration 0005 shape, digest predicate + render suffix, 429/auth path, floor count on a DB copy, rebuild prototype, proposed 5–6 phases, open questions |
| `context/changes/failed-item-retries/change.md` | Frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/failed-item-retries/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/failed-item-retries` |
| `cp` of `data/ai-digest.db{,-wal,-shm}` to an absolute scratchpad root, then read-only `sqlite3` on the copy | copy at `user_version` 3; `transcripts`: 4 rows, all `ok`, `attempts = 1`; `blocked`/`error` with `attempts ≥ 3`: **0**; `data/` never opened |
| `digest_items` CHECK rebuild prototype on a separate copy (0004 applied, 3 claims inserted, `foreign_keys = ON`, one transaction) | rows kept 2+1, `foreign_key_check` empty, new value accepted, FK still enforced; prototype file deleted |
| Lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main: see agent contract) |

## 4. Next command

`/10x-plan failed-item-retries`

## 5. Open

- `[human]` rows the plan must carry: limit value 3 (PRD Open Question 4); 6.14 keep the stop on 429, never
  counted (`src/core/summarise/agent.ts` `attempt`, `src/core/run-summarise.ts` `runSummarise`); wording for
  exhausted summary failures (`src/core/digest/render.ts` `renderDigest`, suffix under „⚠️ Bez transkryptu”).
- Plan choices: record an `error` row when `attempt` throws in `runTranscripts` (otherwise never counted); one
  `blocked|error` streak vs two; order `waitingVideos`/`waitingForSummary` by attempts first (spreads an outage).
- Risk: a 429 surfacing as an exception is `kind: "retry"` in `agent.ts` `attempt` and would count.
- Floor count holds for the local copy only; the production database was not observed.
- Overlap with S-06 in `render.ts` / `db/digests.ts`: keep the render change to one line.
- Out of scope: pending premieres (first-video-fetch-review #2), T-6 403 labelling (observability #21), per-run cap.

## 6. Autonomous decisions

1. **Scope fixed from `change.md` without asking.** Rejected: asking (contract). Would change: a maintainer note on
   disk.
2. **Recommend reusing section `no_transcript` + a Polish suffix for exhausted summary failures.** Rejected: new
   section value (needs a `digest_items` rebuild and a heading absent from PRD/plan § 5; the rebuild itself was
   proven feasible). Why: PRD FR-013 names only „Bez transkryptu”; minimal S-06 overlap. Would change: the
   maintainer wanting a separate section.
3. **Recommend `blocked` counts, mitigated by ordering waiting lists by attempts.** Rejected: excluding `blocked`.
   Why: the counter already includes it and a blocked run stops after 3; reordering avoids exhausting the same
   oldest videos in repeated outages. Would change: logs showing `blocked` that clears after the 3rd try.
4. **Floor count by `cp` of the three files, not `sqlite3 .backup`.** Why: `.backup` opens `data/`. Would change:
   nothing.
5. **Phase drivers proposed as `tdd`** (store/runner seams with temp SQLite and injected deps). Would change: the
   planner finding a phase without a test seam.
