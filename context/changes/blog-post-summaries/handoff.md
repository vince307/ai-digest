# Handoff — `blog-post-summaries` (slice S-09)

Written by the `/10x-impl-review blog-post-summaries` step of run `2026-11-11-audit-fixes-s09`. All five phases are committed (p5 `0d907dd`); status `implemented`.
The one thing not to get wrong: the `fetch` channel line stays the LAST line and byte-identical, and the three summarise line shapes the wrapper reads (`^stopped: `, `record=failed`, `count=failed`) are unchanged.

## 1. State

| | |
|---|---|
| Branch | `feat/blog-post-summaries`, cut from `main` at `c104115` |
| Commits | identity, research, plan, plan review, `d9b4604` phase 1, handoff, phase 2 (p2), phase 3 (p3), phase 4 `335f7ac`, phase 5 `0d907dd` (+ docs commit with SHAs) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 10: 5.1-5.6 ticked; open are `[reviewer]` 1.7, 2.7, 2.8, 3.6, 4.5, 5.7 and `[human]` 5.8-5.11 |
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

Phase 5 additions:

| Path | What it is |
|---|---|
| `AGENTS.md`, `sources.yaml`, `deploy/README.md` § 15 | docs: fetch/add-source/summarise/build-digest entries, blogs modules, migration 0007, fetch-blogs-failed reinstall paragraph |
| `context/changes/blog-post-summaries/follow-ups/review-fixes.md` | 7 follow-ups, each with `Trigger:` |
| three archived `follow-ups/review-fixes.md` | Closed / Re-deferred lines |
| `src/core/run-summarise.ts`, `src/core/config/write-sources.test.ts` | stale comment fixes (video wording; the test pinned the old sources.yaml comment) |

## 3. Verification

Phase 5 (observed in this step):

| Command | Result |
|---|---|
| `validate-rule-files.sh` | PASS; break: bogus `src/core/blogs/nothing.ts` in AGENTS.md gave FAIL (missing: 1), restored, PASS. Meta: proves the path check only |
| `grep -c '^ *Trigger:'` on the new follow-ups | 7 (>= 5); `grep 'not collected yet' sources.yaml AGENTS.md` empty; `blogs: ` and `posts_deferred` present in AGENTS.md |
| Scope `git diff --name-only c104115..HEAD` | only planned files; deploy/ only `ai-digest-run.sh` and its test (README.md § 15 is docs text added in this phase) |
| lint / typegen + tsc / build | clean / clean / clean |
| `vitest run` (sandbox off) | 50 files / 1126 tests (baseline 46 files / 1029 per ci-local; after p4 50 / 1126, delta this phase 0) |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |
| Seam sweep findings | (1) `sources.yaml` comment and the `write-sources.test.ts` pin of it were stale: fixed; (2) `run-summarise.ts` doc/comment said "video": fixed; (3) `run-fetch.ts` exit doc, `collect.ts`, `render.ts`, `summaries.ts` already right (`not_accepted_video` reason kept on purpose, T8); (4) helpers: one bounded reader (`blogs/http.ts`), one HTML to text (`blogs/text.ts`), one host label (`blogLabel`); the two `oneLine` in `render.ts` and `summarise/agent.ts` differ in purpose (whitespace join vs truncation), left |

Earlier phases:

| Command | Result |
|---|---|
| RED (types and stubs: `oldestHeld: null`, `textComplete: null`, `counts.posts` 0) | 14 red, assertion failures, e.g. `AssertionError: expected [] to deeply equal [ { …(2) } ]` (post ready), `expected null to be '2026-11-02T00:00:00Z'` (oldestHeld), `expected -1 to be greater than 98` (Blogi heading missing); one case first red by my own wrong column name in a fixture, fixed |
| GREEN `vitest run --passWithNoTests` (sandbox off) | 50 files / 1126 tests (after p3 50 / 1113: +0 files, +13 tests) |
| `pnpm lint`, `next typegen` + `tsc --noEmit`, `pnpm build` | clean / clean / clean |
| Break 1: post `watch` counted into `counts.watch` | red: 4 cases (subject case in compose.test, header cases, build line) |
| Break 2: Blogi rendered after Bez transkryptu | red: the order case only |
| Break 3: ` · blogi: N` always appended | red: golden, empty week, video-only byte-identity case |
| Break 4: ` oldest=` dropped from `held:` | red: 2 `run-build-digest` cases. Meta: the db-level `oldestHeld` is proved by its own `digests.test.ts` case, not by this break |
| Image build | not run (no Dockerfile or deploy change) |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |
| Existing assertions changed on purpose | build line gains ` posts=0`; `held:` line asserted with `oldest=`; `eligible` result gains `oldestHeld`; the "ignores posts" case now uses a `too_old` post (an accepted post without a row is held `no_row`); fixtures gain `textComplete: null`; golden counts gain `posts: 0` |

## 4. Next command

`/10x-impl-review blog-post-summaries`

## 5. Open

- Reviewer rows 1.7, 2.7 (needs `ci-local` image log), 2.8, 3.6, 4.5, 5.7; human rows 5.8-5.11 (5.11 = wrapper reinstall, deploy/README.md § 15, after deploy verify).
- Follow-ups: `follow-ups/review-fixes.md` (7 items, Triggers).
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
- T10 — Phase 4 manual gate, commit message and next-phase prompts decided in place; committed the planned paths only. `DigestEntry.textComplete` is required (not optional); fixtures updated.
- T11 — Posts render in one „📝 Blogi” section: watch and skim as full entries, skip as lines, failed („nie udało się streścić”) last; an unreadable post is a line in its verdict group (like videos) and counts into `unreadable`. The partial-text suffix is not added to failed or unreadable lines. `blogi: <n>` counts every listed post. Posts-only date range shows the single build/post date as the video path does. Would change: owner wanting the suffix on failed lines.
- T12 — Phase 5 prompts decided in place; last phase: status set to `implemented` with [reviewer]/[human] rows open (run instruction). Docs commit staged by path. Seam sweep left the two differing `oneLine` helpers. Would change: reviewer wanting them unified.
