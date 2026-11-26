import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDigestStore } from "./digests";
import { createItemStore, type NewItem } from "./items";
import { openDatabase, type Db } from "./open";
import { createSummaryStore, type SummaryRow, type SummaryStore } from "./summaries";
import { createPostTextStore } from "./post-texts";
import { createTranscriptStore } from "./transcripts";

let dir: string;
let db: Db;
let store: SummaryStore;

const addItem = (over: Partial<NewItem> & { id: string }) =>
  createItemStore(db).insertItem({
    sourceId: "UC1",
    title: `Title ${over.id}`,
    url: `https://www.youtube.com/watch?v=${over.id}`,
    publishedAt: "2026-11-01T00:00:00Z",
    seenAt: "2026-11-07T06:00:00Z",
    kind: "video",
    durationSec: 600,
    audioLanguage: null,
    filterStatus: "accepted",
    ...over,
  });

const addTranscript = (id: string, status: "ok" | "error" | "no_captions", text: string | null = null) =>
  createTranscriptStore(db).recordAttempt(
    id,
    status === "ok" ? { status, mechanism: "primary", language: "en", trackKind: "manual", text: text ?? "hello", chars: 5 } : { status },
    "2026-11-10T00:00:00Z",
  );

const summary = (over: Record<string, unknown> = {}) => ({
  tldr: "t",
  whats_new: ["a"],
  for_whom: "f",
  verdict: "watch" as const,
  verdict_reason: "r",
  highlights: [],
  tags: [],
  ...over,
});

const row = (itemId: string, over: Partial<SummaryRow> = {}): SummaryRow => ({
  itemId,
  summary: summary(),
  model: "m1",
  promptSha256: "h1",
  inputChars: 100,
  trimmed: false,
  usage: { input_tokens: 1 },
  costUsd: 0.01,
  createdAt: "2026-11-10T01:00:00Z",
  ...over,
});

const rawInsert = (itemId: string, verdict: string, trimmed: number) =>
  db
    .prepare(
      `INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
       VALUES (?, ?, '{}', 'm', 'h', 0, ?, '2026-11-10T00:00:00Z')`,
    )
    .run(itemId, verdict, trimmed);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-"));
  db = openDatabase(join(dir, "t.db"));
  store = createSummaryStore(db);
  addItem({ id: "v1" });
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("summaries table constraints", () => {
  it("rejects a bad verdict", () => {
    expect(() => rawInsert("v1", "maybe", 0)).toThrow(/CHECK/);
  });
  it("rejects trimmed outside 0/1", () => {
    expect(() => rawInsert("v1", "watch", 2)).toThrow(/CHECK/);
  });
  it("rejects an orphan item_id", () => {
    expect(() => rawInsert("nope", "watch", 0)).toThrow(/FOREIGN KEY constraint failed/);
  });
  it("cascades when the item is deleted", () => {
    rawInsert("v1", "watch", 0);
    db.prepare("DELETE FROM items WHERE id = 'v1'").run();
    expect(db.prepare("SELECT count(*) AS n FROM summaries").get()).toEqual({ n: 0 });
  });
});

describe("summary store", () => {
  it("saves and gets a row", () => {
    store.save(row("v1"));
    expect(store.get("v1")).toEqual(row("v1"));
  });
  it("get returns undefined for no summary", () => {
    expect(store.get("v1")).toBeUndefined();
  });
  it("a second save replaces every column", () => {
    store.save(row("v1"));
    const second = row("v1", {
      summary: summary({ verdict: "skip", tldr: "other" }),
      model: "m2",
      promptSha256: "h2",
      inputChars: 7,
      trimmed: true,
      usage: null,
      costUsd: null,
      createdAt: "2026-11-11T00:00:00Z",
    });
    store.save(second);
    expect(store.get("v1")).toEqual(second);
    expect(db.prepare("SELECT verdict FROM summaries WHERE item_id = 'v1'").get()).toEqual({ verdict: "skip" });
    expect(db.prepare("SELECT count(*) AS n FROM summaries").get()).toEqual({ n: 1 });
  });
});

