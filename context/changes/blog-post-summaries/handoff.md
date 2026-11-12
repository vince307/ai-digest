# Handoff — `blog-post-summaries` (slice S-09)

Written by the `/10x-impl-review blog-post-summaries` step of run `2026-11-11-audit-fixes-s09`, final pre-merge state written by the ship step (archive + ship). Review done, five warnings fixed in `80d5281`, verdict `MERGE: CLEAR`; archived by the ship step.
The one thing not to get wrong: the ship's CI rows 2.7 and 5.7 need the full 40-hex PR head sha in `scripts/ci-local.sh --log`, and the gate count is now 50 files / 1130 tests (baseline 46 / 1029 + 4 / +101).

## 1. State

| | |
|---|---|
| Branch | `feat/blog-post-summaries`, cut from `main` at `c104115` |
| Commits | 16 before this step (identity … p5 `0d907dd`, docs `2f122cb`) + `80d5281` (review fixes) + the impl-review docs commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-11-audit-fixes-s09/run-log.md |
| `change.md` status | `archived` (ship step, `/10x-archive`) |
| `## Progress` rows remaining | `[reviewer] (CI at ship)` 2.7, 5.7 ticked by the ship step from the `ci-local` logs; `[human]` 5.8–5.11 open (post-run owner checklist, listed in the PR body) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/collect-blogs.ts` | `safePostLink` (http(s) only, parentheses percent-encoded; others counted `skipped`); feed text in try; non-empty text required for `complete = 1` (detail `no text in feed`) |
| `src/core/blogs/page.ts` | `fetchPostText` returns `{ failure: "page parse failed" }` when `extractPageText` throws |
| `src/core/blogs/feed.ts` | `decodeCharRefs` on title and link (XML numeric references) |
| `src/core/collect-blogs.test.ts`, `src/core/blogs/feed.test.ts` | 4 review tests (`collectBlogs: untrusted entries (impl review)`, `parseFeed: character references (impl review)`) |
| `src/core/db/digests.ts`, `src/core/run-summarise.ts`, `AGENTS.md` | stale wording (posts), `not_tried=<videos and posts left>`, `skipped` meaning |
| `context/changes/blog-post-summaries/reviews/impl-review.md` | review report, ends `MERGE: CLEAR — …` |
| `context/changes/blog-post-summaries/follow-ups/review-fixes.md` | follow-ups #8–#13 added, each with `Trigger:` |
| `context/changes/blog-post-summaries/plan.md` | rows 1.7, 2.8, 3.6, 4.5 ticked (`— impl-review 80d5281`) |
| `context/changes/blog-post-summaries/change.md` | `status: impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| lint / typegen + tsc / build | clean / clean / clean, before and after `80d5281` |
| `vitest run --passWithNoTests` (sandbox off) | before fixes 50 / 1126; after 50 files / 1130 tests (baseline 46 / 1029 at `c104115`: +4 files, +101 tests) |
| image build + `scripts/image-smoke.sh` | `ALL PASSED`, incl. `PASS: blog libraries load (…readability)` and `PASS: summarise loads in the image: nothing waiting, exit 0` (built on `2f122cb`; `80d5281` changes no dependency or image file) |
| shellcheck v0.11.0 / installer container test | exit 0 / `ALL PASSED` |
| `pnpm audit --prod` | 1 low (fast-xml-parser GHSA-474x-hrwr-fgx4, stop-node path unused) → follow-up #12 |
| 0007 on data (temp file) | v6 filled → v7: all counts kept, `post_texts=0`, fk check empty, integrity ok; main code on v7: `database version 7 is newer than the code (6 migrations)` |
| Real feeds (temp root, `collectBlogs` via tsx) | `blogs: 3/3 feeds ok, 0 failed; 70 new (33 accepted) incomplete=2 page=4`, second pass `0 new`; same after fixes |
| Deliberate breaks | page budget `Infinity` → cap test red, restored; `safePostLink` protocol check removed → link test red, restored. Meta: the cap break proves the shared budget, not the per-feed count; the protocol break proves the filter, the percent-encoding is asserted by the stored URL in the same case |
| Review tests red first | 4 red before `80d5281` (assertion failures, and a feed failing on a mocked Readability throw), green after |
| E2E | off (E2E=off) |

## 4. Next command

none — shipped

## 5. Open

- [reviewer] (CI at ship) 2.7: `scripts/ci-local.sh --log <40-hex PR head> image` has `ALL PASSED`, `PASS: summarise loads in the image: nothing waiting, exit 0`, `^PASS: .*readability`.
- [reviewer] (CI at ship) 5.7: `… gate` log has `Test Files  50 passed (50)` and no `Test Files .*failed`.
- [human] 5.8 PRD OQ 5 (verdict for posts); 5.9 first daily run with posts; 5.10 first Friday digest with „📝 Blogi”; 5.11 wrapper reinstall (`deploy/README.md` § 15, `deploy/systemd/ai-digest-run.sh` `daily_alerts`).
- Follow-ups #1–#13 in `follow-ups/review-fixes.md`; new: #8 page host check (`fetchPostText`), #9 title in prompt (`buildPostMessage`), #10 `postId` collision, #11 cap vs page-failure `complete`, #12 fast-xml-parser bump (Trigger 2026-11-26), #13 charset / future dates.
- Risk: the server's first run with no digest row would accept 7 days of posts (33 measured); with a digest row only posts after its `built_at`.

## 6. Autonomous decisions

- R1 — Fixed F1–F5 (WARNING, cheap) in one `fix` commit with tests; deferred observations F6–F11 to follow-ups. Would change: an observation proving exploitable with the configured feeds.
- R2 — F1 skips a non-http(s) link (counted `skipped`) instead of storing it without a link. Rejected: rendering `<url>` autolinks in `render.ts` `link` (touches the video path). Would change: a real feed with non-http links.
- R3 — F4 decodes numeric references in title/link only, not `htmlEntities: true` (would also re-decode body markup before linkedom). Would change: named HTML entities appearing raw in titles.
- R4 — Real-feed run through a tsx script on `collectBlogs` (no `YOUTUBE_API_KEY` use, no network beyond the three feeds) instead of `pnpm run fetch`. Would change: none.
- R6 — (ship) Archived with `[human]` 5.8–5.11 open: they are post-deploy owner observations and a product confirmation, a post-run checklist, not a blocker (archive prompt: Continue archiving, Recommended for 0 automated / manual-only rows). SHAs kept as they are (merge with `--merge` keeps them in `main`'s history; nothing to repoint). Would change: a squash merge (then repoint), or the owner answering 5.8 "no verdict" (follow-up #7).
- R5 — Reviewer rows ticked with the sha `80d5281` they were checked on; CI rows left for the ship step. Skill continuation prompt decided as "Done" (report saved, triage done in place).
