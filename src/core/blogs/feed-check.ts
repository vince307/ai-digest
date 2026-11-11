import { causeChain } from "../fatal";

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
    res = await fetchImpl(url, { redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    // Name, code and syscall only: never a message, which may carry the URL.
    const levels = causeChain(err);
    const tags = [levels[0]?.name ?? "error", ...levels.slice(1).flatMap((l) => [l.code, l.syscall])].filter(Boolean);
    throw new Error(`feed request failed (${tags.join(" ")})`);
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    return { status: "refused", reason: `feed request answered HTTP ${res.status}` };
  }
  const head = await readHead(res);
  return ROOTS.has(rootElement(head)) ? { status: "feed" } : { status: "refused", reason: NOT_FEED };
}

async function readHead(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
  } catch {
    throw new Error("feed request failed (body read)");
  } finally {
    await reader.cancel().catch(() => {});
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(all.subarray(0, MAX_BYTES));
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