describe("waitingForSummary", () => {
  it("returns waitingSince = the ok transcript's last_attempt_at", () => {
    addItem({ id: "w1" });
    addTranscript("w1", "ok");
    expect(store.waitingForSummary().find((c) => c.id === "w1")?.waitingSince).toBe("2026-11-10T00:00:00Z");
  });
  it("lists accepted videos with an ok transcript and no summary, ordered by published_at then id", () => {
    addItem({ id: "b", publishedAt: "2026-11-02T00:00:00Z" });
    addItem({ id: "a", publishedAt: "2026-11-02T00:00:00Z" });
    addItem({ id: "c", publishedAt: "2026-10-30T00:00:00Z" });
    for (const id of ["v1", "a", "b", "c"]) addTranscript(id, "ok");
    expect(store.waitingForSummary().map((c) => c.id)).toEqual(["c", "v1", "a", "b"]);
  });
  it("excludes summarised, non-ok, missing-transcript, non-accepted items and posts", () => {
    addItem({ id: "done" });
    addItem({ id: "err" });
    addItem({ id: "none" });
    addItem({ id: "pend", filterStatus: "pending" });
    addItem({ id: "short", filterStatus: "too_short" });
    addItem({ id: "old", filterStatus: "too_old" });
    addItem({ id: "post", kind: "post", durationSec: null });
    for (const id of ["done", "pend", "short", "old", "post"]) addTranscript(id, "ok");
    addTranscript("err", "error");
    store.save(row("done"));
    expect(store.waitingForSummary()).toEqual([]);
  });
});

describe("countNoTranscript", () => {
  it("counts accepted videos without a summary whose transcript is missing or not ok", () => {
    addItem({ id: "ok1" });
    addItem({ id: "err" });
    addItem({ id: "nocap" });
    addItem({ id: "none" });
    addItem({ id: "done" });
    addItem({ id: "pend", filterStatus: "pending" });
    addItem({ id: "post", kind: "post", durationSec: null });
    addTranscript("ok1", "ok");
    addTranscript("err", "error");
    addTranscript("nocap", "no_captions");
    addTranscript("done", "error");
    store.save(row("done"));
    // v1 (added in beforeEach) has no transcript row either.
    expect(store.countNoTranscript()).toBe(3 + 1);
  });
});

describe("findInput", () => {
  it("returns the input for an accepted video with an ok transcript", () => {
    addTranscript("v1", "ok", "some transcript");
    expect(store.findInput("v1")).toEqual({
      kind: "video",
      input: {
        id: "v1",
        title: "Title v1",
        url: "https://www.youtube.com/watch?v=v1",
        publishedAt: "2026-11-01T00:00:00Z",
        durationSec: 600,
        sourceId: "UC1",
        text: "some transcript",
        language: "en",
      },
    });
  });
  it("explains why not", () => {
    addItem({ id: "p", filterStatus: "pending" });
    addItem({ id: "post", kind: "post", durationSec: null, filterStatus: "too_old" });
    addItem({ id: "e" });
    addTranscript("e", "error");
    expect(store.findInput("zzz")).toEqual({ reason: "unknown" });
    expect(store.findInput("p")).toEqual({ reason: "not_accepted_video" });
    expect(store.findInput("post")).toEqual({ reason: "not_accepted_video" });
    expect(store.findInput("e")).toEqual({ reason: "no_ok_transcript", transcriptStatus: "error" });
    expect(store.findInput("v1")).toEqual({ reason: "no_ok_transcript", transcriptStatus: "none" });
  });
});

