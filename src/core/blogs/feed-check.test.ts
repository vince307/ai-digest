import { describe, expect, it } from "vitest";
import { checkFeed } from "./feed-check";
import { BlockedAddressError } from "./guarded-fetch";

const NOT_FEED = "not an RSS/Atom feed; give the feed URL";
const URL_ = "https://blog.example/feed";

function fakeFetch(body: string | ReadableStream<Uint8Array>, status = 200): typeof fetch {
  return (async () => new Response(body, { status })) as typeof fetch;
}

describe("checkFeed", () => {
  it("accepts RSS with an XML declaration and a stylesheet PI", async () => {
    const body = `<?xml version="1.0"?>\n<?xml-stylesheet href="x.xsl" type="text/xsl"?>\n<rss version="2.0"><channel/></rss>`;
    expect(await checkFeed(fakeFetch(body), URL_)).toEqual({ status: "feed" });
  });

  it("accepts Atom with a BOM and a leading comment", async () => {
    const body = `﻿<?xml version="1.0"?><!-- generated --><feed xmlns="http://www.w3.org/2005/Atom"></feed>`;
    expect(await checkFeed(fakeFetch(body), URL_)).toEqual({ status: "feed" });
  });

  it("accepts RDF", async () => {
    const body = `<?xml version="1.0"?><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"></rdf:RDF>`;
    expect(await checkFeed(fakeFetch(body), URL_)).toEqual({ status: "feed" });
  });

  it("refuses an HTML page", async () => {
    const body = `<!DOCTYPE html><html><head></head><body>hi</body></html>`;
    expect(await checkFeed(fakeFetch(body), URL_)).toEqual({ status: "refused", reason: NOT_FEED });
  });

  it("refuses an empty 200 and JSON", async () => {
    expect(await checkFeed(fakeFetch(""), URL_)).toEqual({ status: "refused", reason: NOT_FEED });
    expect(await checkFeed(fakeFetch(`{"a":1}`), URL_)).toEqual({ status: "refused", reason: NOT_FEED });
  });

  it("refuses a 404 naming the status", async () => {
    const result = await checkFeed(fakeFetch("nope", 404), URL_);
    expect(result.status).toBe("refused");
    expect(result.status === "refused" && result.reason).toContain("404");
  });

  it("reads at most 64 KiB and cancels the stream", async () => {
    let pulled = 0;
    let cancelled = false;
    const chunk = new TextEncoder().encode("<rss>" + "x".repeat(32 * 1024));
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(chunk);
      },
      cancel() {
        cancelled = true;
      },
    });
    expect(await checkFeed(fakeFetch(stream), URL_)).toEqual({ status: "feed" });
    expect(cancelled).toBe(true);
    expect(pulled).toBeLessThanOrEqual(4);
  });

  it("throws a message without the body on transport failure", async () => {
    const failing = (async () => {
      throw new Error("connect ECONNREFUSED secret-body");
    }) as typeof fetch;
    await expect(checkFeed(failing, URL_)).rejects.toThrow(/feed request failed/);
    await expect(checkFeed(failing, URL_)).rejects.not.toThrow(/secret-body/);
  });
});

describe("checkFeed transport errors", () => {
  it("names the transport code but no body text", async () => {
    const failing = (async () => {
      throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND", syscall: "getaddrinfo" } });
    }) as unknown as typeof fetch;
    await expect(checkFeed(failing, URL_)).rejects.toThrow(/ENOTFOUND/);
  });
});

describe("checkFeed: temporary answers (AS-6)", () => {
  it.each([503, 429, 403, 408, 502])("throws on HTTP %i so a retry is possible", async (status) => {
    await expect(checkFeed(fakeFetch("later", status), URL_)).rejects.toThrow(
      `feed request answered HTTP ${status} (temporary; try again later)`,
    );
  });

  it.each([404, 410, 401])("still refuses HTTP %i", async (status) => {
    const result = await checkFeed(fakeFetch("gone", status), URL_);
    expect(result).toEqual({ status: "refused", reason: `feed request answered HTTP ${status}` });
  });

  it("rethrows a BlockedAddressError unchanged, not as a transport failure", async () => {
    const blocked = new BlockedAddressError();
    const refusing = (async () => {
      throw blocked;
    }) as typeof fetch;
    await expect(checkFeed(refusing, URL_)).rejects.toBe(blocked);
  });
});
