import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseFeed } from "./feed";

const fixture = (name: string) => readFileSync(new URL(`./recordings/${name}`, import.meta.url), "utf8");

describe("parseFeed: Atom", () => {
  const feed = parseFeed(fixture("atom-blog.xml"));

  it("reads the title and every entry", () => {
    expect(feed.title).toBe("Example Atom Blog");
    expect(feed.entries).toHaveLength(4);
  });

  it("maps id, title, alternate link, published date and summary html", () => {
    const e = feed.entries[0];
    expect(e.guid).toBe("https://atom.example/2026/Nov/11/long-entry/");
    expect(e.title).toBe("Long entry");
    expect(e.link).toBe("https://atom.example/2026/Nov/11/long-entry/");
    expect(e.publishedAt).toBe("2026-11-11T09:00:00.000Z");
    expect(e.html?.startsWith("<p>Neutral filler sentence a0")).toBe(true);
  });

  it("takes the alternate link, not the first one", () => {
    expect(feed.entries[1].link).toBe("https://atom.example/2026/Nov/10/link-item/");
  });

  it("falls back to updated for the date and to content for the body", () => {
    const e = feed.entries[2];
    expect(e.publishedAt).toBe("2026-11-08T09:00:00.000Z");
    expect(e.html?.startsWith("<p>Neutral filler sentence c0")).toBe(true);
  });
});

describe("parseFeed: RSS", () => {
  const feed = parseFeed(fixture("rss-blog.xml"));

  it("takes the guid text when the tag has attributes, prefers content:encoded, reads CDATA", () => {
    const e = feed.entries[0];
    expect(e.guid).toBe("post_guid_attr_1");
    expect(e.link).toBe("https://rss.example/p/guid-attr");
    expect(e.publishedAt).toBe("2026-11-11T08:00:00.000Z");
    expect(e.html?.startsWith("<p>Neutral filler sentence r0")).toBe(true);
    expect(e.html).not.toContain("Teaser only");
  });

  it("keeps a podcast twin as its own entry", () => {
    expect(feed.entries[1].guid).toBe("pod_ep_twin_1");
  });

  it("uses description when there is no content:encoded and decodes the markup once", () => {
    const e = feed.entries[2];
    expect(e.guid).toBe("https://rss.example/p/entities");
    expect(e.html).toContain("Fish &amp; chips &lt;tag&gt;");
  });

  it("returns an empty body, link and date for what the entry lacks", () => {
    const paid = parseFeed(fixture("rss-paid.xml")).entries;
    expect(paid[1].html).toContain("Read more");
    expect(paid[2].link).toBe("");
    expect(paid[3].publishedAt).toBe("");
    expect(paid[3].html).toBe("text");
  });

  it("gives a null body for an entry with no body field", () => {
    const xml = `<rss version="2.0"><channel><title>t</title><item><title>x</title><link>https://a.example/x</link><guid>g</guid><pubDate>Mon, 09 Nov 2026 08:00:00 GMT</pubDate></item></channel></rss>`;
    expect(parseFeed(xml).entries[0].html).toBeNull();
  });
});

describe("parseFeed: not a feed", () => {
  it("throws on an HTML page and on a foreign XML root", () => {
    expect(() => parseFeed("<html><body>hi</body></html>")).toThrow(/not an RSS\/Atom feed/);
    expect(() => parseFeed(`<?xml version="1.0"?><sitemap><url/></sitemap>`)).toThrow(/not an RSS\/Atom feed/);
  });
});

describe("parseFeed: character references (impl review)", () => {
  it("decodes numeric character references in titles and links", () => {
    const xml = `<rss version="2.0"><channel><title>t</title><item><title>It&#8217;s &#x2014; &amp; more</title><link>https://a.example/x?a=1&#38;b=2</link><guid>g</guid><pubDate>Mon, 09 Nov 2026 08:00:00 GMT</pubDate></item></channel></rss>`;
    const [e] = parseFeed(xml).entries;
    expect(e.title).toBe("It\u2019s \u2014 & more");
    expect(e.link).toBe("https://a.example/x?a=1&b=2");
  });
});

describe("parseFeed: enclosure flag", () => {
  it("is true for an RSS item with an <enclosure> and false otherwise", () => {
    const entries = parseFeed(fixture("rss-twins.xml")).entries;
    expect(entries.map((e) => e.enclosure)).toEqual([false, true, false, true, true, false, true]);
    expect(parseFeed(fixture("rss-blog.xml")).entries.every((e) => e.enclosure === false)).toBe(true);
  });

  it("is true for an Atom link rel=\"enclosure\" and false for an alternate link", () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><title>t</title>
      <entry><id>a</id><title>x</title><link href="https://a.example/x"/><link rel="enclosure" href="https://a.example/x.mp3"/><published>2026-11-09T08:00:00Z</published></entry>
      <entry><id>b</id><title>y</title><link rel="alternate" href="https://a.example/y"/><published>2026-11-09T08:00:00Z</published></entry></feed>`;
    expect(parseFeed(xml).entries.map((e) => e.enclosure)).toEqual([true, false]);
  });
});