describe("summary failures", () => {
  const T = "2026-11-10T02:00:00Z";
  it("recordFailure inserts attempts 1, then increments and moves last_attempt_at and reason", () => {
    expect(store.recordFailure("v1", "first", T)).toBe(1);
    expect(store.failure("v1")).toEqual({ attempts: 1, lastAttemptAt: T, reason: "first" });
    expect(store.recordFailure("v1", "second", "2026-11-11T00:00:00Z")).toBe(2);
    expect(store.failure("v1")).toEqual({ attempts: 2, lastAttemptAt: "2026-11-11T00:00:00Z", reason: "second" });
  });
  it("failure is undefined without a row", () => {
    expect(store.failure("v1")).toBeUndefined();
  });
  it("stores the reason on one line, scrubbed and at most 500 characters", () => {
    store.recordFailure("v1", `boom\nat https://user:pass@host/x ${"y".repeat(600)}`, T);
    const { reason } = store.failure("v1")!;
    expect(reason).not.toMatch(/[\n\r]/);
    expect(reason).not.toContain("user:pass");
    expect(reason).toContain("https://***@host/x");
    expect(reason.length).toBeLessThanOrEqual(500);
  });
  it("save deletes the failure row", () => {
    store.recordFailure("v1", "r", T);
    store.save(row("v1"));
    expect(store.failure("v1")).toBeUndefined();
    expect(store.get("v1")).toEqual(row("v1"));
  });
  it("save twice keeps one summary row", () => {
    store.save(row("v1"));
    store.save(row("v1", { model: "m2" }));
    expect(db.prepare("SELECT count(*) AS n FROM summaries").get()).toEqual({ n: 1 });
    expect(store.get("v1")?.model).toBe("m2");
  });
  it("a save whose upsert throws leaves the failure row", () => {
    store.recordFailure("v1", "r", T);
    expect(() => store.save(row("v1", { summary: summary({ verdict: "bogus" }) }))).toThrow(/CHECK/);
    expect(store.failure("v1")).toEqual({ attempts: 1, lastAttemptAt: T, reason: "r" });
  });
  it("waitingForSummary keeps 2 failures, excludes 3, orders by failures then published_at and id", () => {
    addItem({ id: "a", publishedAt: "2026-11-02T00:00:00Z" });
    addItem({ id: "b", publishedAt: "2026-10-01T00:00:00Z" });
    addItem({ id: "c", publishedAt: "2026-10-02T00:00:00Z" });
    for (const id of ["v1", "a", "b", "c"]) addTranscript(id, "ok");
    for (let i = 0; i < 2; i++) store.recordFailure("b", "r", T);
    for (let i = 0; i < 3; i++) store.recordFailure("c", "r", T);
    store.recordFailure("a", "r", T);
    expect(store.waitingForSummary().map((c) => c.id)).toEqual(["v1", "a", "b"]);
  });
  it("countExhausted counts ok-without-summary items with 3 or more failures", () => {
    addItem({ id: "a" });
    addItem({ id: "b" });
    addItem({ id: "c" });
    for (const id of ["v1", "a", "b", "c"]) addTranscript(id, "ok");
    for (let i = 0; i < 3; i++) store.recordFailure("v1", "r", T);
    for (let i = 0; i < 4; i++) store.recordFailure("a", "r", T);
    for (let i = 0; i < 2; i++) store.recordFailure("b", "r", T);
    expect(store.countExhausted()).toBe(2);
  });
});

const addPost = (id: string, over: Partial<NewItem> = {}, text: string | null = "post text", complete = true, fetchedAt = "2026-11-10T00:00:00Z") => {
  addItem({ id, kind: "post", durationSec: null, sourceId: "https://blog.example.com/feed.xml", url: `https://blog.example.com/${id}`, ...over });
  if (text !== null) createPostTextStore(db).insert({ itemId: id, origin: "feed", complete, text, fetchedAt, detail: null });
};

describe("waitingPosts", () => {
  it("lists accepted posts with a text and no summary: attempts, then published_at, then id; waitingSince = fetched_at", () => {
    addPost("post-b", { publishedAt: "2026-11-02T00:00:00Z" });
    addPost("post-a", { publishedAt: "2026-11-02T00:00:00Z" }, "x", true, "2026-11-09T00:00:00Z");
    addPost("post-c", { publishedAt: "2026-11-01T00:00:00Z" });
    addPost("post-d", { publishedAt: "2026-10-01T00:00:00Z" });
    store.recordFailure("post-d", "r", "2026-11-10T00:00:00Z");
    expect(store.waitingPosts().map((c) => c.id)).toEqual(["post-c", "post-a", "post-b", "post-d"]);
    expect(store.waitingPosts().find((c) => c.id === "post-a")?.waitingSince).toBe("2026-11-09T00:00:00Z");
  });
  it("excludes summarised, textless, non-accepted, exhausted posts and videos", () => {
    addPost("post-done");
    addPost("post-none", {}, null);
    addPost("post-old", { filterStatus: "too_old" });
    addPost("post-ex");
    store.save(row("post-done"));
    for (let i = 0; i < 3; i++) store.recordFailure("post-ex", "r", "2026-11-10T00:00:00Z");
    addTranscript("v1", "ok");
    expect(store.waitingPosts()).toEqual([]);
    expect(store.waitingForSummary().map((c) => c.id)).toEqual(["v1"]);
  });
});

describe("countPostsExhausted", () => {
  it("counts unsummarised accepted posts with a text at the attempt limit, not videos", () => {
    addPost("post-ex");
    addPost("post-low");
    for (let i = 0; i < 3; i++) store.recordFailure("post-ex", "r", "2026-11-10T00:00:00Z");
    store.recordFailure("post-low", "r", "2026-11-10T00:00:00Z");
    addTranscript("v1", "ok");
    for (let i = 0; i < 3; i++) store.recordFailure("v1", "r", "2026-11-10T00:00:00Z");
    expect(store.countPostsExhausted()).toBe(1);
    expect(store.countExhausted()).toBe(1);
  });
});

