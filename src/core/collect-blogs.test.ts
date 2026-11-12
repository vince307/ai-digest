import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readability } from "@mozilla/readability";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectBlogs, postId, type BlogReport, type CollectBlogsDeps } from "./collect-blogs";
import type { Sources } from "./config/sources";
import { createItemStore } from "./db/items";
import { openDatabase, type Db } from "./db/open";
import { createPostTextStore } from "./db/post-texts";
import { POST_ID } from "./transcripts/types";

const NOW = new Date("2026-11-12T06:00:00Z");
const ATOM = "https://atom.example/feed";
const RSS = "https://rss.example/feed";
const PAID = "https://paid.example/feed";
const TWINS = "https://twins.example/feed";
const fixture = (name: string) => readFileSync(new URL(`./blogs/recordings/${name}`, import.meta.url), "utf8");
const BODIES: Record<string, string> = {
  [ATOM]: fixture("atom-blog.xml"),
  [RSS]: fixture("rss-blog.xml"),
  [PAID]: fixture("rss-paid.xml"),
  [TWINS]: fixture("rss-twins.xml"),
};

let dir: string;
let db: Db;
let responses: Record<string, () => Response>;
let calls: { url: string; init?: RequestInit }[];
let warnings: string[];

const fetchFake = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  calls.push({ url, init });
  const make = responses[url];
  if (!make) throw new Error(`unexpected GET ${url}`);
  return make();
}) as typeof fetch;

const sources = (urls: string[], maxAge = 10): Sources => ({
  youtube: [{ handle: "@x" }],
  blogs: urls.map((url) => ({ url })),
  filters: { min_duration_sec: 180, max_age_days: maxAge },
});

function run(urls: string[], over: Partial<CollectBlogsDeps> = {}, maxAge = 10): Promise<BlogReport[]> {
  return collectBlogs({
    sources: sources(urls, maxAge),
    fetch: fetchFake,
    store: createItemStore(db),
    postTexts: createPostTextStore(db),
    now: () => NOW,
    log: { info() {}, warn: (m) => warnings.push(m) },
    ...over,
  });
}

const ok = (r: BlogReport) => {
  if (r.status !== "ok") throw new Error(`feed failed: ${r.reason}`);
  return r;
};
const rows = (sql: string) => db.prepare(sql).all();

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "collect-blogs-"));
  db = openDatabase(join(dir, "t.db"));
  calls = [];
  warnings = [];
  responses = Object.fromEntries(Object.entries(BODIES).map(([u, b]) => [u, () => new Response(b, { status: 200 })]));
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("collectBlogs: first fetch of a feed", () => {
  it("with no digest accepts what is within 7 days and stores the rest too_old without text", async () => {
    const [r] = await run([ATOM]);
    expect(ok(r)).toMatchObject({ added: 4, accepted: 3, tooOld: 1, skipped: 0, page: 1 });
    expect(rows("SELECT title, filter_status, kind, source_id FROM items ORDER BY published_at DESC")).toEqual([
      { title: "Long entry", filter_status: "accepted", kind: "post", source_id: ATOM },
      { title: "Link item", filter_status: "accepted", kind: "post", source_id: ATOM },
      { title: "Updated only", filter_status: "accepted", kind: "post", source_id: ATOM },
      { title: "Old entry", filter_status: "too_old", kind: "post", source_id: ATOM },
    ]);
    expect(rows("SELECT count(*) AS n FROM post_texts")).toEqual([{ n: 3 }]);
  });

  it("with a previous digest accepts only posts after its built_at", async () => {
    db.prepare("INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W45', 'p', 'c', '2026-11-10T00:00:00Z')").run();
    const [r] = await run([ATOM]);
    expect(ok(r)).toMatchObject({ added: 4, accepted: 2, tooOld: 2 });
  });

  it("never goes back further than max_age_days, even with an old digest", async () => {
    db.prepare("INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W30', 'p', 'c', '2026-07-01T00:00:00Z')").run();
    const [r] = await run([ATOM], {}, 3);
    expect(ok(r)).toMatchObject({ accepted: 2, tooOld: 2 });
  });
});

