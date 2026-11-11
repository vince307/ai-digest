# Handoff — `failed-item-retries` (slice S-08)

Written by the `/10x-new` step of autonomous run `2026-11-11-s05-s08-s06`. The change folder and `change.md` exist;
no research, plan or code yet. The next agent must not treat the roadmap block as current: `change.md` § "Roadmap
claims checked against the repo" corrects it (summary failures leave no row; nothing repeats in the digest, items
are held forever instead).

## 1. State

| | |
|---|---|
| Branch | `feat/failed-item-retries`, cut from `main` at `57c75ca` |
| Commits | 1 on the branch: `docs(failed-item-retries): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/failed-item-retries/change.md` | Change identity: repo-now analysis of failures (transcripts, summaries, digest), roadmap-claim correction table, migration expectation (0005), triggered follow-ups with scope, autonomous decisions incl. the retry limit |
| `context/changes/failed-item-retries/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/failed-item-retries` |
| `test ! -e context/changes/failed-item-retries` before `mkdir` | passed (change id unique; no archive folder of that id) |
| Lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main: see agent contract) |

## 4. Next command

`/10x-research failed-item-retries`

## 5. Open

- Research questions (see `change.md` Notes and Autonomous decisions 1–3):
  - where an exhausted summary failure is listed in the digest (`digest_items.section` `CHECK` in migration 0004;
    `src/core/digest/render.ts` `renderDigest`), and the Polish wording;
  - the shape of migration 0005 for summary failures (`src/core/db/summaries.ts` `createSummaryStore`
    `waitingForSummary`, `countNoTranscript`);
  - whether `blocked` attempts should count (`src/core/run-transcripts.ts` `BLOCKED_STREAK_LIMIT`,
    `src/core/db/transcripts.ts` `waitingVideos`);
  - flood on first deploy: how many rows already have `attempts ≥ 3` — count on a **copy** of the database under a
    scratchpad `AI_DIGEST_ROOT`, never `data/` (follow-up `2026-11-11-markdown-weekly-digest` #4);
  - an `error` streak stop in `runTranscripts` (follow-up `2026-11-10-video-transcripts` #10, open half).
- `[human]` rows the plan must carry: the retry limit value (3); 6.14 rate-limit stop confirmed or reversed
  (`src/core/summarise/agent.ts` `limit`, `run-summarise.ts` `runSummarise`); digest wording for exhausted summary
  failures if it deviates from „Bez transkryptu”.
- Follow-ups triggered by S-08: table in `change.md` (observability-fixes #5, #23, 6.14; markdown-weekly-digest #3,
  #4; video-transcripts #1, #10; video-verdict-summary #4; first-video-fetch-review #2 out of scope).
- No `DESIGN-GAP` (phase 1 has no UI).

## 6. Autonomous decisions

Recorded in full (chosen, rejected, why, what would change it) in `change.md` `## Autonomous decisions`:

1. Retry limit **3** failed attempts per item and stage; account-wide failures (rate limit, auth) never count.
   Would change: S-07 cadence other than weekly, logs showing late recoveries, or the maintainer's answer.
2. `blocked` counts toward the limit (lean). Would change: research showing a blocked run spends more than the
   streak's 3 attempts, or `blocked` being IP-wide.
3. Migration 0005 expected (additive summary-failure table). Would change: an existing column that can carry it.
4. 6.14: keep the stop on 429, do not count it as an item attempt. Would change: maintainer reversal or a 429 that
   clears in seconds.
5. Next step `/10x-research` (prompt-fixed; open codebase questions). Would change: research already on disk.
6. Polish title; 7. roadmap not edited (the skill does not own it).
