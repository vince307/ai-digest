import { describe, expect, it } from "vitest";
import { nextTab } from "./tabs";

describe("nextTab", () => {
  it("moves right and wraps at the end", () => {
    expect(nextTab("ArrowRight", 0, 3)).toBe(1);
    expect(nextTab("ArrowRight", 2, 3)).toBe(0);
  });

  it("moves left and wraps at the start", () => {
    expect(nextTab("ArrowLeft", 2, 3)).toBe(1);
    expect(nextTab("ArrowLeft", 0, 3)).toBe(2);
  });

  it("jumps with Home and End", () => {
    expect(nextTab("Home", 2, 3)).toBe(0);
    expect(nextTab("End", 0, 3)).toBe(2);
  });

  it("ignores any other key", () => {
    expect(nextTab("Enter", 1, 3)).toBeNull();
  });
});
