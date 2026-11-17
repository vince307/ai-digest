import Database from "better-sqlite3";
import { existsSync, mkdtempSync, readFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { CallUsage } from "../usage/extract";
import { closeUsageDbs, recordCall, sumThreadTokens, sumTokensSince, usageDbPath, usageMigrationsDir, usageReport, type CallRow } from "./usage";

let root: string;
let env: Record<string, string | undefined>;
const T0 = new Date("2026-11-16T10:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

const full: CallUsage = { measured: "full", model: "m", input: 10, output: 20, cacheRead: 30, cacheCreation: 40, costUsd: 0.25, numTurns: 1, durationMs: 100, isError: false, subtype: "success" };
const row = (over: Partial<CallRow> = {}): CallRow => ({ ...full, source: "chat", outcome: "ok", ...over });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "usage-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeUsageDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("absent file", () => {
  it("readers answer zeros and create nothing", () => {
    const path = usageDbPath(env)!;
    expect(sumTokensSince(env, T0, ["chat"])).toEqual({ tokens: 0, costUsd: 0, calls: 0, unmeasured: 0 });
    expect(sumThreadTokens(env, 1)).toEqual({ tokens: 0, costUsd: 0, calls: 0, unmeasured: 0 });
    expect(usageReport(env, T0).today.calls).toBe(0);
    expect(existsSync(path)).toBe(false);
  });

  it("recordCall creates the file", () => {
    recordCall(env, row({ threadId: 1 }), T0);
    expect(existsSync(usageDbPath(env)!)).toBe(true);
  });
});

describe("sums", () => {
  it("a thread sum counts only chat rows of that thread", () => {
    recordCall(env, row({ threadId: 1 }), T0);
    recordCall(env, row({ threadId: 1 }), at(1000));
    recordCall(env, row({ threadId: 2 }), at(2000));
    recordCall(env, row({ threadId: 1, source: "share" }), at(3000));
    expect(sumThreadTokens(env, 1)).toMatchObject({ tokens: 200, calls: 2 });
    expect(sumThreadTokens(env, 1).costUsd).toBeCloseTo(0.5);
  });

  it("a day sum respects since and the source list, and counts unmeasured rows", () => {
    recordCall(env, row(), at(-60_000));
    recordCall(env, row(), at(1000));
    recordCall(env, row({ source: "share" }), at(2000));
    recordCall(env, row({ source: "summarise" }), at(3000));
    recordCall(env, row({ measured: "none", input: null, output: null, cacheRead: null, cacheCreation: null, costUsd: null }), at(4000));
    const t = sumTokensSince(env, T0, ["chat", "share"]);
    expect(t.calls).toBe(3);
    expect(t.tokens).toBe(200);
    expect(t.unmeasured).toBe(1);
  });

  it("usageReport groups the last seven days per source", () => {
    recordCall(env, row({ source: "summarise" }), at(1000));
    recordCall(env, row({ source: "chat" }), at(2000));
    const r = usageReport(env, at(10_000));
    expect(r.bySource.summarise?.calls).toBe(1);
    expect(r.bySource.chat?.tokens).toBe(100);
  });
});

describe("faults", () => {
  it("a too_new file makes readers throw", () => {
    const path = usageDbPath(env)!;
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(path);
    raw.pragma("user_version = 2");
    raw.close();
    expect(() => sumTokensSince(env, T0, ["chat"])).toThrow();
    expect(() => sumThreadTokens(env, 1)).toThrow();
  });

  it("applying 0001 a second time to a file holding the table at user_version 0 succeeds", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(usageDbPath(env)!);
    raw.exec(readFileSync(join(usageMigrationsDir, "0001_usage.sql"), "utf8"));
    raw.pragma("user_version = 0");
    raw.close();
    expect(() => recordCall(env, row({ threadId: 1 }), T0)).not.toThrow();
    expect(sumThreadTokens(env, 1).calls).toBe(1);
  });

  it("the source column refuses an unknown source", () => {
    expect(() => recordCall(env, row({ source: "bogus" as never }), T0)).toThrow();
  });
});

describe("usageReport today", () => {
  it("starts at the Warsaw midnight, not 24 hours back", () => {
    // 2026-11-16T10:00Z is 11:00 in Warsaw; midnight is 2026-11-15T23:00Z.
    recordCall(env, row(), new Date("2026-11-15T22:59:00.000Z"));
    recordCall(env, row(), new Date("2026-11-15T23:01:00.000Z"));
    expect(usageReport(env, T0).today.calls).toBe(1);
  });
});
