# Handoff — `blog-post-summaries` (slice S-09)

Written by the `/10x-tdd blog-post-summaries phase 1` step of run `2026-11-11-audit-fixes-s09`. Phase 1 is committed
(`d9b4604`); phases 2–5 are open. The one thing not to get wrong: the `fetch` channel line stays the LAST line and
byte-identical (the `blogs:` line goes before it); Phase 2 extends `BlogReport.page` and the collector's `complete`
logic in `src/core/collect-blogs.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/blog-post-summaries`, cut from `main` at `c104115` |
| Commits | 5 on the branch: identity, research, plan, plan review, `d9b4604` phase 1 (+ this handoff docs commit) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is not set by this step (left at `plan_reviewed`; skill step 5 is a no-op for the run) |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`): rows 1.1–1.6 ticked with `d9b4604`, 1.7 `[reviewer]` left |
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
| `plan.md` | rows 1.1–1.6 ticked |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs returning empty values, migration `SELECT 1;`) | wrapper: `AssertionError: expected 'run: mode=daily alert=no' to be 'run: mode=daily alert=yes reasons=fet…'`; collector: `expected undefined to deeply equal { …(3) }` and `expected [] to deeply equal [ 'failed', 'ok' ]`; `db`: `SqliteError: no such table: post_texts`; 50 tests red, rest green |
| GREEN `vitest run --passWithNoTests` (sandbox off) | 49 files / 1079 tests passed (baseline 46 / 1029: +3 files, +50 tests) |
| `pnpm lint`, `next typegen` + `tsc --noEmit`, `pnpm build` | all clean |
| `pnpm install --frozen-lockfile` | exit 0 ("Lockfile is up to date") |
| shellcheck (`deploy/*.sh`, docker) | exit 0 |
| Break 1: `blogs:` line printed after the channel line | red (`run-fetch.test.ts`: 3 new cases plus the `out.at(-1)` contract cases); restored. Meta: proves the order, not the exact bytes (the byte-identical case is in the same file) |
| Break 2: first-fetch bound off (`first = false`) | red: only "with a previous digest accepts only posts after its built_at" (1 test); restored. Meta: the 7-day and max-age tests stay green by design (max_age_days is also a bound) |
| Break 3: 503 permanent in `classifyFeedStatus` | red: `feed-check` 503 case and collector "a 503 answer…"; restored |
| Break 4: `0007_post_texts.sql` removed | red: `db.test.ts` user_version/proof cases (and the CLI case); restored. Meta: proves the version bump, the files are renumbered by the gap check |
| Break 6 (row 1.6): feeds-ok grep replaced | red: the new wrapper case; restored |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |
| Existing assertions rewritten on purpose | `db.test.ts` applied-count and `user_version` expectations 6 -> 7 (and 5/4/3/2/1 -> 6/5/4/3/2 for `migrate(old)`), `run-fetch.test.ts` `user_version is 7` |

## 4. Next command

`/10x-tdd blog-post-summaries phase 2`

## 5. Open

- Phase 2 (page fallback, `PAGE_FETCH_CAP` 10, readability 0.6.0, image smoke line) next; `BlogReport.page` is always 0
  now and `incomplete` counts accepted posts stored `complete = 0`; Phase 2 must make the page GET replace text and
  reduce that count.
- Phase 1 reviewer row 1.7 (`[reviewer]`): 0007 forward-only, channel line byte-identical, `run-add-source.ts`
  unchanged, fixtures scrubbed, no network in tests.
- Human rows 5.8-5.11 unchanged (5.11 = wrapper reinstall).
- Risks carried: server egress to blog hosts untested; `isIncompleteFeedText` treats any text under 500 chars as
  worth a page GET (Phase 2 caps it at 10 per run).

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
