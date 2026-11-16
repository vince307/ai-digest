import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "./db/open";
import { runFetch, type RunFetchDeps } from "./run-fetch";
import { channelsBody, lengthOf, playlistBody, videosBody } from "./youtube/doc-shaped-samples";

const KEY = "AIzaSyFAKE-KEY-for-run-fetch_789";
const NOW = new Date("2026-11-07T06:00:00Z");
const REPO = resolve(__dirname, "../..");
const SOURCES = `youtube:
  - handle: "@good"
  - handle: "@bad"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;

let dir: string;
let out: string[];
let err: string[];
let calls: number;
let badChannelFails: boolean;
let badChannelEmpty: boolean;
let badChannelTruncated: boolean;
let allChannelsFail: boolean;

const fetchFake = (async (input: string | URL | Request) => {
  calls++;
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
  if (url.pathname.endsWith("/channels")) {
    const handle = url.searchParams.get("forHandle")!;
    return json(channelsBody(`UC${handle}`, `UU${handle}`));
  }
  if (url.pathname.endsWith("/playlistItems")) {
    if (allChannelsFail || (url.searchParams.get("playlistId") === "UU@bad" && badChannelFails)) {
      return json({ error: { errors: [{ reason: "backendError" }] } }, 500);
    }
    if (url.searchParams.get("playlistId") === "UU@bad" && badChannelTruncated) {
      const many = Array.from({ length: 50 }, (_, i) => ({ id: `many-${i}`, publishedAt: "2026-11-06T12:00:00Z" }));
      return json(playlistBody(many, "NEXT", 80));
    }
    if (url.searchParams.get("playlistId") === "UU@bad" && badChannelEmpty) return json(playlistBody([], undefined, 0));
    return json(playlistBody([{ id: `vid-${url.searchParams.get("playlistId")!.slice(2)}`, publishedAt: "2026-11-06T12:00:00Z" }]));
  }
  return json(videosBody(url.searchParams.get("id")!.split(",").map((id) => ({ id, duration: lengthOf(600) }))));
}) as typeof fetch;

function deps(over: Partial<RunFetchDeps> = {}): RunFetchDeps {
  return {
    root: dir,
    env: { YOUTUBE_API_KEY: KEY },
    fetch: fetchFake,
    now: () => NOW,
    openDatabase,
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    ...over,
  };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "run-fetch-"));
  writeFileSync(join(dir, "sources.yaml"), SOURCES);
  out = [];
  err = [];
  calls = 0;
  badChannelFails = false;
  badChannelEmpty = false;
  badChannelTruncated = false;
  allChannelsFail = false;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

// The daily wrapper (deploy/systemd/ai-digest-run.sh classifier) reads this summary line to tell "every channel failed"
// (an outage, mail) from "one channel failed" (an item failure, no mail).
describe("runFetch summary line contract", () => {
  it("every channel failing prints a line matching ^0/N channels ok", async () => {
    allChannelsFail = true;
    expect(await runFetch(deps())).toBe(1);
    expect(out.at(-1)).toMatch(/^0\/[1-9][0-9]* channels ok/);
  });

  it("one of two failing does not match", async () => {
    badChannelFails = true;
    expect(await runFetch(deps())).toBe(1);
    expect(out.at(-1)).not.toMatch(/^0\/[1-9][0-9]* channels ok/);
  });
});

// Blogs (S-09): the `blogs:` line and per-feed lines come before the channel line, which stays last and byte-identical.
describe("runFetch with blogs", () => {
  const BLOG = "https://blog.example/feed";
  const FIXTURE = readFileSync(join(__dirname, "blogs/recordings/atom-blog.xml"), "utf8");
  const LATER = new Date("2026-11-12T06:00:00Z");
  let blogStatus: number;
  let blogCalls: number;
  let blogBody: string | null;

  const withBlogs = (): RunFetchDeps =>
    deps({
      now: () => LATER,
      fetch: (async (input: string | URL | Request, init?: RequestInit) => {
        const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (href === BLOG) {
          blogCalls++;
          return new Response(blogStatus === 200 ? (blogBody ?? FIXTURE) : "down", { status: blogStatus });
        }
        return fetchFake(input, init);
      }) as typeof fetch,
    });

  beforeEach(() => {
    blogStatus = 200;
    blogBody = null;
    blogCalls = 0;
    writeFileSync(join(dir, "sources.yaml"), `${SOURCES.replace("filters:", `blogs:\n  - url: ${BLOG}\nfilters:`)}`);
  });

  it("prints the blogs line before the channel line, which stays last and byte-identical", async () => {
    expect(await runFetch(withBlogs())).toBe(0);
    expect(out.at(-1)).toBe("2/2 channels ok, 0 failed; 2 new (2 accepted) truncated=0");
    const blogsLine = out.findIndex((l) => l.startsWith("blogs: "));
    expect(out[blogsLine]).toBe("blogs: 1/1 feeds ok, 0 failed; 4 new (3 accepted) incomplete=0 page=1 empty=0");
    expect(blogsLine).toBeLessThan(out.length - 1);
    expect(out.filter((l) => l.includes(" channels ok"))).toHaveLength(1);
  });

  it("prints a zero blogs line when none is configured", async () => {
    writeFileSync(join(dir, "sources.yaml"), SOURCES);
    expect(await runFetch(withBlogs())).toBe(0);
    expect(out).toContain("blogs: 0/0 feeds ok, 0 failed; 0 new (0 accepted) incomplete=0 page=0 empty=0");
    expect(out.at(-1)).toBe("2/2 channels ok, 0 failed; 2 new (2 accepted) truncated=0");
  });

  it("a failed feed alone exits 1 and the channel line is still last", async () => {
    blogStatus = 503;
    expect(await runFetch(withBlogs())).toBe(1);
    expect(out).toContain("blogs: 0/1 feeds ok, 1 failed; 0 new (0 accepted) incomplete=0 page=0 empty=0");
    expect(out.at(-1)).toBe("2/2 channels ok, 0 failed; 2 new (2 accepted) truncated=0");
  });

  it("counts an empty feed as ok, appends empty=<n> and exits 1 for it alone", async () => {
    blogBody = `<?xml version="1.0"?><rss version="2.0"></rss>`;
    expect(await runFetch(withBlogs())).toBe(1);
    expect(out).toContain("blogs: 1/1 feeds ok, 0 failed; 0 new (0 accepted) incomplete=0 page=0 empty=1");
    expect(out.at(-1)).toBe("2/2 channels ok, 0 failed; 2 new (2 accepted) truncated=0");
    expect(err).toContain(`${BLOG}: empty: no entries`);
    expect(out.filter((l) => l.includes(" channels ok"))).toHaveLength(1);
  });

  it("stores one source_health row per handle and feed, failed ones with problem = failed", async () => {
    blogStatus = 503;
    badChannelFails = true;
    await runFetch(withBlogs());
    const db = openDatabase(join(dir, "data", "ai-digest.db"));
    const rows = db.prepare("SELECT source, kind, problem FROM source_health ORDER BY source").all();
    db.close();
    expect(rows).toEqual([
      { source: "@bad", kind: "youtube", problem: "failed" },
      { source: "@good", kind: "youtube", problem: null },
      { source: BLOG, kind: "blog", problem: "failed" },
    ]);
  });

  it("drops the row of a source removed from sources.yaml on the next run", async () => {
    await runFetch(withBlogs());
    writeFileSync(join(dir, "sources.yaml"), SOURCES);
    await runFetch(withBlogs());
    const db = openDatabase(join(dir, "data", "ai-digest.db"));
    const rows = db.prepare("SELECT source FROM source_health ORDER BY source").all();
    db.close();
    expect(rows).toEqual([{ source: "@bad" }, { source: "@good" }]);
  });

  it("a failing source_health write still prints both summary lines, then the stderr line, exit 2", async () => {
    const real = openDatabase;
    const code = await runFetch({
      ...withBlogs(),
      openDatabase: (path) => {
        const db = real(path);
        db.exec("DROP TABLE source_health");
        return db;
      },
    });
    expect(code).toBe(2);
    expect(out.at(-1)).toBe("2/2 channels ok, 0 failed; 2 new (2 accepted) truncated=0");
    expect(out.some((l) => l.startsWith("blogs: "))).toBe(true);
    expect(err.some((l) => l.startsWith("source_health: record=failed | "))).toBe(true);
  });

  it("without the API key exits 2 before any feed GET", async () => {
    expect(await runFetch({ ...withBlogs(), env: {} })).toBe(2);
    expect(blogCalls).toBe(0);
    expect(calls).toBe(0);
  });
});

describe("runFetch exit codes", () => {
  it("counts a channel whose first page is all new as truncated and still exits 0", async () => {
    badChannelTruncated = true;
    expect(await runFetch(deps())).toBe(0);
    expect(out.at(-1)).toContain("truncated=1");
  });

  it("returns 0 when every channel is ok, and reports the new videos", async () => {
    expect(await runFetch(deps())).toBe(0);
    expect(out.at(-1)).toBe("2/2 channels ok, 0 failed; 2 new (2 accepted) truncated=0");
    expect(out.join("\n")).not.toContain("No new videos");
  });

  it("returns 0 and says so when a second run finds nothing new", async () => {
    await runFetch(deps());
    out = [];
    expect(await runFetch(deps())).toBe(0);
    expect(out.at(-1)).toBe("No new videos");
  });

  it("returns 0 when a channel legitimately has no uploads (totalResults 0)", async () => {
    badChannelEmpty = true;
    expect(await runFetch(deps())).toBe(0);
    expect(out.at(-1)).toBe("2/2 channels ok, 0 failed; 1 new (1 accepted) truncated=0");
  });

  it("returns 1 when a channel failed, and never prints 'No new videos'", async () => {
    await runFetch(deps());
    out = [];
    badChannelFails = true;
    expect(await runFetch(deps())).toBe(1);
    expect(out.join("\n")).not.toContain("No new videos");
    expect(out.at(-1)).toBe("1/2 channels ok, 1 failed; 0 new (0 accepted) truncated=0");
    expect(err.join("\n")).toContain("@bad: failed");
  });

  it("returns 2 for an empty key, before any network call or database file", async () => {
    expect(await runFetch(deps({ env: { YOUTUBE_API_KEY: "" } }))).toBe(2);
    expect(err.join("\n")).toContain("YOUTUBE_API_KEY");
    expect(calls).toBe(0);
    expect(existsSync(join(dir, "data"))).toBe(false);
  });

  it("returns 2 for a missing key", async () => {
    expect(await runFetch(deps({ env: {} }))).toBe(2);
    expect(err.join("\n")).toContain("YOUTUBE_API_KEY");
  });

  it("returns 2 when the database cannot be opened", async () => {
    const code = await runFetch(
      deps({
        openDatabase: () => {
          throw new Error("unable to open database file");
        },
      }),
    );
    expect(code).toBe(2);
    expect(err.join("\n")).toContain("unable to open database file");
    expect(calls).toBe(0);
  });

  it("reads data/sources.yaml when it exists, even if the root file is invalid", async () => {
    writeFileSync(join(dir, "sources.yaml"), "youtube: []\nfilters:\n  min_duration_sec: 180\n  max_age_days: 10\n");
    mkdirSync(join(dir, "data"), { recursive: true });
    writeFileSync(join(dir, "data", "sources.yaml"), SOURCES);
    expect(await runFetch(deps())).toBe(0);
  });

  it("an invalid data/sources.yaml is an error naming it, never a fallback to the root file", async () => {
    mkdirSync(join(dir, "data"), { recursive: true });
    writeFileSync(join(dir, "data", "sources.yaml"), "youtube: []\nfilters:\n  min_duration_sec: 180\n  max_age_days: 10\n");
    expect(await runFetch(deps())).toBe(2);
    expect(err.join("\n")).toContain(join(dir, "data", "sources.yaml"));
  });

  it("a data/sources.yaml that is not even YAML is an error naming it, never a fallback to a valid root file", async () => {
    mkdirSync(join(dir, "data"), { recursive: true });
    writeFileSync(join(dir, "data", "sources.yaml"), "youtube: [\n");
    expect(await runFetch(deps())).toBe(2);
    expect(err.join("\n")).toContain(join(dir, "data", "sources.yaml"));
  });

  it("returns 2 for an invalid sources.yaml, naming the field", async () => {
    writeFileSync(join(dir, "sources.yaml"), "youtube: []\nfilters:\n  min_duration_sec: 180\n  max_age_days: 10\n");
    expect(await runFetch(deps())).toBe(2);
    expect(err.join("\n")).toContain("youtube");
    expect(existsSync(join(dir, "data"))).toBe(false);
  });
});

describe("real entry point under tsx", () => {
  const tsx = join(REPO, "node_modules/.bin/tsx");
  // Never the maintainer's key, never the repo root: every child is pointed at a temporary root.
  const childEnv = (root: string) => {
    const env = { ...process.env };
    delete env.YOUTUBE_API_KEY;
    env.AI_DIGEST_ROOT = root;
    return env;
  };

  it("exits 2 without the key, names it, and creates no database", () => {
    const result = spawnSync(tsx, [join(REPO, "src/core/cli.ts"), "fetch"], { cwd: dir, env: childEnv(dir), encoding: "utf8" });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("YOUTUBE_API_KEY");
    expect(existsSync(join(dir, "data", "ai-digest.db"))).toBe(false);
  }, 60_000);

  it("exits 2 on an unknown command", () => {
    const result = spawnSync(tsx, [join(REPO, "src/core/cli.ts"), "bogus"], { cwd: dir, env: childEnv(dir), encoding: "utf8" });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("Unknown command");
  }, 60_000);

  it("resolves the migrations directory outside Vitest: user_version is 8", () => {
    const script = join(dir, "open.ts");
    writeFileSync(
      script,
      `import { openDatabase } from ${JSON.stringify(join(REPO, "src/core/db/open.ts"))};
