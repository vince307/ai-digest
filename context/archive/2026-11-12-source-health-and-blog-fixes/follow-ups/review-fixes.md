# Follow-ups — source-health-and-blog-fixes

Deferred from the slice (non-roadmap fix); each carries a `Trigger:` line.

1. **Closed by portal-walking-skeleton (p1)** — the nine entries are gone and `pnpm install --frozen-lockfile` passes. (video-verdict-summary #7) Remove the nine `minimumReleaseAgeExclude` entries from `pnpm-workspace.yaml` once the SDK `0.3.322` packages are past the release-age window; `pnpm install --frozen-lockfile` must still pass.
   Trigger: the next dependency change, or 2026-11-13 (window passed), whichever is first
2. (video-verdict-summary #8, rest) Validate the stored JSON in `createSummaryStore().get` with `summarySchema.safeParse`; switch `save` from `INSERT OR REPLACE` to `ON CONFLICT(item_id) DO UPDATE`; consider `z.toJSONSchema(summarySchema, { target: "draft-7" })` in `cliJsonSchema` and a minimal `env` for the SDK subprocess. (The header-field whitespace part is done here.)
   Trigger: the next edit of `src/core/db/summaries.ts` or `src/core/summarise/agent.ts`
3. (video-verdict-summary #9) Same release-age exception as item 1 (owner decision 2026-11-11, row 5.12).
   Trigger: same as item 1
4. (digest-email-delivery #1) An exhausted summary failure summarised by id loses its `summaryFailed` suffix on a rebuild (`createDigestStore` `weekEntries`).
   Trigger: a digest rebuilt after `summarise <id>` on an exhausted failure, or the next edit of `weekEntries`
5. (audit 2026-11-12_0239 OB-9) A post with no feed text and a failed page GET reaches the model with an empty `<post>` and may get a `watch`/`skim` verdict.
   Trigger: the next edit of `buildPostMessage` or `waitingPosts`, or a digest item judged empty by the owner
6. (blog-post-summaries #3, residual) A twin is dropped only when its article is in the same feed fetch; an enclosure item stored a run before its article stays listed.
   Trigger: a digest listing the same episode twice again
