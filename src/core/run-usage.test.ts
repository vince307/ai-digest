import Database from "better-sqlite3";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { engineMigrationsDir, openDatabase } from "./db/open";
import { clearReadOnlyHandles } from "./db/read-only";
import { closePlanDbs, recordPlanReadings } from "./db/plan";
import { closeUsageDbs, recordCall, usageDbPath, type CallRow } from "./db/usage";
import { engineDbPath } from "./paths";
import { runUsage } from "./run-usage";

let root: string;
const NOW = new Date("2026-11-17T11:00:00.000Z");
let out: string[];
let err: string[];
const run = (args: string[] = []) =>
  runUsage({ root, out: (l) => out.push(l), err: (l) => err.push(l), now: () => NOW }, args);
const call = (over: Partial<CallRow> = {}) =>
  recordCall(
    { AI_DIGEST_ROOT: root },
    { source: "chat", outcome: "ok", measured: "full", model: "m", input: 100, output: 50, cacheRead: 0, cacheCreation: 0, costUsd: 0.25, numTurns: 1, durationMs: 1, isError: false, subtype: "success", ...over },
    NOW,
  );

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "run-usage-"));
  mkdirSync(join(root, "data"));
  out = [];
  err = [];
  clearReadOnlyHandles();
});
afterEach(() => {
  clearReadOnlyHandles();
  closeUsageDbs();
  closePlanDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("runUsage", () => {
  it("an absent usage.db prints `usage: none`, exit 0, and creates nothing", async () => {
    expect(await run()).toBe(0);
    expect(out).toEqual([
      "usage: none",
      "usage: plan window=five_hour state=unknown utilization=- resets_at=- age_min=- source=-",
      "usage: plan window=seven_day state=unknown utilization=- resets_at=- age_min=- source=-",
    ]);
    expect(() => new Database(usageDbPath({ AI_DIGEST_ROOT: root })!, { fileMustExist: true })).toThrow();
  });

  it("prints one line per source then the week line; an all-unmeasured source shows `-`, never 0", async () => {
    call();
    call({ source: "summarise", itemId: "v1", measured: "none", input: null, output: null, cacheRead: null, cacheCreation: null, costUsd: null });
    expect(await run()).toBe(0);
    expect(out).toEqual([
      "usage: source=chat calls=1 tokens=150 cost_usd=0.25 unmeasured=0",
      "usage: source=summarise calls=1 tokens=- cost_usd=- unmeasured=1",
      "usage: plan window=five_hour state=unknown utilization=- resets_at=- age_min=- source=-",
      "usage: plan window=seven_day state=unknown utilization=- resets_at=- age_min=- source=-",
      "usage: week=2026-W47 digest_cost_usd=- summaries=-/- known=-",
    ]);
  });

  it("--week reads that week's digest cost through digest_items", async () => {
    call();
    const db = openDatabase(engineDbPath(root), engineMigrationsDir);
    db.prepare("INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W46', 'p', 'x', 'x')").run();
    db.prepare("INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, filter_status) VALUES ('v1', 's', 't', 'u', 'x', 'x', 'video', 'accepted')").run();
    db.prepare("INSERT INTO digest_items (item_id, week, section, added_at) VALUES ('v1', '2026-W46', 'summary', 'x')").run();
    db.prepare("INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, cost_usd, created_at) VALUES ('v1', 'watch', '{}', 'm', 'h', 1, 0, 0.4, 'x')").run();
    db.close();
    expect(await run(["--week", "2026-W46"])).toBe(0);
    expect(out.at(-1)).toBe("usage: week=2026-W46 digest_cost_usd=0.4 summaries=1/1 known=1");
  });

  it("prints the stored plan windows in window order with state, integer percent, reset, age and source", async () => {
    call();
    const at = new Date(NOW.getTime() - 10 * 60_000);
    recordPlanReadings(
      { AI_DIGEST_ROOT: root },
      [
        { window: "seven_day", utilization: 0.314, resetsAt: new Date("2026-11-20T00:00:00.000Z"), status: "allowed", origin: "unified" },
        { window: "five_hour", utilization: 0.236, resetsAt: new Date("2026-11-17T14:00:00.000Z"), status: "allowed", origin: "unified" },
      ],
      "chat",
      at,
    );
    expect(await run()).toBe(0);
    expect(out.filter((l) => l.startsWith("usage: plan"))).toEqual([
      "usage: plan window=five_hour state=fresh utilization=24 resets_at=2026-11-17T14:00:00.000Z age_min=10 source=chat",
      "usage: plan window=seven_day state=fresh utilization=31 resets_at=2026-11-20T00:00:00.000Z age_min=10 source=chat",
    ]);
    expect(out.findIndex((l) => l.startsWith("usage: plan"))).toBeGreaterThan(out.findIndex((l) => l.startsWith("usage: source=")));
  });

  it("a reading past its reset is unknown; a too-new plan store prints unknown with store=<word>, exit unchanged", async () => {
    call();
    recordPlanReadings({ AI_DIGEST_ROOT: root }, [{ window: "five_hour", utilization: 0.5, resetsAt: new Date("2026-11-17T10:00:00.000Z"), status: null, origin: "top_level" }], "chat", new Date("2026-11-17T09:00:00.000Z"));
    expect(await run()).toBe(0);
    expect(out.find((l) => l.includes("window=five_hour"))).toBe("usage: plan window=five_hour state=unknown utilization=- resets_at=- age_min=- source=-");
    closePlanDbs();
    const db = new Database(join(root, "data", "plan.db"));
    db.pragma("user_version = 9");
    db.close();
    clearReadOnlyHandles();
    out = [];
    expect(await run()).toBe(0);
    expect(out.filter((l) => l.startsWith("usage: plan"))).toEqual([
      "usage: plan window=five_hour state=unknown utilization=- resets_at=- age_min=- source=- store=unavailable",
      "usage: plan window=seven_day state=unknown utilization=- resets_at=- age_min=- source=- store=unavailable",
    ]);
  });

  it("usage errors and a newer or unreadable file exit 2", async () => {
    expect(await run(["--week", "nope"])).toBe(2);
    expect(await run(["extra"])).toBe(2);
    expect(err[0]).toMatch(/^Usage: usage/);
    const db = new Database(usageDbPath({ AI_DIGEST_ROOT: root })!);
    db.pragma("user_version = 9");
    db.close();
    err = [];
    expect(await run()).toBe(2);
    expect(err).toEqual(["usage: unavailable"]);
  });
});
