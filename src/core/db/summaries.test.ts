import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createItemStore, type NewItem } from "./items";
import { openDatabase, type Db } from "./open";
import { createSummaryStore, type SummaryRow, type SummaryStore } from "./summaries";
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
    addItem({ id: "post", kind: "post", durationSec: null });
    addItem({ id: "e" });
    addTranscript("e", "error");
    expect(store.findInput("zzz")).toEqual({ reason: "unknown" });
    expect(store.findInput("p")).toEqual({ reason: "not_accepted_video" });
    expect(store.findInput("post")).toEqual({ reason: "not_accepted_video" });
    expect(store.findInput("e")).toEqual({ reason: "no_ok_transcript", transcriptStatus: "error" });
    expect(store.findInput("v1")).toEqual({ reason: "no_ok_transcript", transcriptStatus: "none" });
  });
});
