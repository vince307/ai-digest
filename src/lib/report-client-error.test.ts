import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SHA = "0123456789abcdef0123456789abcdef01234567";

async function load(build?: string) {
  vi.resetModules();
  if (build === undefined) delete process.env.NEXT_PUBLIC_AI_DIGEST_BUILD;
  else process.env.NEXT_PUBLIC_AI_DIGEST_BUILD = build;
  return await import("./client-error");
}

function res(status: number): Response {
  return new Response(null, { status });
}

describe("reportClientError", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { location: { pathname: "/items/abc" } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete process.env.NEXT_PUBLIC_AI_DIGEST_BUILD;
  });

  async function send(
    mod: Awaited<ReturnType<typeof load>>,
    fetchMock: ReturnType<typeof vi.fn>,
    kind = "window_error",
  ) {
    vi.stubGlobal("fetch", fetchMock);
    const p = mod.reportClientError({ kind: kind as never, error: new TypeError("x") });
    await vi.advanceTimersByTimeAsync(2500);
    return p;
  }

  it("marks a report after a 2xx: the identical report is not sent again", async () => {
    const mod = await load();
    const f = vi.fn(async () => res(204));
    expect(await send(mod, f)).toBe(true);
    expect(await send(mod, f)).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("retries once after a 5xx and marks on the 2xx", async () => {
    const mod = await load();
    const f = vi.fn().mockResolvedValueOnce(res(500)).mockResolvedValueOnce(res(204));
    expect(await send(mod, f)).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
    expect(await send(mod, f)).toBe(false);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("leaves the key unmarked after two lost sends, so a later identical report may try again", async () => {
    const mod = await load();
    const lost = vi.fn().mockRejectedValue(new TypeError("lost"));
    expect(await send(mod, lost)).toBe(false);
    expect(lost).toHaveBeenCalledTimes(2);
    const ok = vi.fn(async () => res(204));
    expect(await send(mod, ok)).toBe(true);
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it.each([400, 429])("treats a %i as final: no retry, key marked", async (status) => {
    const mod = await load();
    const f = vi.fn(async () => res(status));
    expect(await send(mod, f)).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
    expect(await send(mod, f)).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("sends nothing for an identical report raised while the first is in flight", async () => {
    const mod = await load();
    const f = vi.fn(async () => res(204));
    vi.stubGlobal("fetch", f);
    const a = mod.reportClientError({ kind: "window_error", error: new TypeError("x") });
    const b = mod.reportClientError({ kind: "window_error", error: new TypeError("x") });
    await vi.advanceTimersByTimeAsync(2500);
    expect([await a, await b]).toEqual([true, false]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("counts attempts toward the cap of 10: no loop", async () => {
    const mod = await load();
    const f = vi.fn(async () => res(500));
    vi.stubGlobal("fetch", f);
    for (let i = 0; i < 8; i++) {
      const p = mod.reportClientError({ kind: "window_error", error: new TypeError("x") });
      await vi.advanceTimersByTimeAsync(2500);
      await p;
    }
    expect(f).toHaveBeenCalledTimes(10);
  });

  it("sends the build id when it is 40 hex, else none", async () => {
    const mod = await load(SHA);
    const f = vi.fn(async (...args: [string, RequestInit]) => (void args, res(204)));
    await send(mod, f as never);
    expect(JSON.parse(String(f.mock.calls[0]![1].body))).toMatchObject({ build: SHA });
    const mod2 = await load("not-a-sha");
    const g = vi.fn(async (...args: [string, RequestInit]) => (void args, res(204)));
    await send(mod2, g as never);
    expect(JSON.parse(String(g.mock.calls[0]![1].body)).build).toBe("none");
    const mod3 = await load();
    const h = vi.fn(async (...args: [string, RequestInit]) => (void args, res(204)));
    await send(mod3, h as never);
    expect(JSON.parse(String(h.mock.calls[0]![1].body)).build).toBe("none");
  });

  it("accepts a poll reason for kind poll and refuses a stream-only one", async () => {
    const mod = await load();
    const f = vi.fn(async (...args: [string, RequestInit]) => (void args, res(204)));
    vi.stubGlobal("fetch", f);
    const a = mod.reportClientError({ kind: "poll", reason: "http_502" });
    const b = mod.reportClientError({ kind: "poll", reason: "cut" });
    await vi.advanceTimersByTimeAsync(2500);
    await Promise.all([a, b]);
    const bodies = f.mock.calls.map((c) => JSON.parse(String(c[1].body)));
    expect(bodies[0]).toMatchObject({ kind: "poll", reason: "http_502" });
    expect(bodies[1].reason).toBeUndefined();
  });

  it("sends a thumb report with the fixed reason only: no URL, id or count in the body", async () => {
    const mod = await load();
    const f = vi.fn(async (...args: [string, RequestInit]) => (void args, res(204)));
    vi.stubGlobal("fetch", f);
    const a = mod.reportClientError({ kind: "thumb", error: new Error("x"), reason: "all_failed" });
    const b = mod.reportClientError({ kind: "thumb", error: new Error("x"), reason: "http_502" });
    await vi.advanceTimersByTimeAsync(2500);
    await Promise.all([a, b]);
    const bodies = f.mock.calls.map((c) => JSON.parse(String(c[1].body)));
    expect(bodies[0]).toEqual({
      kind: "thumb",
      route: "/items/[id]",
      name: "Error",
      digest: "none",
      build: "none",
      reason: "all_failed",
    });
    expect(bodies[1].reason).toBeUndefined();
  });
});
