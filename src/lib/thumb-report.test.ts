import { describe, expect, it, vi } from "vitest";
import { createThumbTracker, thumbStateOf } from "./thumb-report";

const node = () => ({});

describe("thumbStateOf", () => {
  it("answers error for a zero width before the placeholder rule, placeholder at 120 px and ok above", () => {
    expect(thumbStateOf(0)).toBe("error");
    expect(thumbStateOf(120)).toBe("placeholder");
    expect(thumbStateOf(320)).toBe("ok");
  });
});

describe("createThumbTracker", () => {
  it("reports once after the 3rd failure when nothing loaded", () => {
    const report = vi.fn();
    const t = createThumbTracker(report);
    t.settle(node(), "error");
    t.settle(node(), "placeholder");
    expect(report).not.toHaveBeenCalled();
    t.settle(node(), "error");
    expect(report).toHaveBeenCalledTimes(1);
    t.settle(node(), "error");
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("never reports when an image loaded first", () => {
    const report = vi.fn();
    const t = createThumbTracker(report);
    t.settle(node(), "ok");
    for (let i = 0; i < 5; i++) t.settle(node(), "error");
    expect(report).not.toHaveBeenCalled();
  });

  it("counts one image once however often its ref callback settles it", () => {
    const report = vi.fn();
    const t = createThumbTracker(report);
    const a = node();
    const b = node();
    for (let i = 0; i < 6; i++) t.settle(a, "error");
    t.settle(b, "error");
    expect(report).not.toHaveBeenCalled();
  });
});
