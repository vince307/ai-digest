import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runAddSource, type RunAddSourceDeps } from "./run-add-source";
import { channelsBody } from "./youtube/doc-shaped-samples";

const KEY = "AIzaSyFAKE-KEY-for-add-source_123";
const ID_BY_CHANNEL = `UC${"a".repeat(22)}`;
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

type Channel = { id: string; uploads: string; customUrl?: string; videoCount?: string } | "missing" | "http500";
const CHANNELS: Record<string, Channel> = {
  "@newguy": { id: "UCnew", uploads: "UUnew", customUrl: "@newguy", videoCount: "10" },
  "@theo": { id: "UCt3", uploads: "UUt3", customUrl: "@theo", videoCount: "400" },
  "@t3dotgg": { id: "UCt3", uploads: "UUt3", customUrl: "@t3dotgg", videoCount: "400" },
  "@other": { id: "UCother", uploads: "UUother", customUrl: "@other", videoCount: "5" },
  [ID_BY_CHANNEL]: { id: ID_BY_CHANNEL, uploads: "UUby", customUrl: "@bychannel", videoCount: "3" },
  legacy: { id: "UClegacy", uploads: "UUlegacy", customUrl: "@legacy", videoCount: "3" },
  "@nocustom": { id: "UCnocustom", uploads: "UUnocustom", videoCount: "3" },
  "@empty": { id: "UCempty", uploads: "UUempty", customUrl: "@empty", videoCount: "0" },
  "@ghost": "missing",
  "@broken": "http500",
};
let FRESH_T3: Channel | undefined;

let dir: string;
let out: string[];
let err: string[];
let urls: string[];
let feeds: Record<string, { status: number; body: string } | "throw">;

const fetchFake = (async (input: string | URL | Request) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  urls.push(url.href);
  if (url.hostname === "www.googleapis.com") {
    const q = url.searchParams;
    const key = (q.get("forHandle") ?? q.get("id") ?? q.get("forUsername"))!;
    const channel = key.toLowerCase() === "@t3dotgg" && FRESH_T3 ? FRESH_T3 : CHANNELS[key.toLowerCase()] ?? CHANNELS[key];
    if (channel === "http500") return new Response("{}", { status: 500 });
    if (!channel || channel === "missing") return new Response(JSON.stringify({ kind: "youtube#channelListResponse" }));
    return new Response(
      JSON.stringify(channelsBody(channel.id, channel.uploads, { customUrl: channel.customUrl, videoCount: channel.videoCount })),
    );
  }
  const feed = feeds[url.href];
  if (feed === "throw") throw new TypeError("fetch failed");
  if (!feed) return new Response("<html><body>hi</body></html>", { status: 200 });
  return new Response(feed.body, { status: feed.status });
}) as typeof fetch;

const sourcesPath = () => join(dir, "sources.yaml");
const storePath = () => join(dir, "data", "sources.yaml");
const cachePath = () => join(dir, "data", "channels.json");
const readCache = () => JSON.parse(readFileSync(cachePath(), "utf8")) as Record<string, { channelId: string; uploadsPlaylistId: string }>;
const seedCache = (c: object) => {
  mkdirSync(join(dir, "data"), { recursive: true });
  writeFileSync(cachePath(), JSON.stringify(c));
};

function deps(over: Partial<RunAddSourceDeps> = {}): RunAddSourceDeps {
  return { root: dir, env: { YOUTUBE_API_KEY: KEY }, fetch: fetchFake, feedFetch: fetchFake, out: (l) => out.push(l), err: (l) => err.push(l), ...over };
}

function expectSourcesUntouched() {
  expect(readFileSync(sourcesPath(), "utf8")).toBe(SOURCES);
  expect(existsSync(storePath())).toBe(false);
  const all = [...readdirSync(dir), ...(readdirSync(join(dir, "data"), { withFileTypes: false }).map((f) => `data/${f}`) as string[])];
  expect(all.filter((f) => f.endsWith(".tmp"))).toEqual([]);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "add-source-"));
  mkdirSync(join(dir, "data"));
  writeFileSync(sourcesPath(), SOURCES);
  out = [];
  err = [];
  urls = [];
  feeds = {};
  FRESH_T3 = undefined;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("runAddSource: store", () => {
  it("seeds data/sources.yaml from the root file and leaves the root file byte-identical", async () => {
    expect(await runAddSource(deps(), "https://www.youtube.com/@newguy")).toBe(0);
    expect(readFileSync(storePath(), "utf8")).toContain("# keep me");
    expect(readFileSync(sourcesPath(), "utf8")).toBe(SOURCES);
  });

  it("edits the data store when it exists, not the root file", async () => {
    writeFileSync(storePath(), SOURCES.replace('"@other"', '"@stored"'));
    expect(await runAddSource(deps(), "@newguy")).toBe(0);
    const text = readFileSync(storePath(), "utf8");
    expect(text).toContain('"@stored"');
    expect(text).toContain('"@newguy"');
    expect(readFileSync(sourcesPath(), "utf8")).toBe(SOURCES);
  });
});

