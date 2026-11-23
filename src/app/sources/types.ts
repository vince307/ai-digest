/** What a source form shows after an action: fixed words only, never a URL, a handle or text from the network. */
export type SourceFormState = {
  tone: "ok" | "warning" | "error";
  code:
    | "added"
    | "removed"
    | "invalid_input"
    | "not_channel"
    | "duplicate"
    | "alias"
    | "not_feed"
    | "http_status"
    | "channel_not_found"
    | "no_handle"
    | "blocked_address"
    | "not_listed"
    | "last_channel"
    | "no_key"
    | "temporary"
    | "busy"
    | "failed"
    | "unavailable"
    | "stale";
  /** Fixed warning words of an add that succeeded. */
  warnings?: ("duplicate_check_incomplete" | "no_videos" | "cache_not_updated")[];
} | null;
