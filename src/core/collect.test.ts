import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collect, type ChannelReport, type CollectDeps } from "./collect";
import { openDatabase, type Db } from "./db/open";
import { createItemStore, type ItemStore } from "./db/items";
import { channelsBody, playlistBody, videosBody, type SampleLength, type SampleVideo } from "./youtube/doc-shaped-samples";
import { createChannelCache } from "./youtube/channel-cache";
import { createYouTubeClient } from "./youtube/client";

const KEY = "AIzaSyFAKE-KEY-for-collect_456";
const NOW = new Date("2026-11-07T06:00:00Z");
const RECENT = "2026-11-06T12:00:00Z";

interface World {
  channels: Record<string, { videos: SampleVideo[]; hasMore?: boolean; listStatus?: number; listThrows?: boolean; channelId?: string; totalResults?: number }>;
  lengths: Record<string, SampleLength>;
  videosStatus?: number;
}

let dir: string;
let db: Db;
let store: ItemStore;
let world: World;
let calls: URL[];
let warnings: string[];
let infos: string[];
let now: Date;

const sources = (handles: string[]) => ({
  youtube: handles.map((handle) => ({ handle })),
  blogs: [],
  filters: { min_duration_sec: 180, max_age_days: 10 },
});

const fetchFake = (async (input: string | URL | Request) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  calls.push(url);
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
  if (url.pathname.endsWith("/channels")) {
    const handle = url.searchParams.get("forHandle")!;
    const ch = world.channels[handle];
    return ch ? json(channelsBody(ch.channelId ?? `UC${handle}`, `UU${handle}`)) : json({});
  }
  if (url.pathname.endsWith("/playlistItems")) {
    const handle = url.searchParams.get("playlistId")!.slice(2);
    const ch = world.channels[handle];
    if (ch.listThrows) throw new TypeError(`fetch failed: ${url.href}`);
    if (ch.listStatus) return json({ error: { errors: [{ reason: "backendError" }] } }, ch.listStatus);
    return json(playlistBody(ch.videos, ch.hasMore ? "NEXT" : undefined, ch.totalResults));
  }
  if (world.videosStatus) return json({ error: { errors: [{ reason: "backendError" }] } }, world.videosStatus);
  const ids = url.searchParams.get("id")!.split(",");
  return json(videosBody(ids.flatMap((id) => (world.lengths[id] ? [world.lengths[id]] : []))));
}) as typeof fetch;

function deps(handles: string[], over: Partial<CollectDeps> = {}): CollectDeps {
  return {
    sources: sources(handles),
    client: createYouTubeClient({ apiKey: KEY, fetch: fetchFake }),
    store,
    cache: createChannelCache(join(dir, "channels.json"), (m) => warnings.push(m)),
    now: () => now,
    log: { info: (m) => infos.push(m), warn: (m) => warnings.push(m) },
    ...over,
  };
}

const raw = () => new Database(join(dir, "db.sqlite"), { readonly: true });
function rows(handle?: string) {
  const r = raw();
  try {
    const sql = "SELECT id, filter_status AS status, duration_sec AS dur, audio_language AS lang, seen_at AS seenAt, url, kind FROM items";
    return (handle ? r.prepare(`${sql} WHERE source_id = ? ORDER BY id`).all(`UC${handle}`) : r.prepare(`${sql} ORDER BY id`).all()) as {
      id: string; status: string; dur: number | null; lang: string | null; seenAt: string; url: string; kind: string;
    }[];
  } finally {
    r.close();
  }
}
const statusOf = (handle: string) => Object.fromEntries(rows(handle).map((r) => [r.id, r.status]));
const ok = (r: ChannelReport) => {
  if (r.status !== "ok") throw new Error(`channel ${r.handle} failed: ${r.reason}`);
  return r;
};
const len = (id: string, seconds: number, live: SampleLength["live"] = "none"): SampleLength => ({ id, duration: `PT${seconds}S`, live });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "collect-"));
  db = openDatabase(join(dir, "db.sqlite"));
  store = createItemStore(db);
  calls = [];
  warnings = [];
  infos = [];
  now = NOW;
  world = { channels: {}, lengths: {} };
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("collect: audio language", () => {
  it("stores it for accepted and too_short fresh items, null when the API gives none", async () => {
    world.channels["@a"] = { videos: ["ok", "short", "nolang"].map((id) => ({ id, publishedAt: RECENT })) };
    world.lengths = {
      ok: { ...len("ok", 600), audioLanguage: "de" },
      short: { ...len("short", 60), audioLanguage: "en" },
      nolang: len("nolang", 600),
    };
    await collect(deps(["@a"]));
    expect(Object.fromEntries(rows("@a").map((r) => [r.id, r.lang]))).toEqual({ ok: "de", short: "en", nolang: null });
  });

  it("stores it when a pending item is resolved later", async () => {
    world.channels["@a"] = { videos: [{ id: "p1", publishedAt: RECENT }] };
    world.lengths = { p1: len("p1", 0) };
    await collect(deps(["@a"]));
    expect(rows("@a")[0]).toMatchObject({ status: "pending", lang: null });
    now = new Date("2026-11-08T06:00:00Z");
    world.lengths = { p1: { ...len("p1", 600), audioLanguage: "pl" } };
    await collect(deps(["@a"]));
    expect(rows("@a")[0]).toMatchObject({ status: "accepted", lang: "pl" });
  });
});