describe("findInput for a post", () => {
  it("returns the post text and its completeness", () => {
    addPost("post-1", {}, "body", false);
    expect(store.findInput("post-1")).toEqual({
      kind: "post",
      input: {
        id: "post-1",
        title: "Title post-1",
        url: "https://blog.example.com/post-1",
        publishedAt: "2026-11-01T00:00:00Z",
        durationSec: null,
        sourceId: "https://blog.example.com/feed.xml",
        text: "body",
        language: null,
        complete: false,
      },
    });
  });
  it("a too_old post and a post without a text are not summarisable", () => {
    addPost("post-old", { filterStatus: "too_old" });
    addPost("post-none", {}, null);
    expect(store.findInput("post-old")).toEqual({ reason: "not_accepted_video" });
    expect(store.findInput("post-none")).toEqual({ reason: "no_ok_transcript", transcriptStatus: "none" });
  });
});

describe("invalid stored summaries are reclaimed (OB-335)", () => {
  const T = "2026-11-10T00:00:00Z";
  const rawJson = (id: string, json: string) =>
    db
      .prepare(
        `INSERT OR REPLACE INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
         VALUES (?, 'watch', ?, 'm', 'h', 1, 0, '2026-11-10T01:00:00Z')`,
      )
      .run(id, json);
  const claim = (id: string, section: "summary" | "post" = "summary") => {
    const digests = createDigestStore(db);
    const now = new Date("2026-11-13T05:00:00Z");
    digests.saveDigest("2026-W46", "digest/2026-W46.md", now);
    digests.claim("2026-W46", [{ id, section }], now);
  };

  it("an unclaimed invalid video waits like a missing summary; a valid one does not", () => {
    addTranscript("v1", "ok");
    rawJson("v1", '{"bad":1}');
    addItem({ id: "v2" });
    addTranscript("v2", "ok");
    store.save(row("v2"));
    addItem({ id: "v3" });
    addTranscript("v3", "ok");
    rawJson("v3", "{broken");
    expect(store.waitingForSummary().map((c) => c.id)).toEqual(["v1", "v3"]);
  });

  it("an unclaimed invalid post waits", () => {
    addPost("post-1");
    rawJson("post-1", '{"bad":1}');
    expect(store.waitingPosts().map((c) => c.id)).toEqual(["post-1"]);
  });

  it("a claimed invalid row does not wait (it belongs to a built week)", () => {
    addTranscript("v1", "ok");
    rawJson("v1", '{"bad":1}');
    claim("v1");
    expect(store.waitingForSummary()).toEqual([]);
    addPost("post-1");
    rawJson("post-1", "{broken");
    claim("post-1", "post");
    expect(store.waitingPosts()).toEqual([]);
  });

  it("an invalid row at 3 failures no longer waits and is counted as exhausted", () => {
    addTranscript("v1", "ok");
    rawJson("v1", '{"bad":1}');
    addPost("post-1");
    rawJson("post-1", '{"bad":1}');
    for (let i = 0; i < 2; i++) store.recordFailure("v1", "r", T);
    expect(store.waitingForSummary().map((c) => c.id)).toEqual(["v1"]);
    expect(store.countExhausted()).toBe(0);
    store.recordFailure("v1", "r", T);
    for (let i = 0; i < 3; i++) store.recordFailure("post-1", "r", T);
    expect(store.waitingForSummary()).toEqual([]);
    expect(store.waitingPosts()).toEqual([]);
    expect(store.countExhausted()).toBe(1);
    expect(store.countPostsExhausted()).toBe(1);
  });

  it("a valid row at 3 failures is not counted as exhausted", () => {
    addTranscript("v1", "ok");
    store.save(row("v1"));
    for (let i = 0; i < 3; i++) store.recordFailure("v1", "r", T);
    expect(store.countExhausted()).toBe(0);
  });

  it("get answers undefined for an invalid and for a non-JSON row, the row for a valid one", () => {
    rawJson("v1", '{"bad":1}');
    expect(store.get("v1")).toBeUndefined();
    rawJson("v1", "{broken");
    expect(store.get("v1")).toBeUndefined();
    store.save(row("v1"));
    expect(store.get("v1")).toEqual(row("v1"));
  });

  it("a save over an invalid row replaces it and clears the failure", () => {
    addTranscript("v1", "ok");
    rawJson("v1", '{"bad":1}');
    store.recordFailure("v1", "r", T);
    store.save(row("v1"));
    expect(store.waitingForSummary()).toEqual([]);
    expect(store.failure("v1")).toBeUndefined();
    expect(store.get("v1")?.summary.verdict).toBe("watch");
  });
});
