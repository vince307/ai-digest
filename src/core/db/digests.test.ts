import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  classifyPost,
  classifyVideo,
  createDigestStore,
  heldTotal,
  sendState,
  validateSummary,
  type DigestStore,
  type HeldReason,
  type VideoStateRow,
} from "./digests";
import { createItemStore, type NewItem } from "./items";
import { openDatabase, type Db } from "./open";
import { createSummaryStore } from "./summaries";
import { createTranscriptStore } from "./transcripts";
import type { TranscriptStatus } from "../transcripts/types";

let dir: string;
let db: Db;
let store: DigestStore;

const NOW = new Date("2026-11-13T05:00:00Z");
const LATER = new Date("2026-11-20T05:00:00Z");

const noHeld = (over: Partial<Record<HeldReason, number>> = {}): Record<HeldReason, number> => ({
  pending: 0,
  no_row: 0,
  blocked: 0,
  error: 0,
  no_captions_young: 0,
  no_summary: 0,
  ...over,
});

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

const addTranscript = (id: string, status: TranscriptStatus) =>
  createTranscriptStore(db).recordAttempt(
    id,
    status === "ok"
      ? { status, mechanism: "primary", language: "en", trackKind: "manual", text: "hello", chars: 5 }
      : { status },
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

const save = (id: string, over: Record<string, unknown> = {}, createdAt = "2026-11-10T01:00:00Z") =>
  createSummaryStore(db).save({
    itemId: id,
    summary: summary(over),
    model: "m1",
    promptSha256: "h1",
    inputChars: 100,
    trimmed: false,
    usage: null,
    costUsd: null,
    createdAt,
  });

const rawSummary = (id: string, json: string) =>
  db
    .prepare(
      `INSERT OR REPLACE INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
       VALUES (?, 'watch', ?, 'm', 'h', 1, 0, '2026-11-10T01:00:00Z')`,
    )
    .run(id, json);

/** An accepted video with an ok transcript and a valid summary. */
const ready = (id: string, over: Partial<NewItem> = {}, sum: Record<string, unknown> = {}) => {
  addItem({ id, ...over });
  addTranscript(id, "ok");
  save(id, sum);
};

const FEED = "https://simonwillison.net/atom/everything/";

/** An accepted post with a stored text; `complete` defaults to true. */
const addPost = (id: string, over: Partial<NewItem> = {}, complete = 1, withText = true) => {
  addItem({
    id,
    kind: "post",
    sourceId: FEED,
    url: `https://simonwillison.net/${id}`,
    durationSec: null,
    ...over,
  });
  if (withText) {
    db.prepare(
      "INSERT INTO post_texts (item_id, origin, complete, text, chars, fetched_at) VALUES (?, 'feed', ?, 'tekst', 5, '2026-11-10T00:00:00Z')",
    ).run(id, complete);
  }
};

const readyIds = (now = NOW) => store.eligible(now).ready.map((r) => r.id);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-"));
  db = openDatabase(join(dir, "t.db"));
  store = createDigestStore(db);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("eligibility", () => {
  it("lists a summarised video in the summary section", () => {
    ready("v1");
    expect(store.eligible(NOW)).toEqual({
      ready: [{ id: "v1", section: "summary" }],
      invalid: [],
      held: noHeld(),
      oldestHeld: null,
    });
  });

  it("lists unavailable, age_restricted and an old no_captions video under no_transcript", () => {
    addItem({ id: "u1" });
    addTranscript("u1", "unavailable");
    addItem({ id: "a1", publishedAt: "2026-11-02T00:00:00Z" });
    addTranscript("a1", "age_restricted");
    addItem({ id: "n1", publishedAt: "2026-11-11T04:00:00Z" }); // 49 h before NOW
    addTranscript("n1", "no_captions");
    expect(store.eligible(NOW).ready).toEqual([
      { id: "u1", section: "no_transcript" },
      { id: "a1", section: "no_transcript" },
      { id: "n1", section: "no_transcript" },
    ]);
  });

  it("holds a no_captions video younger than 48 h", () => {
    addItem({ id: "n2", publishedAt: "2026-11-11T06:00:00Z" }); // 47 h before NOW
    addTranscript("n2", "no_captions");
    const r = store.eligible(NOW);
    expect(r.ready).toEqual([]);
    expect(r.held).toEqual(noHeld({ no_captions_young: 1 }));
  });

  it("holds the rest with the right reasons and ignores filtered items", () => {
    addItem({ id: "p1", filterStatus: "pending", durationSec: null });
    addItem({ id: "r1" }); // accepted, no transcript row
    addItem({ id: "b1" });
    addTranscript("b1", "blocked");
    addItem({ id: "e1" });
    addTranscript("e1", "error");
    addItem({ id: "s1" });
    addTranscript("s1", "ok"); // ok transcript, no summary
    addItem({ id: "x1", filterStatus: "too_short" });
    addItem({ id: "x2", filterStatus: "too_old" });
    addPost("post-1111111111111111", { filterStatus: "too_old" });
    const r = store.eligible(NOW);
    expect(r.ready).toEqual([]);
    expect(r.invalid).toEqual([]);
    expect(r.held).toEqual(noHeld({ pending: 1, no_row: 1, blocked: 1, error: 1, no_summary: 1 }));
  });

  it("orders by published_at, then id", () => {
    ready("b", { publishedAt: "2026-11-02T00:00:00Z" });
    ready("a", { publishedAt: "2026-11-02T00:00:00Z" });
    ready("c", { publishedAt: "2026-11-01T00:00:00Z" });
    expect(readyIds()).toEqual(["c", "a", "b"]);
  });

  it("reports corrupt and schema-invalid summaries as invalid, not eligible", () => {
    addItem({ id: "c1" });
    addTranscript("c1", "ok");
    rawSummary("c1", "{not json");
    addItem({ id: "c2" });
    addTranscript("c2", "ok");
    rawSummary("c2", JSON.stringify({ tldr: "only" }));
    const r = store.eligible(NOW);
    expect(r.ready).toEqual([]);
    expect(r.invalid.map((i) => i.id)).toEqual(["c1", "c2"]);
    expect(r.invalid.every((i) => i.reason.length > 0)).toBe(true);
  });
});

describe("eligible parity (one item per branch, populated database)", () => {
  const P = (n: number) => `post-${String(n).padStart(16, "0")}`;
  const failSummary = (id: string, times: number) => {
    for (let i = 0; i < times; i++) createSummaryStore(db).recordFailure(id, "bad output", "2026-11-10T02:00:00Z");
  };
  const failTranscript = (id: string, status: "blocked" | "error", times: number) => {
    for (let i = 0; i < times; i++) addTranscript(id, status);
  };

  it("returns the same full result for every classification branch", () => {
    addItem({ id: "v-pending", filterStatus: "pending", durationSec: null, publishedAt: "2026-10-20T00:00:00Z" });
    ready("v-summary", { publishedAt: "2026-10-21T00:00:00Z" });
    addItem({ id: "v-invalid", publishedAt: "2026-10-22T00:00:00Z" });
    addTranscript("v-invalid", "ok");
    rawSummary("v-invalid", JSON.stringify({ tldr: "only" }));
    addItem({ id: "v-unavailable", publishedAt: "2026-10-23T00:00:00Z" });
    addTranscript("v-unavailable", "unavailable");
    addItem({ id: "v-age", publishedAt: "2026-10-24T00:00:00Z" });
    addTranscript("v-age", "age_restricted");
    addItem({ id: "v-nc47", publishedAt: "2026-11-11T06:00:00Z" }); // 47 h before NOW
    addTranscript("v-nc47", "no_captions");
    addItem({ id: "v-nc49", publishedAt: "2026-11-11T04:00:00Z" }); // 49 h before NOW
    addTranscript("v-nc49", "no_captions");
    addItem({ id: "v-ok-under", publishedAt: "2026-10-25T00:00:00Z" });
    addTranscript("v-ok-under", "ok");
    failSummary("v-ok-under", 2);
    addItem({ id: "v-ok-limit", publishedAt: "2026-10-26T00:00:00Z" });
    addTranscript("v-ok-limit", "ok");
    failSummary("v-ok-limit", 3);
    addItem({ id: "v-blocked-under", publishedAt: "2026-10-27T00:00:00Z" });
    failTranscript("v-blocked-under", "blocked", 2);
    addItem({ id: "v-blocked-limit", publishedAt: "2026-10-28T00:00:00Z" });
    failTranscript("v-blocked-limit", "blocked", 3);
    addItem({ id: "v-error-under", publishedAt: "2026-10-29T00:00:00Z" });
    failTranscript("v-error-under", "error", 2);
    addItem({ id: "v-error-limit", publishedAt: "2026-10-30T00:00:00Z" });
    failTranscript("v-error-limit", "error", 3);
    addItem({ id: "v-no-row", publishedAt: "2026-10-31T00:00:00Z" });
    ready("v-claimed", { publishedAt: "2026-10-19T00:00:00Z" });
    addItem({ id: "v-too-short", filterStatus: "too_short", publishedAt: "2026-10-18T00:00:00Z" });

    addPost(P(1), { publishedAt: "2026-10-21T00:00:00Z" });
    save(P(1));
    addPost(P(2), { publishedAt: "2026-10-22T00:00:00Z" });
    rawSummary(P(2), "{not json");
    addPost(P(3), { publishedAt: "2026-10-23T00:00:00Z" }, 1, false);
    addPost(P(4), { publishedAt: "2026-10-24T00:00:00Z" });
    failSummary(P(4), 3);
    addPost(P(5), { publishedAt: "2026-10-25T00:00:00Z" });
    failSummary(P(5), 2);
    addPost(P(6), { publishedAt: "2026-10-19T00:00:00Z" });
    save(P(6));
    store.saveDigest("2026-W44", "digest/2026-W44.md", NOW);
    store.claim("2026-W44", [{ id: "v-claimed", section: "summary" }, { id: P(6), section: "post" }], NOW);

    const r = store.eligible(NOW);
    expect(r.ready).toEqual([
      { id: P(1), section: "post" },
      { id: P(4), section: "post" },
      { id: "v-summary", section: "summary" },
      { id: "v-unavailable", section: "no_transcript" },
      { id: "v-age", section: "no_transcript" },
      { id: "v-ok-limit", section: "no_transcript" },
      { id: "v-blocked-limit", section: "no_transcript" },
      { id: "v-error-limit", section: "no_transcript" },
      { id: "v-nc49", section: "no_transcript" },
    ]);
    expect(r.invalid.map((i) => i.id)).toEqual([P(2), "v-invalid"]);
    expect(r.invalid.every((i) => i.reason.length > 0)).toBe(true);
    expect(r.held).toEqual({ pending: 1, no_row: 2, blocked: 1, error: 1, no_captions_young: 1, no_summary: 2 });
    expect(r.oldestHeld).toBe("2026-10-20T00:00:00Z");
  });
});

describe("exhausted failures", () => {
  const failTranscript = (id: string, status: "blocked" | "error", times: number) => {
    for (let i = 0; i < times; i++) addTranscript(id, status);
  };
  const failSummary = (id: string, times: number) => {
    for (let i = 0; i < times; i++) createSummaryStore(db).recordFailure(id, "bad output", "2026-11-10T02:00:00Z");
  };

  it.each(["blocked", "error"] as const)("holds %s at 2 attempts and lists it under no_transcript at 3", (status) => {
    addItem({ id: "t1" });
    failTranscript("t1", status, 2);
    let r = store.eligible(NOW);
    expect(r.ready).toEqual([]);
    expect(r.held).toEqual(noHeld({ [status]: 1 }));
    addTranscript("t1", status);
    r = store.eligible(NOW);
    expect(r.ready).toEqual([{ id: "t1", section: "no_transcript" }]);
    expect(r.held).toEqual(noHeld());
  });

  it("holds an ok transcript with 2 summary failures and lists it at 3", () => {
    addItem({ id: "s1" });
    addTranscript("s1", "ok");
    failSummary("s1", 2);
    expect(store.eligible(NOW)).toMatchObject({ ready: [], held: noHeld({ no_summary: 1 }) });
    failSummary("s1", 1);
    expect(store.eligible(NOW)).toMatchObject({
      ready: [{ id: "s1", section: "no_transcript" }],
      held: noHeld(),
    });
  });

  it("keeps the summary section when a summary exists next to a stale failure row", () => {
    ready("v1");
    failSummary("v1", 3);
    expect(store.eligible(NOW).ready).toEqual([{ id: "v1", section: "summary" }]);
  });

  it("entries flag only an exhausted summary failure, not transcript failures or a cleared one", () => {
    addItem({ id: "tf", publishedAt: "2026-11-01T00:00:00Z" });
    failTranscript("tf", "blocked", 3);
    addItem({ id: "sf", publishedAt: "2026-11-02T00:00:00Z" });
    addTranscript("sf", "ok");
    failSummary("sf", 3);
    addItem({ id: "cl", publishedAt: "2026-11-03T00:00:00Z" });
    addTranscript("cl", "ok");
    failSummary("cl", 3);
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.claim("2026-W46", store.eligible(NOW).ready, NOW);
    save("cl"); // a later save clears the failure row
    const flags = Object.fromEntries(store.entries("2026-W46").map((e) => [e.id, e.summaryFailed]));
    expect(flags).toEqual({ tf: false, sf: true, cl: false });
  });

  it("an exhausted item claimed in week A is never eligible again", () => {
    addItem({ id: "t1" });
    failTranscript("t1", "error", 3);
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.claim("2026-W46", store.eligible(NOW).ready, NOW);
    expect(readyIds(LATER)).toEqual([]);
  });
});

describe("lost items (the boundary is the claim, not a timestamp)", () => {
  const buildA = () => {
    const first = store.eligible(NOW).ready;
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.claim("2026-W46", first, NOW);
    return first.map((r) => r.id);
  };

  it("L1: summarised after build A, published and seen before it, appears in build B", () => {
    ready("v0");
    addItem({ id: "late", seenAt: "2026-11-05T00:00:00Z" });
    addTranscript("late", "ok");
    expect(buildA()).toEqual(["v0"]);
    save("late", {}, "2026-11-14T00:00:00Z");
    expect(readyIds(LATER)).toEqual(["late"]);
  });

  it("L2: pending at build A, accepted later with its old seen_at, appears in build B", () => {
    ready("v0");
    addItem({ id: "prem", filterStatus: "pending", durationSec: null, seenAt: "2026-11-05T00:00:00Z" });
    buildA();
    createItemStore(db).resolvePending("prem", 900, null, "accepted");
    addTranscript("prem", "ok");
    save("prem");
    expect(readyIds(LATER)).toEqual(["prem"]);
  });

  it("L3: blocked at build A, ok with a summary later, appears in build B", () => {
    ready("v0");
    addItem({ id: "blk" });
    addTranscript("blk", "blocked");
    expect(buildA()).toEqual(["v0"]);
    addTranscript("blk", "ok");
    save("blk");
    expect(readyIds(LATER)).toEqual(["blk"]);
  });

  it("L4: corrupt summary at build A (unclaimed), fixed later, appears in build B", () => {
    ready("v0");
    addItem({ id: "bad" });
    addTranscript("bad", "ok");
    rawSummary("bad", "{broken");
    expect(buildA()).toEqual(["v0"]);
    save("bad");
    expect(readyIds(LATER)).toEqual(["bad"]);
  });
});

describe("repeated items", () => {
  const claimAll = (week: string, now = NOW) => {
    store.saveDigest(week, `digest/${week}.md`, now);
    store.claim(week, store.eligible(now).ready, now);
  };

  it("R1: a claimed item re-saved with a new created_at and verdict is not eligible again", () => {
    ready("v1");
    claimAll("2026-W46");
    save("v1", { verdict: "skip" }, "2026-11-18T00:00:00Z"); // the --force path
    expect(readyIds(LATER)).toEqual([]);
    expect(store.entries("2026-W46").map((e) => [e.id, e.verdict])).toEqual([["v1", "skip"]]);
  });

  it("R2: nothing new in the same week gives an empty eligible set and unchanged entries", () => {
    ready("v1");
    ready("v2");
    claimAll("2026-W46");
    expect(readyIds(new Date("2026-11-14T05:00:00Z"))).toEqual([]);
    expect(store.entries("2026-W46")).toHaveLength(2);
  });

  it("R3: a pending row deleted and re-inserted with a new seen_at is claimed once, after acceptance", () => {
    const items = createItemStore(db);
    addItem({ id: "p1", filterStatus: "pending", durationSec: null });
    expect(readyIds()).toEqual([]);
    items.deletePending("p1");
    addItem({ id: "p1", filterStatus: "pending", durationSec: null, seenAt: "2026-11-12T00:00:00Z" });
    expect(readyIds()).toEqual([]);
    items.resolvePending("p1", 600, null, "accepted");
    addTranscript("p1", "ok");
    save("p1");
    claimAll("2026-W46");
    expect(store.entries("2026-W46").map((e) => e.id)).toEqual(["p1"]);
    expect(readyIds(LATER)).toEqual([]);
  });

  it("R4: claiming an already claimed id throws", () => {
    ready("v1");
    claimAll("2026-W46");
    store.saveDigest("2026-W47", "digest/2026-W47.md", LATER);
    expect(() => store.claim("2026-W47", [{ id: "v1", section: "summary" }], LATER)).toThrow(/UNIQUE|PRIMARYKEY/);
  });
});

describe("saveDigest", () => {
  it("inserts on the first call and moves built_at only on the second", () => {
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.saveDigest("2026-W46", "digest/2026-W46.md", LATER);
    expect(db.prepare("SELECT week, path, created_at, built_at, sent_at FROM digests").all()).toEqual([
      {
        week: "2026-W46",
        path: "digest/2026-W46.md",
        created_at: NOW.toISOString(),
        built_at: LATER.toISOString(),
        sent_at: null,
      },
    ]);
  });
});

describe("entries", () => {
  it("returns claimed items of that week with their current verdict and validated summary", () => {
    ready("v2", { publishedAt: "2026-11-03T00:00:00Z", durationSec: 1500 }, { verdict: "skim" });
    ready("v1", { publishedAt: "2026-11-02T00:00:00Z" });
    addItem({ id: "n1" });
    addTranscript("n1", "unavailable");
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.claim("2026-W46", store.eligible(NOW).ready, NOW);
    ready("w2");
    store.saveDigest("2026-W47", "digest/2026-W47.md", LATER);
    store.claim("2026-W47", store.eligible(LATER).ready, LATER);

    const e = store.entries("2026-W46");
    expect(e.map((x) => x.id)).toEqual(["n1", "v1", "v2"]); // published_at order
    const v2 = e.find((x) => x.id === "v2")!;
    expect(v2).toMatchObject({
      title: "Title v2",
      url: "https://www.youtube.com/watch?v=v2",
      publishedAt: "2026-11-03T00:00:00Z",
      durationSec: 1500,
      sourceId: "UC1",
      section: "summary",
      verdict: "skim",
      summary: { ok: true, summary: { verdict: "skim", tldr: "t" } },
    });
    expect(e.find((x) => x.id === "n1")).toMatchObject({ section: "no_transcript", verdict: null, summary: null });
  });

  it("marks a claimed summary that later became corrupt as not ok, keeping its verdict", () => {
    ready("v1");
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.claim("2026-W46", store.eligible(NOW).ready, NOW);
    rawSummary("v1", "{broken");
    const [e] = store.entries("2026-W46");
    expect(e.verdict).toBe("watch");
    expect(e.summary).toMatchObject({ ok: false });
  });

  it("an invalid claimed summary at the attempt limit is summaryFailed with no summary (OB-335)", () => {
    ready("v1");
    ready("v2");
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.claim("2026-W46", store.eligible(NOW).ready, NOW);
    rawSummary("v1", "{broken");
    rawSummary("v2", '{"bad":1}');
    for (let i = 0; i < 3; i++) createSummaryStore(db).recordFailure("v1", "r", "2026-11-10T00:00:00Z");
    for (let i = 0; i < 2; i++) createSummaryStore(db).recordFailure("v2", "r", "2026-11-10T00:00:00Z");
    const e = store.entries("2026-W46");
    expect(e.find((x) => x.id === "v1")).toMatchObject({ summaryFailed: true, summary: null });
    expect(e.find((x) => x.id === "v2")).toMatchObject({ summaryFailed: false, summary: { ok: false } });
  });

  it("a claimed no_transcript item at the failure limit keeps summaryFailed after a by-id summary", () => {
    ready("v1");
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.claim("2026-W46", [{ id: "v1", section: "no_transcript" }], NOW);
    for (let i = 0; i < 3; i++) createSummaryStore(db).recordFailure("v1", "r", "2026-11-10T00:00:00Z");
    const valid = store.entries("2026-W46").find((x) => x.id === "v1");
    expect(valid).toMatchObject({ summaryFailed: true });
  });

  it("is empty for an unknown week", () => {
    expect(store.entries("2030-W01")).toEqual([]);
  });
});

describe("send state", () => {
  const T1 = new Date("2026-11-16T06:00:00Z");
  const T2 = new Date("2026-11-17T06:00:00Z");
  const week = (w: string) => store.saveDigest(w, `digest/${w}.md`, NOW);

  it("digest() returns the row with both markers, or undefined", () => {
    expect(store.digest("2026-W46")).toBeUndefined();
    week("2026-W46");
    expect(store.digest("2026-W46")).toEqual({
      week: "2026-W46",
      path: "digest/2026-W46.md",
      sentAt: null,
      sendStartedAt: null,
    });
  });

  it("auto beginSend on a fresh week sets the marker and returns fresh", () => {
    week("2026-W46");
    expect(store.beginSend("2026-W46", T1, "auto")).toEqual({ state: "fresh", previous: null });
    expect(store.digest("2026-W46")?.sendStartedAt).toBe(T1.toISOString());
  });

  it("auto beginSend on an uncertain week (marker, no sent_at) leaves the marker and returns uncertain", () => {
    week("2026-W46");
    store.beginSend("2026-W46", T1, "auto");
    expect(store.beginSend("2026-W46", T2, "auto")).toEqual({ state: "uncertain", previous: T1.toISOString() });
    expect(store.digest("2026-W46")?.sendStartedAt).toBe(T1.toISOString());
  });

  it("auto beginSend on a sent week returns sent and changes nothing", () => {
    week("2026-W46");
    store.beginSend("2026-W46", T1, "auto");
    store.markSent("2026-W46", T1);
    expect(store.beginSend("2026-W46", T2, "auto")).toEqual({ state: "sent", previous: T1.toISOString() });
    expect(store.digest("2026-W46")).toMatchObject({ sentAt: T1.toISOString(), sendStartedAt: T1.toISOString() });
  });

  it("beginSend on a week without a row returns missing", () => {
    expect(store.beginSend("2026-W46", T1, "auto")).toEqual({ state: "missing", previous: null });
    expect(store.beginSend("2026-W46", T1, "explicit")).toEqual({ state: "missing", previous: null });
    expect(store.digest("2026-W46")).toBeUndefined();
  });

  it("explicit beginSend always sets the marker and returns the previous one", () => {
    week("2026-W46");
    expect(store.beginSend("2026-W46", T1, "explicit").previous).toBeNull();
    store.markSent("2026-W46", T1);
    expect(store.beginSend("2026-W46", T2, "explicit").previous).toBe(T1.toISOString());
    expect(store.digest("2026-W46")?.sendStartedAt).toBe(T2.toISOString());
  });

  it("markSent sets sent_at and restoreSendStarted writes the previous marker back", () => {
    week("2026-W46");
    store.beginSend("2026-W46", T1, "auto");
    store.markSent("2026-W46", T2);
    expect(store.digest("2026-W46")?.sentAt).toBe(T2.toISOString());
    store.restoreSendStarted("2026-W46", null);
    expect(store.digest("2026-W46")?.sendStartedAt).toBeNull();
    store.restoreSendStarted("2026-W46", T1.toISOString());
    expect(store.digest("2026-W46")?.sendStartedAt).toBe(T1.toISOString());
  });

  it("unsentOlder lists earlier weeks without sent_at, ascending, weeks only", () => {
    for (const w of ["2026-W47", "2026-W44", "2026-W45", "2026-W46", "2026-W43"]) week(w);
    store.markSent("2026-W45", T1);
    store.beginSend("2026-W46", T1, "auto");
    expect(store.unsentOlder("2026-W47")).toEqual([
      { week: "2026-W43" },
      { week: "2026-W44" },
      { week: "2026-W46" },
    ]);
    expect(store.unsentOlder("2026-W43")).toEqual([]);
  });

  it("saveDigest keeps the send markers when a week is rebuilt", () => {
    week("2026-W46");
    store.beginSend("2026-W46", T1, "auto");
    store.markSent("2026-W46", T1);
    store.saveDigest("2026-W46", "digest/2026-W46.md", LATER);
    expect(store.digest("2026-W46")).toMatchObject({ sentAt: T1.toISOString(), sendStartedAt: T1.toISOString() });
  });
});

describe("posts", () => {
  const P = (n: number) => `post-${String(n).padStart(16, "0")}`;

  it("lists a post with a valid summary as ready post, never a too_old one", () => {
    addPost(P(1));
    save(P(1));
    addPost(P(2), { filterStatus: "too_old" });
    expect(store.eligible(NOW).ready).toEqual([{ id: P(1), section: "post" }]);
  });

  it("reports an invalid stored post summary as invalid", () => {
    addPost(P(1));
    rawSummary(P(1), "{}");
    const r = store.eligible(NOW);
    expect(r.ready).toEqual([]);
    expect(r.invalid.map((i) => i.id)).toEqual([P(1)]);
  });

  it("lists a post with an exhausted summary failure and holds one still waiting", () => {
    addPost(P(1));
    addPost(P(2));
    const f = db.prepare(
      "INSERT INTO summary_failures (item_id, attempts, last_attempt_at, reason) VALUES (?, ?, '2026-11-10T00:00:00Z', 'x')",
    );
    f.run(P(1), 3);
    f.run(P(2), 1);
    const r = store.eligible(NOW);
    expect(r.ready).toEqual([{ id: P(1), section: "post" }]);
    expect(r.held).toEqual(noHeld({ no_summary: 1 }));
  });

  it("holds a post without a post_texts row as no_row", () => {
    addPost(P(1), {}, 1, false);
    expect(store.eligible(NOW).held).toEqual(noHeld({ no_row: 1 }));
  });

  it("does not claim a claimed post again", () => {
    addPost(P(1));
    save(P(1));
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.claim("2026-W46", store.eligible(NOW).ready, NOW);
    expect(readyIds(LATER)).toEqual([]);
  });

  it("entries carries textComplete for posts and null for videos", () => {
    addPost(P(1), {}, 0);
    save(P(1));
    ready("vid00000001");
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.claim("2026-W46", store.eligible(NOW).ready, NOW);
    const e = Object.fromEntries(store.entries("2026-W46").map((x) => [x.id, x]));
    expect(e[P(1)]?.textComplete).toBe(false);
    expect(e[P(1)]?.section).toBe("post");
    expect(e["vid00000001"]?.textComplete).toBeNull();
  });

  it("oldestHeld is the oldest held publication date across both kinds, null when nothing is held", () => {
    expect(store.eligible(NOW).oldestHeld).toBeNull();
    addItem({ id: "vid00000002", publishedAt: "2026-11-03T00:00:00Z" });
    addTranscript("vid00000002", "ok"); // waiting for a summary
    addPost(P(1), { publishedAt: "2026-11-02T00:00:00Z" }); // waiting for a summary
    expect(store.eligible(NOW).oldestHeld).toBe("2026-11-02T00:00:00Z");
  });
});

describe("previousBuiltAt", () => {
  it("is the latest built_at of weeks before the given one, null when none", () => {
    expect(store.previousBuiltAt("2026-W46")).toBeNull();
    store.saveDigest("2026-W45", "digest/2026-W45.md", new Date("2026-11-06T05:00:00Z"));
    store.saveDigest("2026-W46", "digest/2026-W46.md", NOW);
    store.saveDigest("2026-W47", "digest/2026-W47.md", LATER);
    expect(store.previousBuiltAt("2026-W46")).toBe("2026-11-06T05:00:00.000Z");
    expect(store.previousBuiltAt("2026-W47")).toBe(NOW.toISOString());
    expect(store.previousBuiltAt("2026-W45")).toBeNull();
  });
});

describe("sendState and heldTotal", () => {
  it("names the send state of a digest row", () => {
    expect(sendState(undefined)).toEqual({ kind: "not_built" });
    expect(sendState({ week: "w", path: "p", sentAt: "t1", sendStartedAt: "t0" })).toEqual({ kind: "sent", at: "t1" });
    expect(sendState({ week: "w", path: "p", sentAt: null, sendStartedAt: "t0" })).toEqual({ kind: "uncertain", startedAt: "t0" });
    expect(sendState({ week: "w", path: "p", sentAt: null, sendStartedAt: null })).toEqual({ kind: "unsent" });
  });
  it("sums the held reasons", () => {
    expect(heldTotal({ pending: 1, no_row: 2, blocked: 3, error: 0, no_captions_young: 1, no_summary: 4 })).toBe(11);
  });
});

describe("classifyVideo / classifyPost / validateSummary", () => {
  const v = (over: Partial<VideoStateRow>): VideoStateRow => ({
    id: "x",
    publishedAt: "2026-11-01T00:00:00Z",
    tStatus: null,
    tAttempts: null,
    sAttempts: null,
    json: null,
    filterStatus: "accepted",
    ncYoung: 0,
    ...over,
  });
  const good = JSON.stringify(summary());

  it("classifies every video branch with its cause", () => {
    expect(classifyVideo(v({ filterStatus: "pending" }))).toEqual({ kind: "held", reason: "pending" });
    expect(classifyVideo(v({ json: good, tStatus: "ok" }))).toEqual({ kind: "ready", section: "summary", cause: "summary" });
    expect(classifyVideo(v({ json: "{" })).kind).toBe("invalid");
    expect(classifyVideo(v({ json: "{", tStatus: "ok", sAttempts: 2 })).kind).toBe("invalid");
    expect(classifyVideo(v({ json: "{", tStatus: "ok", sAttempts: 3 }))).toEqual({ kind: "ready", section: "no_transcript", cause: "summary_failed" });
    expect(classifyVideo(v({ json: good, tStatus: "ok", sAttempts: 3 }))).toEqual({ kind: "ready", section: "summary", cause: "summary" });
    for (const t of ["unavailable", "age_restricted"]) {
      expect(classifyVideo(v({ tStatus: t }))).toEqual({ kind: "ready", section: "no_transcript", cause: "transcript" });
    }
    expect(classifyVideo(v({ tStatus: "no_captions", ncYoung: 1 }))).toEqual({ kind: "held", reason: "no_captions_young" });
    expect(classifyVideo(v({ tStatus: "no_captions", ncYoung: 0 }))).toEqual({ kind: "ready", section: "no_transcript", cause: "transcript" });
    expect(classifyVideo(v({ tStatus: "ok", sAttempts: 2 }))).toEqual({ kind: "held", reason: "no_summary" });
    expect(classifyVideo(v({ tStatus: "ok", sAttempts: 3 }))).toEqual({ kind: "ready", section: "no_transcript", cause: "summary_failed" });
    expect(classifyVideo(v({ tStatus: "blocked", tAttempts: 2 }))).toEqual({ kind: "held", reason: "blocked" });
    expect(classifyVideo(v({ tStatus: "error", tAttempts: 3 }))).toEqual({ kind: "ready", section: "no_transcript", cause: "transcript" });
    expect(classifyVideo(v({}))).toEqual({ kind: "held", reason: "no_row" });
  });

  it("classifies every post branch with its cause", () => {
    const p = { id: "p", publishedAt: "2026-11-01T00:00:00Z", hasText: "p", sAttempts: null, json: null };
    expect(classifyPost({ ...p, json: good })).toEqual({ kind: "ready", section: "post", cause: "summary" });
    expect(classifyPost({ ...p, json: "{" }).kind).toBe("invalid");
    expect(classifyPost({ ...p, json: "{", sAttempts: 2 }).kind).toBe("invalid");
    expect(classifyPost({ ...p, json: "{", sAttempts: 3 })).toEqual({ kind: "ready", section: "post", cause: "summary_failed" });
    expect(classifyPost({ ...p, hasText: null })).toEqual({ kind: "held", reason: "no_row" });
    expect(classifyPost({ ...p, sAttempts: 3 })).toEqual({ kind: "ready", section: "post", cause: "summary_failed" });
    expect(classifyPost({ ...p, sAttempts: 1 })).toEqual({ kind: "held", reason: "no_summary" });
  });

  it("validateSummary reports ok or the first reason", () => {
    expect(validateSummary(good).ok).toBe(true);
    expect(validateSummary("{")).toEqual({ ok: false, reason: "summary is not valid JSON" });
  });
});
