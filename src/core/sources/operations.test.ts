import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { createServer as createNetServer, type AddressInfo } from "node:net";
import { BlockedAddressError, createGuardedFetch } from "../blogs/guarded-fetch";
import { checkFeed } from "../blogs/feed-check";
import { channelsBody } from "../youtube/doc-shaped-samples";
import { addSource, removeSource, type SourceOpsDeps } from "./operations";

const KEY = "AIzaSyFAKE-KEY-for-operations_123";
const SOURCES = `# top comment
youtube:
  - handle: "@t3dotgg"   # keep me
  - handle: "@other"
blogs:
  - url: "https://www.example.com/feed/"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;
const RSS = '<?xml version="1.0"?><rss version="2.0"><channel><title>x</title></channel></rss>';
const CHANNELS: Record<string, { id: string; uploads: string; customUrl?: string; videoCount?: string } | "http500"> = {
  "@newguy": { id: "UCnew", uploads: "UUnew", customUrl: "@newguy", videoCount: "10" },
  "@t3dotgg": { id: "UCt3", uploads: "UUt3", customUrl: "@t3dotgg", videoCount: "400" },
  "@other": { id: "UCother", uploads: "UUother", customUrl: "@other", videoCount: "5" },
  "@empty": { id: "UCempty", uploads: "UUempty", customUrl: "@empty", videoCount: "0" },
  "@broken": "http500",
};

let root: string;
let ytCalls: string[];
let feedCalls: string[];
let onFeed: (() => void) | undefined;

const ytFetch = (async (input: string | URL | Request) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  ytCalls.push(url.href);
  const key = (url.searchParams.get("forHandle") ?? url.searchParams.get("id") ?? url.searchParams.get("forUsername"))!;
  const channel = CHANNELS[key.toLowerCase()];
  if (channel === "http500") return new Response("{}", { status: 500 });
  if (!channel) return new Response(JSON.stringify({ kind: "youtube#channelListResponse" }));
  return new Response(JSON.stringify(channelsBody(channel.id, channel.uploads, { customUrl: channel.customUrl, videoCount: channel.videoCount })));
}) as typeof fetch;

const feedFetch = (async (input: string | URL | Request) => {
  feedCalls.push(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  onFeed?.();
  return new Response(RSS, { status: 200 });
}) as typeof fetch;

const never = (async () => {
  throw new Error("network must not be called");
}) as typeof fetch;

const seedPath = () => join(root, "sources.yaml");
const storePath = () => join(root, "data", "sources.yaml");
const dataFiles = () => (existsSync(join(root, "data")) ? readdirSync(join(root, "data")).filter((f) => f !== "channels.json") : []);
const deps = (over: Partial<SourceOpsDeps> = {}): SourceOpsDeps => ({
  root,
  env: { YOUTUBE_API_KEY: KEY },
  fetch: ytFetch,
  feedFetch,
  lock: { waitMs: 60 },
  ...over,
});

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "sources-ops-"));
  writeFileSync(seedPath(), SOURCES);
  ytCalls = [];
  feedCalls = [];
  onFeed = undefined;
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("addSource", () => {
  it("adds a blog, seeds the store from the root file and leaves the root file alone", async () => {
    const r = await addSource(deps(), "https://blog.test/feed");
    expect(r).toEqual({ status: "added", kind: "blog", key: "https://blog.test/feed", warnings: [] });
    expect(readFileSync(storePath(), "utf8")).toContain("# keep me");
    expect(readFileSync(storePath(), "utf8")).toContain('"https://blog.test/feed"');
    expect(readFileSync(seedPath(), "utf8")).toBe(SOURCES);
    expect(dataFiles()).toEqual(["sources.yaml"]);
  });

  it("adds a channel and caches its ids", async () => {
    const r = await addSource(deps(), "@newguy");
    expect(r).toEqual({ status: "added", kind: "channel", key: "@newguy", channelId: "UCnew", warnings: [] });
    expect(readFileSync(storePath(), "utf8")).toContain('"@newguy"');
    expect(JSON.parse(readFileSync(join(root, "data", "channels.json"), "utf8"))["@newguy"].channelId).toBe("UCnew");
  });

  it("refuses a blog duplicate before any network and creates nothing under data/", async () => {
    const r = await addSource(deps({ feedFetch: never }), "http://example.com/feed");
    expect(r).toMatchObject({ status: "refused", kind: "blog", reason: "duplicate" });
    expect(dataFiles()).toEqual([]);
  });

  it("gates a channel on the key before any network", async () => {
    const r = await addSource(deps({ env: {}, fetch: never }), "@newguy");
    expect(r).toEqual({ status: "unavailable", kind: "channel", reason: "no_key" });
    expect(dataFiles()).toEqual([]);
  });

  it("refuses an input that is not a source", async () => {
    expect(await addSource(deps({ fetch: never, feedFetch: never }), "not a url")).toMatchObject({ status: "refused", kind: "unknown", reason: "invalid_input" });
    expect(await addSource(deps({ fetch: never, feedFetch: never }), "https://www.youtube.com/c/foo")).toMatchObject({ status: "refused", reason: "not_channel" });
    expect(dataFiles()).toEqual([]);
  });

  it("refuses an HTML page as not_feed and a missing channel as channel_not_found", async () => {
    const html = (async () => new Response("<html></html>", { status: 200 })) as typeof fetch;
    expect(await addSource(deps({ feedFetch: html }), "https://simonwillison.net/")).toMatchObject({ status: "refused", reason: "not_feed" });
    expect(await addSource(deps(), "@ghost")).toMatchObject({ status: "refused", reason: "channel_not_found" });
    expect(dataFiles()).toEqual([]);
  });

  it("a blocked feed destination is refused as blocked_address, not temporary, and writes nothing", async () => {
    const blocked = (async () => {
      throw new BlockedAddressError();
    }) as typeof fetch;
    const r = await addSource(deps({ feedFetch: blocked }), "https://internal.test/feed");
    expect(r).toMatchObject({ status: "refused", kind: "blog", reason: "blocked_address" });
    expect(JSON.stringify(r)).not.toContain("internal.test");
    expect(dataFiles()).toEqual([]);
  });

  it("the default feed transport is the guarded one: a loopback literal never reaches the server", async () => {
    const hits: string[] = [];
    const server = createServer((req, res) => {
      hits.push(req.url ?? "");
      res.end(RSS);
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    try {
      const withoutFeed: SourceOpsDeps = { ...deps(), feedFetch: undefined };
      const r = await addSource(withoutFeed, `http://127.0.0.1:${(server.address() as AddressInfo).port}/feed`);
      expect(r).toMatchObject({ status: "refused", reason: "blocked_address" });
      expect(hits).toEqual([]);
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it("reports a transport failure as temporary", async () => {
    const down = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    expect(await addSource(deps({ feedFetch: down }), "https://down.test/feed")).toMatchObject({ status: "temporary", kind: "blog" });
    expect(await addSource(deps({ fetch: down }), "@newguy")).toMatchObject({ status: "temporary", kind: "channel" });
    expect(dataFiles()).toEqual([]);
  });

  it.each([
    ["ENOTFOUND", "dns"],
    ["EAI_AGAIN", "dns"],
    ["ETIMEDOUT", "timeout"],
    ["ECONNREFUSED", "refused"],
    ["ECONNRESET", "reset"],
    ["CERT_HAS_EXPIRED", "tls"],
    ["EWHATEVER", "other"],
  ])("a blog feed failing with %s is temporary with cause=%s", async (code, cause) => {
    const down = (async () => {
      throw Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error("x https://secret.test"), { code }) });
    }) as typeof fetch;
    const r = await addSource(deps({ feedFetch: down }), "https://down.test/feed");
    expect(r).toMatchObject({ status: "temporary", kind: "blog", cause });
  });

  describe("through the production guarded transport", () => {
    const localLookup = ((_h: string, options: { all?: boolean }, cb: (...a: unknown[]) => void) =>
      options.all ? cb(null, [{ address: "127.0.0.1", family: 4 }]) : cb(null, "127.0.0.1", 4)) as never;
    const stubLookup = (code: string) =>
      ((_h: string, _o: unknown, cb: (e: Error) => void) =>
        cb(Object.assign(new Error("getaddrinfo " + code + " h"), { code, syscall: "getaddrinfo" }))) as never;
    const guarded = (lookup: never) => createGuardedFetch({ isBlocked: () => false, lookup });

    it.each(["ENOTFOUND", "EAI_AGAIN"])("%s from the resolver is temporary with cause=dns", async (code) => {
      const r = await addSource(deps({ feedFetch: guarded(stubLookup(code)) }), "https://down.test/feed");
      expect(r).toMatchObject({ status: "temporary", kind: "blog", cause: "dns" });
    });

    it("a closed local port is temporary with cause=refused", async () => {
      const probe = createServer();
      await new Promise<void>((r) => probe.listen(0, "127.0.0.1", r));
      const port = (probe.address() as AddressInfo).port;
      await new Promise<void>((r) => probe.close(() => r()));
      const r = await addSource(deps({ feedFetch: guarded(localLookup) }), `http://down.test:${port}/feed`);
      expect(r).toMatchObject({ status: "temporary", kind: "blog", cause: "refused" });
    });

    it("a server destroying the socket is temporary with cause=reset", async () => {
      const server = createNetServer((sock) => sock.destroy());
      await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
      try {
        const port = (server.address() as AddressInfo).port;
        const r = await addSource(deps({ feedFetch: guarded(localLookup) }), `http://down.test:${port}/feed`);
        expect(r).toMatchObject({ status: "temporary", kind: "blog", cause: "reset" });
      } finally {
        await new Promise<void>((r) => server.close(() => r()));
      }
    });

    it("a raw level-0 certificate error is temporary with cause=tls", async () => {
      const expired = (async () => {
        throw Object.assign(new Error("certificate has expired"), { code: "CERT_HAS_EXPIRED" });
      }) as typeof fetch;
      const r = await addSource(deps({ feedFetch: expired }), "https://down.test/feed");
      expect(r).toMatchObject({ status: "temporary", kind: "blog", cause: "tls" });
    });

    it("checkFeed names the code and syscall of an ENOTFOUND in its message", async () => {
      await expect(checkFeed(guarded(stubLookup("ENOTFOUND")), "https://down.test/feed")).rejects.toThrow(
        /^feed request failed \(Error ENOTFOUND getaddrinfo\)$/,
      );
    });
  });

  it("a feed answering HTTP 503 is temporary with cause=http_503", async () => {
    const busy = (async () => new Response("", { status: 503 })) as typeof fetch;
    expect(await addSource(deps({ feedFetch: busy }), "https://down.test/feed")).toMatchObject({ status: "temporary", kind: "blog", cause: "http_503" });
  });

  it("failed results carry the caught error (for a name and code tail) and still no key in the detail", async () => {
    writeFileSync(seedPath(), "youtube: nope\n");
    const r = await addSource(deps(), "@newguy");
    expect(r.status).toBe("failed");
    expect((r as { error?: unknown }).error).toBeInstanceOf(Error);
    expect((r as { detail: string }).detail).not.toContain(KEY);
  });

  it("refuses the same handle in another case and an alias of an existing handle", async () => {
    expect(await addSource(deps(), "@T3DOTGG")).toMatchObject({ status: "refused", reason: "duplicate" });
    CHANNELS["@aliased"] = { id: "UCt3", uploads: "UUt3", customUrl: "@aliased", videoCount: "1" };
    expect(await addSource(deps(), "@aliased")).toMatchObject({ status: "refused", reason: "alias" });
    delete CHANNELS["@aliased"];
    expect(dataFiles()).toEqual([]);
  });

  it("AS-4: an unresolvable existing handle is a success with duplicate_check_incomplete", async () => {
    writeFileSync(seedPath(), SOURCES.replace('"@other"', '"@broken"'));
    const r = await addSource(deps(), "@newguy");
    expect(r).toEqual({ status: "added", kind: "channel", key: "@newguy", channelId: "UCnew", warnings: ["duplicate_check_incomplete"] });
  });

  it("warns no_videos for a zero-upload channel", async () => {
    expect(await addSource(deps(), "@empty")).toMatchObject({ status: "added", warnings: ["no_videos"] });
  });

  it("warns cache_not_updated when the handle cache cannot be written", async () => {
    mkdirSync(join(root, "data"));
    mkdirSync(join(root, "data", "channels.json"));
    expect(await addSource(deps(), "@newguy")).toMatchObject({ status: "added", warnings: ["cache_not_updated"] });
  });

  it("AS-5: a concurrent edit between the check and the write is kept", async () => {
    onFeed = () => {
      mkdirSync(join(root, "data"), { recursive: true });
      writeFileSync(storePath(), SOURCES.replace('  - url: "https://www.example.com/feed/"', '  - url: "https://www.example.com/feed/"\n  - url: "https://other.test/feed"'));
    };
    expect(await addSource(deps(), "https://blog.test/feed")).toMatchObject({ status: "added" });
    const text = readFileSync(storePath(), "utf8");
    expect(text).toContain("https://other.test/feed");
    expect(text).toContain("https://blog.test/feed");
  });

  it("AS-5: a duplicate that appears between the check and the write is refused", async () => {
    onFeed = () => {
      mkdirSync(join(root, "data"), { recursive: true });
      writeFileSync(storePath(), SOURCES.replace('  - url: "https://www.example.com/feed/"', '  - url: "https://www.example.com/feed/"\n  - url: "https://blog.test/feed"'));
    };
    expect(await addSource(deps(), "https://blog.test/feed")).toMatchObject({ status: "refused", reason: "duplicate" });
    expect(readFileSync(storePath(), "utf8").match(/blog\.test/g)).toHaveLength(1);
  });

  it("AS-10: a store that breaks between the check and the write is failed, never refused", async () => {
    onFeed = () => {
      mkdirSync(join(root, "data"), { recursive: true });
      writeFileSync(storePath(), "youtube: [\n");
    };
    const r = await addSource(deps(), "https://blog.test/feed");
    expect(r.status).toBe("failed");
    expect(readFileSync(storePath(), "utf8")).toBe("youtube: [\n");
  });

  it("an invalid store is failed and its error names no key", async () => {
    writeFileSync(seedPath(), "youtube: nope\n");
    const r = await addSource(deps(), "@newguy");
    expect(r.status).toBe("failed");
    expect(JSON.stringify(r)).not.toContain(KEY);
    expect(dataFiles()).toEqual([]);
  });

  it("answers busy when the lock is held and writes nothing", async () => {
    mkdirSync(join(root, "data"));
    writeFileSync(join(root, "data", "sources.yaml.lock"), "other");
    expect(await addSource(deps(), "https://blog.test/feed")).toEqual({ status: "busy" });
    expect(dataFiles()).toEqual(["sources.yaml.lock"]);
  });

  it("holds no lock while the network is called", async () => {
    let lockDuringFeed = true;
    onFeed = () => {
      lockDuringFeed = existsSync(join(root, "data", "sources.yaml.lock"));
    };
    await addSource(deps(), "https://blog.test/feed");
    expect(lockDuringFeed).toBe(false);
  });
});