describe("collect: semantics table on first sight", () => {
  beforeEach(() => {
    world.channels["@a"] = {
      videos: [
        { id: "atLimit", publishedAt: "2026-10-28T06:00:00Z" },
        { id: "tooOld", publishedAt: "2026-10-28T05:59:59Z" },
        { id: "min", publishedAt: RECENT },
        { id: "short", publishedAt: RECENT },
        { id: "zero", publishedAt: RECENT },
        { id: "upcoming", publishedAt: "2026-11-09T00:00:00Z" },
        { id: "live", publishedAt: RECENT },
        { id: "missing", publishedAt: RECENT },
      ],
    };
    world.lengths = {
      atLimit: len("atLimit", 600),
      tooOld: len("tooOld", 600),
      min: len("min", 180),
      short: len("short", 179),
      zero: len("zero", 0),
      upcoming: len("upcoming", 600, "upcoming"),
      live: len("live", 600, "live"),
    };
  });

  it("assigns every filter_status from the plan's table and never looks up a too-old video", async () => {
    const report = await collect(deps(["@a"]));
    expect(statusOf("@a")).toEqual({
      atLimit: "accepted",
      tooOld: "too_old",
      min: "accepted",
      short: "too_short",
      zero: "pending",
      upcoming: "pending",
      live: "pending",
    });
    const r = ok(report.channels[0]);
    expect(r).toMatchObject({ added: 7, accepted: 2, tooShort: 1, tooOld: 1, pending: 3, resolved: 0, unavailable: 1, removed: 0, truncated: false });
    const looked = calls.filter((u) => u.pathname.endsWith("/videos")).flatMap((u) => u.searchParams.get("id")!.split(","));
    expect(looked).not.toContain("tooOld");
    expect(looked).toContain("atLimit");
  });

  it("stores kind video, the watch url and the duration of decided rows only", async () => {
    await collect(deps(["@a"]));
    const byId = Object.fromEntries(rows("@a").map((r) => [r.id, r]));
    expect(byId.min).toMatchObject({ kind: "video", url: "https://www.youtube.com/watch?v=min", dur: 180 });
    expect(byId.zero.dur).toBeNull();
    expect(byId.tooOld.dur).toBeNull();
  });

  it("a second identical run adds zero rows and leaves seen_at unchanged with the clock advanced", async () => {
    await collect(deps(["@a"]));
    const before = rows("@a");
    now = new Date(NOW.getTime() + 3_600_000);
    const second = await collect(deps(["@a"]));
    expect(ok(second.channels[0]).added).toBe(0);
    expect(rows("@a")).toEqual(before);
  });

  it("does not look up videos.list for already decided rows", async () => {
    world.channels["@a"].videos = world.channels["@a"].videos.filter((v) => ["min", "short", "tooOld"].includes(v.id));
    await collect(deps(["@a"]));
    calls = [];
    await collect(deps(["@a"]));
    expect(calls.filter((u) => u.pathname.endsWith("/videos"))).toHaveLength(0);
  });
});

