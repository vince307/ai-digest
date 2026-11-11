import { describe, expect, it, vi } from "vitest";
import { describeError, fatalLine, installFatalHandlers } from "./fatal";

describe("fatalLine", () => {
  it("hides URL userinfo and does not cut the message at 200 chars", () => {
    const long = "x".repeat(300);
    const line = fatalLine(new Error(`connect http://u:s3cret@100.64.1.2:8888 failed ${long}`));
    expect(line).toContain("http://***@100.64.1.2:8888");
    expect(line).not.toContain("s3cret");
    expect(line).toContain(long);
  });

  it("stringifies a non-Error", () => {
    expect(fatalLine("boom http://a:b@h/")).toBe("boom http://***@h/");
  });
});

describe("describeError", () => {
  it("names the class, the transport code and the syscall of a cause", () => {
    const err = new TypeError("fetch failed", { cause: { code: "ENOTFOUND", syscall: "getaddrinfo", message: "getaddrinfo ENOTFOUND x" } });
    const line = describeError(err);
    expect(line).toContain("TypeError");
    expect(line).toContain("ENOTFOUND");
    expect(line).toContain("getaddrinfo");
  });

  it("ignores a numeric code", () => {
    const err = new Error("fetch failed", { cause: Object.assign(new Error("Request was cancelled."), { code: 0 }) });
    const line = describeError(err);
    expect(line).not.toMatch(/\b0\b/);
    expect(line).toContain("Request was cancelled.");
  });

  it("reaches the deepest message of a three-level chain", () => {
    const deep = new Error("Proxy response (407) !== 200 when HTTP Tunneling");
    const mid = new Error("Request was cancelled.", { cause: deep });
    expect(describeError(new TypeError("fetch failed", { cause: mid }))).toContain("Proxy response (407)");
  });

  it("applies redact to every part and scrubs userinfo", () => {
    const err = new Error("bad SECRET", { cause: new Error("deep SECRET at http://u:pw@h/") });
    const line = describeError(err, (s) => s.split("SECRET").join("[redacted]"));
    expect(line).not.toContain("SECRET");
    expect(line).not.toContain("u:pw@");
    expect(line.match(/\[redacted\]/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it("describes a thrown undefined or null instead of throwing inside the caller's catch", () => {
    expect(describeError(undefined)).toBe("Error: undefined");
    expect(describeError(null)).toBe("Error: null");
  });

  it("terminates on a cyclic cause", () => {
    const a: Error & { cause?: unknown } = new Error("a");
    const b = new Error("b", { cause: a });
    a.cause = b;
    expect(describeError(a)).toContain("a");
  });
});

describe("fatalLine codes", () => {
  it("carries the code of an Error", () => {
    expect(fatalLine(Object.assign(new Error("database is locked"), { code: "SQLITE_BUSY" }))).toContain("SQLITE_BUSY");
  });
});

describe("installFatalHandlers", () => {
  function fake() {
    const handlers = new Map<string, (e: unknown) => void>();
    const written: string[] = [];
    const exit = vi.fn();
    const proc = {
      on: (ev: string, fn: (e: unknown) => void) => void handlers.set(ev, fn),
      exit,
      stderr: { write: (s: string) => void written.push(s) },
    };
    return { handlers, written, exit, proc };
  }

  it.each(["uncaughtException", "unhandledRejection"])("%s writes one fatal line and exits 2", (ev) => {
    const f = fake();
    installFatalHandlers(f.proc as never);
    f.handlers.get(ev)!(Object.assign(new Error("boom"), { code: "EPIPE" }));
    expect(f.written).toHaveLength(1);
    expect(f.written[0]).toContain("EPIPE");
    expect(f.exit).toHaveBeenCalledWith(2);
  });
});
