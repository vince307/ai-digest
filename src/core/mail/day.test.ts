import { describe, expect, it } from "vitest";
import { warsawDayStart } from "./day";

describe("warsawDayStart", () => {
  it("is 00:00 Warsaw in winter time (UTC+1)", () => {
    expect(warsawDayStart(new Date("2026-11-18T10:00:00Z")).toISOString()).toBe("2026-11-17T23:00:00.000Z");
  });

  it("is 00:00 Warsaw in summer time (UTC+2)", () => {
    expect(warsawDayStart(new Date("2026-07-05T10:00:00Z")).toISOString()).toBe("2026-07-04T22:00:00.000Z");
  });

  it("holds across both DST changes", () => {
    expect(warsawDayStart(new Date("2026-03-29T12:00:00Z")).toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(warsawDayStart(new Date("2026-10-25T12:00:00Z")).toISOString()).toBe("2026-10-24T22:00:00.000Z");
  });
});
