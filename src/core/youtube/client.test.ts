import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import { createYouTubeClient, YouTubeError } from "./client";
import { channelsBody, playlistBody, videosBody } from "./doc-shaped-samples";

const KEY = "AIzaSyFAKE-KEY-for-tests_123";

interface Call {
  url: URL;
  init: RequestInit | undefined;
}

function fakeFetch(handler: (url: URL, n: number) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    calls.push({ url, init });
    return handler(url, calls.length);
  }) as typeof fetch;
  return { fn, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function client(handler: Parameters<typeof fakeFetch>[0]) {
  const f = fakeFetch(handler);
  return { api: createYouTubeClient({ apiKey: KEY, fetch: f.fn }), calls: f.calls };
}

async function caught(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error("expected a rejection");
}

describe("YouTube client requests", () => {
  it("resolveHandle calls channels.list with forHandle and returns ids", async () => {
    const { api, calls } = client(() => json(channelsBody("UC123", "UU123")));
    expect(await api.resolveHandle("@foo")).toEqual({ channelId: "UC123", uploadsPlaylistId: "UU123" });
    const u = calls[0].url;
    expect(u.origin + u.pathname).toBe("https://www.googleapis.com/youtube/v3/channels");
    expect(u.searchParams.get("part")).toBe("contentDetails");
    expect(u.searchParams.get("forHandle")).toBe("@foo");
    expect(u.searchParams.get("key")).toBe(KEY);
  });

  it("listUploads calls playlistItems.list with maxResults=50 and reports hasMore", async () => {
    const { api, calls } = client(() =>
      json(playlistBody([{ id: "v1", title: "One", publishedAt: "2026-11-06T10:00:00Z" }], "NEXT")),
    );
    const res = await api.listUploads("UU123");
    expect(res).toEqual({
      videos: [{ id: "v1", title: "One", publishedAt: "2026-11-06T10:00:00Z" }],
      hasMore: true,
    });
    const u = calls[0].url;
    expect(u.pathname).toBe("/youtube/v3/playlistItems");
    expect(u.searchParams.get("part")).toBe("snippet,contentDetails");
    expect(u.searchParams.get("maxResults")).toBe("50");
    expect(u.searchParams.get("playlistId")).toBe("UU123");
  });

  it("prefers contentDetails.videoPublishedAt over snippet.publishedAt", async () => {
    const { api } = client(() =>
      json(
        playlistBody([
          { id: "v1", publishedAt: "2026-11-06T10:00:00Z", videoPublishedAt: "2026-11-05T09:00:00Z" },
          { id: "v2", publishedAt: "2026-11-04T10:00:00Z", videoPublishedAt: null },
        ]),
      ),
    );
    const { videos, hasMore } = await api.listUploads("UU1");
    expect(videos.map((v) => v.publishedAt)).toEqual(["2026-11-05T09:00:00Z", "2026-11-04T10:00:00Z"]);
    expect(hasMore).toBe(false);
  });

  it("lookupVideos calls videos.list and maps durations in seconds", async () => {
    const { api, calls } = client(() =>
      json(videosBody([{ id: "a", duration: "PT15M33S" }, { id: "b", duration: "PT3M" }])),
    );
    const res = await api.lookupVideos(["a", "b"]);
    expect(res.get("a")?.length).toEqual({ seconds: 933 });
    expect(res.get("b")?.length).toEqual({ seconds: 180 });
    const u = calls[0].url;
    expect(u.pathname).toBe("/youtube/v3/videos");
    expect(u.searchParams.get("part")).toBe("contentDetails,snippet");
    expect(u.searchParams.get("id")).toBe("a,b");
  });

  it("lookupVideos maps snippet.defaultAudioLanguage next to the length; absent or blank is null; defaultLanguage is not read", async () => {
    const { api } = client(() =>
      json(
        videosBody([
          { id: "de", duration: "PT10M", audioLanguage: "de", defaultLanguage: "pl" },
          { id: "none", duration: "PT10M", defaultLanguage: "pl" },
          { id: "blank", duration: "PT10M", audioLanguage: "  " },
          { id: "live", duration: "PT10M", live: "live", audioLanguage: "en" },
        ]),
      ),
    );
    const res = await api.lookupVideos(["de", "none", "blank", "live"]);
    expect(res.get("de")).toEqual({ length: { seconds: 600 }, audioLanguage: "de" });
    expect(res.get("none")?.audioLanguage).toBeNull();
    expect(res.get("blank")?.audioLanguage).toBeNull();
    expect(res.get("live")).toEqual({ length: "unknown", audioLanguage: "en" });
  });

  it("51 ids make 2 videos.list calls of 50 and 1", async () => {
    const ids = Array.from({ length: 51 }, (_, i) => `id${i}`);
    const { api, calls } = client((url) =>
      json(videosBody(url.searchParams.get("id")!.split(",").map((id) => ({ id, duration: "PT10M" })))),
    );
    const res = await api.lookupVideos(ids);
    expect(calls.map((c) => c.url.searchParams.get("id")!.split(",").length)).toEqual([50, 1]);
    expect(res.size).toBe(51);
  });

  it("upcoming, live and an unparseable duration are unknown; PT0S is zero; a missing id is absent", async () => {
    const { api } = client(() =>
      json(
        videosBody([
          { id: "up", duration: "P0D", live: "upcoming" },
          { id: "lv", duration: "PT5M", live: "live" },
          { id: "zero", duration: "PT0S" },
          { id: "bad", duration: "15:33" },
        ]),
      ),
    );
    const res = await api.lookupVideos(["up", "lv", "zero", "bad", "gone"]);
    for (const id of ["up", "lv", "bad"]) expect(res.get(id)?.length).toBe("unknown");
    expect(res.has("gone")).toBe(false);
    expect(res.size).toBe(4);
    // A parsed zero of a "none" broadcast is an API fact; decideByLength owns the "unknown" rule.
    expect(res.get("zero")?.length).toEqual({ seconds: 0 });
  });

  it("calls only the googleapis.com v3 host and sets no headers (no User-Agent)", async () => {
    const { api, calls } = client((url) =>
      url.pathname.endsWith("/channels")
        ? json(channelsBody("UC1", "UU1"))
        : url.pathname.endsWith("/playlistItems")
          ? json(playlistBody([{ id: "v", publishedAt: "2026-11-06T10:00:00Z" }]))
          : json(videosBody([{ id: "v", duration: "PT5M" }])),
    );
    await api.resolveHandle("@a");
    await api.listUploads("UU1");
    await api.lookupVideos(["v"]);
    expect(calls).toHaveLength(3);
    for (const c of calls) {
      expect(c.url.origin).toBe("https://www.googleapis.com");
      expect(c.url.pathname.startsWith("/youtube/v3/")).toBe(true);
      expect(c.init?.headers).toBeUndefined();
      expect(c.init?.signal).toBeDefined();
    }
  });
});

describe("YouTube client failures", () => {
  it("non-2xx throws YouTubeError with status and the API reason", async () => {
    const { api } = client(() =>
      json({ error: { code: 403, message: "x", errors: [{ reason: "quotaExceeded" }] } }, 403),
    );
    const err = await caught(api.listUploads("UU1"));
    expect(err).toBeInstanceOf(YouTubeError);
    expect((err as YouTubeError).status).toBe(403);
    expect((err as YouTubeError).reason).toBe("quotaExceeded");
  });

  it("a network error throws YouTubeError", async () => {
    const { api } = client(() => {
      throw new TypeError("fetch failed");
    });
    const err = await caught(api.resolveHandle("@a"));
    expect(err).toBeInstanceOf(YouTubeError);
    expect((err as YouTubeError).status).toBeNull();
  });

  it("a shape mismatch throws YouTubeError", async () => {
    const { api } = client(() => json({ items: [{ nope: true }] }));
    const err = await caught(api.listUploads("UU1"));
    expect(err).toBeInstanceOf(YouTubeError);
    expect((err as YouTubeError).reason).toBe("bad_response");
  });

  it("a 2xx with empty items and no pageInfo is empty_uploads, not an empty list", async () => {
    const { api } = client(() => json({ items: [] }));
    const err = await caught(api.listUploads("UU1"));
    expect((err as YouTubeError).reason).toBe("empty_uploads");
  });

  it("empty items with totalResults > 0 is empty_uploads", async () => {
    const { api } = client(() => json({ items: [], pageInfo: { totalResults: 3, resultsPerPage: 50 } }));
    const err = await caught(api.listUploads("UU1"));
    expect((err as YouTubeError).reason).toBe("empty_uploads");
  });

  it("totalResults 0 is a legitimately empty channel, with items absent or []", async () => {
    for (const body of [
      { pageInfo: { totalResults: 0, resultsPerPage: 50 } },
      { items: [], pageInfo: { totalResults: 0, resultsPerPage: 50 } },
    ]) {
      const { api } = client(() => json(body));
      expect(await api.listUploads("UU1")).toEqual({ videos: [], hasMore: false });
    }
  });

  it("lookupVideos leaves an id missing from the response out of the map", async () => {
    const { api } = client(() => json(videosBody([{ id: "a", duration: "PT10M" }])));
    const res = await api.lookupVideos(["a", "b"]);
    expect([...res.keys()]).toEqual(["a"]);
  });

  describe("a malformed date is bad_response", () => {
    const cases = [
      ["publishedAt", "garbage"],
      ["publishedAt", ""],
      ["publishedAt", "2026-11-06T12:00:00+01:00"],
      ["videoPublishedAt", "garbage"],
      ["videoPublishedAt", ""],
      ["videoPublishedAt", "2026-11-06T12:00:00+01:00"],
    ] as const;
    it.each(cases)("%s = %j", async (field, value) => {
      const video =
        field === "publishedAt"
          ? { id: "v", publishedAt: value, videoPublishedAt: null }
          : { id: "v", publishedAt: "2026-11-06T12:00:00Z", videoPublishedAt: value };
      const { api } = client(() => json(playlistBody([video])));
      const err = await caught(api.listUploads("UU1"));
      expect(err).toBeInstanceOf(YouTubeError);
      expect((err as YouTubeError).reason).toBe("bad_response");
    });

    it("accepts the recorded Z form, with and without milliseconds", async () => {
      const { api } = client(() =>
        json(
          playlistBody([
            { id: "a", publishedAt: "2026-11-06T12:00:00Z" },
            { id: "b", publishedAt: "2026-11-06T12:00:00.123Z" },
          ]),
        ),
      );
      const { videos } = await api.listUploads("UU1");
      expect(videos.map((v) => v.id)).toEqual(["a", "b"]);
    });
  });

  it("an empty forHandle result names the handle", async () => {
    const { api } = client(() => json({ kind: "youtube#channelListResponse" }));
    const err = await caught(api.resolveHandle("@ghost"));
    expect(err).toBeInstanceOf(YouTubeError);
    expect((err as YouTubeError).message).toContain("@ghost");
  });
});

describe("YouTube client lookupChannel", () => {
  const body = channelsBody("UC1", "UU1", { customUrl: "@one", videoCount: "42" });

  it.each([
    [{ handle: "@one" }, "forHandle", "@one"],
    [{ id: "UC1" }, "id", "UC1"],
    [{ username: "one" }, "forUsername", "one"],
  ])("sends exactly one filter for %j", async (by, param, value) => {
    const { api, calls } = client(() => json(body));
    await api.lookupChannel(by);
    const p = calls[0].url.searchParams;
    expect(calls[0].url.pathname).toMatch(/\/channels$/);
    expect(p.get("part")).toBe("snippet,contentDetails,statistics");
    expect(p.get(param)).toBe(value);
    expect([...p.keys()].filter((k) => ["forHandle", "id", "forUsername"].includes(k))).toEqual([param]);
  });

  it("returns ids, customUrl and a numeric videoCount", async () => {
    const { api } = client(() => json(body));
    expect(await api.lookupChannel({ id: "UC1" })).toEqual({
      channelId: "UC1",
      uploadsPlaylistId: "UU1",
      customUrl: "@one",
      videoCount: 42,
    });
  });

  it("leaves customUrl and videoCount undefined when absent", async () => {
    const { api } = client(() => json(channelsBody("UC1", "UU1")));
    const info = await api.lookupChannel({ id: "UC1" });
    expect(info.customUrl).toBeUndefined();
    expect(info.videoCount).toBeUndefined();
  });

  it("throws channel_not_found naming the input on an empty answer", async () => {
    const { api } = client(() => json({ kind: "youtube#channelListResponse", pageInfo: { totalResults: 0 } }));
    const err = (await caught(api.lookupChannel({ handle: "@ghost" }))) as YouTubeError;
    expect(err).toBeInstanceOf(YouTubeError);
    expect(err.reason).toBe("channel_not_found");
    expect(err.message).toContain("@ghost");
  });
});

describe("YouTube client key redaction (Risk #7)", () => {
  it("a key with a space and ~ is redacted in both encoded forms", async () => {
    const odd = "AIza key~with space";
    const urlForm = new URLSearchParams({ k: odd }).toString().slice(2);
    expect(urlForm).not.toBe(encodeURIComponent(odd)); // the two encodings differ
    const f = fakeFetch((url) => {
      throw new TypeError(`fetch failed: ${url.href}`);
    });
    const api = createYouTubeClient({ apiKey: odd, fetch: f.fn });
    expect(f.calls.length).toBe(0);
    const err = (await caught(api.listUploads("UU1"))) as YouTubeError;
    expect(f.calls[0].url.href).toContain(urlForm); // the fake really leaks it
    for (const form of [odd, urlForm, encodeURIComponent(odd)]) {
      expect(err.message).not.toContain(form);
      expect(inspect(err, { depth: 10 })).not.toContain(form);
    }
  });

  function expectNoKey(err: unknown) {
    expect(err).toBeInstanceOf(YouTubeError);
    const e = err as YouTubeError;
    expect(e.message).not.toContain(KEY);
    expect(inspect(e, { depth: 10 })).not.toContain(KEY);
    expect(inspect(e, { depth: 10 })).not.toContain(encodeURIComponent(KEY));
    expect(JSON.stringify(e)).not.toContain(KEY);
    expect("cause" in e).toBe(false);
  }

  it("a transport error containing the full URL is redacted", async () => {
    const { api, calls } = client((url) => {
      throw new TypeError(`fetch failed: ${url.href}`);
    });
    const err = await caught(api.listUploads("UU1"));
    // Meta-check: the fake really leaks the key into the raw error.
    expect(calls[0].url.href).toContain(KEY);
    expectNoKey(err);
  });

  it("an error body echoing the key is redacted", async () => {
    const { api } = client(() =>
      json({ error: { code: 400, message: `bad key=${KEY}`, errors: [{ reason: `invalid ${KEY}` }] } }, 400),
    );
    expectNoKey(await caught(api.resolveHandle("@a")));
  });
  it("a transport failure names the transport code", async () => {
    const { api } = client(() => {
      throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND", syscall: "getaddrinfo" } });
    });
    const err = await caught(api.listUploads("UU1"));
    expect((err as YouTubeError).message).toContain("ENOTFOUND");
    expectNoKey(err);
  });

  it("a key inside a cause message is redacted", async () => {
    const { api } = client((url) => {
      throw new TypeError("fetch failed", { cause: new Error(`connect failed ${url.href}`) });
    });
    const err = await caught(api.listUploads("UU1"));
    expectNoKey(err);
    expect((err as YouTubeError).message).toContain("connect failed");
  });
});
