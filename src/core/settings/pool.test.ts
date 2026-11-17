import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeSettingsDbs } from "../db/settings";
import { setPool } from "./operations";
import { POOL_BOUNDS, POOL_DEFAULTS, readPoolSizes } from "./pool";

let root: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-17T11:00:00.000Z");
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "pool-settings-"));
  env = { AI_DIGEST_ENGINE_ROOT: root };
});
afterEach(() => {
  closeSettingsDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("readPoolSizes", () => {
  it("gives the defaults for an absent file and creates nothing", () => {
    expect(readPoolSizes(env)).toEqual({ ...POOL_DEFAULTS, source: "default" });
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("gives the stored pair after setPool", () => {
    expect(setPool(env, { thread: 20_000, day: 300_000 }, NOW)).toEqual({ result: "ok" });
    expect(readPoolSizes(env)).toEqual({ thread: 20_000, day: 300_000, source: "data" });
  });

  it("a stored value out of its bounds falls back to its default", () => {
    expect(setPool(env, { thread: 20_000, day: 300_000 }, NOW)).toEqual({ result: "ok" });
    closeSettingsDbs();
    const db = new Database(join(root, "data", "settings.db"));
    db.prepare("UPDATE settings SET value = '7' WHERE key = 'pool_thread'").run();
    db.close();
    expect(readPoolSizes(env)).toEqual({ thread: POOL_DEFAULTS.thread, day: 300_000, source: "data" });
  });

  it("throws on a newer file and on a file that is not a database (never the defaults)", () => {
    mkdirSync(join(root, "data"));
    const db = new Database(join(root, "data", "settings.db"));
    db.pragma("user_version = 99");
    db.close();
    expect(() => readPoolSizes(env)).toThrow();
    closeSettingsDbs();
    writeFileSync(join(root, "data", "settings.db"), "plain text, not sqlite at all");
    expect(() => readPoolSizes(env)).toThrow();
  });
});

describe("setPool", () => {
  it("refuses before any write and creates no store", () => {
    const refused = (t: number, d: number, reason: string) => {
      expect(setPool(env, { thread: t, day: d }, NOW)).toEqual({ result: "refused", reason });
      expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
    };
    refused(POOL_BOUNDS.thread.min - 1, 100_000, "out_of_range");
    refused(POOL_BOUNDS.thread.max + 1, 50_000_000, "out_of_range");
    refused(20_000, POOL_BOUNDS.day.min - 1, "out_of_range");
    refused(20_000, POOL_BOUNDS.day.max + 1, "out_of_range");
    refused(300_000, 100_000, "out_of_range");
    refused(1.5, 100_000, "invalid_input");
    refused(Number.NaN, 100_000, "invalid_input");
  });

  it("accepts the bounds and thread equal to day", () => {
    expect(setPool(env, { thread: POOL_BOUNDS.thread.min, day: POOL_BOUNDS.day.min }, NOW)).toEqual({ result: "ok" });
    expect(setPool(env, { thread: 100_000, day: 100_000 }, NOW)).toEqual({ result: "ok" });
  });

  it("a newer settings.db is a failure, nothing written", () => {
    mkdirSync(join(root, "data"));
    const db = new Database(join(root, "data", "settings.db"));
    db.pragma("user_version = 99");
    db.close();
    expect(setPool(env, { thread: 20_000, day: 300_000 }, NOW)).toMatchObject({ result: "failed" });
  });
});
