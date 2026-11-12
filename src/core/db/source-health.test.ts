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