describe("collect: pending rows", () => {
  beforeEach(async () => {
    world.channels["@a"] = {
      videos: ["p600", "p100", "pstill"].map((id) => ({ id, publishedAt: RECENT })),
    };
    world.lengths = Object.fromEntries(["p600", "p100", "pstill"].map((id) => [id, len(id, 0)]));
    await collect(deps(["@a"]));
    expect(statusOf("@a")).toEqual({ p600: "pending", p100: "pending", pstill: "pending" });
  });

  it("resolves a pending row 30 days later to accepted, never too_old, and keeps the others as the table says", async () => {
    now = new Date("2026-12-07T06:00:00Z");
    world.lengths = { p600: len("p600", 600), p100: len("p100", 100), pstill: len("pstill", 0) };
    const before = Object.fromEntries(rows("@a").map((r) => [r.id, r.seenAt]));
    const report = await collect(deps(["@a"]));
    expect(statusOf("@a")).toEqual({ p600: "accepted", p100: "too_short", pstill: "pending" });
    expect(ok(report.channels[0])).toMatchObject({ added: 0, resolved: 2, pending: 0 });
    expect(Object.fromEntries(rows("@a").map((r) => [r.id, r.seenAt]))).toEqual(before);
    expect(rows("@a").find((r) => r.id === "p600")?.dur).toBe(600);
  });

  it("resolves pending rows even when the video left the first page of uploads", async () => {
    world.channels["@a"].videos = [{ id: "newer", publishedAt: RECENT }];
    world.lengths = { p600: len("p600", 600), newer: len("newer", 400) };
    await collect(deps(["@a"]));
    expect(statusOf("@a")).toMatchObject({ p600: "accepted", newer: "accepted" });
  });
});

describe("collect: source_id is the channel id, stable across handle renames", () => {
  const sourceIds = () => {
    const r = raw();
    try {
      return r.prepare("SELECT DISTINCT source_id AS s FROM items").all().map((x) => (x as { s: string }).s);
    } finally {
      r.close();
    }
  };

  it("stores the channel id from resolveHandle, not the handle", async () => {
    world.channels["@a"] = { videos: [{ id: "a1", publishedAt: RECENT }], channelId: "UCstable" };
    world.lengths = { a1: len("a1", 600) };
    await collect(deps(["@a"]));
    expect(sourceIds()).toEqual(["UCstable"]);
  });

  it("still resolves a pending row after the channel's handle is renamed", async () => {
    world.channels["@old"] = { videos: [{ id: "p1", publishedAt: RECENT }], channelId: "UCstable" };
    world.lengths = { p1: len("p1", 0) };
    await collect(deps(["@old"]));
    world.channels["@new"] = { videos: [{ id: "n1", publishedAt: RECENT }], channelId: "UCstable" };
    world.lengths = { p1: len("p1", 600), n1: len("n1", 600) };
    const report = await collect(deps(["@new"]));
    expect(ok(report.channels[0]).resolved).toBe(1);
    expect(sourceIds()).toEqual(["UCstable"]);
  });
});

describe("collect: failure isolation (Risk #2)", () => {
  beforeEach(() => {
    world.channels["@a"] = { videos: [{ id: "a1", publishedAt: RECENT }] };
    world.channels["@b"] = { videos: [{ id: "b1", publishedAt: RECENT }], listStatus: 500 };
    world.lengths = { a1: len("a1", 600), b1: len("b1", 600) };
  });

  it("channel B returning 500 keeps channel A's rows; the next run adds B's with no duplicates of A", async () => {
    const first = await collect(deps(["@a", "@b"]));
    expect(first.channels.map((c) => c.status)).toEqual(["ok", "failed"]);
    expect(rows().map((r) => r.id)).toEqual(["a1"]);

    delete world.channels["@b"].listStatus;
    const second = await collect(deps(["@a", "@b"]));
    expect(ok(second.channels[0]).added).toBe(0);
    expect(ok(second.channels[1]).added).toBe(1);
    expect(rows().map((r) => r.id)).toEqual(["a1", "b1"]);
  });

  it("a videos.list failure writes nothing for that channel", async () => {
    delete world.channels["@b"].listStatus;
    world.videosStatus = 503;
    const report = await collect(deps(["@b"]));
    expect(report.channels[0].status).toBe("failed");
    expect(rows()).toHaveLength(0);
  });

  it("a store failure mid-channel rolls back only that channel", async () => {
    delete world.channels["@b"].listStatus;
    world.channels["@b"].videos.push({ id: "b2", publishedAt: RECENT });
    world.lengths.b2 = len("b2", 600);
    let n = 0;
    const flaky: ItemStore = {
      ...store,
      insertItem(item) {
        if (item.sourceId === "UC@b" && ++n === 2) throw new Error("disk full");
        return store.insertItem(item);
      },
    };
    const report = await collect(deps(["@a", "@b"], { store: flaky }));
    expect(report.channels.map((c) => c.status)).toEqual(["ok", "failed"]);
    expect(rows().map((r) => r.id)).toEqual(["a1"]);
  });

  it("reports every channel when all fail, without leaking the key into reasons or logs", async () => {
    world.channels["@a"].listThrows = true;
    const report = await collect(deps(["@a", "@b"]));
    expect(report.channels.map((c) => c.status)).toEqual(["failed", "failed"]);
    const text = JSON.stringify(report) + warnings.join("\n") + infos.join("\n");
    expect(text).not.toContain(KEY);
    expect(text).toContain("@a");
    expect(text).toContain("@b");
  });

  it("a channel whose uploads come back empty is failed and keeps its existing rows", async () => {
    delete world.channels["@b"].listStatus;
    await collect(deps(["@b"]));
    world.channels["@b"].videos = [];
    world.channels["@b"].totalResults = 3;
    const report = await collect(deps(["@b"]));
    const r = report.channels[0];
    expect(r.status).toBe("failed");
    expect(r.status === "failed" && r.reason).toContain("returned no items");
    expect(rows().map((x) => x.id)).toEqual(["b1"]);
  });
});

