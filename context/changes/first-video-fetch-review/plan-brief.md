# First Video Fetch Review Fixes — Plan Brief

> Full plan: `context/changes/first-video-fetch-review/plan.md`
> Research: `context/changes/first-video-fetch-review/research.md`

## What & Why

Fix the seven findings of the maintainer's code review of PR #4 (S-01 fetch engine): dead video ids re-queried forever, an empty uploads playlist failing its channel, paths that depend on the working directory (cron started elsewhere exits 2), and four small defects in dates, counters, rule placement and a store query.

## Starting Point

`lookupLengths` treats an id missing from `videos.list` like a premiere (`"unknown"` → `pending`, forever). `listUploads` throws on any empty page. `cli.ts`/`run-fetch.ts` read `.env`, `sources.yaml` and `data/` from `process.cwd()`. `isTooOld` calls an unparseable date fresh; `report.resolved` counts no-op updates; the zero-length rule lives in two places; `knownIds` prepares per call and queries per id.

## Desired End State

Dead ids leave: never stored when fresh, deleted when `pending`; premieres stay `pending`. A channel with `totalResults: 0` is `ok`. The CLI works from any directory (repo root via `import.meta.url`, or `AI_DIGEST_ROOT`). Malformed dates fail the channel loudly; counters tell the truth; one rule, one place; one query.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Dead pending row | Delete it (`deletePending`), no new status | A pending row has no summary or transcript, so FR-014 loses nothing; no migration; self-healing on a bad answer | Research / Plan |
| Malformed date | Fail the channel (`z.iso.datetime()`), `isTooOld` throws on `NaN` | One bad machine date signals a format change; per-video skip would look like success (Risk #4) | Plan |
| Absence signal | `Map` miss in `lookupLengths` | Only `collectChannel` needs it; `Length` stays unchanged | Plan |
| Empty-lookup guard | ≥ 2 ids, 0 items → channel fails | Protects pending rows from a broken all-empty answer | Plan |
| Empty uploads | Only 2xx + `totalResults === 0`; 404 stays a failure | Positive evidence (Risk #4); 404 looks like a stale cached id | Research |
| Root anchor | `AI_DIGEST_ROOT` (process env, read before `.env`), default repo root | Spawned tests must never read the real `.env`/`data/` | Research / Plan |
| Migration | None | `filter_status` keeps its four values | Research |

## Scope

**In scope:** findings 1–7; `playlistSchema` `publishedAt` tightening from the archived follow-up; `AGENTS.md`/`.env.example` for `AI_DIGEST_ROOT`; follow-ups file.

**Out of scope:** ISO week/year durations, `redact` encoding, commit `c0beb12` message (maintainer); attempt limit for stuck premieres (FR-013); `videoCount` check for a 404 empty channel; handle-cache expiry (S-02); digest membership (S-05).

## Architecture / Approach

The client reports API facts (present/absent, length or `"unknown"`, `totalResults`); `filter.ts` keeps product rules; `collectChannel` decides inserts, resolves and the new pending delete inside its per-channel transaction after every network call succeeded. `resolveRoot` in a new `src/core/paths.ts` feeds `cli.ts` (`.env`) and `runFetch` (`sources.yaml`, `data/`).

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Store and filter hygiene (`tdd`) | Findings 4–7 | Schema tightening rejecting recorded dates (guarded by `client.recorded.test.ts`) |
| 2. Dead ids and empty channels (`tdd`) | Findings 1–2 | Deleting a premiere by mistake (premiere-kept test, empty-lookup guard) |
| 3. Repo-root anchor, docs, seam sweep (`tdd`) | Finding 3 + docs + follow-ups | A test or deliberate break reaching the real `.env`/`data/` (override never broken) |

**Prerequisites:** branch `feat/first-video-fetch-review`; baseline 85 tests; Vitest with the Bash sandbox disabled.
**Estimated effort:** ~3 implementation sessions, one per phase.

## Open Risks & Assumptions

- A real zero-upload channel's answer is unobserved; a 404 there would still fail the channel (follow-up).
- A wrongly dropped pending row that re-enters after `max_age_days` is stored `too_old`; the guard and the `removed` warning narrow and expose it.
- Two decisions sit near the PRD's line (FR-014, NFR on single-item errors); `[human]` row 3.12 confirms them.

## Success Criteria (Summary)

- Cron can run `pnpm run fetch` from any directory and collects into the repo's `data/`.
- No id is looked up forever unless YouTube still returns it (premiere/live).
- A channel without uploads no longer turns the run red; a broken answer still does.
