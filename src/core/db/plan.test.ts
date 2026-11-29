import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearReadOnlyHandles } from "./read-only";
import type { PlanReading } from "../usage/plan";
import { closePlanDbs, latestPlanReadings, planDbPath, planMigrationsDir, recordPlanReadings, withPlanRead } from "./plan";

let root: string;
let env: Record<string, string | undefined>;
const T0 = new Date("2026-11-28T10:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
const reading = (window: PlanReading["window"], utilization: number, over: Partial<PlanReading> = {}): PlanReading => ({
  window,
  utilization,
  resetsAt: new Date("2026-11-28T14:00:00.000Z"),
  status: "allowed",
  origin: "unified",
  ...over,
});
const latest = () => {
  const r = withPlanRead(env, (db) => latestPlanReadings(db as never));
  if (!r.ok) throw new Error(`read ${r.state}`);
  return r.value;
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "plan-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closePlanDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

describe("absent file", () => {
  it("a reader answers none and creates nothing", () => {
    expect(withPlanRead(env, () => 1)).toEqual({ ok: false, state: "none" });
    expect(existsSync(planDbPath(env)!)).toBe(false);
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("the first write creates the file under data/ and returns the rows written", () => {
    expect(planDbPath(env)).toBe(join(root, "data", "plan.db"));
    expect(recordPlanReadings(env, [reading("five_hour", 0.2), reading("seven_day", 0.3)], "chat", T0)).toBe(2);
    expect(existsSync(planDbPath(env)!)).toBe(true);
  });

  it("an empty list writes nothing and creates nothing", () => {
    expect(recordPlanReadings(env, [], "chat", T0)).toBe(0);
    expect(existsSync(planDbPath(env)!)).toBe(false);
  });
});

describe("migration", () => {
  it("applying 0001 a second time to a file holding the table at user_version 0 succeeds", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(planDbPath(env)!);
    raw.exec(readFileSync(join(planMigrationsDir, "0001_plan.sql"), "utf8"));
    raw.pragma("user_version = 0");
    raw.close();
    expect(() => recordPlanReadings(env, [reading("five_hour", 0.2)], "chat", T0)).not.toThrow();
  });

  it("a newer user_version is unavailable for the reader", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(planDbPath(env)!);
    raw.pragma("user_version = 2");
    raw.close();
    expect(withPlanRead(env, () => 1)).toEqual({ ok: false, state: "unavailable", code: "DB_TOO_NEW" });
  });
});

describe("latest per window", () => {
  it("takes the greatest observed_at per window across sources", () => {
    recordPlanReadings(env, [reading("five_hour", 0.1), reading("seven_day", 0.2)], "summarise", at(0));
    recordPlanReadings(env, [reading("five_hour", 0.4)], "chat", at(60_000));
    recordPlanReadings(env, [reading("five_hour", 0.3)], "share", at(30_000));
    const l = latest();
    expect(l.five_hour).toMatchObject({ utilization: 0.4, source: "chat", status: "allowed", origin: "unified" });
    expect(l.five_hour!.observedAt.getTime()).toBe(at(60_000).getTime());
    expect(l.five_hour!.resetsAt.toISOString()).toBe("2026-11-28T14:00:00.000Z");
    expect(l.seven_day).toMatchObject({ utilization: 0.2, source: "summarise" });
  });

  it("breaks a tie on observed_at by insert order", () => {
    recordPlanReadings(env, [reading("five_hour", 0.1)], "chat", T0);
    recordPlanReadings(env, [reading("five_hour", 0.5)], "preview", T0);
    expect(latest().five_hour?.utilization).toBe(0.5);
  });

  it("leaves a window with no row out", () => {
    recordPlanReadings(env, [reading("seven_day", 0.2)], "chat", T0);
    const l = latest();
    expect(l.five_hour).toBeUndefined();
    expect(l.seven_day?.utilization).toBe(0.2);
  });
});

describe("prune and CHECKs", () => {
  it("deletes rows observed more than 35 days before the write", () => {
    recordPlanReadings(env, [reading("five_hour", 0.1)], "chat", at(-36 * 86_400_000));
    recordPlanReadings(env, [reading("seven_day", 0.2)], "chat", at(-34 * 86_400_000));
    recordPlanReadings(env, [reading("five_hour", 0.3)], "chat", T0);
    const n = withPlanRead(env, (db) => (db as Database.Database).prepare("SELECT COUNT(*) AS n FROM readings").get() as { n: number });
    expect(n.ok && n.value.n).toBe(2);
  });

  it("refuses an unknown window, source or origin and a negative utilization", () => {
    expect(() => recordPlanReadings(env, [reading("five_hour", 0.1)], "bogus" as never, T0)).toThrow();
    expect(() => recordPlanReadings(env, [reading("monthly" as never, 0.1)], "chat", T0)).toThrow();
    expect(() => recordPlanReadings(env, [reading("five_hour", 0.1, { origin: "x" as never })], "chat", T0)).toThrow();
    expect(() => recordPlanReadings(env, [reading("five_hour", -0.1)], "chat", T0)).toThrow();
  });

  it("writes a batch in one transaction: a bad row leaves none", () => {
    expect(() => recordPlanReadings(env, [reading("five_hour", 0.1), reading("seven_day", -1)], "chat", T0)).toThrow();
    const n = withPlanRead(env, (db) => (db as Database.Database).prepare("SELECT COUNT(*) AS n FROM readings").get() as { n: number });
    expect(n.ok && n.value.n).toBe(0);
  });
});
