import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { BodyTooLargeError, classifyFeedStatus, getBounded } from "./http";
import { htmlToText } from "./text";

const PAGE_TIMEOUT_MS = 15_000;
const PAGE_MAX_BYTES = 2 * 1024 * 1024;
/** Readability falls back to page chrome when there is no article; anything this short is not one. */
const MIN_ARTICLE_CHARS = 80;

/** The article of a post page as paragraph-preserving plain text, or null when no article is found. */
export function extractPageText(html: string): string | null {
  const { document } = parseHTML(html);
  const article = new Readability(document as unknown as Document).parse();
  if (!article?.content) return null;
  const text = htmlToText(article.content);
  return text.length < MIN_ARTICLE_CHARS ? null : text;
}

/** One GET of a post page (15 s, 2 MiB); a failure names its cause and carries no URL. */
export async function fetchPostText(
  fetchImpl: typeof fetch,
  url: string,
): Promise<{ text: string } | { failure: string }> {
  let got;
  try {
    got = await getBounded(fetchImpl, url, { timeoutMs: PAGE_TIMEOUT_MS, maxBytes: PAGE_MAX_BYTES });
  } catch (err) {
    if (err instanceof BodyTooLargeError) return { failure: "page larger than 2 MiB" };
    return { failure: err instanceof Error ? err.message.replace(/^request failed/, "page request failed") : "page request failed" };
  }
  if (classifyFeedStatus(got.status) !== "ok") return { failure: `page answered HTTP ${got.status}` };
  let text: string | null;
  try {
    text = extractPageText(got.body);
  } catch {
    return { failure: "page parse failed" };
  }
  return text === null ? { failure: "no article found in page" } : { text };
}
