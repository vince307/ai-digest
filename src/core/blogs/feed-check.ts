import { BlockedAddressError } from "./guarded-fetch";
import { classifyFeedStatus, readBody, transportTags, USER_AGENT } from "./http";

export type FeedCheck = { status: "feed" } | { status: "refused"; reason: string };

const TIMEOUT_MS = 15_000;
const MAX_BYTES = 64 * 1024;
const NOT_FEED = "not an RSS/Atom feed; give the feed URL";
const ROOTS = new Set(["rss", "feed", "rdf:RDF"]);

/**
 * Add-time check that a URL serves an RSS/Atom feed: reads only the head of the body
 * and looks at the root element. Parsing the feed stays with the collector.
 * Throws a body-free message on transport failure or timeout.
 */
export async function checkFeed(fetchImpl: typeof fetch, url: string): Promise<FeedCheck> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      redirect: "follow",
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    // A refusal by the address guard is not a transport failure: the caller reports it as such.
    if (err instanceof BlockedAddressError) throw err;
    throw new Error(`feed request failed (${transportTags(err)})`);
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    // A temporary answer must not read as a permanent refusal: the caller may try again later.
    if (classifyFeedStatus(res.status) === "transient") {
      throw new Error(`feed request answered HTTP ${res.status} (temporary; try again later)`);
    }
    return { status: "refused", reason: `feed request answered HTTP ${res.status}` };
  }
  let head: string;
  try {
    head = await readBody(res, MAX_BYTES, "truncate");
  } catch {
    throw new Error("feed request failed (body read)");
  }
  return ROOTS.has(rootElement(head)) ? { status: "feed" } : { status: "refused", reason: NOT_FEED };
}

function rootElement(text: string): string {
  const cleaned = text
    .replace(/^﻿/, "")
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!DOCTYPE[^>]*>/gi, "")
    .trimStart();
  return /^<([A-Za-z][\w:.-]*)/.exec(cleaned)?.[1] ?? "";
}
