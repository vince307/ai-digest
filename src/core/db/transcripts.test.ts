import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createItemStore, type NewItem } from "./items";
import { openDatabase, type Db } from "./open";
import { ATTEMPT_LIMIT } from "./attempts";
import { createTranscriptStore, type TranscriptStore } from "./transcripts";

const NOW = new Date("2026-11-10T12:00:00Z");
const hoursBefore = (h: number) => new Date(NOW.getTime() - h * 3600_000).toISOString();

let dir: string;
let db: Db;
let store: TranscriptStore;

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

const raw = (itemId: string, status: string, text: string | null, extra = "") =>
  db
    .prepare(
      `INSERT INTO transcripts (item_id, status, last_attempt_at, text${extra ? ", " + extra.split("=")[0] : ""})
       VALUES (?, ?, '2026-11-10T00:00:00Z', ?${extra ? ", " + extra.split("=")[1] : ""})`,
    )
    .run(itemId, status, text);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-"));
  db = openDatabase(join(dir, "t.db"));
  store = createTranscriptStore(db);
  addItem({ id: "v1" });
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("transcripts table constraints", () => {
  it("rejects a bad status", () => {
    expect(() => raw("v1", "weird", null)).toThrow(/CHECK/);
  });
  it("rejects ok without text and text with a non-ok status", () => {
    expect(() => raw("v1", "ok", null)).toThrow(/CHECK/);
    expect(() => raw("v1", "error", "some text")).toThrow(/CHECK/);
  });
  it("rejects negative attempts", () => {
    expect(() => raw("v1", "error", null, "attempts=-1")).toThrow(/CHECK/);
  });
  it("rejects an orphan item_id", () => {
    expect(() => raw("nope", "error", null)).toThrow(/FOREIGN KEY constraint failed/);
  });
  it("cascades when the item is deleted", () => {
    raw("v1", "error", null);
    db.prepare("DELETE FROM items WHERE id = 'v1'").run();
    expect(db.prepare("SELECT count(*) AS n FROM transcripts").get()).toEqual({ n: 0 });
  });
});

describe("transcript store", () => {
  it("counts attempts and replaces status, detail and text", () => {
    expect(store.recordAttempt("v1", { status: "error", detail: "boom" }, "2026-11-10T01:00:00Z")).toBe(true);
    expect(store.get("v1")).toMatchObject({ itemId: "v1", status: "error", attempts: 1, detail: "boom" });
    expect(
      store.recordAttempt(
        "v1",
        { status: "ok", mechanism: "primary", language: "en", trackKind: "asr", text: "[00:00] hi", chars: 10 },
        "2026-11-10T02:00:00Z",
      ),
    ).toBe(true);
    expect(store.get("v1")).toMatchObject({
      status: "ok",
      attempts: 2,
      mechanism: "primary",
      language: "en",
      trackKind: "asr",
      text: "[00:00] hi",
      chars: 10,
      lastAttemptAt: "2026-11-10T02:00:00Z",
    });
  });
  it("never overwrites an ok row", () => {
    store.recordAttempt("v1", { status: "ok", mechanism: "fallback", text: "kept", chars: 4 }, "2026-11-10T01:00:00Z");
    expect(store.recordAttempt("v1", { status: "error", detail: "late" }, "2026-11-10T02:00:00Z")).toBe(false);
    expect(store.get("v1")).toMatchObject({ status: "ok", text: "kept", attempts: 1 });
  });
  it("get returns undefined for an unknown item", () => {
    expect(store.get("zzz")).toBeUndefined();
  });
});

describe("waitingVideos and findVideo", () => {
  it("returns waitingSince = items.seen_at", () => {
    addItem({ id: "ws", seenAt: "2026-11-02T03:04:05Z" });
    expect(store.waitingVideos(NOW).find((v) => v.id === "ws")?.waitingSince).toBe("2026-11-02T03:04:05Z");
  });

  it("selects retryable videos, in published order, and excludes final ones", () => {
    addItem({ id: "a_none", publishedAt: "2026-10-01T00:00:00Z" });
    addItem({ id: "b_blocked", publishedAt: "2026-10-02T00:00:00Z" });
    addItem({ id: "c_error", publishedAt: "2026-10-03T00:00:00Z" });
    addItem({ id: "d_young", publishedAt: hoursBefore(47) });
    addItem({ id: "e_edge", publishedAt: hoursBefore(48) });
    addItem({ id: "f_old", publishedAt: "2026-10-04T00:00:00Z" });
    addItem({ id: "g_ok", publishedAt: "2026-10-05T00:00:00Z" });
    addItem({ id: "h_unavail", publishedAt: "2026-10-06T00:00:00Z" });
    addItem({ id: "i_age", publishedAt: "2026-10-07T00:00:00Z" });
    addItem({ id: "j_pending", filterStatus: "pending" });
    addItem({ id: "k_short", filterStatus: "too_short" });
    addItem({ id: "l_post", kind: "post", durationSec: null });
    addItem({ id: "m_lang", publishedAt: "2026-10-01T00:00:00Z" });
    db.prepare("UPDATE items SET audio_language = 'en-US' WHERE id = 'm_lang'").run();
    store.recordAttempt("b_blocked", { status: "blocked" }, "x");
    store.recordAttempt("c_error", { status: "error" }, "x");
    store.recordAttempt("d_young", { status: "no_captions" }, "x");
    store.recordAttempt("e_edge", { status: "no_captions" }, "x");
    store.recordAttempt("f_old", { status: "no_captions" }, "x");
    store.recordAttempt("g_ok", { status: "ok", text: "t", chars: 1 }, "x");
    store.recordAttempt("h_unavail", { status: "unavailable" }, "x");
    store.recordAttempt("i_age", { status: "age_restricted" }, "x");
    const waiting = store.waitingVideos(NOW);
    expect(waiting.map((v) => v.id)).toEqual(["a_none", "m_lang", "v1", "b_blocked", "c_error", "d_young"]);
    expect(waiting.find((v) => v.id === "m_lang")).toEqual({
      id: "m_lang",
      title: "Title m_lang",
      publishedAt: "2026-10-01T00:00:00Z",
      audioLanguage: "en-US",
      waitingSince: "2026-11-07T06:00:00Z",
    });
  });
  it("findVideo returns only an accepted video", () => {
    addItem({ id: "p", kind: "post", durationSec: null });
    addItem({ id: "q", filterStatus: "too_short" });
    expect(store.findVideo("v1")).toMatchObject({ id: "v1", audioLanguage: null });
    expect(store.findVideo("p")).toBeUndefined();
    expect(store.findVideo("q")).toBeUndefined();
    expect(store.findVideo("none")).toBeUndefined();
  });
});

