# Handoff — `blog-post-summaries` (slice S-09)

Written by the `/10x-tdd blog-post-summaries phase 2` step of run `2026-11-11-audit-fixes-s09`. Phases 1 (`d9b4604`) and 2 are committed;
phases 3–5 are open. The one thing not to get wrong: the `fetch` channel line stays the LAST line and byte-identical;
Phase 3 reads `post_texts` and uses `POST_ID` in `runSummarise`.

## 1. State

| | |
|---|---|
| Branch | `feat/blog-post-summaries`, cut from `main` at `c104115` |
| Commits | identity, research, plan, plan review, `d9b4604` phase 1, handoff, phase 2 (p2) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is not set by this step (left at `plan_reviewed`; skill step 5 is a no-op for the run) |
| `## Progress` rows remaining | 25 (`grep -c '^- \[ \]' plan.md`): 1.1–1.6 and 2.1–2.6 ticked; 1.7, 2.7, 2.8 `[reviewer]` left |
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
| `plan.md` | rows 1.1–1.6, 2.1–2.6 ticked |

## 3. Verification

| Command | Result |
|---|---|
| RED (page.ts stubs) | `AssertionError: expected '' to contain 'Neutral article sentence a0'` (page.test); collector: `expected [] to have a length of 10 but got +0`; 9 red, `collect-blogs` "no page GET" case green by design (guard) |
| GREEN `vitest run --passWithNoTests` (sandbox off) | 50 files / 1089 tests (after p1 49 / 1079: +1 file, +10 tests) |
| `pnpm lint`, `tsc --noEmit`, `pnpm build`, `pnpm install --frozen-lockfile` | clean / clean / clean / exit 0 |
| Image | `docker build` then `image-smoke.sh ai-digest:local`: `PASS: blog libraries load (fast-xml-parser, linkedom, @mozilla/readability)`, `ALL PASSED`; shellcheck on `scripts/*.sh` exit 0 |
| Break 1: page wins whenever longer (`>`) | red: paywall case only |
| Break 2: page failure throws | red: page-failure case plus 10 existing cases (short posts hit unfaked page URLs). Meta: the feed-still-ok contract is proved; the breadth is incidental |
| Break 3: GET page for every entry | red: "no page GET" case and the Atom first-fetch `page: 1` case |
| Break 4: cap ignored | red: cap case only |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |
| Existing assertions changed on purpose | `page: 0` -> `page: 1` (Atom "Updated only"/short post now gets a page GET) in `collect-blogs.test.ts` and `run-fetch.test.ts` |

## 4. Next command

`/10x-tdd blog-post-summaries phase 3`

## 5. Open

- Phase 3 next (post summaries in `runSummarise`, `POST_ID`, `POST_BATCH_CAP` 15).
- Reviewer rows 1.7, 2.7 (needs `ci-local` image log), 2.8; human rows 5.8-5.11 unchanged (5.11 = wrapper reinstall).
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