describe("runAddSource: YouTube", () => {
  it("adds an @handle URL, keeps comments, caches the ids", async () => {
    const code = await runAddSource(deps(), "https://www.youtube.com/@newguy");
    expect(code).toBe(0);
    const text = readFileSync(storePath(), "utf8");
    expect(text).toContain('  - handle: "@newguy"');
    expect(text).toContain("# top comment");
    expect(text).toContain("# keep me");
    expect(readCache()["@newguy"]).toEqual({ channelId: "UCnew", uploadsPlaylistId: "UUnew" });
    expect(out.join("\n")).toContain("Added @newguy (channel UCnew)");
  });

  it("stores a /channel/ URL as the channel's customUrl", async () => {
    expect(await runAddSource(deps(), `https://www.youtube.com/channel/${ID_BY_CHANNEL}`)).toBe(0);
    expect(readFileSync(storePath(), "utf8")).toContain('"@bychannel"');
    expect(readCache()["@bychannel"]?.channelId).toBe(ID_BY_CHANNEL);
  });

  it("stores a /user/ URL as the channel's customUrl", async () => {
    expect(await runAddSource(deps(), "https://www.youtube.com/user/legacy")).toBe(0);
    expect(readFileSync(storePath(), "utf8")).toContain('"@legacy"');
  });

  it("refuses the same handle in another case and refreshes the existing cache entry", async () => {
    seedCache({ "@t3dotgg": { channelId: "UCstale", uploadsPlaylistId: "UUstale" } });
    FRESH_T3 = { id: "UCfresh", uploads: "UUfresh", customUrl: "@t3dotgg", videoCount: "1" };
    const code = await runAddSource(deps(), "@T3DOTGG");
    expect(code).toBe(1);
    expect(err.join("\n")).toContain("@t3dotgg");
    expect(readCache()["@t3dotgg"]).toEqual({ channelId: "UCfresh", uploadsPlaylistId: "UUfresh" });
    expectSourcesUntouched();
  });

  it("refuses an alias of an existing handle (same channel id) naming the existing one", async () => {
    seedCache({ "@t3dotgg": { channelId: "UCt3", uploadsPlaylistId: "UUt3" } });
    const code = await runAddSource(deps(), "https://www.youtube.com/@theo");
    expect(code).toBe(1);
    expect(err.join("\n")).toContain("already in sources.yaml as @t3dotgg");
    expectSourcesUntouched();
  });

  it("resolves and caches an uncached existing handle during the comparison", async () => {
    const code = await runAddSource(deps(), "@newguy");
    expect(code).toBe(0);
    const cache = readCache();
    expect(cache["@t3dotgg"]).toEqual({ channelId: "UCt3", uploadsPlaylistId: "UUt3" });
    expect(cache["@other"]).toEqual({ channelId: "UCother", uploadsPlaylistId: "UUother" });
  });

  it("warns about an existing handle that fails to resolve and still adds", async () => {
    writeFileSync(sourcesPath(), SOURCES.replace('"@other"', '"@broken"'));
    const code = await runAddSource(deps(), "@newguy");
    expect(code).toBe(0);
    expect(err.join("\n")).toContain("duplicate check incomplete");
    expect(out.join("\n")).toContain("Added @newguy");
    expect(readFileSync(storePath(), "utf8")).toContain('"@newguy"');
  });

  it("refuses an unknown channel with exit 1", async () => {
    expect(await runAddSource(deps(), "@ghost")).toBe(1);
    expect(err.join("\n")).toContain("@ghost");
    expectSourcesUntouched();
  });

  it("refuses a /c/ URL without any fetch", async () => {
    expect(await runAddSource(deps(), "https://www.youtube.com/c/foo")).toBe(1);
    expect(urls).toEqual([]);
    expectSourcesUntouched();
  });

  it("refuses when the channel has no customUrl to store", async () => {
    // reached through a channel id whose lookup returns no customUrl
    CHANNELS[`UC${"b".repeat(22)}`] = { id: `UC${"b".repeat(22)}`, uploads: "UUb" };
    expect(await runAddSource(deps(), `https://www.youtube.com/channel/UC${"b".repeat(22)}`)).toBe(1);
    expect(err.join("\n")).toContain("customUrl");
    expectSourcesUntouched();
  });

  it("refuses a handle the schema rejects", async () => {
    CHANNELS["@zażółć"] = { id: "UCz", uploads: "UUz", customUrl: "@zażółć" };
    expect(await runAddSource(deps(), "@zażółć")).toBe(1);
    expectSourcesUntouched();
  });

  it("adds a zero-upload channel with a warning", async () => {
    expect(await runAddSource(deps(), "@empty")).toBe(0);
    expect(err.join("\n")).toMatch(/no videos|0 videos|zero/i);
    expect(readFileSync(storePath(), "utf8")).toContain('"@empty"');
  });

  it("exits 2 without a key and makes no request", async () => {
    expect(await runAddSource(deps({ env: {} }), "@newguy")).toBe(2);
    expect(err.join("\n")).toContain("YOUTUBE_API_KEY");
    expect(urls).toEqual([]);
    expectSourcesUntouched();
  });

  it("exits 2 on another API failure and never prints the key", async () => {
    CHANNELS["@boom"] = "http500";
    expect(await runAddSource(deps(), "@boom")).toBe(2);
    expect(err.join("\n")).not.toContain(KEY);
    expectSourcesUntouched();
  });

  it("warns and still exits 0 when the post-write cache write fails", async () => {
    mkdirSync(cachePath());
    const code = await runAddSource(deps(), "@newguy");
    expect(code).toBe(0);
    expect(err.length).toBeGreaterThan(0);
    expect(readFileSync(storePath(), "utf8")).toContain('"@newguy"');
  });
});

