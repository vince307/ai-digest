import { describe, expect, it } from "vitest";
import { takeFrames } from "./sse-frames";

describe("takeFrames", () => {
  it("returns the frames and keeps the incomplete rest", () => {
    const t = takeFrames('event: delta\ndata: {"text":"a"}\n\nevent: done\ndata: {}\n\nevent: del');
    expect(t.frames.map((f) => f.event)).toEqual(["delta", "done"]);
    expect(t.rest).toBe("event: del");
    expect(t.bad).toBe(0);
  });

  it("counts a malformed JSON frame and skips it", () => {
    const t = takeFrames("event: delta\ndata: {oops\n\nevent: done\ndata: {}\n\n");
    expect(t.frames.map((f) => f.event)).toEqual(["done"]);
    expect(t.bad).toBe(1);
  });

  it("counts an unknown event name and skips it", () => {
    const t = takeFrames("event: surprise\ndata: {}\n\nevent: done\ndata: {}\n\n");
    expect(t.frames.map((f) => f.event)).toEqual(["done"]);
    expect(t.bad).toBe(1);
  });

  it("does not count a comment-only part", () => {
    const t = takeFrames(": keepalive\n\n");
    expect(t.frames).toEqual([]);
    expect(t.bad).toBe(0);
  });
});
