// Names the E2E engine seed writes, shared with specs (this file has no `import.meta`, so Playwright can load it).
export const SEED_SOURCES = {
  steady: "@e2e-steady",
  failing: "@e2e-failing",
  empty: "https://hollow.e2e.invalid/feed",
  never: "https://fresh.e2e.invalid/feed",
} as const;
export const SEED_FAILURE_REASON = "HTTP 500 e2e";
export const SEED_DAILY_REASON = "transcripts-failed";
