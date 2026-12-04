// Names the E2E engine seed writes, shared with specs (this file has no `import.meta`, so Playwright can load it).
export const SEED_SOURCES = {
  steady: "@e2e-steady",
  failing: "@e2e-failing",
  empty: "https://hollow.e2e.invalid/feed",
  never: "https://fresh.e2e.invalid/feed",
  // Present only for the removal spec (portal-sources); no other spec reads it.
  removable: "https://gone-soon.e2e.invalid/feed",
} as const;
export const SEED_FAILURE_REASON = "HTTP 500 e2e";
export const SEED_DAILY_REASON = "transcripts-failed";
// The image tag every seeded run record carries (40 hex, the `record-run --tag` grammar); the dashboard shows 7.
export const SEED_APP_TAG = "e2e0".repeat(10);

// The channel id the seeded videos carry; `data/channels.json` maps it to `SEED_SOURCES.steady`.
export const SEED_CHANNEL_ID = "UCe2esteady000000000000";
export const SEED_GONE_CHANNEL_ID = "UCe2egone00000000000000";
// Items the list and the detail page show, by variant (ids and titles shared with specs).
export const SEED_ITEMS = {
  claimedThisYear: { id: "e2eVidClaim01", title: "E2E łańcuch dostaw agentów" },
  claimedLastYear: { id: "e2eVidClaimOld", title: "E2E stary materiał" },
  postPartial: { id: "post-e2e00000000000a1", title: "E2E wpis o agentach" },
  exhausted: { id: "e2eVidFailed1", title: "E2E nieudane podsumowanie" },
  noCaptionsOld: { id: "e2eVidNoCap01", title: "E2E bez napisów" },
  gone: { id: "e2eVidGone001", title: "E2E usunięte źródło" },
  diacriticsTldr: "Zażółć gęślą jaźń w agentach",
  tagA: "agenty-e2e",
  tagB: "mcp-e2e",
} as const;

// The saved chat thread on the item without a transcript (`SEED_ITEMS.noCaptionsOld`).
export const SEED_CHAT = {
  threadTitle: "E2E zapisany wątek",
  savedQuestion: "E2E zapisane pytanie o materiał",
  savedAnswer: "E2E zapisana odpowiedź Claude.",
} as const;

// The one recipient the test SMTP sink refuses at RCPT TO (550); the partial-send spec sends to it next to an accepted address.
export const SINK_REJECT_ADDRESS = "rejected@e2e.invalid";

// Guest-access (sink-only addresses, never a production one): the guest the owner invites and an address nobody invited.
export const SEED_GUEST_ADDRESS = "guest@e2e.invalid";
export const SEED_UNKNOWN_ADDRESS = "nobody@e2e.invalid";

// Newsletter-signup (sink-only addresses on a reserved domain): the public flow's visitor and the owner-removal subscriber.
export const SUBSCRIBER_FLOW_ADDRESS = "visitor-flow@example.org";
export const SUBSCRIBER_OWNER_ADDRESS = "visitor-owner@example.org";
export const SUBSCRIBER_SENTINEL_ADDRESS = "visitor-marker@example.org";

// Newsletter-delivery: the subscriber of the list-send spec (sink-only, reserved domain).
export const LIST_SEND_ADDRESS = "zzlist-delivery@example.org";

// Demo-account: the private values the demo specs plant (sink-only address, reserved domain) and must never find in a
// demo response, and the contact addresses of the demo logins (one login per spec file; the door allows 10 links a day).
export const DEMO_PRIVATE = {
  recipient: "zzdemo-recipient@example.org",
  guest: "zzdemo-guest@example.org",
  promptBody: "PROMPT-BODY-MARKER-zzdemo",
} as const;
export const DEMO_READONLY_ADDRESS = "zzdemo-readonly@example.org";
export const DEMO_SAMPLE_ADDRESS = "zzdemo-sample@example.org";