describe("removeSource", () => {
  it("removes a handle with no network, seeding the store and leaving the root file alone", async () => {
    const r = await removeSource(deps({ fetch: never, feedFetch: never }), "@OTHER");
    expect(r).toEqual({ status: "removed", kind: "channel", key: "@other" });
    expect(readFileSync(storePath(), "utf8")).not.toContain("@other");
    expect(readFileSync(storePath(), "utf8")).toContain("# keep me");
    expect(readFileSync(seedPath(), "utf8")).toBe(SOURCES);
  });

  it("removes a blog by a normalised URL", async () => {
    const r = await removeSource(deps({ fetch: never, feedFetch: never }), "http://example.com/feed");
    expect(r).toEqual({ status: "removed", kind: "blog", key: "https://www.example.com/feed/" });
  });

  it("refuses what is not listed, the last channel and a bad input, creating nothing", async () => {
    expect(await removeSource(deps(), "@zzz")).toEqual({ status: "refused", reason: "not_listed" });
    expect(await removeSource(deps(), "https://www.youtube.com/watch?v=x")).toEqual({ status: "refused", reason: "invalid_input" });
    writeFileSync(seedPath(), SOURCES.replace('  - handle: "@other"\n', ""));
    expect(await removeSource(deps(), "@t3dotgg")).toEqual({ status: "refused", reason: "last_channel" });
    expect(dataFiles()).toEqual([]);
  });

  it("answers busy and failed without writing", async () => {
    mkdirSync(join(root, "data"));
    writeFileSync(join(root, "data", "sources.yaml.lock"), "other");
    expect(await removeSource(deps(), "@other")).toEqual({ status: "busy" });
    rmSync(join(root, "data", "sources.yaml.lock"));
    writeFileSync(seedPath(), "youtube: [\n");
    expect((await removeSource(deps(), "@other")).status).toBe("failed");
    expect(dataFiles()).toEqual([]);
  });
});
