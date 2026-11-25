import { afterEach, describe, expect, it, vi } from "vitest";
import { bindUsage } from "./record";
import { CLOSE_AFTER_FAULTS, HALF_OPEN_MS, noteUsageWriteFault, noteUsageWriteOk, resetUsageWriteFaults, UsageWriteClosed, usageWriteClosed, usageWriteState } from "./write-faults";

const T0 = new Date("2026-11-17T11:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
afterEach(() => resetUsageWriteFaults());

describe("usage write-fault breaker", () => {
  it("two faults leave the pool open, the third closes it", () => {
    expect(CLOSE_AFTER_FAULTS).toBe(3);
    noteUsageWriteFault(T0);
    noteUsageWriteFault(T0);
    expect(usageWriteClosed(T0)).toBe(false);
    noteUsageWriteFault(T0);
    expect(usageWriteClosed(T0)).toBe(true);
  });

  it("a success after three faults reopens it and resets the count", () => {
    for (let i = 0; i < 3; i++) noteUsageWriteFault(T0);
    noteUsageWriteOk();
    expect(usageWriteClosed(T0)).toBe(false);
    expect(usageWriteState().count).toBe(0);
  });

  it("half-opens 15 minutes after the last fault and one more fault closes it again", () => {
    for (let i = 0; i < 3; i++) noteUsageWriteFault(T0);
    expect(usageWriteClosed(at(HALF_OPEN_MS - 1))).toBe(true);
    expect(usageWriteClosed(at(HALF_OPEN_MS))).toBe(false);
    noteUsageWriteFault(at(HALF_OPEN_MS));
    expect(usageWriteClosed(at(HALF_OPEN_MS))).toBe(true);
    expect(usageWriteClosed(at(2 * HALF_OPEN_MS - 1))).toBe(true);
    expect(usageWriteClosed(at(2 * HALF_OPEN_MS))).toBe(false);
  });

  it("the state is shared across two imports of the module", async () => {
    vi.resetModules();
    const a = await import("./write-faults");
    vi.resetModules();
    const b = await import("./write-faults");
    expect(a).not.toBe(b);
    for (let i = 0; i < 3; i++) a.noteUsageWriteFault(T0);
    expect(b.usageWriteClosed(T0)).toBe(true);
    expect(b.usageWriteState().count).toBe(3);
  });

  it("UsageWriteClosed names itself and carries no message text", () => {
    const e = new UsageWriteClosed();
    expect(e.name).toBe("UsageWriteClosed");
    expect(e.message).toBe("");
  });
});

describe("bindUsage feeds the breaker", () => {
  const usage = { measured: "none", model: null, outcome: "ok" } as never;
  it("two failing writes then a success leave the breaker open and the count reset", () => {
    let n = 0;
    const record = (() => {
      if (++n <= 2) throw new Error("disk full");
    }) as never;
    const b = bindUsage({}, { source: "chat", model: "m" }, { now: () => T0, log: { logError: () => {} }, record });
    b.onUsage(usage);
    b.onUsage(usage);
    expect(usageWriteState().count).toBe(2);
    b.onUsage(usage);
    expect(usageWriteState().count).toBe(0);
    expect(usageWriteClosed(T0)).toBe(false);
  });
});
