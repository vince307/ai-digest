import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetPortalLog } from "../portal/log";
import { clearReadOnlyHandles } from "../db/read-only";
import { openDatabase } from "../db/open";
import { createRunStore, runsDbPath, runsMigrationsDir } from "../db/runs";
import { isStale, readRunStatus, runOutcome } from "./runs";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "runstatus-"));
  clearReadOnlyHandles();
});
afterEach(() => {
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

const base = { startedAt: "2026-11-13T05:00:00.000Z", endedAt: "2026-11-13T05:01:00.000Z", reasons: [], appTag: null, steps: [] };

describe("readRunStatus", () => {
  it("no runs.db is none and nothing is created", () => {
    expect(readRunStatus({ AI_DIGEST_ROOT: root })).toEqual({ state: "none" });
    expect(existsSync(runsDbPath(root))).toBe(false);
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("a missing runs.db is logged as runs_db=missing and still none", () => {
    resetPortalLog();
    const lines: string[] = [];
    expect(readRunStatus({ AI_DIGEST_ROOT: root }, { log: { logError: (l) => void lines.push(l) } })).toEqual({ state: "none" });
    expect(lines).toEqual(["portal: runs_db=missing"]);
  });

  it("an unset root is unavailable not_configured", () => {
    expect(readRunStatus({})).toEqual({ state: "unavailable", reason: "not_configured" });
  });

  it("returns the latest run per mode with steps", () => {
    const db = openDatabase(runsDbPath(root), runsMigrationsDir);
    createRunStore(db).record({ ...base, mode: "daily", exit: 1, alert: false, steps: [{ name: "fetch", exit: 1, seconds: 3, skipped: false }] });
    db.close();
    const r = readRunStatus({ AI_DIGEST_ROOT: root });
    if (r.state !== "ok") throw new Error(r.state);
    expect(r.runs.daily).toMatchObject({ mode: "daily", exit: 1, steps: [{ name: "fetch", exit: 1 }] });
    expect(r.runs.friday).toBeUndefined();
  });

  it("reads the two digest slots from friday rows by Warsaw weekday, each with Friday's 8-day staleness", () => {
    const db = openDatabase(runsDbPath(root), runsMigrationsDir);
    const store = createRunStore(db);
    store.record({ ...base, mode: "friday", startedAt: "2026-11-17T05:00:00.000Z", endedAt: "2026-11-17T05:05:00.000Z", exit: 0, alert: false });
    store.record({ ...base, mode: "friday", startedAt: "2026-11-20T05:00:00.000Z", endedAt: "2026-11-20T05:05:00.000Z", exit: 1, alert: true });
    db.close();
    const r = readRunStatus({ AI_DIGEST_ROOT: root }, { now: new Date("2026-11-26T05:06:00.000Z") });
    if (r.state !== "ok") throw new Error(r.state);
    expect(r.slots.tuesday).toMatchObject({ startedAt: "2026-11-17T05:00:00.000Z", exit: 0, stale: true });
    expect(r.slots.friday).toMatchObject({ startedAt: "2026-11-20T05:00:00.000Z", exit: 1, stale: false });
    expect(r.runs.friday?.startedAt).toBe("2026-11-20T05:00:00.000Z");
  });

  it("an empty runs.db is ok with no runs", () => {
    openDatabase(runsDbPath(root), runsMigrationsDir).close();
    expect(readRunStatus({ AI_DIGEST_ROOT: root })).toEqual({ state: "ok", runs: {}, slots: {} });
  });

  it("a newer runs.db than the code is unavailable DB_TOO_NEW", () => {
    const db = openDatabase(runsDbPath(root), runsMigrationsDir);
    db.pragma("user_version = 2");
    db.close();
    expect(readRunStatus({ AI_DIGEST_ROOT: root })).toEqual({ state: "unavailable", reason: "DB_TOO_NEW" });
  });
});

describe("runOutcome", () => {
  const o = (mode: "daily" | "friday" | "check" | "backup", exit: number, alert: boolean | null) =>
    runOutcome({ ...base, mode, exit, alert });
  it("maps exits and alerts", () => {
    expect(o("daily", 0, false)).toBe("done");
    expect(o("daily", 1, false)).toBe("partial");
    expect(o("daily", 1, true)).toBe("failed");
    expect(o("daily", 0, true)).toBe("failed");
    expect(o("daily", 2, false)).toBe("failed");
    expect(o("friday", 1, null)).toBe("partial");
    expect(o("backup", 3, null)).toBe("failed");
  });
  it("a check run with any nonzero exit is failed", () => {
    expect(o("check", 0, null)).toBe("done");
    expect(o("check", 1, null)).toBe("failed");
  });
});

describe("isStale", () => {
  const now = new Date("2026-11-15T12:00:00.000Z");
  const ago = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  it("daily: 29 h is fresh, 31 h is stale", () => {
    expect(isStale("daily", ago(29), now)).toBe(false);
    expect(isStale("daily", ago(31), now)).toBe(true);
  });
  it.each(["friday", "check"])("%s: 7 days is fresh, 9 days is stale", (mode) => {
    expect(isStale(mode, ago(7 * 24), now)).toBe(false);
    expect(isStale(mode, ago(9 * 24), now)).toBe(true);
  });
  it("an invalid endedAt is stale", () => {
    expect(isStale("daily", "not a date", now)).toBe(true);
  });
  it("readRunStatus marks the run line stale from the injected now", () => {
    const db = openDatabase(runsDbPath(root), runsMigrationsDir);
    createRunStore(db).record({ ...base, mode: "friday", exit: 0, alert: null });
    db.close();
    const at = (iso: string) => {
      const r = readRunStatus({ AI_DIGEST_ROOT: root }, { now: new Date(iso) });
      if (r.state !== "ok") throw new Error(r.state);
      return r.runs.friday?.stale;
    };
    expect(at("2026-11-14T05:00:00.000Z")).toBe(false);
    expect(at("2026-11-23T05:00:00.000Z")).toBe(true);
  });
});
