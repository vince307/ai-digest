import { describe, expect, it } from "vitest";
import { formatWarsaw } from "./format";

describe("formatWarsaw", () => {
  it("renders day, short Polish month and Warsaw time", () => {
    expect(formatWarsaw("2026-11-08T06:02:00Z")).toBe("8 lis, 07:02");
  });
  it("follows DST", () => {
    expect(formatWarsaw(new Date("2026-07-01T05:00:00Z"))).toBe("1 lip, 07:00");
  });
});
