# Handoff — `blog-post-summaries` (slice S-09)

Written by the `/10x-new` step of run `2026-11-11-audit-fixes-s09`. The change folder exists with `change.md`
(roadmap claims checked against `main` at `c104115`, triggered follow-ups, daily-run impact, decisions A1–A6); no
research or plan yet. The one thing not to get wrong: the schedule is LIVE — whatever `fetch`/`summarise` print must
keep the wrapper's classifier meanings (`(^|[^0-9])0/[0-9]+ channels ok`, `^stopped: `, `record=failed`), and no
`deploy/` change without a `[human]` reinstall row.

## 1. State

| | |
|---|---|
| Branch | `feat/blog-post-summaries`, cut from `main` at `c104115` |
| Commits | 1 on the branch: `docs(blog-post-summaries): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/blog-post-summaries/change.md` | Change identity: Notes, `## Roadmap claims vs repo now` (12 rows), migration expectation (0007 probable, new table), `## Daily-run and wrapper impact`, `## Follow-ups whose Trigger: names S-09` (4 items), `## Autonomous decisions` A1–A6 |
| `context/changes/blog-post-summaries/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/blog-post-summaries` |
| `grep -n -i "trigger:.*\(blog\|S-09\|post\)" context/archive/*/follow-ups/*.md` | 3 files: add-source-command (autodiscovery), observability-fixes #9 (AS-6, AS-7), audit-fixes-batch #11 |
| `git grep -n "channels ok"` | consumers: `deploy/systemd/ai-digest-run.sh` `daily_alerts`, its test, `src/core/run-fetch.ts` and `run-fetch.test.ts`, `AGENTS.md`, `deploy/README.md` |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed. Baseline (inherited, unverified): `c104115: lint OK; typecheck OK; unit OK 46 passed; build OK` |

## 4. Next command

`/10x-research blog-post-summaries`

## 5. Open

- Research questions (from `change.md` rows 3, 5, 6, 8, 9, 11): shape of the three configured feeds (excerpt vs full
  content, entry count, ids/guid stability); RSS/Atom parser and HTML-to-text choice (no such dependency in
  `package.json`); how to judge „feed text incomplete”; first-run backlog size under `max_age_days` (subscription
  volume, `summarise` 3600 s timeout); whether the VPS reaches Substack hosts without the proxy; whether `runFetch`
  should still run blogs when `YOUTUBE_API_KEY` is missing (today exit 2 before anything).
- Every store query filters `i.kind = 'video'` (`src/core/db/transcripts.ts`, `summaries.ts`, `digests.ts`
  `candidates`); `render.ts` `renderDigest` has no „📝 Blogi” section; `summarySchema` (`src/core/summarise/schema.ts`)
  is video-shaped (`highlights[].t`).
- Follow-ups in scope: observability-fixes #9 AS-6 + AS-7, audit-fixes-batch #11 (constraint). Deferred: add-source
  feed autodiscovery. Near-triggers for the plan to list: observability-fixes #7, audit-fixes-batch #1, #2.
- `[human]` rows the plan will need: confirm OQ 5 (decision A2); first server daily run with blogs (direct egress to
  blog hosts); a reinstall row only if `deploy/` changes.

## 6. Autonomous decisions

Recorded in full in `context/changes/blog-post-summaries/change.md` `## Autonomous decisions`:

- A1 next step `/10x-research` (run prompt fixes it) — would change: nothing in this run.
- A2 blog verdict (OQ 5) provisional: separate „📝 Blogi” section per plan § 5, verdict storage left to the plan —
  would change: owner answers OQ 5 otherwise.
- A3 posts ride existing `fetch`/`summarise`, no new daily step, no `deploy/` change — would change: page fetch needs
  the transcript proxy, or a step no longer fits its timeout.
- A4 `fetch` channel line unchanged, blogs on a separate line — would change: a wrapper change shipped with a
  reinstall row in the same release.
- A5 follow-ups: AS-6, AS-7, #11 in; autodiscovery deferred — would change: a blog with no stable feed URL.
- A6 migration 0007 provisionally (new table for post text) — would change: feed text summarised without storage, or
  a nullable verdict (table rebuild + proof test).