describe("collectBlogs: later fetches", () => {
  it("ignores known ids and accepts a new entry within max_age_days", async () => {
    await run([ATOM]);
    const again = ok((await run([ATOM]))[0]);
    expect(again.added).toBe(0);
    const extra = `<entry><id>https://atom.example/new/</id><title>New</title><link href="https://atom.example/new/"/><published>2026-11-03T09:00:00+00:00</published><summary type="html">&lt;p&gt;short&lt;/p&gt;</summary></entry>`;
    responses[ATOM] = () => new Response(BODIES[ATOM].replace("</feed>", `${extra}</feed>`), { status: 200 });
    const third = ok((await run([ATOM]))[0]);
    expect(third).toMatchObject({ added: 1, accepted: 1 });
  });

  it("still applies max_age_days on a later fetch", async () => {
    await run([ATOM]);
    const extra = `<entry><id>https://atom.example/older/</id><title>Older</title><link href="https://atom.example/older/"/><published>2026-10-20T09:00:00+00:00</published><summary type="html">&lt;p&gt;x&lt;/p&gt;</summary></entry>`;
    responses[ATOM] = () => new Response(BODIES[ATOM].replace("</feed>", `${extra}</feed>`), { status: 200 });
    expect(ok((await run([ATOM]))[0])).toMatchObject({ added: 1, accepted: 0, tooOld: 1 });
  });
});

describe("collectBlogs: entries and ids", () => {
  it("skips entries without a link or a date and counts them", async () => {
    const r = ok((await run([PAID]))[0]);
    expect(r).toMatchObject({ added: 2, skipped: 2 });
  });

  it("derives post-<16 hex> from sha256(guid || link), stable across runs", async () => {
    await run([ATOM]);
    const [row] = rows("SELECT id, url FROM items WHERE title = 'Long entry'") as { id: string; url: string }[];
    const guid = "https://atom.example/2026/Nov/11/long-entry/";
    expect(row.id).toMatch(POST_ID);
    expect(row.id).toBe(`post-${createHash("sha256").update(guid || row.url).digest("hex").slice(0, 16)}`);
    expect(row.url).toBe(guid);
  });

  it("flags feed text that is truncated or missing as complete = 0 and counts it", async () => {
    const r = ok((await run([PAID]))[0]);
    expect(r.incomplete).toBe(1);
    expect(rows("SELECT i.title, p.origin, p.complete FROM post_texts p JOIN items i ON i.id = p.item_id ORDER BY i.title")).toEqual([
      { title: "Free post", origin: "feed", complete: 1 },
      { title: "Paid post", origin: "feed", complete: 0 },
    ]);
  });

  it("keeps a short post with no truncation marker complete", async () => {
    await run([ATOM]);
    expect(rows("SELECT p.complete, p.chars FROM post_texts p JOIN items i ON i.id = p.item_id WHERE i.title = 'Link item'")).toEqual([
      { complete: 1, chars: "A short note linking to something, with no truncation marker.".length },
    ]);
  });
});

describe("collectBlogs: failures", () => {
  it.each([
    [503, "HTTP 503, transient"],
    [404, "HTTP 404"],
  ])("a %i answer fails that feed: %s", async (status, reason) => {
    responses[ATOM] = () => new Response("nope", { status });
    const [r] = await run([ATOM]);
    expect(r).toEqual({ url: ATOM, status: "failed", reason });
    expect(rows("SELECT count(*) AS n FROM items")).toEqual([{ n: 0 }]);
  });

  it("fails a feed that is not a feed, a body over 5 MiB and a thrown transport error", async () => {
    responses[ATOM] = () => new Response("<html><body>hi</body></html>", { status: 200 });
    responses[RSS] = () => new Response("a".repeat(5 * 1024 * 1024 + 1), { status: 200 });
    delete responses[PAID];
    const reports = await run([ATOM, RSS, PAID]);
    expect(reports[0]).toMatchObject({ status: "failed" });
    expect((reports[0] as { reason: string }).reason).toMatch(/not an RSS\/Atom feed/);
    expect(reports[1]).toEqual({ url: RSS, status: "failed", reason: "feed larger than 5 MiB" });
    expect(reports[2]).toMatchObject({ status: "failed" });
    expect(rows("SELECT count(*) AS n FROM items")).toEqual([{ n: 0 }]);
  });

  it("one failing feed does not stop the others", async () => {
    responses[ATOM] = () => new Response("x", { status: 500 });
    const reports = await run([ATOM, PAID]);
    expect(reports.map((r) => r.status)).toEqual(["failed", "ok"]);
    expect(rows(`SELECT count(*) AS n FROM items WHERE source_id = '${PAID}'`)).toEqual([{ n: 2 }]);
  });
});

