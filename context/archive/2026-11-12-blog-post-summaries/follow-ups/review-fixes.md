# Follow-ups — blog-post-summaries

Deferred from the slice (S-09); each carries a `Trigger:` line.

1. DG-2 (carried from audit-fixes-batch #2): a stored summary that fails the schema is never claimed or retried, so every later `build-digest` exits 1 for it. Posts share the `summaries` table, so the same holds for a post.
   Trigger: a `summarySchema` change, or an `item=… skipped reason=…` line repeated in 2 consecutive builds
2. Feed autodiscovery (carried from add-source-command): `add-source` accepts only a feed URL; a home page is refused as not a feed. Reading `<link rel="alternate">` would let the author paste the site URL.
   Trigger: the owner pastes a site URL instead of a feed URL twice, or the next edit of `src/core/run-add-source.ts`
3. Latent Space post and podcast twins: the same episode can arrive as a post and as a podcast entry and be listed twice (no title dedup).
   Trigger: a digest listing the same episode twice judged noisy by the owner
   Closed by source-health-and-blog-fixes: twin rule in `collectFeed` (one residual is a new follow-up)
4. Page-fetch retry: a page GET that fails (`detail` on the post row) is not retried; the post keeps the feed text, marked as a fragment.
   Trigger: `detail` page failures on the same feed in 2 consecutive weeks
5. Post length floor: a short post with no truncation marker still costs one summarise call (and, when its feed text looks incomplete, one page GET, cap `PAGE_FETCH_CAP`).
   Trigger: the owner asks for fewer short-post calls
6. Server egress to blog hosts is untested: a `<feed>: failed: … HTTP 403` in `ssh ad-ops runs` means the direct egress to that host is blocked; no alert by design (one failing feed does not alert).
   Trigger: the first `HTTP 403` or timeout line for a blog feed in the daily run
7. PRD Open Question 5 (posts keep a verdict, decision A1) is a `[human]` row 5.8; an answer "no verdict" needs a nullable verdict, that is a `summaries` table rebuild.
   Trigger: the owner answers "no verdict" on row 5.8
8. (impl-review F6) Page GET host: `src/core/collect-blogs.ts` `safePostLink` now admits only http(s) links, but a feed can still point the page GET (`src/core/blogs/page.ts` `fetchPostText`) at a loopback, link-local or private host on the server; the three configured feeds are the owner's choice.
   Trigger: a blog added whose host the owner does not control or trust, or any `deploy/` change giving the engine container access to a private network service
9. (impl-review F7) Post title in the prompt: `src/core/summarise/input.ts` `buildPostMessage` puts `Tytuł:` and `URL:` outside the `<post>` fence unsanitised; a title with a newline could fake a header line.
   Trigger: a stored post title containing a newline, or the next edit of `buildPostMessage`
   Closed by source-health-and-blog-fixes: `buildPostMessage` collapses whitespace in title and URL
10. (impl-review F8) Post id collision: `src/core/collect-blogs.ts` `postId` hashes `guid || link` only; two feeds using the same non-URL guid (e.g. `1`) would collide and the second post would be dropped silently.
   Trigger: a blog added whose feed guids are not absolute URLs
   Closed by source-health-and-blog-fixes: `postId` scopes a non-URL guid by the feed URL
11. (impl-review F9) Short posts past the page cap: `collectFeed` stores an incomplete-looking short post with no marker past `PAGE_FETCH_CAP` as `complete = 0` („tylko fragment wpisu”), while the same post with a failed page GET stays `complete = 1` (plan wording followed; the plan contradicts itself).
   Trigger: a digest with a „tylko fragment wpisu” post whose `detail` is `page not tried (cap)` judged wrong by the owner
12. (impl-review F10) `fast-xml-parser` 5.11.2 has a low advisory (GHSA-474x-hrwr-fgx4, quadratic CPU on unterminated stop-node tags; patched 5.12.0). `src/core/blogs/feed.ts` `parser` sets no `stopNodes`, so the path is not used; 5.12.0 is under the two-week age rule today.
   Trigger: 2026-11-26 (5.12.x two weeks old) or the next dependency change, whichever is first: bump to the patched version
   Closed by source-health-and-blog-fixes: `fast-xml-parser` 5.12.0 pinned
13. (impl-review F11) Feed and page bodies are always decoded as UTF-8 (`src/core/blogs/http.ts` `readBody`); a feed in another charset would come out garbled. Future-dated entries are accepted unclamped.
   Trigger: a blog added whose feed or page declares a non-UTF-8 charset, or a post dated after its build in a digest

## From the owner's decisions (Step 6, 2026-11-12)

14. Persistently failing single source shown in the digest (owner decision on audit 2026-11-12_0239 OB-6): a channel or feed that failed on every daily run since the previous digest gets a short „⚠️ Źródła z błędami” section in the weekly digest (source + since when), with no extra mail; the daily alert policy (#16 of automatic-friday-run) stays as it is.
    Trigger: the next batched audit-fix slice (after the first daily run with posts and the first Friday of 2026-11-13 are observed)
    Closed by source-health-and-blog-fixes: the „⚠️ Źródła z błędami” section and `source_health`