const db = openDatabase(${JSON.stringify(join(dir, "x", "t.db"))});
console.log("user_version=" + db.pragma("user_version", { simple: true }));
db.close();`,
    );
    const result = spawnSync(tsx, [script], { cwd: dir, env: childEnv(dir), encoding: "utf8" });
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("user_version=8");
  }, 60_000);

  describe("from a foreign working directory", () => {
    let root: string;
    let elsewhere: string;
    const cli = join(REPO, "src/core/cli.ts");

    beforeEach(() => {
      root = mkdtempSync(join(tmpdir(), "run-fetch-root-"));
      elsewhere = mkdtempSync(join(tmpdir(), "run-fetch-cwd-"));
    });
    afterEach(() => {
      rmSync(root, { recursive: true, force: true });
      rmSync(elsewhere, { recursive: true, force: true });
    });

    it("reads .env and sources.yaml from the root: key accepted, then data/ fails to open, no database", () => {
      writeFileSync(join(root, "sources.yaml"), SOURCES);
      writeFileSync(join(root, ".env"), `YOUTUBE_API_KEY=${KEY}\n`);
      writeFileSync(join(root, "data"), "a file where the directory should be");
      const result = spawnSync(tsx, [cli, "fetch"], { cwd: elsewhere, env: childEnv(root), encoding: "utf8" });
      expect(result.status).toBe(2);
      expect(result.stderr).toContain(join(root, "data"));
      expect(result.stderr).not.toContain("YOUTUBE_API_KEY");
      expect(existsSync(join(root, "data", "ai-digest.db"))).toBe(false);
      expect(readdirSync(elsewhere)).toEqual([]);
    }, 60_000);

    it("reads sources.yaml from the root: an invalid one is named in the error", () => {
      writeFileSync(join(root, "sources.yaml"), "youtube: []\nfilters:\n  min_duration_sec: 180\n  max_age_days: 10\n");
      writeFileSync(join(root, ".env"), `YOUTUBE_API_KEY=${KEY}\n`);
      const result = spawnSync(tsx, [cli, "fetch"], { cwd: elsewhere, env: childEnv(root), encoding: "utf8" });
      expect(result.status).toBe(2);
      expect(result.stderr).toContain(join(root, "sources.yaml"));
    }, 60_000);
  });
});