describe("runAddSource: blogs and input", () => {
  it("adds a feed without a key, stored as given", async () => {
    feeds["https://blog.test/feed"] = { status: 200, body: RSS };
    const code = await runAddSource(deps({ env: {} }), "https://blog.test/feed");
    expect(code).toBe(0);
    expect(readFileSync(storePath(), "utf8")).toContain("https://blog.test/feed");
    expect(out.join("\n")).toContain("Added blog https://blog.test/feed");
  });

  it("refuses an HTML page with exit 1", async () => {
    expect(await runAddSource(deps(), "https://simonwillison.net/")).toBe(1);
    expect(err.join("\n")).toContain("feed");
    expectSourcesUntouched();
  });

  it("refuses a normalized blog duplicate without any fetch", async () => {
    expect(await runAddSource(deps(), "http://example.com/feed")).toBe(1);
    expect(urls).toEqual([]);
    expectSourcesUntouched();
  });

  it("without an injected feedFetch the feed check is the guarded one: a loopback feed is refused, nothing fetched", async () => {
    expect(await runAddSource(deps({ feedFetch: undefined }), "http://127.0.0.1:9/feed")).toBe(1);
    expect(urls).toEqual([]);
    expectSourcesUntouched();
  });

  it("exits 2 on a feed transport failure", async () => {
    feeds["https://down.test/feed"] = "throw";
    expect(await runAddSource(deps(), "https://down.test/feed")).toBe(2);
    expectSourcesUntouched();
  });

  it("exits 2 with usage when no input is given", async () => {
    expect(await runAddSource(deps(), undefined)).toBe(2);
    expect(err.join("\n")).toContain("Usage");
  });

  it("exits 2 on an invalid sources.yaml", async () => {
    writeFileSync(sourcesPath(), "youtube: nope\n");
    expect(await runAddSource(deps(), "@newguy")).toBe(2);
    expect(err.join("\n")).toContain("Invalid");
    expect(err.join("\n")).not.toContain("Refused");
    expect(readFileSync(sourcesPath(), "utf8")).toBe("youtube: nope\n");
  });
});

describe("real entry point under tsx", () => {
  const REPO = resolve(__dirname, "../..");
  const tsx = join(REPO, "node_modules/.bin/tsx");
  // Never the maintainer's key, never the repo root: every child is pointed at a temporary root.
  const childEnv = () => {
    const env = { ...process.env };
    delete env.YOUTUBE_API_KEY;
    env.AI_DIGEST_ROOT = dir;
    return env;
  };
  const run = (...args: string[]) =>
    spawnSync(tsx, [join(REPO, "src/core/cli.ts"), ...args], { cwd: dir, env: childEnv(), encoding: "utf8" });

  it("add-source without a URL exits 2 with the usage", () => {
    const result = run("add-source");
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Usage: add-source <url>");
  }, 60_000);

  it("an unknown command names both commands in the usage", () => {
    const result = run("bogus");
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("fetch | add-source <url> | remove-source");
  }, 60_000);

  it("remove-source without an input exits 2 with the usage", () => {
    const result = run("remove-source");
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Usage: remove-source <@handle|feed url>");
  }, 60_000);

  it("remove-source removes a listed handle through the real entry point", () => {
    const result = run("remove-source", "@other");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Removed @other");
    expect(readFileSync(storePath(), "utf8")).not.toContain("@other");
    expect(readFileSync(sourcesPath(), "utf8")).toBe(SOURCES);
  }, 60_000);

  it("add-source with a /c/ URL exits 1 without network and leaves sources.yaml alone", () => {
    const result = run("add-source", "https://www.youtube.com/c/foo");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("@handle");
    expectSourcesUntouched();
  }, 60_000);
});
