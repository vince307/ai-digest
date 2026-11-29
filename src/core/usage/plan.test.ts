import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PLAN_STALE_MS, classifyPlanReading, parsePlanEvent, planReadingsOf } from "./plan";

const fixture = JSON.parse(readFileSync(join(__dirname, "recordings", "rate-limit-event.json"), "utf8")) as { rate_limit_info: unknown };
const win = (utilization: unknown, resetsAt: unknown) => ({ utilization, resetsAt, status: "allowed" });

describe("planReadingsOf", () => {
  it("reads both windows of the recorded live event", () => {
    const r = planReadingsOf(fixture.rate_limit_info);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ window: "five_hour", utilization: 0.23, origin: "unified", status: "allowed" });
    expect(r[0]!.resetsAt.getTime()).toBe(1795000000 * 1000);
    expect(r[1]).toMatchObject({ window: "seven_day", utilization: 0.31, origin: "unified" });
  });

  it("falls back to the top-level fields only when unifiedWindows is absent", () => {
    expect(planReadingsOf({ status: "allowed_warning", rateLimitType: "five_hour", utilization: 0.8, resetsAt: 1795000000 })).toMatchObject([
      { window: "five_hour", utilization: 0.8, origin: "top_level", status: "allowed_warning" },
    ]);
    expect(planReadingsOf({ status: "allowed", rateLimitType: "seven_day", utilization: 0.5, resetsAt: 1795000000 })[0]?.window).toBe("seven_day");
    // unifiedWindows wins over the top level
    const both = planReadingsOf({ rateLimitType: "five_hour", utilization: 0.99, resetsAt: 1795000000, unifiedWindows: { seven_day: win(0.1, 1795000000) } });
    expect(both).toHaveLength(1);
    expect(both[0]).toMatchObject({ window: "seven_day", utilization: 0.1, origin: "unified" });
  });

  it("ignores other window keys and other top-level types", () => {
    expect(planReadingsOf({ unifiedWindows: { seven_day_opus: win(0.4, 1795000000), overage: win(0.1, 1795000000) } })).toEqual([]);
    expect(planReadingsOf({ rateLimitType: "seven_day_opus", utilization: 0.4, resetsAt: 1795000000 })).toEqual([]);
  });

  it("stores no window for a missing, NaN or negative utilization or a missing reset", () => {
    for (const w of [win(undefined, 1795000000), win(Number.NaN, 1795000000), win(-0.1, 1795000000), win(0.2, undefined), win(0.2, Number.NaN), win("0.2", 1795000000)]) {
      expect(planReadingsOf({ unifiedWindows: { five_hour: w } })).toEqual([]);
    }
    expect(planReadingsOf({ rateLimitType: "five_hour", status: "rejected", resetsAt: 1795000000 })).toEqual([]);
  });

  it("keeps a zero utilization as a real 0 and tells seconds from milliseconds", () => {
    const r = planReadingsOf({ unifiedWindows: { five_hour: win(0, 1795000000), seven_day: win(0.2, 1795400000000) } });
    expect(r[0]?.utilization).toBe(0);
    expect(r[0]!.resetsAt.getTime()).toBe(1795000000_000);
    expect(r[1]!.resetsAt.getTime()).toBe(1795400000000);
  });

  it("answers an empty list for null, a string, an array or a number", () => {
    for (const bad of [null, undefined, "x", [], 3, { unifiedWindows: "x" }]) expect(planReadingsOf(bad)).toEqual([]);
  });
});

describe("parsePlanEvent", () => {
  it("counts nothing unparsed for a valid event or a different window type", () => {
    expect(parsePlanEvent(fixture.rate_limit_info).unparsed).toBe(0);
    expect(parsePlanEvent({ unifiedWindows: { seven_day_opus: win(0.4, 1795000000) } })).toEqual({ readings: [], unparsed: 0 });
    expect(parsePlanEvent({ rateLimitType: "overage", status: "allowed" })).toEqual({ readings: [], unparsed: 0 });
  });

  it("counts an unknown shape as one unparsed event", () => {
    for (const bad of [null, "x", [], 3, { unifiedWindows: "x" }, {}, { rateLimitType: "five_hour", status: "rejected", resetsAt: 1795000000 }]) {
      expect(parsePlanEvent(bad)).toEqual({ readings: [], unparsed: 1 });
    }
  });

  it("counts a window with an invalid date or a utilization above 1.5 as unparsed and keeps the others", () => {
    const r = parsePlanEvent({ unifiedWindows: { five_hour: win(0.2, 1e18), seven_day: win(0.3, 1795400000) } });
    expect(r.readings).toHaveLength(1);
    expect(r.readings[0]?.window).toBe("seven_day");
    expect(r.unparsed).toBe(1);
    const t = parsePlanEvent({ unifiedWindows: { five_hour: win(2.0, 1795000000), seven_day: win(1.5, 1795400000) } });
    expect(t.readings.map((x) => x.window)).toEqual(["seven_day"]);
    expect(t.unparsed).toBe(1);
  });

  it("never yields a reading that cannot be written as an ISO date", () => {
    for (const reset of [1e18, 8.7e15, -1e18]) {
      for (const x of parsePlanEvent({ unifiedWindows: { five_hour: win(0.2, reset) } }).readings) expect(() => x.resetsAt.toISOString()).not.toThrow();
    }
    expect(parsePlanEvent({ rateLimitType: "five_hour", utilization: 2, resetsAt: 1795000000 })).toEqual({ readings: [], unparsed: 1 });
  });
});

describe("classifyPlanReading", () => {
  const now = new Date("2026-11-28T12:00:00.000Z");
  const resetsAt = new Date(now.getTime() + 3_600_000);
  const at = (ageMs: number) => ({ observedAt: new Date(now.getTime() - ageMs), resetsAt });

  it("has the documented bounds", () => {
    expect(PLAN_STALE_MS).toEqual({ five_hour: 30 * 60_000, seven_day: 6 * 3_600_000 });
  });

  it("is fresh up to the bound and stale one millisecond past it, per window", () => {
    for (const w of ["five_hour", "seven_day"] as const) {
      const b = PLAN_STALE_MS[w];
      expect(classifyPlanReading(at(0), w, now)).toBe("fresh");
      expect(classifyPlanReading(at(b - 1), w, now)).toBe("fresh");
      expect(classifyPlanReading(at(b), w, now)).toBe("fresh");
      expect(classifyPlanReading(at(b + 1), w, now)).toBe("stale");
    }
  });

  it("is unknown with no reading and when the reset has passed", () => {
    expect(classifyPlanReading(null, "five_hour", now)).toBe("unknown");
    expect(classifyPlanReading({ observedAt: now, resetsAt: now }, "five_hour", now)).toBe("unknown");
    expect(classifyPlanReading({ observedAt: now, resetsAt: new Date(now.getTime() - 1) }, "seven_day", now)).toBe("unknown");
  });

  it("counts a future observation as age 0", () => {
    expect(classifyPlanReading({ observedAt: new Date(now.getTime() + 10 * 3_600_000), resetsAt }, "five_hour", now)).toBe("fresh");
  });
});
