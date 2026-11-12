# Handoff — `blog-post-summaries` (slice S-09)

Written by the `/10x-research` step of run `2026-11-11-audit-fixes-s09`. `research.md` answers the unknowns with
measured feed shapes and a 5-phase proposal; no plan yet. The one thing not to get wrong: the schedule is LIVE —
the `fetch` channel line stays the LAST line and byte-compatible (`run-fetch.test.ts` asserts `out.at(-1)`, the wrapper
greps `(^|[^0-9])0/[0-9]+ channels ok`), the `blogs:` line goes before it, and no `deploy/` change without a `[human]`
reinstall row.

## 1. State

| | |
|---|---|
| Branch | `feat/blog-post-summaries`, cut from `main` at `c104115` |
| Commits | 2 on the branch: `docs(blog-post-summaries): change identity (autonomous run)`, `docs(blog-post-summaries): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/blog-post-summaries/research.md` | Research: feed shapes (measured), text extraction, libraries, backlog bound, OQ 5, migration 0007, failures vs rule R/wrapper, reachability, key order, 5 proposed phases with drivers |
| `context/changes/blog-post-summaries/change.md` | Frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/blog-post-summaries/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/blog-post-summaries` |
| `curl -L` of the 3 feeds in `sources.yaml` (Mac, 2026-11-12 ~01:12 CET) | all 200: Simon Atom 30 entries (body in `<summary type="html">`), Latent RSS 20 (`content:encoded`), Pragmatic RSS 20 (`content:encoded`, 11 end „Read more”) |
| `curl -L` of 4 post pages | Simon page text ≈ feed text (2 posts); Pragmatic paid pages stop at `This post is for paid subscribers` (2 posts) — page fetch adds nothing |
| npm registry lookup | `fast-xml-parser` 5.12.0, `htmlparser2` 12.0.0, `@mozilla/readability` 0.6.0, `linkedom` 0.18.15 — all typed |
| `metadata-guard.mjs mark-researched` | `{"changed":true}` |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed. Baseline (inherited, unverified): `c104115: lint OK; typecheck OK; unit OK 46 passed; build OK` |
| Server reachability | not tested (the run never triggers engine runs on the server) |

## 4. Next command

`/10x-plan blog-post-summaries`

## 5. Open

- Proposed phases (research § „Proposed coarse phases”): 1 feed parse + post items in `fetch` (tdd), 2 migration 0007
  `post_texts` + text extraction/page fallback (tdd), 3 post summaries in `runSummarise` (tdd), 4 digest `eligible` +
  `renderDigest` „📝 Blogi” (tdd), 5 docs/ops text + follow-ups + `[human]` rows (impl).
- Plan choices with recommended defaults (research § Open Questions): incomplete threshold 500 chars + „Read more”
  marker; short-post floor 300 chars; per-run post cap 15; first-fetch bound = latest `digests.built_at` (else 7 d);
  item id `post-<16 hex>`; digest label (feed title vs hostname).
- Library versions: `fast-xml-parser` 5.12.0 is < 2 weeks old on 2026-11-12 — pin an older 5.x or wait.
- Follow-ups: AS-6 (`checkFeed` in `src/core/blogs/feed-check.ts` → shared `classifyFeedStatus`), AS-7 (the outcome),
  audit-fixes-batch #11 (constraint). Fired by phase 4: audit-fixes-batch #1 (DG-1), #2 (DG-2) on `digests.ts`
  `eligible`. Possibly fired: observability-fixes #7 if `run-add-source.ts` changes. New follow-up to record:
  all-feeds-failed alert in `daily_alerts` (needs `deploy/` + reinstall).
- `[human]` rows for the plan: owner confirms OQ 5 (verdict for posts, research § 5); first server daily run's
  `blogs:` line via `ssh ad-ops runs` (direct egress to Substack/simonwillison.net, no proxy).

## 6. Autonomous decisions

- R1 — Research question derived from `change.md` and the run prompt, no `AskUserQuestion`. Would change: nothing.
- R2 — Recommend a verdict for posts (same `summarySchema`, post prompt, rendered inside „📝 Blogi”). Rejected: no
  verdict (nullable `summaries.verdict` = rebuild of a populated table + second schema in `validate`). Why: no
  migration on `summaries`, and Simon's many short items need a skip lane. Would change: owner answers OQ 5 „no verdict”.
- R3 — Recommend `fast-xml-parser` + own mapper, `htmlparser2`, `linkedom` + `@mozilla/readability`. Rejected:
  `rss-parser` (last release 2023), `jsdom` (heavy), `html-to-text` (no types). Would change: plan prefers `feedsmith`
  to drop the mapper.
- R4 — Recommend page fetch inside `fetch`, one attempt, longer text wins, `complete = 0` kept and summarised. Rejected:
  a retry counter / rule R in `fetch`, a new daily step. Why: measured page adds nothing for the 3 feeds; no `deploy/`
  change. Would change: a feed whose page fetch fails transiently and often.
- R5 — No `deploy/` change in S-09; all-feeds-failed alert deferred to a follow-up. Would change: owner wants that
  alert in this slice (then a reinstall row).
- R6 — Keep exit 2 without `YOUTUBE_API_KEY` before blogs. Why: `youtube` is `.min(1)` in `sources.ts` `schema`, the
  server always has the key. Would change: a blogs-only configuration becoming valid.