describe("collect: truncation", () => {
  it("a full page of new videos with hasMore sets truncated", async () => {
    world.channels["@a"] = { videos: [{ id: "n1", publishedAt: RECENT }, { id: "n2", publishedAt: RECENT }], hasMore: true };
    world.lengths = { n1: len("n1", 300), n2: len("n2", 300) };
    expect(ok((await collect(deps(["@a"]))).channels[0]).truncated).toBe(true);
    expect(warnings.join("\n")).toContain("@a: the first page of uploads is all new");
  });

  it("hasMore with an already known video on the page is not truncated", async () => {
    world.channels["@a"] = { videos: [{ id: "n1", publishedAt: RECENT }], hasMore: true };
    world.lengths = { n1: len("n1", 300) };
    await collect(deps(["@a"]));
    world.channels["@a"].videos.unshift({ id: "n2", publishedAt: RECENT });
    world.lengths.n2 = len("n2", 300);
    expect(ok((await collect(deps(["@a"]))).channels[0]).truncated).toBe(false);
  });
});

describe("collect: handle cache", () => {
  beforeEach(() => {
    world.channels["@a"] = { videos: [{ id: "a1", publishedAt: RECENT }] };
    world.lengths = { a1: len("a1", 600) };
  });
  const channelCalls = () => calls.filter((u) => u.pathname.endsWith("/channels")).length;

  it("a second run makes no channels.list call", async () => {
    await collect(deps(["@a"]));
    expect(channelCalls()).toBe(1);
    await collect(deps(["@a"]));
    expect(channelCalls()).toBe(1);
  });

  it("a corrupt cache file re-resolves with a warning", async () => {
    writeFileSync(join(dir, "channels.json"), "{not json");
    await collect(deps(["@a"]));
    expect(channelCalls()).toBe(1);
    expect(warnings.join("\n")).toMatch(/channels\.json|cache/i);
    expect(JSON.parse(readFileSync(join(dir, "channels.json"), "utf8"))["@a"]).toEqual({
      channelId: "UC@a",
      uploadsPlaylistId: "UU@a",
    });
  });
});

describe("collect: malformed dates and resolved count", () => {
  it("a malformed publishedAt fails that channel with the schema (bad_response) message, writes nothing for it and spares the next channel", async () => {
    world.channels["@a"] = { videos: [{ id: "good", publishedAt: RECENT }, { id: "bad", publishedAt: "garbage" }] };
    world.channels["@b"] = { videos: [{ id: "fine", publishedAt: RECENT }] };
    world.lengths = { good: len("good", 600), bad: len("bad", 600), fine: len("fine", 600) };
    const report = await collect(deps(["@a", "@b"]));
    const [a, b] = report.channels;
    expect(a.status).toBe("failed");
    expect(a.status === "failed" && a.reason).toContain("unexpected shape");
    expect(a.status === "failed" && a.reason).not.toContain("unparseable");
    expect(b.status).toBe("ok");
    expect(rows("@a")).toEqual([]);
    expect(statusOf("@b")).toEqual({ fine: "accepted" });
  });

  it("report.resolved stays 0 when the pending row was resolved between pendingIds and the transaction", async () => {
    world.channels["@a"] = { videos: [{ id: "race", publishedAt: RECENT }] };
    world.lengths = { race: len("race", 0) };
    await collect(deps(["@a"]));
    expect(statusOf("@a")).toEqual({ race: "pending" });
    world.lengths = { race: len("race", 600) };
    const racing = {
      ...store,
      pendingIds(sourceId: string) {
        const ids = store.pendingIds(sourceId);
        // Another writer decides the row after it was listed.
        for (const id of ids) store.resolvePending(id, 600, null, "accepted");
        return ids;
      },
    };
    const report = await collect(deps(["@a"], { store: racing }));
    expect(ok(report.channels[0]).resolved).toBe(0);
    expect(statusOf("@a")).toEqual({ race: "accepted" });
  });
});

