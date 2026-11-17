import { describe, expect, it } from "vitest";
import { getBounded, transportTags } from "./http";
import { sourceCause } from "../sources/operations";

const nodeError = (message: string, code: string, syscall?: string) => Object.assign(new Error(message), { code, syscall });

describe("transportTags", () => {
  it("names the code and syscall of a raw Node error, level 0 first", () => {
    expect(transportTags(nodeError("getaddrinfo ENOTFOUND h", "ENOTFOUND", "getaddrinfo"))).toBe("Error ENOTFOUND getaddrinfo");
  });

  it("keeps the undici shape: codes come from the cause", () => {
    const err = new TypeError("fetch failed", { cause: { code: "ENOTFOUND", syscall: "getaddrinfo" } });
    expect(transportTags(err)).toBe("TypeError ENOTFOUND getaddrinfo");
  });

  it("never carries a message, URL or host", () => {
    const tags = transportTags(nodeError("connect ECONNREFUSED https://secret.test/feed?k=1", "ECONNREFUSED", "connect"));
    expect(tags).toBe("Error ECONNREFUSED connect");
    expect(tags).not.toMatch(/secret|https/);
  });

  it("reads Node's abort shape as AbortError ABORT_ERR, which still classifies as timeout", () => {
    const err = Object.assign(new Error("The operation was aborted"), {
      name: "AbortError",
      code: "ABORT_ERR",
      cause: new DOMException("The operation was aborted due to timeout", "TimeoutError"),
    });
    expect(transportTags(err)).toBe("AbortError ABORT_ERR");
    expect(sourceCause(new Error(`feed request failed (${transportTags(err)})`))).toBe("timeout");
  });
});

describe("getBounded failure text", () => {
  const failing = (err: unknown) =>
    (async () => {
      throw err;
    }) as typeof fetch;
  const opts = { timeoutMs: 1000, maxBytes: 100 };

  it("undici shape: request failed (TypeError ENOTFOUND getaddrinfo)", async () => {
    const err = new TypeError("fetch failed", { cause: { code: "ENOTFOUND", syscall: "getaddrinfo" } });
    await expect(getBounded(failing(err), "https://x.test/", opts)).rejects.toThrow(/^request failed \(TypeError ENOTFOUND getaddrinfo\)$/);
  });

  it("level-0-only TypeError: request failed (TypeError)", async () => {
    await expect(getBounded(failing(new TypeError("fetch failed")), "https://x.test/", opts)).rejects.toThrow(/^request failed \(TypeError\)$/);
  });

  it("a TimeoutError DOMException drops its numeric code", async () => {
    const err = new DOMException("timeout", "TimeoutError");
    await expect(getBounded(failing(err), "https://x.test/", opts)).rejects.toThrow(/^request failed \(TimeoutError\)$/);
  });
});
