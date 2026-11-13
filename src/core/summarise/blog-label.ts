// Kept apart from `input.ts`, whose module-level prompt paths use `import.meta.url` with `new URL` and cannot be
// bundled into the portal (the dashboard needs only this label).
/** Hostname of a blog feed URL without a leading `www.`; the URL itself when it does not parse. */
export function blogLabel(feedUrl: string): string {
  try {
    return new URL(feedUrl).hostname.replace(/^www\./, "");
  } catch {
    return feedUrl;
  }
}
