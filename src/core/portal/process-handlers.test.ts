import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetPortalLog } from "./log";
import { installProcessHandlers } from "./process-handlers";

const GUARD = Symbol.for("ai-digest.process-handlers");

afterEach(() => {
  delete (globalThis as Record<symbol, unknown>)[GUARD];
  resetPortalLog();
  vi.restoreAllMocks();
});

describe("installProcessHandlers", () => {
  it("installs exactly one uncaughtException, unhandledRejection and exit listener, however often it runs", () => {
    const proc = new EventEmitter();
    installProcessHandlers(proc);
    installProcessHandlers(proc);
    expect(proc.listenerCount("uncaughtException")).toBe(1);
    expect(proc.listenerCount("unhandledRejection")).toBe(1);
    expect(proc.listenerCount("exit")).toBe(1);
  });

  it("logs a rejection and an uncaught exception without exiting or re-raising", () => {
    const lines: string[] = [];
    vi.spyOn(console, "error").mockImplementation((l: unknown) => void lines.push(String(l)));
    const proc = Object.assign(new EventEmitter(), { exit: vi.fn() });
    installProcessHandlers(proc);
    expect(() => proc.emit("unhandledRejection", new TypeError("secret"))).not.toThrow();
    expect(() => proc.emit("uncaughtException", new RangeError("secret"))).not.toThrow();
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^portal: request_error route=process path=rejection digest=none tag=\w+ \| TypeError$/);
    expect(lines[1]).toMatch(/path=uncaught .* \| RangeError$/);
    expect(lines.join("")).not.toMatch(/secret/);
    expect(proc.exit).not.toHaveBeenCalled();
  });

  it("the exit listener flushes the pending log and limiter counts", () => {
    const lines: string[] = [];
    vi.spyOn(console, "error").mockImplementation((l: unknown) => void lines.push(String(l)));
    const proc = new EventEmitter();
    installProcessHandlers(proc);
    // a repeat swallowed inside the window is pending until the flush
    const err = new TypeError("x");
    proc.emit("unhandledRejection", err);
    proc.emit("unhandledRejection", err);
    expect(lines).toHaveLength(1);
    proc.emit("exit", 0);
    expect(lines.some((l) => l.includes(" repeats=1"))).toBe(true);
  });
});
