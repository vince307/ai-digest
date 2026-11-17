import { afterEach, describe, expect, it, vi } from "vitest";
import { DEADLINE_GRACE_MS, withDeadline } from "./deadline";

afterEach(() => vi.useRealTimers());

describe("withDeadline", () => {
  it("returns the value of a promise that settles in time and leaves no timer behind", async () => {
    vi.useFakeTimers();
    await expect(withDeadline(Promise.resolve("ok"), 1000, () => "late")).resolves.toBe("ok");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives onExpire's value when the promise never settles", async () => {
    vi.useFakeTimers();
    const r = withDeadline(new Promise<string>(() => {}), 1000, () => "expired");
    await vi.advanceTimersByTimeAsync(1000);
    await expect(r).resolves.toBe("expired");
  });

  it("passes a rejection through", async () => {
    await expect(withDeadline(Promise.reject(new Error("x")), 1000, () => "e")).rejects.toThrow("x");
  });

  it("has a 10 s grace", () => {
    expect(DEADLINE_GRACE_MS).toBe(10_000);
  });
});
