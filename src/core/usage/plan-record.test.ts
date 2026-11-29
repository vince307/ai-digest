import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closePlanDbs, planDbPath } from "../db/plan";
import { resetPortalLog } from "../portal/log";
import type { PlanReading } from "./plan";
import { bindPlan } from "./record";
import { noteUsageWriteFault, resetUsageWriteFaults, usageWriteClosed, usageWriteState } from "./write-faults";

let root: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-28T10:00:00.000Z");
const READINGS: PlanReading[] = [
  { window: "five_hour", utilization: 0.42, resetsAt: new Date("2026-11-28T12:00:00.000Z"), status: "allowed", origin: "unified" },
  { window: "seven_day", utilization: 0.17, resetsAt: new Date("2026-12-01T10:00:00.000Z"), status: "allowed", origin: "unified" },
];
const lines: string[] = [];
const log = { logError: (l: string) => lines.push(l) };
const boom = () => {
  throw Object.assign(new Error("disk is full: /secret/path"), { name: "SqliteError", code: "SQLITE_FULL" });
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "plan-record-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ENGINE_ROOT: root };
  lines.length = 0;
  resetPortalLog();
  resetUsageWriteFaults();
});
afterEach(() => {
  closePlanDbs();
  resetUsageWriteFaults();
  rmSync(root, { recursive: true, force: true });
});

describe("bindPlan", () => {
  it("stores the readings of a call under the bound source", () => {
    bindPlan(env, "share", { now: () => NOW, log }).onPlan(READINGS);
    const db = new Database(planDbPath(env)!, { readonly: true });
    const rows = db.prepare("SELECT source, window, utilization FROM readings ORDER BY id").all();
    db.close();
    expect(rows).toEqual([
      { source: "share", window: "five_hour", utilization: 0.42 },
      { source: "share", window: "seven_day", utilization: 0.17 },
    ]);
    expect(lines).toEqual([]);
  });

  it("logs one plan_db=error line with the fault name and code for two faults, never the message", () => {
    const bound = bindPlan(env, "chat", { now: () => NOW, log, record: boom });
    expect(() => bound.onPlan(READINGS)).not.toThrow();
    expect(() => bound.onPlan(READINGS)).not.toThrow();
    expect(lines).toEqual(["portal: plan_db=error | SqliteError SQLITE_FULL"]);
  });

  it("never feeds or resets the usage write breaker, with faults or successes", () => {
    noteUsageWriteFault(NOW);
    noteUsageWriteFault(NOW);
    const faulty = bindPlan(env, "preview", { now: () => NOW, log, record: boom });
    for (let i = 0; i < 5; i += 1) faulty.onPlan(READINGS);
    expect(usageWriteState().count).toBe(2);
    expect(usageWriteClosed(NOW)).toBe(false);
    bindPlan(env, "chat", { now: () => NOW, log }).onPlan(READINGS);
    expect(usageWriteState().count).toBe(2);
  });

  it("logs one deduped plan_db=unparsed line per binding for an event that yielded nothing, and writes nothing", () => {
    const bound = bindPlan(env, "chat", { now: () => NOW, log });
    bound.onPlan([], { unparsed: 1 });
    bound.onPlan([], { unparsed: 1 });
    expect(lines).toEqual(["portal: plan_db=unparsed source=chat"]);
    expect(existsSync(planDbPath(env)!)).toBe(false);
    bindPlan(env, "preview", { now: () => NOW, log }).onPlan([], { unparsed: 1 });
    expect(lines).toEqual(["portal: plan_db=unparsed source=chat", "portal: plan_db=unparsed source=preview"]);
  });

  it("an event with readings and a partly unparsed note writes the readings and logs nothing", () => {
    bindPlan(env, "chat", { now: () => NOW, log }).onPlan(READINGS, { unparsed: 1 });
    expect(lines).toEqual([]);
    expect(existsSync(planDbPath(env)!)).toBe(true);
  });
});
