import { XMLParser } from "fast-xml-parser";

export interface FeedEntry {
  guid: string;
  title: string;
  link: string;
  /** ISO 8601, or "" when the entry carries no parseable date. */
  publishedAt: string;
  /** The body markup as the feed carries it; null when the entry has no body field. */
  html: string | null;
  /** The entry carries an audio/media enclosure (RSS `<enclosure>`, Atom `link rel="enclosure"`). */
  enclosure: boolean;
}

export const NOT_A_FEED = "not an RSS/Atom feed";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  isArray: (name) => name === "entry" || name === "item" || name === "link",
});

type Node = Record<string, unknown>;

/** XML numeric character references (`&#8217;`, `&#x2014;`), which the parser leaves undecoded with htmlEntities off. */
function decodeCharRefs(text: string): string {
  return text.replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (ref, n: string) => {
    const code = n[0] === "x" || n[0] === "X" ? parseInt(n.slice(1), 16) : parseInt(n, 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ref;
  });
}

/** Text of a tag: a plain string, or the `#text` of a tag that carries attributes. */
function str(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return str(value[0]);
  if (typeof value === "object" && value !== null) return str((value as Node)["#text"]);
  return "";
}

function iso(...candidates: unknown[]): string {
  for (const c of candidates) {
    const text = str(c);
    const ms = text ? Date.parse(text) : NaN;
    if (!Number.isNaN(ms)) return new Date(ms).toISOString();
  }
  return "";
}

function body(...candidates: unknown[]): string | null {
  for (const c of candidates) {
    const text = str(c);
    if (text.trim() !== "") return text;
  }
  return null;
}

function atomLink(links: unknown): string {
  const list = (Array.isArray(links) ? links : []) as Node[];
  const pick = list.find((l) => l["@_rel"] === undefined || l["@_rel"] === "alternate") ?? list[0];
  return typeof pick?.["@_href"] === "string" ? decodeCharRefs(pick["@_href"]) : "";
}

function atomEntry(e: Node): FeedEntry {
  const link = atomLink(e.link);
  return {
    guid: str(e.id) || link,
    title: decodeCharRefs(str(e.title)),
    link,
    publishedAt: iso(e.published, e.updated),
    html: body(e.content, e.summary),
    enclosure: ((Array.isArray(e.link) ? e.link : []) as Node[]).some((l) => l["@_rel"] === "enclosure"),
  };
}

function rssItem(e: Node): FeedEntry {
  const link = decodeCharRefs((Array.isArray(e.link) ? str(e.link[0]) : str(e.link)).trim());
  return {
    guid: str(e.guid) || link,
    title: decodeCharRefs(str(e.title)),
    link,
    publishedAt: iso(e.pubDate, e["dc:date"]),
    html: body(e["content:encoded"], e.description),
    enclosure: e.enclosure !== undefined,
  };
}

/** Maps an RSS 2.0, RDF or Atom document to entries; throws when the root is none of them. */
export function parseFeed(xml: string): { title: string; entries: FeedEntry[] } {
  let doc: Node;
  try {
    doc = parser.parse(xml) as Node;
  } catch {
    throw new Error(NOT_A_FEED);
  }
  const rss = doc.rss as Node | undefined;
  if (rss && typeof rss === "object") {
    const channel = (rss.channel ?? {}) as Node;
    return { title: str(channel.title), entries: ((channel.item ?? []) as Node[]).map(rssItem) };
  }
  const atom = doc.feed as Node | undefined;
  if (atom && typeof atom === "object") {
    return { title: str(atom.title), entries: ((atom.entry ?? []) as Node[]).map(atomEntry) };
  }
  const rdf = doc["rdf:RDF"] as Node | undefined;
  if (rdf && typeof rdf === "object") {
    return { title: str((rdf.channel as Node | undefined)?.title), entries: ((rdf.item ?? []) as Node[]).map(rssItem) };
  }
  throw new Error(NOT_A_FEED);
}