describe("collectBlogs: empty feeds", () => {
  const RSS_NO_CHANNEL = `<?xml version="1.0"?><rss version="2.0"></rss>`;
  const ALL_SKIPPED = `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>
    <item><title>No link</title><pubDate>Wed, 11 Nov 2026 10:00:00 GMT</pubDate></item>
    <item><title>No date</title><link>https://skip.example/a</link></item></channel></rss>`;

  it("reports an rss without a channel as ok with empty: no entries, and warns", async () => {
    responses[ATOM] = () => new Response(RSS_NO_CHANNEL, { status: 200 });
    const r = ok((await run([ATOM]))[0]);
    expect(r.empty).toBe("no entries");
    expect(warnings).toContain(`${ATOM}: empty: no entries`);
  });

  it("reports a feed whose entries are all skipped as empty with the count", async () => {
    responses[ATOM] = () => new Response(ALL_SKIPPED, { status: 200 });
    const r = ok((await run([ATOM]))[0]);
    expect(r.empty).toBe("all 2 entries skipped");
  });

  it("reports a normal feed with empty: null", async () => {
    expect(ok((await run([ATOM]))[0]).empty).toBeNull();
  });
});

describe("collectBlogs: requests", () => {
  it("sends a User-Agent naming the project and follows redirects", async () => {
    await run([ATOM]);
    const init = calls[0].init as RequestInit;
    expect(new Headers(init.headers).get("user-agent")).toMatch(/ai-digest/i);
    expect(init.redirect).toBe("follow");
  });
});

describe("collectBlogs: page fallback", () => {
  const ARTICLE = fixture("page-article.html");
  const PAYWALL = fixture("page-paywall.html");
  const feedOf = (items: string) =>
    `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>T</title>${items}</channel></rss>`;
  const item = (n: number, body: string) =>
    `<item><title>Post ${n}</title><link>https://rss.example/p/${n}</link><guid>g-${n}</guid><pubDate>Wed, 11 Nov 2026 0${n % 10}:00:00 GMT</pubDate>${body}</item>`;
  const excerpt = (n: number) => item(n, "<description>A short excerpt.</description>");
  const pageCalls = () => calls.filter((c) => c.url.startsWith("https://rss.example/p/") || c.url.startsWith("https://rss2.example/p/"));
  const postRow = (title: string) =>
    rows(
      `SELECT p.origin, p.complete, p.detail, p.chars FROM post_texts p JOIN items i ON i.id = p.item_id WHERE i.title = '${title}'`,
    )[0];

  it("replaces an excerpt with the article from the post page", async () => {
    responses[RSS] = () => new Response(feedOf(excerpt(1)), { status: 200 });
    responses["https://rss.example/p/1"] = () => new Response(ARTICLE, { status: 200 });
    const [r] = await run([RSS]);
    expect(ok(r)).toMatchObject({ accepted: 1, incomplete: 0, page: 1 });
    expect(postRow("Post 1")).toMatchObject({ origin: "page", complete: 1, detail: null });
  });

  it("keeps the feed text and complete = 0 when the page is a paywall", async () => {
    responses[PAID] = () =>
      new Response(
        feedOf(
          item(
            2,
            `<description><![CDATA[<p>${"Neutral article sentence p0 about a tool, its settings and a small example. ".repeat(3)}<a href="x">Read more</a></p>]]></description>`,
          ),
        ),
        { status: 200 },
      );
    responses["https://rss.example/p/2"] = () => new Response(PAYWALL, { status: 200 });
    const [r] = await run([PAID]);
    expect(ok(r)).toMatchObject({ incomplete: 1, page: 1 });
    expect(postRow("Post 2")).toMatchObject({ origin: "feed", complete: 0 });
  });

  it("keeps the feed text and the feed ok when the page fails", async () => {
    responses[RSS] = () => new Response(feedOf(excerpt(1) + excerpt(2) + excerpt(3)), { status: 200 });
    responses["https://rss.example/p/1"] = () => new Response("", { status: 503 });
    responses["https://rss.example/p/2"] = () => {
      throw new TypeError("fetch failed");
    };
    responses["https://rss.example/p/3"] = () => new Response("x".repeat(2 * 1024 * 1024 + 10), { status: 200 });
    const [r] = await run([RSS]);
    expect(ok(r)).toMatchObject({ added: 3, accepted: 3, page: 3 });
    expect(postRow("Post 1")).toMatchObject({ origin: "feed", detail: "page answered HTTP 503" });
    expect((postRow("Post 2") as { detail: string }).detail).toMatch(/^page request failed/);
    expect(postRow("Post 3")).toMatchObject({ detail: "page larger than 2 MiB" });
  });

  it("makes no page GET for a complete feed text or a too_old entry", async () => {
    responses[ATOM] = () => new Response(BODIES[ATOM], { status: 200 });
    responses[PAID] = () => new Response(BODIES[PAID], { status: 200 });
    await run([PAID]);
    const free = pageCalls().length + calls.filter((c) => c.url === "https://paid.example/p/free").length;
    expect(calls.some((c) => c.url === "https://paid.example/p/free")).toBe(false);
    expect(free).toBe(0);
    calls.length = 0;
    const old = `<item><title>Old</title><link>https://rss.example/p/9</link><guid>g-9</guid><pubDate>Mon, 01 Jun 2026 00:00:00 GMT</pubDate><description>x</description></item>`;
    responses[RSS] = () => new Response(feedOf(old), { status: 200 });
    await run([RSS]);
    expect(pageCalls()).toEqual([]);
  });

  it("makes at most PAGE_FETCH_CAP page GETs per run across feeds", async () => {
    const RSS2 = "https://rss2.example/feed";
    const mk = (base: string, from: number, to: number) =>
      feedOf(
        Array.from({ length: to - from + 1 }, (_, k) => excerpt(from + k).replaceAll("https://rss.example", base)).join(""),
      );
    responses[RSS] = () => new Response(mk("https://rss.example", 1, 6), { status: 200 });
    responses[RSS2] = () => new Response(mk("https://rss2.example", 11, 16), { status: 200 });
    for (const n of [1, 2, 3, 4, 5, 6]) responses[`https://rss.example/p/${n}`] = () => new Response(ARTICLE);
    for (const n of [11, 12, 13, 14, 15, 16]) responses[`https://rss2.example/p/${n}`] = () => new Response(ARTICLE);
    const reports = await run([RSS, RSS2]);
    expect(pageCalls()).toHaveLength(10);
    expect(reports.map((r) => ok(r).page)).toEqual([6, 4]);
    expect(rows("SELECT count(*) AS n FROM post_texts WHERE detail = 'page not tried (cap)' AND complete = 0 AND origin = 'feed'")).toEqual([{ n: 2 }]);
  });
});

