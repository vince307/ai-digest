import Database from "better-sqlite3";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { engineMigrationsDir, openDatabase } from "../db/open";
import { clearReadOnlyHandles } from "../db/read-only";
import { closeUsageDbs, recordCall, usageDbPath, usageMigrationsDir, type CallRow } from "../db/usage";
import { weekSummaryCost } from "../db/week-cost";
import { engineDbPath } from "../paths";
import { resetPortalLog } from "../portal/log";
import { readUsageStatus } from "./usage";

let root: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-17T11:00:00.000Z"); // Tuesday of 2026-W47

const call = (over: Partial<CallRow> = {}, at = NOW): void =>
  recordCall(
    env,
    {
      source: "chat",
      outcome: "ok",
      measured: "full",
      model: "m",
      input: 100,
      output: 50,
      cacheRead: 0,
      cacheCreation: 0,
      costUsd: 0.25,
      numTurns: 1,
      durationMs: 10,
      isError: false,
      subtype: "success",
      ...over,
    },
    at,
  );

function seedEngine(rows: { id: string; section: string; cost: number | null | "nosummary" }[]): void {
  const db = openDatabase(engineDbPath(root), engineMigrationsDir);
  db.prepare("INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W47', 'p', 'x', 'x')").run();
  for (const r of rows) {
    db.prepare(
      "INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, filter_status) VALUES (?, 's', 't', 'u', 'x', 'x', 'video', 'accepted')",
    ).run(r.id);
    db.prepare("INSERT INTO digest_items (item_id, week, section, added_at) VALUES (?, '2026-W47', ?, 'x')").run(
      r.id,
      r.section,
    );
    if (r.cost !== "nosummary") {
      db.prepare(
        "INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, cost_usd, created_at) VALUES (?, 'watch', '{}', 'm', 'h', 1, 0, ?, 'x')",
      ).run(r.id, r.cost);
    }
  }
  db.close();
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "usage-status-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ROOT: root };
  resetPortalLog();
  clearReadOnlyHandles();
});
afterEach(() => {
  clearReadOnlyHandles();
  closeUsageDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("readUsageStatus", () => {
  it("an absent usage.db is none and nothing is created", () => {
    expect(readUsageStatus(env, NOW)).toEqual({ state: "none" });
    expect(() => new Database(usageDbPath(env)!, { fileMustExist: true })).toThrow();
  });

  it("a usage.db newer than the code is unavailable and never throws", () => {
    const db = new Database(usageDbPath(env)!);
    db.pragma("user_version = 9");
    db.close();
    expect(() => readUsageStatus(env, NOW)).not.toThrow();
    expect(readUsageStatus(env, NOW)).toEqual({ state: "unavailable" });
  });

  it("a file that is not a database is unavailable, an unset root too", () => {
    writeFileSync(usageDbPath(env)!, "not a database at all, just text".repeat(20));
    expect(readUsageStatus(env, NOW)).toEqual({ state: "unavailable" });
    expect(readUsageStatus({}, NOW)).toEqual({ state: "unavailable" });
  });

  it("an unexpected throw anywhere in the pass is unavailable, never an exception", () => {
    const boom = new Proxy(
      {},
      {
        get: () => {
          throw new Error("boom");
        },
      },
    ) as Record<string, string | undefined>;
    expect(() => readUsageStatus(boom, NOW)).not.toThrow();
    expect(readUsageStatus(boom, NOW)).toEqual({ state: "unavailable" });
  });

  it("today, the last nightly batch, the 7 days per source and the pool", () => {
    call({ input: 1000, output: 0, costUsd: 1 }); // today, chat
    call({ source: "share", input: 500, output: 0, costUsd: 0.5 });
    call({ source: "chat" }, new Date("2026-11-15T11:00:00.000Z")); // two days ago: not today, still in the 7 days
    call({ source: "summarise", itemId: "v1", costUsd: 0.1 }, new Date("2026-11-17T04:00:00.000Z"));
    call(
      { source: "summarise_post", itemId: "p1", outcome: "invalid", costUsd: 0.2 },
      new Date("2026-11-17T04:05:00.000Z"),
    );
    const r = readUsageStatus(env, NOW);
    if (r.state !== "ok") throw new Error(r.state);
    expect(r.today).toMatchObject({ tokens: 1500, calls: 2, pool: 1_000_000 });
    expect(r.today.costUsd).toBeCloseTo(1.5);
    // no daily run is recorded: the batch is the last 24 hours
    expect(r.lastRun).toMatchObject({ calls: 2, failed: 1, tokens: 300 });
    expect(r.bySource.map((s) => s.source)).toEqual(["chat", "share", "summarise", "summarise_post"]);
    expect(r.bySource.find((s) => s.source === "chat")!.totals.calls).toBe(2);
  });

  it("the week's digest cost sums the stored summaries; a NULL is unknown, never 0; all-attempts sits beside it", () => {
    seedEngine([
      { id: "v1", section: "summary", cost: 0.3 },
      { id: "v2", section: "summary", cost: null },
      { id: "p1", section: "post", cost: 0.1 },
      { id: "x1", section: "no_transcript", cost: "nosummary" },
    ]);
    call({ source: "summarise", itemId: "v1", costUsd: 0.3 }, new Date("2026-11-17T04:00:00.000Z"));
    call({ source: "summarise", itemId: "v1", outcome: "invalid", costUsd: 0.2 }, new Date("2026-11-16T04:00:00.000Z"));
    const r = readUsageStatus(env, NOW);
    if (r.state !== "ok") throw new Error(r.state);
    expect(r.week.label).toBe("2026-W47");
    expect(r.week.items).toBe(3);
    expect(r.week.summaries).toBe(3);
    expect(r.week.digestCostUsd).toBeCloseTo(0.4);
    expect(r.week.known).toBe(2);
    expect(r.week.allAttempts).toMatchObject({ calls: 2 });
    expect(r.week.allAttempts!.costUsd).toBeCloseTo(0.5);
  });

  it("a week whose summaries all have a NULL cost is null (unknown), not 0", () => {
    seedEngine([{ id: "v1", section: "summary", cost: null }]);
    call();
    const r = readUsageStatus(env, NOW);
    if (r.state !== "ok") throw new Error(r.state);
    expect(r.week.digestCostUsd).toBeNull();
    expect(r.week.summaries).toBe(1);
  });

  it("an unreadable engine database leaves the rest of the card, the week line empty", () => {
    call();
    const r = readUsageStatus(env, NOW);
    if (r.state !== "ok") throw new Error(r.state);
    expect(r.week).toMatchObject({ digestCostUsd: null, summaries: 0, items: 0, allAttempts: null });
  });

  it("weekSummaryCost ignores no_transcript items", () => {
    seedEngine([{ id: "x1", section: "no_transcript", cost: "nosummary" }]);
    const db = openDatabase(engineDbPath(root), engineMigrationsDir);
    expect(weekSummaryCost(db, "2026-W47")).toEqual({ items: [], summaries: 0, known: 0, costUsd: null });
    db.close();
    void usageMigrationsDir;
  });
});
