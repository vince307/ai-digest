# Blog post summaries in the weekly digest — Plan Brief

> Full plan: `context/changes/blog-post-summaries/plan.md`
> Research: `context/changes/blog-post-summaries/research.md`

## What & Why

Roadmap S-09 (PRD FR-001 blog half, FR-008): the author defines blogs in `sources.yaml` and gets Polish summaries of
their new posts in the weekly digest, also when a feed gives only an excerpt (then the post page is read). The
schedule is live on the server, so posts ride the existing daily `fetch` and `summarise` steps and the Friday
`build-digest` — no new step, no `deploy/systemd/` or `deploy/ops/` change, no reinstall.

## Starting Point

Blogs are validated (`sources.yaml` `blogs:`, `add-source` with `checkFeed`) but never collected; `collect`,
the summary store and the digest store are video-only. The schema half-anticipates posts (`items.kind='post'`,
`digest_items.section='post'`), but no table holds post text. Measured: the three configured feeds already carry full
text except paid Pragmatic Engineer posts, whose page is paywalled too; a naive first fetch would accept 48 posts.

## Desired End State

`fetch` prints per-feed lines and `blogs: <ok>/<n> feeds ok, …` before the unchanged channel line and stores posts
with their text (migration 0007 `post_texts`, `complete` flag). `summarise` handles videos, then up to 15 posts per
batch with a post prompt and the same failure rules (`post=<id>` lines). The digest gains „📝 Blogi” between „Pomiń”
and „Bez transkryptu”; the e-mail subject and video-only digests are unchanged.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Verdict for posts (PRD OQ 5) | Kept; same schema, post prompt, shown inside „📝 Blogi” | No `summaries` rebuild; Simon's short items need a skip lane — `[human]` confirms | Research / Plan |
| Text source | Feed text; one page GET only when incomplete (no body, < 500 chars, „Read more”/„…” marker) | Measured: the page adds nothing for the configured feeds | Research |
| Page wins | Only when ≥ 200 chars longer; else feed text, `complete = 0` if truncated | A paywall page is 8 chars longer than the excerpt | Plan |
| First-fetch bound | After the latest digest build (else 7 days), never past `max_age_days` | „Since the previous digest”; 48 → ≈ posts since last Friday | Research |
| Per-run cap | 15 posts per `summarise` batch, videos first | Bounds the first days; steady state ≈ 5/day | Research |
| Libraries | `fast-xml-parser` 5.11.2 + own mapper, `linkedom` 0.18.14, `@mozilla/readability` 0.6.0 (exact) | Typed, popular, ≥ 2 weeks old; `htmlparser2` dropped (linkedom covers it) | Research / Plan |
| Item id / label | `post-<16 hex sha256(guid‖link)>`; label = feed hostname | Cannot collide with video ids; no extra storage | Research / Plan |
| AS-6 | `checkFeed` throws on 403/408/429/5xx → `add-source` exit 2 „try again later” | Leaves `run-add-source.ts` untouched (observability #7 not fired) | Plan |
| All-feeds-failed alert | Deferred (follow-up) | Needs a wrapper change + reinstall | Research |
| DG-1 / DG-2 | DG-1 included (`held: … oldest=`); DG-2 not fired | `eligible` edited; `summarySchema` not changed | Plan |

## Scope

**In scope:** migration 0007; feed parser and collector in `fetch` with the `blogs:` line; page fallback; post
summaries in `summarise`; „📝 Blogi” in the digest; AS-6, AS-7, DG-1; docs, follow-ups, image smoke line.

**Out of scope:** any `deploy/systemd/`/`deploy/ops/` change; all-feeds-failed alert; feed autodiscovery; post length
floor; title dedup of Latent Space twins; page-fetch retries; `summarySchema`/`agent.ts`/`summaries` changes; DG-2,
SE-5, AS-4/AS-10.

## Architecture / Approach

`fetch`: YouTube as today → for each feed: bounded GET → `parseFeed` (Atom/RSS) → `htmlToText` → incomplete test →
page GET + Readability when needed → one transaction inserting `items` (`kind='post'`) and `post_texts`. `summarise`:
batch = waiting videos ++ first 15 waiting posts; `summariseOne` picks prompt, message builder and line prefix by kind;
rule R and stops span both. `build-digest`: a post candidates query in `eligible` → `section='post'` → render group.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Posts collected with feed text (tdd) | 0007, parser, collector, `blogs:` line, first-fetch bound, AS-6 | Breaking the channel line the wrapper reads |
| 2. Page fallback + image (tdd) | Readability path, image smoke line | Paywall page judged complete |
| 3. Post summaries (tdd) | Post prompt, store twins, cap, `post=` lines | Video lines or rule R drifting |
| 4. Digest „📝 Blogi” (tdd) | Claim + render, DG-1 | Subject or video-only digest changing |
| 5. Docs, follow-ups, sweep (impl) | AGENTS.md, runbook text, follow-ups, owner rows | Stale docs |

**Prerequisites:** S-07 done (live schedule); branch `feat/blog-post-summaries` from `c104115`.
**Estimated effort:** ~5 phase sessions; 4 new test files (46 → 50).

## Open Risks & Assumptions

- Server egress to Substack/simonwillison.net is untested (no proxy for `fetch`); a 403 is a failed feed with no mail.
- An all-feeds-failed week is silent by design until the follow-up lands.
- A rollback image after the first post-deploy run refuses the v7 database (loud exit 2), as with earlier migrations.

## Success Criteria (Summary)

- The first daily run after the deploy prints `blogs: 3/3 feeds ok` and summarises at most 15 posts.
- The first Friday e-mail has a „📝 Blogi” section; the subject still counts videos only.
- The owner confirms (or overturns) the verdict-for-posts decision.