describe("attempt limit", () => {
  const fail = (id: string, status: "blocked" | "error", times: number) => {
    for (let i = 0; i < times; i++) store.recordAttempt(id, { status }, "2026-11-10T01:00:00Z");
  };

  it("the limit is 3", () => {
    expect(ATTEMPT_LIMIT).toBe(3);
  });

  it.each(["blocked", "error"] as const)("a %s row is waiting at attempts 2 and not at 3", (status) => {
    addItem({ id: "w" });
    fail("w", status, 2);
    expect(store.waitingVideos(NOW).map((v) => v.id)).toContain("w");
    fail("w", status, 1);
    expect(store.get("w")!.attempts).toBe(3);
    expect(store.waitingVideos(NOW).map((v) => v.id)).not.toContain("w");
  });

  it("orders by attempts ascending (no row = 0), then published_at, then id", () => {
    addItem({ id: "old_tried", publishedAt: "2026-10-01T00:00:00Z" });
    addItem({ id: "new_fresh", publishedAt: "2026-10-09T00:00:00Z" });
    addItem({ id: "mid_twice", publishedAt: "2026-10-02T00:00:00Z" });
    fail("old_tried", "error", 1);
    fail("mid_twice", "blocked", 2);
    const ids = store.waitingVideos(NOW).map((v) => v.id);
    expect(ids).toEqual(["new_fresh", "v1", "old_tried", "mid_twice"]);
  });

  it("countExhausted counts accepted blocked/error videos at the limit and nothing else", () => {
    addItem({ id: "e1" });
    addItem({ id: "e2" });
    addItem({ id: "low" });
    addItem({ id: "nc" });
    addItem({ id: "pend", filterStatus: "pending" });
    fail("e1", "blocked", 3);
    fail("e2", "error", 4);
    fail("low", "error", 2);
    for (let i = 0; i < 3; i++) store.recordAttempt("nc", { status: "no_captions" }, "x");
    fail("pend", "error", 3);
    expect(store.countExhausted()).toBe(2);
  });
});

describe("uncounted attempts (rule R)", () => {
  it("count:false on a new video stores the result with attempts 0 and the video stays waiting", () => {
    store.recordAttempt("v1", { status: "blocked", detail: "wall" }, "2026-11-10T01:00:00Z", { count: false });
    expect(store.get("v1")).toMatchObject({ status: "blocked", attempts: 0, detail: "wall" });
    expect(store.waitingVideos(NOW).map((v) => v.id)).toContain("v1");
  });

  it("count:false on an existing row updates status, detail and time but keeps attempts", () => {
    store.recordAttempt("v1", { status: "error", detail: "a" }, "2026-11-10T01:00:00Z");
    store.recordAttempt("v1", { status: "error", detail: "b" }, "2026-11-10T02:00:00Z");
    store.recordAttempt("v1", { status: "blocked", detail: "c" }, "2026-11-10T03:00:00Z", { count: false });
    expect(store.get("v1")).toMatchObject({
      status: "blocked",
      attempts: 2,
      detail: "c",
      lastAttemptAt: "2026-11-10T03:00:00Z",
    });
  });

  it("countAttempt adds one to a blocked row and the video leaves waitingVideos at the limit", () => {
    store.recordAttempt("v1", { status: "blocked" }, "x");
    store.recordAttempt("v1", { status: "blocked" }, "x");
    store.recordAttempt("v1", { status: "blocked" }, "x", { count: false });
    expect(store.countAttempt("v1")).toBe(3);
    expect(store.get("v1")!.attempts).toBe(3);
    expect(store.waitingVideos(NOW).map((v) => v.id)).not.toContain("v1");
  });

  it("countAttempt leaves an ok row unchanged and returns undefined", () => {
    store.recordAttempt("v1", { status: "ok", mechanism: "primary", text: "t", chars: 1 }, "x");
    expect(store.countAttempt("v1")).toBeUndefined();
    expect(store.get("v1")).toMatchObject({ status: "ok", attempts: 1 });
  });
});