describe("collect: dead ids and empty channels", () => {
  const seenAts = () => Object.fromEntries(rows("@a").map((r) => [r.id, r.seenAt]));

  async function seedPending(ids: string[]) {
    world.channels["@a"] = { videos: ids.map((id) => ({ id, publishedAt: RECENT })) };
    world.lengths = Object.fromEntries(ids.map((id) => [id, len(id, 0)]));
    await collect(deps(["@a"]));
    expect(Object.values(statusOf("@a"))).toEqual(ids.map(() => "pending"));
  }

  it("a pending row whose id comes back absent is deleted, a pending premiere stays, other rows' seen_at is untouched", async () => {
    await seedPending(["dead", "premiere"]);
    const before = seenAts();
    now = new Date(NOW.getTime() + 3_600_000);
    world.channels["@a"].videos.push({ id: "decided", publishedAt: RECENT });
    world.lengths = { premiere: len("premiere", 600, "upcoming"), decided: len("decided", 600) };
    const report = await collect(deps(["@a"]));
    // The database, not only the counter.
    expect(statusOf("@a")).toEqual({ premiere: "pending", decided: "accepted" });
    expect(seenAts().premiere).toBe(before.premiere);
    expect(ok(report.channels[0]).removed).toBe(1);
  });

  it("reports removed: 1 when the dead pending row is deleted", async () => {
    await seedPending(["dead", "premiere"]);
    world.lengths = { premiere: len("premiere", 600, "upcoming") };
    const report = await collect(deps(["@a"]));
    expect(statusOf("@a")).toEqual({ premiere: "pending" });
    expect(ok(report.channels[0])).toMatchObject({ removed: 1, resolved: 0, unavailable: 0 });
    expect(warnings.join("\n")).toContain("@a");
    expect(infos.join("\n")).toContain("@a: 0 new, 0 resolved, 0 unavailable, 1 removed");
  });

  it("a fresh absent id is not stored, is looked up again, and is stored too_old once aged", async () => {
    world.channels["@a"] = { videos: [{ id: "ghost", publishedAt: RECENT }] };
    const lookups = () => calls.filter((u) => u.pathname.endsWith("/videos")).flatMap((u) => u.searchParams.get("id")!.split(","));
    const first = await collect(deps(["@a"]));
    expect(rows("@a")).toEqual([]);
    expect(ok(first.channels[0])).toMatchObject({ added: 0, unavailable: 1 });
    expect(lookups()).toEqual(["ghost"]);
    calls = [];
    await collect(deps(["@a"]));
    expect(lookups()).toEqual(["ghost"]);
    expect(rows("@a")).toEqual([]);
    calls = [];
    now = new Date("2026-11-20T06:00:00Z");
    await collect(deps(["@a"]));
    expect(lookups()).toEqual([]);
    expect(statusOf("@a")).toEqual({ ghost: "too_old" });
  });

  it("a lookup of 2+ ids that returns no item fails the channel and keeps the pending rows", async () => {
    await seedPending(["p1", "p2"]);
    world.lengths = {};
    const report = await collect(deps(["@a"]));
    const r = report.channels[0];
    expect(r.status).toBe("failed");
    expect(r.status === "failed" && r.reason).toContain("videos.list");
    expect(r.status === "failed" && r.reason).toContain("2");
    expect(statusOf("@a")).toEqual({ p1: "pending", p2: "pending" });
  });

  it("a channel with totalResults 0 is ok with 0 added", async () => {
    world.channels["@a"] = { videos: [], totalResults: 0 };
    const report = await collect(deps(["@a"]));
    expect(ok(report.channels[0])).toMatchObject({ added: 0, removed: 0, unavailable: 0 });
    expect(rows()).toEqual([]);
  });
});
