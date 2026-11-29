import Database from "better-sqlite3";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closePlanDbs, planDbPath, recordPlanReadings } from "../db/plan";
import { clearReadOnlyHandles } from "../db/read-only";
import { resetPortalLog } from "../portal/log";
import { readPlanStatus } from "./plan";

let root: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-28T12:00:00.000Z");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "planstatus-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closePlanDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

const allUnknown = (s: ReturnType<typeof readPlanStatus>) => {
  for (const w of ["five_hour", "seven_day"] as const) {
    expect(s.windows[w]).toEqual({ freshness: "unknown", utilization: null, resetsAt: null, observedAt: null, ageMs: null, source: null });
  }
};

describe("readPlanStatus", () => {
  it("an absent file is none with both windows unknown", () => {
    const s = readPlanStatus(env, NOW);
    expect(s.state).toBe("none");
    allUnknown(s);
  });

  it("no root is unavailable and does not throw", () => {
    const s = readPlanStatus({}, NOW);
    expect(s.state).toBe("unavailable");
    allUnknown(s);
  });

  it("a newer file is unavailable", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(planDbPath(env)!);
    raw.pragma("user_version = 9");
    raw.close();
    const s = readPlanStatus(env, NOW);
    expect(s.state).toBe("unavailable");
    allUnknown(s);
  });

  it("is ok with one window fresh and the other unknown", () => {
    recordPlanReadings(
      env,
      [{ window: "five_hour", utilization: 0.4, resetsAt: new Date(NOW.getTime() + 3_600_000), status: "allowed", origin: "unified" }],
      "summarise",
      new Date(NOW.getTime() - 5 * 60_000),
    );
    const s = readPlanStatus(env, NOW);
    expect(s.state).toBe("ok");
    expect(s.windows.five_hour).toMatchObject({ freshness: "fresh", utilization: 0.4, ageMs: 300_000, source: "summarise" });
    expect(s.windows.five_hour.observedAt?.toISOString()).toBe("2026-11-28T11:55:00.000Z");
    expect(s.windows.five_hour.resetsAt?.toISOString()).toBe("2026-11-28T13:00:00.000Z");
    expect(s.windows.seven_day.freshness).toBe("unknown");
    expect(s.windows.seven_day.utilization).toBeNull();
  });

  it("classifies stale by age and unknown after the reset, keeping the figure of a stale one", () => {
    const resetsAt = new Date(NOW.getTime() + 3_600_000);
    recordPlanReadings(
      env,
      [
        { window: "five_hour", utilization: 0.4, resetsAt, status: null, origin: "top_level" },
        { window: "seven_day", utilization: 0.6, resetsAt: new Date(NOW.getTime() - 1000), status: null, origin: "unified" },
      ],
      "chat",
      new Date(NOW.getTime() - 40 * 60_000),
    );
    const s = readPlanStatus(env, NOW);
    expect(s.windows.five_hour).toMatchObject({ freshness: "stale", utilization: 0.4, ageMs: 40 * 60_000 });
    expect(s.windows.seven_day.freshness).toBe("unknown");
  });
});

describe("readPlanStatus logs", () => {
  const lines: string[] = [];
  const log = { logError: (l: string) => lines.push(l) };
  beforeEach(() => {
    lines.length = 0;
    resetPortalLog();
  });

  it("one deduped plan_db=unavailable line with the store code for a newer file, none for an absent one", () => {
    expect(readPlanStatus(env, NOW, log).state).toBe("none");
    expect(lines).toEqual([]);
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(planDbPath(env)!);
    raw.pragma("user_version = 9");
    raw.close();
    readPlanStatus(env, NOW, log);
    readPlanStatus(env, NOW, log);
    expect(lines).toEqual(["portal: plan_db=unavailable | DB_TOO_NEW"]);
  });
});
