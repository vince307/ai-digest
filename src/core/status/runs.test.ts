import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetPortalLog } from "../portal/log";
import { clearReadOnlyHandles } from "../db/read-only";
import { openDatabase } from "../db/open";
import { createRunStore, runsDbPath, runsMigrationsDir } from "../db/runs";
import { readRunStatus, runOutcome } from "./runs";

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

  it("an empty runs.db is ok with no runs", () => {
    openDatabase(runsDbPath(root), runsMigrationsDir).close();
    expect(readRunStatus({ AI_DIGEST_ROOT: root })).toEqual({ state: "ok", runs: {} });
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
