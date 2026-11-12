import { createHash } from "node:crypto";
import { parseFeed, type FeedEntry } from "./blogs/feed";
import { BodyTooLargeError, classifyFeedStatus, getBounded } from "./blogs/http";
import { fetchPostText } from "./blogs/page";
import { hasTruncationMarker, htmlToText, isIncompleteFeedText } from "./blogs/text";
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
      /** Page GETs made for them . */
      page: number;
      /** Why an answering feed carries nothing usable (no entries, or all skipped); null for a normal feed. */
      empty: string | null;
      /** Enclosure (podcast) items dropped because the same feed carries the article they repeat. */
      twins: number;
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
/** Page GETs per `fetch` run, across all feeds. */
export const PAGE_FETCH_CAP = 10;
const PAGE_MIN_GAIN_CHARS = 200;

interface PageBudget {
  left: number;
}

/**
 * `post-` and the first 16 hex of sha256 over the key (guid || link); never matches a YouTube id. A key that is
 * not an absolute URL/URI is scoped by the feed URL, so two feeds reusing guid `1` cannot collide; every id built
 * from a URL or URI guid is unchanged.
 */
export function postId(entry: Pick<FeedEntry, "guid" | "link">, feedUrl: string): string {
  const key = entry.guid || entry.link;
  const material = URL.canParse(key) ? key : `${feedUrl}\n${key}`;
  return `post-${createHash("sha256").update(material).digest("hex").slice(0, 16)}`;
}

const TWIN_WINDOW_MS = DAY_MS;

const normTitle = (title: string) =>
  title
    .toLowerCase()
    .replace(/^\s*\[[^\]]*\]\s*/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const titleTail = (title: string) => {
  const parts = title.replace(/^\s*\[[^\]]*\]\s*/, "").split(/ [—-] /);
  return parts.length > 1 ? normTitle(parts[parts.length - 1]) : "";
};

function isTwin(enclosed: FeedEntry, article: FeedEntry): boolean {
  const a = Date.parse(enclosed.publishedAt);
  const b = Date.parse(article.publishedAt);
  if (Number.isNaN(a) || Number.isNaN(b) || Math.abs(a - b) > TWIN_WINDOW_MS) return false;
  const x = normTitle(enclosed.title);
  const y = normTitle(article.title);
  if (x !== "" && y !== "" && (x.includes(y) || y.includes(x))) return true;
  const tail = titleTail(enclosed.title);
  return tail !== "" && tail === titleTail(article.title);
}

/**
 * The entry link as stored and rendered: http(s) only (the page GET and the digest link both use it), with
 * parentheses percent-encoded so a feed-supplied URL cannot close the Markdown link. Null for any other link.
 */
export function safePostLink(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return url.href.replace(/\(/g, "%28").replace(/\)/g, "%29");
}

interface PostText {
  origin: "feed" | "page";
  complete: boolean;
  text: string;
  detail: string | null;
}

export async function collectBlogs(deps: CollectBlogsDeps): Promise<BlogReport[]> {
  const reports: BlogReport[] = [];
  const budget: PageBudget = { left: PAGE_FETCH_CAP };
  for (const { url } of deps.sources.blogs) {
    try {
      reports.push(await collectFeed(deps, url, budget));
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      deps.log.warn(`${url}: failed: ${reason}`);
      reports.push({ url, status: "failed", reason });
    }
  }
  return reports;
}

async function collectFeed(deps: CollectBlogsDeps, url: string, budget: PageBudget): Promise<BlogReport> {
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
  const { entries: parsedEntries } = parseFeed(got.body);
  // Twin rule: an enclosure item repeating an article of the same feed is dropped, known entries included.
  const articles = parsedEntries.filter((e) => !e.enclosure);
  const entries = parsedEntries.filter((e) => !(e.enclosure && articles.some((a) => isTwin(e, a))));
  const twins = parsedEntries.length - entries.length;

  const empty =
    parsedEntries.length === 0 ? "no entries" : null; // all-skipped is decided after the entry loop
  const current = now();
  // First fetch of a feed: nothing before the previous digest (or 7 days), never older than max_age_days.
  const first = !store.hasSource(url);
  const built = store.latestDigestBuiltAt();
  const sinceDigest = built ? Date.parse(built) : current.getTime() - FIRST_FETCH_DAYS * DAY_MS;
  const cutoff = Math.max(Number.isNaN(sinceDigest) ? 0 : sinceDigest, current.getTime() - maxAge * DAY_MS);

  const report = { added: 0, accepted: 0, tooOld: 0, skipped: 0, incomplete: 0, page: 0 };
  const incompleteLines: string[] = [];
  const rows: { entry: FeedEntry; id: string; old: boolean }[] = [];
  const seen = new Set<string>();
  for (const parsed of entries) {
    const link = safePostLink(parsed.link);
    if (!link || !parsed.publishedAt) {
      report.skipped++;
      continue;
    }
    const entry = { ...parsed, link };
    const id = postId(entry, url);
    if (seen.has(id)) continue;
    seen.add(id);
    const old = first
      ? Date.parse(entry.publishedAt) <= cutoff
      : isTooOld(entry.publishedAt, current, maxAge);
    rows.push({ entry, id, old });
  }
  const emptyReason = empty ?? (entries.length > 0 && report.skipped === entries.length ? `all ${entries.length} entries skipped` : null);
  if (emptyReason) deps.log.warn(`${url}: empty: ${emptyReason}`);
  const known = store.knownIds(rows.map((r) => r.id));

  // Page GETs happen before the transaction: sequential, one attempt per post, never failing the feed.
  const texts = new Map<string, PostText>();
  for (const { entry, id, old } of rows) {
    if (known.has(id) || old) continue;
    let feedText: string | null;
    try {
      feedText = entry.html === null ? null : htmlToText(entry.html);
    } catch {
      feedText = null;
    }
    // A body that gives no text (markup only, or unreadable) is no more complete than a missing one.
    const hasText = feedText !== null && feedText.trim() !== "";
    const feedComplete = hasText && !hasTruncationMarker(feedText ?? "");
    const base = {
      origin: "feed" as const,
      complete: feedComplete,
      text: feedText ?? "",
      detail: feedComplete ? null : !hasText ? "no text in feed" : "feed text truncated",
    };
    if (!isIncompleteFeedText(feedText)) {
      texts.set(id, base);
    } else if (budget.left <= 0) {
      texts.set(id, { ...base, complete: false, detail: "page not tried (cap)" });
    } else {
      budget.left--;
      report.page++;
      const got = await fetchPostText(deps.fetch, entry.link);
      if ("failure" in got) texts.set(id, { ...base, detail: got.failure });
      else if (got.text.length >= base.text.length + PAGE_MIN_GAIN_CHARS) {
        texts.set(id, { origin: "page", complete: true, text: got.text, detail: null });
      } else texts.set(id, { ...base, detail: base.detail ?? "page not longer than feed text" });
    }
  }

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
      const t = texts.get(id)!;
      if (!t.complete) {
        report.incomplete++;
        incompleteLines.push(`post=${id} incomplete detail="${t.detail ?? ""}"`);
      }
      postTexts.insert({ itemId: id, ...t, fetchedAt: current.toISOString() });
    }
  });

  for (const line of incompleteLines) deps.log.info(line);
  deps.log.info(
    `${url}: ${report.added} new (${report.accepted} accepted) too_old=${report.tooOld} skipped=${report.skipped} incomplete=${report.incomplete} page=${report.page} twins=${twins}`,
  );
  return { url, status: "ok", ...report, empty: emptyReason, twins };
}