describe("collectBlogs: untrusted entries (impl review)", () => {
  const feedOf = (items: string) => `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>${items}</channel></rss>`;
  const item = (title: string, link: string, body: string) =>
    `<item><title>${title}</title><link>${link}</link><guid>g-${title}</guid><pubDate>Wed, 11 Nov 2026 05:00:00 GMT</pubDate>${body}</item>`;
  const long = `<description>${"Neutral sentence. ".repeat(60)}</description>`;

  it("skips a link that is not http(s) and stores a link with parentheses or spaces percent-encoded", async () => {
    responses[RSS] = () =>
      new Response(
        feedOf(
          item("Script", "javascript:alert(1)", long) +
            item("Ftp", "ftp://rss.example/x", long) +
            item("Parens", "https://rss.example/p/a b) [x](https://evil.example", long),
        ),
        { status: 200 },
      );
    const r = ok((await run([RSS]))[0]);
    expect(r).toMatchObject({ added: 1, accepted: 1, skipped: 2, page: 0 });
    expect(rows("SELECT title, url FROM items")).toEqual([
      { title: "Parens", url: "https://rss.example/p/a%20b%29%20[x]%28https://evil.example" },
    ]);
  });

  it("stores a body with no text whose page failed as complete = 0", async () => {
    responses[RSS] = () => new Response(feedOf(item("Image", "https://rss.example/p/img", `<description>&lt;img src="x.png"&gt;</description>`)), { status: 200 });
    responses["https://rss.example/p/img"] = () => new Response("", { status: 503 });
    const r = ok((await run([RSS]))[0]);
    expect(r).toMatchObject({ accepted: 1, incomplete: 1, page: 1 });
    expect(rows("SELECT complete, chars, detail FROM post_texts")).toEqual([{ complete: 0, chars: 0, detail: "page answered HTTP 503" }]);
  });

  it("keeps the feed ok when the page parser throws", async () => {
    const spy = vi.spyOn(Readability.prototype, "parse").mockImplementation(() => {
      throw new Error("odd markup");
    });
    try {
      responses[RSS] = () => new Response(feedOf(item("Odd", "https://rss.example/p/odd", "<description>A short excerpt.</description>")), { status: 200 });
      responses["https://rss.example/p/odd"] = () => new Response("<html><body><p>x</p></body></html>", { status: 200 });
      const r = ok((await run([RSS]))[0]);
      expect(r).toMatchObject({ accepted: 1, page: 1 });
      expect(rows("SELECT origin, detail FROM post_texts")).toEqual([{ origin: "feed", detail: "page parse failed" }]);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("collectBlogs: podcast twins (#3)", () => {
  const infos = (): { lines: string[]; log: CollectBlogsDeps["log"] } => {
    const lines: string[] = [];
    return { lines, log: { info: (m) => lines.push(m), warn: (m) => warnings.push(m) } };
  };

  it("drops an enclosure item that has a matching article, keeps the others, counts twins", async () => {
    const { lines, log } = infos();
    const r = ok((await run([TWINS], { log }))[0]);
    expect(r).toMatchObject({ added: 5, accepted: 5, skipped: 0, empty: null });
    expect(r).toHaveProperty("twins", 2);
    expect(rows("SELECT title FROM items ORDER BY title")).toEqual([
      { title: "Building Things - Bob Guest, CTO of Org" },
      { title: "Distant Talk - Cy Guest" },
      { title: "Distant Talk - Cy Guest" },
      { title: "Standalone episode" },
      { title: "Stanford Way — Ada Guest, Org" },
    ]);
    expect(lines.at(-1)).toMatch(/ twins=2$/);
  });

  it("drops a twin even when the article is already known from an earlier run", async () => {
    await run([TWINS]);
    const r = ok((await run([TWINS]))[0]);
    expect(r).toMatchObject({ added: 0 });
    expect(r).toHaveProperty("twins", 2);
  });
});

describe("postId (#10)", () => {
  it("keeps the id of an http(s) guid and of a urn guid exactly as stored today", () => {
    expect(postId({ guid: "https://x.example/p/1", link: "https://x.example/p/1" }, TWINS)).toBe("post-8e2c99e82868c910");
    expect(postId({ guid: "urn:twins:a1", link: "https://twins.example/p/stanford-way" }, TWINS)).toBe("post-0bca645045724764");
    expect(postId({ guid: "", link: "https://x.example/p/1" }, "https://other.example/f")).toBe("post-8e2c99e82868c910");
  });

  it("scopes a guid that is not a URL by the feed URL", () => {
    const a = postId({ guid: "1", link: "https://a.example/p/1" }, "https://feed-a.example/f");
    const b = postId({ guid: "1", link: "https://b.example/p/1" }, "https://feed-b.example/f");
    expect(a).toBe("post-2c5556e27804920e");
    expect(b).toBe("post-23cc5b51f0ff5ebe");
  });
});

describe("collectBlogs: incomplete detail line (OB-7)", () => {
  it("prints post=<id> incomplete detail once per newly stored incomplete post, before the feed line", async () => {
    const lines: string[] = [];
    const log = { info: (m: string) => lines.push(m), warn: (m: string) => warnings.push(m) };
    await run([PAID], { log });
    const bad = rows("SELECT i.id, p.detail FROM post_texts p JOIN items i ON i.id = p.item_id WHERE p.complete = 0") as { id: string; detail: string }[];
    expect(bad).toHaveLength(1);
    const detailLines = lines.filter((l) => l.startsWith("post="));
    expect(detailLines).toEqual([`post=${bad[0].id} incomplete detail="${bad[0].detail}"`]);
    expect(lines.findIndex((l) => l.startsWith("post="))).toBeLessThan(lines.findIndex((l) => l.startsWith(`${PAID}:`)));
    lines.length = 0;
    await run([PAID], { log });
    expect(lines.filter((l) => l.startsWith("post="))).toEqual([]);
  });

  it("prints nothing for complete or too_old posts", async () => {
    const lines: string[] = [];
    await run([ATOM], { log: { info: (m) => lines.push(m), warn() {} } });
    const bad = rows("SELECT count(*) AS n FROM post_texts WHERE complete = 0") as { n: number }[];
    expect(lines.filter((l) => l.startsWith("post=")).length).toBe(bad[0].n);
    expect(rows("SELECT count(*) AS n FROM items WHERE filter_status = 'too_old'")).toEqual([{ n: 1 }]);
  });
});
