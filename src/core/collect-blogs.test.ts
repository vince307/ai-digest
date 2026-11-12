import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectBlogs, type BlogReport, type CollectBlogsDeps } from "./collect-blogs";
import type { Sources } from "./config/sources";
import { createItemStore } from "./db/items";
import { openDatabase, type Db } from "./db/open";
import { createPostTextStore } from "./db/post-texts";
import { POST_ID } from "./transcripts/types";

const NOW = new Date("2026-11-12T06:00:00Z");
const ATOM = "https://atom.example/feed";
const RSS = "https://rss.example/feed";
const PAID = "https://paid.example/feed";
const fixture = (name: string) => readFileSync(new URL(`./blogs/recordings/${name}`, import.meta.url), "utf8");
const BODIES: Record<string, string> = {
  [ATOM]: fixture("atom-blog.xml"),
  [RSS]: fixture("rss-blog.xml"),
  [PAID]: fixture("rss-paid.xml"),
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
    expect(ok(r)).toMatchObject({ added: 4, accepted: 3, tooOld: 1, skipped: 0, page: 0 });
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

describe("collectBlogs: requests", () => {
  it("sends a User-Agent naming the project and follows redirects", async () => {
    await run([ATOM]);
    const init = calls[0].init as RequestInit;
    expect(new Headers(init.headers).get("user-agent")).toMatch(/ai-digest/i);
    expect(init.redirect).toBe("follow");
  });
});
