# Follow-ups — add-source-command

## Handle cache expiry, refresh and removal

`data/channels.json` never expires and `add-source` only refreshes an entry when the same handle is added again. There is no `--refresh` and no remove-source command.

Trigger: a cached handle seen resolving to a different channel, or a remove request

## Feed autodiscovery from a home page

`add-source` accepts only a feed URL; a home page such as `https://simonwillison.net/` is refused as not a feed. Reading `<link rel="alternate">` from the page would let the author paste the site URL.

Trigger: S-09
Re-deferred by blog-post-summaries (feed autodiscovery not built; see its follow-ups/review-fixes.md).

## Non-Latin handles

The `sources.yaml` schema allows `[A-Za-z0-9._-]` in a handle, so a handle with other letters is refused with a schema error.

Trigger: first non-Latin handle the author wants

## `/c/` custom URLs

`/c/<name>` URLs are refused: the Data API has no exact lookup for custom URLs.

Trigger: a Data API filter for custom URLs

## Closed from earlier slices

- "Check what the first live run did not show" (archive `2026-11-07-first-video-fetch`): the `channels.list` part is answered by `lookupChannel` (`part=statistics` gives `videoCount`, used for the zero-upload warning) and the `redact` part by the `URLSearchParams` form added to `createYouTubeClient`. The `upcoming`/`live` durations stay open.
- "Stale handle cache" (same archive): the minimal part is closed, since re-adding a handle refreshes its cache entry. Expiry stays open above.
