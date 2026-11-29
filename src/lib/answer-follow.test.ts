import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FOLLOW_THRESHOLD_PX,
  atBottom,
  initialFollowState,
  reduceFollow,
  shouldFollow,
  showJumpToLatest,
  type FollowEvent,
  type FollowState,
  type ScrollMetrics,
} from "./answer-follow";

const run = (events: FollowEvent[], from: FollowState = initialFollowState) => events.reduce(reduceFollow, from);
// A 1000 px page in a 600 px viewport: the bottom is scrollY 400.
const at = (scrollY: number): ScrollMetrics => ({ scrollHeight: 1000, scrollY, innerHeight: 600 });
const scroll = (scrollY: number): FollowEvent => ({ type: "scroll", metrics: at(scrollY) });

describe("atBottom", () => {
  it("is true at the very bottom", () => expect(atBottom(at(400))).toBe(true));
  it("is true at exactly the threshold and false one pixel beyond", () => {
    expect(FOLLOW_THRESHOLD_PX).toBe(64);
    expect(atBottom(at(400 - 64))).toBe(true);
    expect(atBottom(at(400 - 65))).toBe(false);
  });
  it("is true for a page shorter than the viewport", () => {
    expect(atBottom({ scrollHeight: 300, scrollY: 0, innerHeight: 600 })).toBe(true);
  });
});

describe("reduceFollow", () => {
  it("start pins from an unpinned state and records the position", () => {
    const s = run([{ type: "start", scrollY: 120 }], { phase: "idle", pinned: false, lastY: 0 });
    expect(s).toEqual({ phase: "streaming", pinned: true, lastY: 120 });
  });
  it("a scroll away from the bottom unpins, a scroll back down to the bottom re-pins", () => {
    const away = run([{ type: "start", scrollY: 400 }, scroll(100)]);
    expect(away.pinned).toBe(false);
    expect(run([scroll(400)], away).pinned).toBe(true);
  });
  it("a scroll moving up within the threshold unpins, and still does not re-pin while moving up", () => {
    const s = run([{ type: "start", scrollY: 400 }, scroll(380)]);
    expect(s.pinned).toBe(false);
    expect(run([scroll(370)], s).pinned).toBe(false);
  });
  it("a still or downward position at the bottom re-pins", () => {
    const s = run([{ type: "start", scrollY: 400 }, scroll(380), scroll(380)]);
    expect(s.pinned).toBe(true);
  });
  it("intent unpins at once while streaming and keeps the phase", () => {
    const s = run([{ type: "start", scrollY: 400 }, { type: "intent" }]);
    expect(s.pinned).toBe(false);
    expect(s.phase).toBe("streaming");
  });
  it("intent is ignored when idle and scroll changes nothing when idle", () => {
    expect(run([{ type: "intent" }])).toEqual(initialFollowState);
    expect(run([scroll(10)])).toEqual(initialFollowState);
  });
  it("jump pins", () => {
    const s = run([{ type: "start", scrollY: 400 }, { type: "intent" }, { type: "jump" }]);
    expect(s.pinned).toBe(true);
  });
  it("end keeps pinned and moves to ending, settled goes idle", () => {
    const pinned = run([{ type: "start", scrollY: 0 }, { type: "end" }]);
    expect(pinned).toMatchObject({ phase: "ending", pinned: true });
    const unpinned = run([{ type: "start", scrollY: 400 }, { type: "intent" }, { type: "end" }]);
    expect(unpinned).toMatchObject({ phase: "ending", pinned: false });
    expect(run([{ type: "settled" }], pinned).phase).toBe("idle");
  });
  it("a scroll while ending (the end-of-turn refresh's own scroll to the top) keeps the pin; an intent still unpins", () => {
    const ending = run([{ type: "start", scrollY: 400 }, scroll(400), { type: "end" }]);
    const afterTop = run([scroll(0)], ending);
    expect(afterTop).toMatchObject({ phase: "ending", pinned: true });
    expect(shouldFollow(afterTop)).toBe(true);
    expect(run([{ type: "intent" }], afterTop).pinned).toBe(false);
  });
});

describe("shouldFollow and showJumpToLatest", () => {
  const st = (phase: FollowState["phase"], pinned: boolean): FollowState => ({ phase, pinned, lastY: 0 });
  it("shouldFollow only while streaming or ending and pinned", () => {
    expect(shouldFollow(st("streaming", true))).toBe(true);
    expect(shouldFollow(st("ending", true))).toBe(true);
    expect(shouldFollow(st("idle", true))).toBe(false);
    expect(shouldFollow(st("streaming", false))).toBe(false);
  });
  it("showJumpToLatest only while streaming and unpinned", () => {
    expect(showJumpToLatest(st("streaming", false))).toBe(true);
    expect(showJumpToLatest(st("streaming", true))).toBe(false);
    expect(showJumpToLatest(st("ending", false))).toBe(false);
    expect(showJumpToLatest(st("idle", false))).toBe(false);
  });
});

describe("client-safe", () => {
  it("imports nothing from src/core or React", () => {
    const src = readFileSync(new URL("./answer-follow.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/from\s+["'][^"']*core\//);
    expect(src).not.toMatch(/from\s+["']react/);
  });
});
