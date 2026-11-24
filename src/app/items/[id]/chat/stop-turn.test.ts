import { describe, expect, it, vi } from "vitest";
import { performStop } from "./stop-turn";

describe("performStop", () => {
  it("raises the stopping flag before the action runs, then aborts", async () => {
    const stopping = { current: false };
    const abort = new AbortController();
    let seen: boolean | null = null;
    const stopAction = vi.fn(async () => {
      seen = stopping.current;
    });
    await performStop({ abort, turnId: "t1", stopping, stopAction, report: vi.fn() });
    expect(seen).toBe(true);
    expect(abort.signal.aborted).toBe(true);
  });

  it("reports a failed stop action and still aborts", async () => {
    const boom = new Error("skew");
    const report = vi.fn();
    const abort = new AbortController();
    await performStop({
      abort,
      turnId: "t1",
      stopping: { current: false },
      stopAction: async () => {
        throw boom;
      },
      report,
    });
    expect(report).toHaveBeenCalledWith(boom);
    expect(abort.signal.aborted).toBe(true);
  });

  it("still aborts when the report rethrows Next control flow (a redirect after the session expired)", async () => {
    const redirect = new Error("NEXT_REDIRECT");
    const abort = new AbortController();
    await expect(
      performStop({
        abort,
        turnId: "t1",
        stopping: { current: false },
        stopAction: async () => {
          throw redirect;
        },
        report: () => {
          throw redirect;
        },
      }),
    ).rejects.toBe(redirect);
    expect(abort.signal.aborted).toBe(true);
  });

  it("without a turn id sets the flag and aborts without calling the action", async () => {
    const stopAction = vi.fn(async () => {});
    const stopping = { current: false };
    const abort = new AbortController();
    await performStop({ abort, turnId: null, stopping, stopAction, report: vi.fn() });
    expect(stopAction).not.toHaveBeenCalled();
    expect(stopping.current).toBe(true);
    expect(abort.signal.aborted).toBe(true);
  });
});
