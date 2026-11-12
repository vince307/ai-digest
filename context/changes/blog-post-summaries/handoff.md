# Handoff — `blog-post-summaries` (slice S-09)

Written by the `/10x-tdd blog-post-summaries phase 3` step of run `2026-11-11-audit-fixes-s09`. Phases 1 (`d9b4604`), 2 (`2219349`) and 3 are committed;
phases 4–5 are open. The one thing not to get wrong: the `fetch` channel line stays the LAST line and byte-identical;
Phase 4 claims posts; the three summarise line shapes the wrapper reads (`^stopped: `, `record=failed`, `count=failed`) are unchanged.

## 1. State

| | |
|---|---|
| Branch | `feat/blog-post-summaries`, cut from `main` at `c104115` |
| Commits | identity, research, plan, plan review, `d9b4604` phase 1, handoff, phase 2 (p2), phase 3 (p3) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is not set by this step (left at `plan_reviewed`; skill step 5 is a no-op for the run) |
| `## Progress` rows remaining | 20 (`grep -c '^- \[ \]' plan.md`): 1.1–1.6, 2.1–2.6, 3.1–3.5 ticked; 1.7, 2.7, 2.8, 3.6 `[reviewer]` left |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/blogs/feed.ts`, `text.ts`, `http.ts` | `parseFeed` (fast-xml-parser, Atom/RSS/RDF), `htmlToText` + `hasTruncationMarker` + `isIncompleteFeedText` (linkedom), `getBounded`/`readBody`/`classifyFeedStatus`/`USER_AGENT` |
| `src/core/blogs/feed-check.ts` | uses the shared reader; 403/408/429/5xx now throw `feed request answered HTTP <n> (temporary; try again later)` (AS-6) |
| `src/core/collect-blogs.ts` | `collectBlogs`, `postId`; first-fetch bound; one transaction per feed |
| `src/core/db/post-texts.ts`, `migrations/0007_post_texts.sql` | `post_texts` table + store |
| `src/core/db/items.ts` | `hasSource`, `latestDigestBuiltAt` |
| `src/core/run-fetch.ts` | calls `collectBlogs`, prints `blogs:` line before the channel line, exit 1 on a failed feed |
| `src/core/transcripts/types.ts` | `POST_ID` (not yet used; Phase 3 uses it in `runSummarise`) |
| `deploy/systemd/ai-digest-run.sh` | `daily_alerts` grep `^blogs: 0/[1-9][0-9]* feeds ok` -> `fetch-blogs-failed`; header comment |
| tests | new `blogs/feed.test.ts`, `blogs/text.test.ts`, `collect-blogs.test.ts`, fixtures `blogs/recordings/*.xml` (neutral text); extended `feed-check.test.ts`, `run-fetch.test.ts`, `db/db.test.ts`, `deploy/systemd/ai-digest-run.test.ts` |
| `package.json`, `pnpm-lock.yaml` | `fast-xml-parser` 5.11.2, `linkedom` 0.18.14 (exact) |
| `src/core/blogs/page.ts` | `extractPageText` (linkedom + Readability 0.6.0, `htmlToText` on content, null under 80 chars), `fetchPostText` (15 s, 2 MiB, failure strings) |
| `src/core/collect-blogs.ts` | `PAGE_FETCH_CAP` 10 shared budget; page GET before the transaction for accepted incomplete posts; page wins at +200 chars (`origin='page'`, `complete=1`) |
| `scripts/image-smoke.sh` | `blog libraries load` line |
| tests | new `blogs/page.test.ts`, 5 cases in `collect-blogs.test.ts` (`collectBlogs: page fallback`), fixtures `page-article.html`, `page-paywall.html`, `page-empty.html`; expectations `page=1/2` updated in `collect-blogs.test.ts` and `run-fetch.test.ts` |
| `src/core/prompts/summarise-post.md` | Polish post prompt (empty highlights, `<post>` data-only clause) |
| `src/core/summarise/input.ts` | `POST_PROMPT_PATH`, `blogLabel`, `buildPostMessage` |
| `src/core/db/summaries.ts` | `waitingPosts`, `countPostsExhausted`, `findInput` returns `kind` and handles posts (`complete`) |
| `src/core/run-summarise.ts` | `POST_BATCH_CAP` 15, deps `postPrompt`/`summarisePost`, `kindOf` line prefix, header `posts_waiting= posts_exhausted=`, summary `posts_deferred=` |
| tests | `run-summarise.test.ts` (`posts in the batch`, `single post id`), `db/summaries.test.ts` (`waitingPosts`, `countPostsExhausted`, `findInput for a post`), `summarise/input.test.ts` (`post prompt and message`) |
| `plan.md` | rows 1.1–1.6, 2.1–2.6, 3.1–3.5 ticked |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs for `waitingPosts`, `buildPostMessage`, `blogLabel`) | assertion failures, e.g. `AssertionError: expected [ 'video' ] to deeply equal [ 'video', 'post', 'post' ]`, `expected [] to have a length of 15 but got +0`; 36 red, other files green |
| GREEN `vitest run --passWithNoTests` (sandbox off) | 50 files / 1113 tests (after p2 50 / 1089: +0 files, +24 tests) |
| `pnpm lint`, `tsc --noEmit`, `pnpm build` | clean / clean / clean |
| Break 1: posts before videos | red: 3 cases (order, rule R across kinds, streak) |
| Break 2: cap removed | red: the 16-post case only |
| Break 3: post failure printed as `video=` | red: item-failure and aged-failure post cases. Meta: the prefix is proved for the batch failed line only; counted/exhausted prefixes are covered by their own cases |
| Break 4: empty note when no videos | red: 6 posts-only cases |
| Image build | not run (phase does not name it; `summarise-post.md` is under `src/core`, which the Dockerfile copies whole; `defaultRunSummariseDeps` loads it eagerly) |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |
| Existing assertions changed on purpose | header `toBe`/`toEqual` gain ` posts_waiting=0 posts_exhausted=0`, summary lines gain ` posts_deferred=0`; `findInput` video result gains `kind`; the `post` item in "explains why not" is now `too_old` |
| Wrapper-read lines | unchanged: `^stopped: `, `record=failed`, `count=failed`; usage string now `[<video-id>\|<post-id>]` |

## 4. Next command

`/10x-tdd blog-post-summaries phase 4`

## 5. Open

- Phase 4 next (claim posts in the digest, „📝 Blogi”, DG-1).
- Reviewer rows 1.7, 2.7 (needs `ci-local` image log), 2.8, 3.6; human rows 5.8-5.11 unchanged (5.11 = wrapper reinstall).
- Risks: server egress to blog hosts untested; a short post with no marker still costs one page GET (cap 10 per run);
  a capped post is stored `complete = 0` even if its feed text looked complete (plan wording), with `detail 'page not tried (cap)'`.

## 6. Autonomous decisions

- T1 — Skill's manual gate / unrelated-paths / commit-message / next-phase prompts decided in place: committed the
  planned paths only, subject `feat(blog-post-summaries): wpisy blogów zbierane z tekstem z feedu (p1)`, stopped
  after the phase. Would change: none.
- T2 — Mixed phase (dependency add + migration + wrapper grep) kept `Driver: tdd`; scaffolding done inline.
- T3 — `isIncompleteFeedText(text|null)` takes the HTML-to-text result only (plan wrote `(entry, text)`); the
  collector stores `complete` from "body present and no truncation marker" (a short unmarked post stays complete).
  Would change: Phase 2 needing the entry in the predicate.
- T4 — The `incomplete=` figure counts accepted posts stored `complete = 0`. Would change: the owner wanting the
  count of posts needing a page GET.
- T5 — `checkFeed` now sends the project `User-Agent` too (shared constant). Would change: a feed host refusing it.
- T6 — Phase 2 mixed (dependency pin, image-smoke line inline) kept `Driver: tdd`. Capped posts get `complete = 0`
  per plan; page failures keep the feed-text completeness. Page text under 80 chars counts as "no article" (Readability
  returns page chrome otherwise). Would change: owner wanting capped short posts complete.
- T7 — Phase 3 manual gate, commit message and next-phase prompts decided in place; committed the planned paths only.
- T8 — `FindInputResult` keeps the reason `not_accepted_video` (now also for a non-accepted post) and adds `kind`; a post with no `post_texts` row is `no_ok_transcript` with status `none`, printed `no stored text`. Would change: a reviewer wanting a renamed reason.
- T9 — `buildPostMessage` takes `SummaryInputRow & { complete }` and derives `Blog:` from `sourceId` via `blogLabel`; the trim notice reuses the transcript wording. Would change: a post-specific trim notice.
