import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type Db } from "./open";
import { createSourceHealthStore, type SourceCheck } from "./source-health";

let dir: string;
let db: Db;

const T1 = "2026-11-07T06:00:00.000Z";
const T2 = "2026-11-08T06:00:00.000Z";
const T3 = "2026-11-09T06:00:00.000Z";
const failed = (source: string, reason = "HTTP 500"): SourceCheck => ({ source, kind: "blog", problem: "failed", reason });
const empty = (source: string): SourceCheck => ({ source, kind: "blog", problem: "empty", reason: "no entries" });
const okCheck = (source: string): SourceCheck => ({ source, kind: "blog", problem: null, reason: null });
const row = (source: string) => db.prepare("SELECT * FROM source_health WHERE source = ?").get(source);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "source-health-"));
  db = openDatabase(join(dir, "t.db"));
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("source health store: record", () => {
  it("stores a first ok check with last_ok_at and no problem", () => {
    createSourceHealthStore(db).record([okCheck("https://a.example/feed")], T1);
    expect(row("https://a.example/feed")).toMatchObject({
      kind: "blog", last_checked_at: T1, last_ok_at: T1, problem: null, problem_since: null,
    });
  });

  it("keeps problem_since across checks and across a failed to empty switch", () => {
    const store = createSourceHealthStore(db);
    const a = "https://a.example/feed";
    store.record([failed(a)], T1);
    store.record([failed(a)], T2);
    expect(row(a)).toMatchObject({ problem: "failed", problem_since: T1, last_checked_at: T2, last_ok_at: null });
    store.record([empty(a)], T3);
    expect(row(a)).toMatchObject({ problem: "empty", problem_since: T1, last_checked_at: T3, last_reason: "no entries" });
  });

  it("an ok check clears the problem and sets last_ok_at", () => {
    const store = createSourceHealthStore(db);
    const a = "https://a.example/feed";
    store.record([failed(a)], T1);
    store.record([okCheck(a)], T2);
    expect(row(a)).toMatchObject({ problem: null, problem_since: null, last_ok_at: T2, last_checked_at: T2 });
    store.record([failed(a)], T3);
    expect(row(a)).toMatchObject({ problem_since: T3, last_ok_at: T2 });
  });

  it("scrubs URL userinfo from last_reason", () => {
    createSourceHealthStore(db).record([failed("@x", "GET https://user:pw@host.example/feed refused")], T1);
    const reason = (row("@x") as { last_reason: string }).last_reason;
    expect(reason).toContain("https://***@host.example/feed");
    expect(reason).not.toContain("pw");
  });

  it("prunes sources that are not in the current set and keeps the rest", () => {
    const store = createSourceHealthStore(db);
    store.record([okCheck("https://a.example/feed"), okCheck("https://b.example/feed")], T1);
    store.record([okCheck("https://a.example/feed")], T2);
    expect(db.prepare("SELECT source FROM source_health").all()).toEqual([{ source: "https://a.example/feed" }]);
  });
});

describe("source health store: failing", () => {
  const PREV = "2026-11-08T05:00:00.000Z";
  const A = "https://a.example/feed";
  const B = "https://b.example/feed";

  it("lists a source with a problem checked after prev and no ok since", () => {
    const store = createSourceHealthStore(db);
    store.record([okCheck(A), failed(B)], T1); // T1 < PREV
    store.record([failed(A), failed(B)], T2); // T2 > PREV
    expect(store.failing(PREV)).toEqual([
      { source: B, kind: "blog", problem: "failed", since: T1 },
      { source: A, kind: "blog", problem: "failed", since: T2 },
    ]);
  });

  it("does not list a source that was ok after prev, even when it failed later", () => {
    const store = createSourceHealthStore(db);
    store.record([failed(A)], T1);
    store.record([okCheck(A)], T2);
    expect(store.failing(PREV)).toEqual([]);
    store.record([failed(A)], T3);
    expect(store.failing(PREV)).toEqual([]);
  });

  it("does not list a source last checked before prev", () => {
    const store = createSourceHealthStore(db);
    store.record([failed(A)], T1);
    expect(store.failing(PREV)).toEqual([]);
  });

  it("with no previous digest lists only sources never ok, shows empty, orders by since then source", () => {
    const store = createSourceHealthStore(db);
    store.record([okCheck(A), failed(B)], T1);
    store.record([failed(A), failed(B), empty("https://c.example/feed"), failed("https://0.example/feed")], T2);
    store.record([failed(A), failed(B), empty("https://c.example/feed"), failed("https://0.example/feed")], T3);
    const got = store.failing(null);
    expect(got.map((f) => f.source)).toEqual([B, "https://0.example/feed", "https://c.example/feed"]);
    expect(got[2]).toMatchObject({ problem: "empty", since: T2 });
  });
});

describe("source health store: list", () => {
  it("returns every row, with its problem and reason", () => {
    const store = createSourceHealthStore(db);
    expect(store.list()).toEqual([]);
    store.record([okCheck("https://a.example/feed"), failed("https://b.example/feed", "HTTP 500")], T1);
    const rows = store.list();
    expect(rows.map((r) => r.source).sort()).toEqual(["https://a.example/feed", "https://b.example/feed"]);
    expect(rows.find((r) => r.source === "https://b.example/feed")).toMatchObject({
      kind: "blog", problem: "failed", problemSince: T1, lastReason: "HTTP 500", lastCheckedAt: T1, lastOkAt: null,
    });
  });
});
