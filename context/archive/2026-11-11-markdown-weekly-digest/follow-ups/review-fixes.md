# Follow-ups — markdown-weekly-digest (S-05)

1. Sent digests must not grow. Once `digests.sent_at` is set a same-week rebuild must not append to that file; an unsent earlier digest keeps its claims when a new week is built (send or fold; test-plan risk #2).
   Trigger: S-06
   Closed by digest-email-delivery (S-06), phase 2: a week with `sent_at` takes no new items and the file stays as sent (phase 2); an older unsent week keeps its claims and `send` reports it as `unsent older week`, sent only by `send <week>` (phases 2-3).
2. HTML mail from the same Markdown (the blank-line layout already fits `marked`); S-06 sends only weeks that have a `digests` row.
   Trigger: S-06
   Closed by digest-email-delivery (S-06), phase 1 and 3: `src/core/mail/compose.ts` builds the HTML part from the same Markdown with markdown-it; `send` mails only weeks that have a `digests` row.
3. Extend the `no_transcript` predicate in `createDigestStore` `eligible` with the S-08 attempt limit; the `blocked`/`error` held counts are the signal.
   Trigger: S-08
   Closed by failed-item-retries (S-08), phase 4: the `eligible` predicate lists exhausted failures under `no_transcript` (phase 4); `held:` counts now mean under-limit only.
4. If the first real digest is unreadably long, a one-time floor (`--since`) is a product call.
   Trigger: S-08, or the first real digest read (`[human]` row 4.13)
   Closed by failed-item-retries (S-08), phase 4: S-08 half only: the digest listing of exhausted items does not change the first digest's length floor (0 rows at the limit on the copy); the trigger 'first real digest read' and `[human]` row 4.13 stay open.
5. Closed by this slice (recorded, archives not edited): `2026-11-07-first-video-fetch` "Digest membership and `pending` rows"; `2026-11-07-first-video-fetch-review` #2 `seen_at` half; `2026-11-10-video-verdict-summary` #5 (labels); the digest halves of `#8` (`get` validation, done on the digest read path) and `2026-11-11-observability-fixes` #10 / #23 (raw-id fallback, held count).
   Trigger: none (record)
6. Still open, with the reason: `2026-11-10-video-transcripts` #6 (the digest prints no language); `2026-11-11-observability-fixes` #24 (the digest reads stored summaries, not `agent.ts` output); #8's writer-side parts.
   Trigger: next edit of `src/core/summarise/agent.ts` or `summaries.ts`
7. `scripts/image-smoke.sh` was edited here (new build-digest check, wrapped with `|| fail`); `2026-11-11-observability-fixes` #14 (a missing binary exits without a `FAIL:` line) was not addressed.
   Trigger: next edit of `scripts/image-smoke.sh`
   Closed by digest-email-delivery (S-06), phase 4: `scripts/image-smoke.sh` captures all carry `|| fail`; a renamed binary now prints a `FAIL:` line (observability-fixes #14, proven by a scratch-copy break).
8. Raw HTML in third-party text (impl-review F2). `render.ts` `linkText`/`oneLine` escape only `\`, `[`, `]` and collapse whitespace; a video title or a model-written summary field holding `<tag>` or `&` passes through into the Markdown, and `marked` passes inline HTML unchanged into the e-mail. Escape HTML (or render with HTML disabled) when the mail HTML is built, and test a title like `Why <div> soup & <script>` end to end.
   Trigger: S-06
   Closed by digest-email-delivery (S-06), phase 1: `html: false` in markdown-it escapes raw HTML and refuses `javascript:` links in the mail HTML; `render.ts` itself was not edited (Markdown file keeps the text as is).
