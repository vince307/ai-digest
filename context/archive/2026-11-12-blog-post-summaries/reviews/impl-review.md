<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Blog post summaries in the weekly digest

- **Plan**: context/changes/blog-post-summaries/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-12
- **Verdict**: APPROVED (after the in-review fixes in `80d5281`)
- **Findings**: 0 critical, 5 warnings (all fixed), 7 observations (6 recorded as follow-ups #8–#13)

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (after F1–F4 fixed) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence observed in this review (not inherited)

| Check | Result |
|---|---|
| `pnpm lint` / `next typegen` + `tsc --noEmit` / `pnpm build` | clean / clean / clean (before and after the fixes) |
| `vitest run --passWithNoTests` (sandbox off), branch head before fixes | 50 files / 1126 tests = baseline 46 / 1029 (main `c104115`) + 4 files + 97 tests |
| same, after `80d5281` | 50 files / 1130 tests = baseline + 4 files + 101 tests (+4 review tests) |
| `docker build --platform linux/amd64` + `scripts/image-smoke.sh` | `ALL PASSED`; includes `PASS: blog libraries load (fast-xml-parser, linkedom, @mozilla/readability)` and `PASS: summarise loads in the image: nothing waiting, exit 0` (fresh root, so 0001–0007 applied in the image) |
| shellcheck v0.11.0 (AGENTS.md command) | exit 0 |
| installer container test `install-ops.test.sh` | `ALL PASSED` (includes `systemd-analyze verify`) |
| `pnpm audit --prod` | 1 low: fast-xml-parser ≤5.11.2 GHSA-474x-hrwr-fgx4 (stop-node tags; `parser` sets no `stopNodes`) → F10 |
| Migration 0007 on DATA | temp SQLite under the scratchpad: main's 0001–0006 → v6, filled (items 200, transcripts 1, summaries 1, digests 1, digest_items 1, summary_failures 1), then the branch's `openDatabase`: `user_version 7`, every count unchanged, `post_texts=0`, `foreign_key_check []`, `integrity ok`; bad `origin` refused by CHECK; delete of a post item cascades its `post_texts` row; main's `migrate` on the v7 file throws `database version 7 is newer than the code (6 migrations)` (rollback image is loud) |
| Real feeds (read-only, temp root under the scratchpad, `collectBlogs` through tsx; no `data/`, no model call) | pass 1: `blogs: 3/3 feeds ok, 0 failed; 70 new (33 accepted) incomplete=2 page=4` in 1.6–2.4 s; pass 2: `blogs: 3/3 feeds ok, 0 failed; 0 new (0 accepted) incomplete=0 page=0`; texts 568–142 858 chars, no empty text; same result after the fixes. No digest row in the temp DB, so the 7-day bound applied (33 accepted → `summarise` drains them over 3 daily batches at `POST_BATCH_CAP` 15) |
| Deliberate breaks re-executed | (1) `PAGE_FETCH_CAP` budget → `Infinity`: `makes at most PAGE_FETCH_CAP page GETs per run across feeds` red (1 of 22), restored green — Phase 2 tdd evidence holds; (2) `safePostLink` protocol check removed: the non-http(s) case red, restored green. The 4 review tests were red before `80d5281` with real assertions (`expected 'It&#8217;s …' to be 'It’s …'`, `toMatchObject` on skipped/incomplete, feed failed on a Readability throw) |
| Hook bypass | none: no `.claude/settings*.json` in the diff, no `--no-verify` in the log |
| Hosts/IPs added by the branch | none (added lines grep-clean; existing README placeholders `<host>.<tailnet>` untouched) |

## Live-server safety

- First-run volume: feed GETs 3 × ≤15 s, page GETs ≤ `PAGE_FETCH_CAP` 10 × ≤15 s (measured 4); `summarise` ≤ 15 post calls per day after the videos.
- Wrapper: `^blogs: 0/[1-9][0-9]* feeds ok` → `fetch-blogs-failed`; `0/0` and one failing feed do not alert; per-feed lines start with the URL and contain no ` channels ok`, `^stopped: `, `record=failed`, `count=failed`; the channel line is byte-identical and still last.
- Old wrapper + new image: blogs line ignored (all-feeds-failed silent until reinstall, row 5.11). New wrapper + old image: no `blogs:` line, no match. Rollback image vs v7 DB: exit 2 on every command (proved above).

## Findings

### F1 — Feed link injected raw into the Markdown/e-mail and used for the page GET

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/collect-blogs.ts `collectFeed`; src/core/digest/render.ts `link`
- **Detail**: Post links come from the feed. A `)` in a link closes the Markdown link and injects a second one into the e-mail; any scheme was accepted for the page GET.
- **Fix**: `safePostLink`: http(s) only via `new URL`, parentheses percent-encoded; other links are `skipped=`.
- **Decision**: FIXED (80d5281)

### F2 — A throw in Readability or `htmlToText` failed the whole feed every day

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/blogs/page.ts `fetchPostText`; src/core/collect-blogs.ts `collectFeed`
- **Detail**: Contradicted the "page failure never fails the feed" contract; nothing stored, so it repeated daily.
- **Fix**: try/catch → `page parse failed` / feed text treated as no text.
- **Decision**: FIXED (80d5281)

### F3 — A body with no text and a failed page was stored `complete = 1` with empty text

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/collect-blogs.ts `collectFeed`
- **Detail**: The prompt would say „Tekst: pełny” for an empty text and the digest would not mark it a fragment.
- **Fix**: completeness requires non-empty text; detail `no text in feed`.
- **Decision**: FIXED (80d5281)

### F4 — XML numeric character references left raw in titles and links

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/blogs/feed.ts `parser` / `rssItem` / `atomEntry`
- **Detail**: With `htmlEntities` off fast-xml-parser 5.11.2 leaves `&#8217;` undecoded, so WordPress-style titles show raw in the Markdown digest.
- **Fix**: `decodeCharRefs` on title and link (bodies are decoded by linkedom already).
- **Decision**: FIXED (80d5281)

### F5 — Stale comments and docs missed by the seam sweep

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/db/digests.ts `DigestStore.eligible`; src/core/run-summarise.ts `summariseOne` loop comment; AGENTS.md summarise/fetch entries
- **Fix**: wording names posts; `not_tried=<videos and posts left>`; `skipped` meaning documented.
- **Decision**: FIXED (80d5281)

### F6 — Page GET can reach loopback/private hosts named by a feed

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/blogs/page.ts `fetchPostText`
- **Detail**: Only owner-chosen feeds; scheme now restricted (F1).
- **Fix**: host allow/deny check when an untrusted blog is added.
- **Decision**: DEFERRED — follow-up #8

### F7 — Post title outside the `<post>` fence unsanitised

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/summarise/input.ts `buildPostMessage`
- **Fix**: one-line the title. **Decision**: DEFERRED — follow-up #9

### F8 — `postId` collision across feeds with non-URL guids

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/collect-blogs.ts `postId`
- **Fix**: hash the feed URL with a non-URL guid. **Decision**: DEFERRED — follow-up #10 (all three feeds use URL guids)

### F9 — Cap path vs page-failure path give different `complete` for a short unmarked post

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/collect-blogs.ts `collectFeed`
- **Detail**: Follows the plan's cap wording to the letter; the plan contradicts "a short post with no marker stays complete".
- **Decision**: DEFERRED — follow-up #11

### F10 — fast-xml-parser low advisory

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: package.json `fast-xml-parser`
- **Detail**: GHSA-474x-hrwr-fgx4 needs `stopNodes`, which `parser` does not set; patched 5.12.0 is under the two-week rule.
- **Decision**: DEFERRED — follow-up #12 (Trigger 2026-11-26)

### F11 — UTF-8 only decoding; future dates unclamped

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/blogs/http.ts `readBody`; src/core/collect-blogs.ts `collectFeed`
- **Decision**: DEFERRED — follow-up #13

### F12 — `checkFeed` keeps its own fetch instead of `getBounded`; extra changed file

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: src/core/blogs/feed-check.ts `checkFeed`; src/core/config/write-sources.test.ts
- **Detail**: `checkFeed` reads a truncated head (`readBody(..., "truncate")`) so it cannot throw on the cap; it shares `readBody`, `classifyFeedStatus` and `USER_AGENT`. `write-sources.test.ts` pinned the old `sources.yaml` comment (handoff T12). Both justified.
- **Decision**: ACCEPTED

## Reviewer rows

- Ticked after checking: 1.7 (0007 creates one table, alters none; channel line template identical to main; `run-add-source.ts` diff empty; fixtures use `*.example` hosts and neutral text; tests use fake fetch and temp dirs), 2.8 (15 s / 2 MiB / `PAGE_FETCH_CAP` shared budget, sequential `await` in one loop, only accepted not-known incomplete posts, one attempt, `USER_AGENT` constant without secrets), 3.6 (no diff in `agent.ts`, `schema.ts`, `attempts.ts`, `stopped:` texts or `FAILURE_STREAK_LIMIT`; only the line prefix via `kindOf`; `ANTHROPIC_API_KEY` refusal is still the first check; prompt Polish with tool names English), 4.5 (claim via `NOT EXISTS digest_items` + `INSERT INTO digest_items`; no migration on `digests`; `compose.ts` diff empty; header suffix only with posts).
- Left for the ship step: 2.7 (`image` job; local smoke prints the exact lines it names) and 5.7 (`gate` job; Vitest prints `Test Files  50 passed (50)`).
- `[human]` 5.8–5.11 stay open.

MERGE: CLEAR — no open CRITICAL, every automated criterion met, all suites green after the review fixes (50 files / 1130 tests); warnings fixed in 80d5281, observations recorded as follow-ups #8–#13.
