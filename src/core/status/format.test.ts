import { describe, expect, it } from "vitest";
import { formatWarsaw, formatWarsawDay } from "./format";

describe("formatWarsaw", () => {
  it("renders day, short Polish month and Warsaw time", () => {
    expect(formatWarsaw("2026-11-08T06:02:00Z")).toBe("8 lis, 07:02");
  });
  it("follows DST", () => {
    expect(formatWarsaw(new Date("2026-07-01T05:00:00Z"))).toBe("1 lip, 07:00");
  });
});

describe("formatWarsawDay", () => {
  it("names the weekday, day and month in Polish at the Warsaw date", () => {
    expect(formatWarsawDay("2026-11-20T05:00:00Z")).toBe("Piątek, 20 listopada");
    // 23:30 UTC on the 19th is already the 20th in Warsaw.
    expect(formatWarsawDay("2026-11-19T23:30:00Z")).toBe("Piątek, 20 listopada");
  });
});
