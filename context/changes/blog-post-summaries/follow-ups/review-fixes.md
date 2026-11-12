# Follow-ups — blog-post-summaries

Deferred from the slice (S-09); each carries a `Trigger:` line.

1. DG-2 (carried from audit-fixes-batch #2): a stored summary that fails the schema is never claimed or retried, so every later `build-digest` exits 1 for it. Posts share the `summaries` table, so the same holds for a post.
   Trigger: a `summarySchema` change, or an `item=… skipped reason=…` line repeated in 2 consecutive builds
2. Feed autodiscovery (carried from add-source-command): `add-source` accepts only a feed URL; a home page is refused as not a feed. Reading `<link rel="alternate">` would let the author paste the site URL.
   Trigger: the owner pastes a site URL instead of a feed URL twice, or the next edit of `src/core/run-add-source.ts`
3. Latent Space post and podcast twins: the same episode can arrive as a post and as a podcast entry and be listed twice (no title dedup).
   Trigger: a digest listing the same episode twice judged noisy by the owner
4. Page-fetch retry: a page GET that fails (`detail` on the post row) is not retried; the post keeps the feed text, marked as a fragment.
   Trigger: `detail` page failures on the same feed in 2 consecutive weeks
5. Post length floor: a short post with no truncation marker still costs one summarise call (and, when its feed text looks incomplete, one page GET, cap `PAGE_FETCH_CAP`).
   Trigger: the owner asks for fewer short-post calls
6. Server egress to blog hosts is untested: a `<feed>: failed: … HTTP 403` in `ssh ad-ops runs` means the direct egress to that host is blocked; no alert by design (one failing feed does not alert).
   Trigger: the first `HTTP 403` or timeout line for a blog feed in the daily run
7. PRD Open Question 5 (posts keep a verdict, decision A1) is a `[human]` row 5.8; an answer "no verdict" needs a nullable verdict, that is a `summaries` table rebuild.
   Trigger: the owner answers "no verdict" on row 5.8
