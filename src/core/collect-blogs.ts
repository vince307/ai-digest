import { createHash } from "node:crypto";
import { parseFeed, type FeedEntry } from "./blogs/feed";
import { BodyTooLargeError, classifyFeedStatus, getBounded } from "./blogs/http";
import { hasTruncationMarker, htmlToText } from "./blogs/text";
import type { Sources } from "./config/sources";
import type { ItemStore } from "./db/items";
import type { PostTextStore } from "./db/post-texts";
import { isTooOld } from "./filter";

export type BlogReport =
  | {
      url: string;
      status: "ok";
      added: number;
      accepted: number;
      tooOld: number;
      skipped: number;
      /** Accepted posts stored with a truncated or missing feed text (`complete = 0`). */
      incomplete: number;
      /** Page GETs made for them (the page fallback arrives with a later phase). */
      page: number;
    }
  | { url: string; status: "failed"; reason: string };

export interface CollectBlogsDeps {
  sources: Sources;
  fetch: typeof fetch;
  store: ItemStore;
  postTexts: PostTextStore;
  now: () => Date;
  log: { info(message: string): void; warn(message: string): void };
}

const FEED_TIMEOUT_MS = 15_000;
const FEED_MAX_BYTES = 5 * 1024 * 1024;
const FIRST_FETCH_DAYS = 7;
const DAY_MS = 86_400_000;

/** `post-` and the first 16 hex of sha256(guid || link); never matches a YouTube id. */
export function postId(entry: Pick<FeedEntry, "guid" | "link">): string {
  return `post-${createHash("sha256").update(entry.guid || entry.link).digest("hex").slice(0, 16)}`;
}

export async function collectBlogs(deps: CollectBlogsDeps): Promise<BlogReport[]> {
  const reports: BlogReport[] = [];
  for (const { url } of deps.sources.blogs) {
    try {
      reports.push(await collectFeed(deps, url));
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      deps.log.warn(`${url}: failed: ${reason}`);
      reports.push({ url, status: "failed", reason });
    }
  }
  return reports;
}

async function collectFeed(deps: CollectBlogsDeps, url: string): Promise<BlogReport> {
  const { store, postTexts, now } = deps;
  const maxAge = deps.sources.filters.max_age_days;

  let got;
  try {
    got = await getBounded(deps.fetch, url, { timeoutMs: FEED_TIMEOUT_MS, maxBytes: FEED_MAX_BYTES });
  } catch (err) {
    if (err instanceof BodyTooLargeError) throw new Error("feed larger than 5 MiB");
    throw err;
  }
  const cls = classifyFeedStatus(got.status);
  if (cls !== "ok") throw new Error(`HTTP ${got.status}${cls === "transient" ? ", transient" : ""}`);
  const { entries } = parseFeed(got.body);

  const current = now();
  // First fetch of a feed: nothing before the previous digest (or 7 days), never older than max_age_days.
  const first = !store.hasSource(url);
  const built = store.latestDigestBuiltAt();
  const sinceDigest = built ? Date.parse(built) : current.getTime() - FIRST_FETCH_DAYS * DAY_MS;
  const cutoff = Math.max(Number.isNaN(sinceDigest) ? 0 : sinceDigest, current.getTime() - maxAge * DAY_MS);

  const report = { added: 0, accepted: 0, tooOld: 0, skipped: 0, incomplete: 0, page: 0 };
  const rows: { entry: FeedEntry; id: string; old: boolean }[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (!entry.link || !entry.publishedAt) {
      report.skipped++;
      continue;
    }
    const id = postId(entry);
    if (seen.has(id)) continue;
    seen.add(id);
    const old = first
      ? Date.parse(entry.publishedAt) <= cutoff
      : isTooOld(entry.publishedAt, current, maxAge);
    rows.push({ entry, id, old });
  }
  const known = store.knownIds(rows.map((r) => r.id));

  store.inTransaction(() => {
    for (const { entry, id, old } of rows) {
      if (known.has(id)) continue;
      const inserted = store.insertItem({
        id,
        sourceId: url,
        title: entry.title,
        url: entry.link,
        publishedAt: entry.publishedAt,
        seenAt: current.toISOString(),
        kind: "post",
        durationSec: null,
        audioLanguage: null,
        filterStatus: old ? "too_old" : "accepted",
      });
      if (!inserted) continue;
      report.added++;
      if (old) {
        report.tooOld++;
        continue;
      }
      report.accepted++;
      const text = entry.html === null ? "" : htmlToText(entry.html);
      const complete = entry.html !== null && !hasTruncationMarker(text);
      if (!complete) report.incomplete++;
      postTexts.insert({
        itemId: id,
        origin: "feed",
        complete,
        text,
        fetchedAt: current.toISOString(),
        detail: complete ? null : entry.html === null ? "no body in feed" : "feed text truncated",
      });
    }
  });

  deps.log.info(
    `${url}: ${report.added} new (${report.accepted} accepted) too_old=${report.tooOld} skipped=${report.skipped} incomplete=${report.incomplete} page=${report.page}`,
  );
  return { url, status: "ok", ...report };
}
