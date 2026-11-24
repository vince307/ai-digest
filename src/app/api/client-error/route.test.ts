import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("@/app/session", () => ({ readSessionCookie: vi.fn() }));
vi.mock("@/core/portal/login", () => ({ hasSession: vi.fn() }));

import { readSessionCookie } from "@/app/session";
import { hasSession } from "@/core/portal/login";
import { resetClientErrorLimits } from "@/core/portal/client-error";
import { resetPortalLog } from "@/core/portal/log";
import * as route from "./route";

const body = { kind: "boundary", route: "/", name: "Error", digest: "none" };
function post(payload: unknown, headers: Record<string, string> = { "content-type": "application/json" }) {
  const text = typeof payload === "string" ? payload : JSON.stringify(payload);
  return new Request("http://x/api/client-error", { method: "POST", headers, body: text });
}

beforeEach(() => {
  vi.resetAllMocks();
  resetClientErrorLimits();
  resetPortalLog();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.mocked(readSessionCookie).mockResolvedValue(null);
  vi.mocked(hasSession).mockReturnValue(false);
});

describe("POST /api/client-error", () => {
  it("204 for a cookie-less caller and opens no session store", async () => {
    const res = await route.POST(post(body));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(hasSession).not.toHaveBeenCalled();
  });

  it("owner caller is read from a live session", async () => {
    vi.mocked(readSessionCookie).mockResolvedValue({ name: "s", value: "tok", secure: false });
    vi.mocked(hasSession).mockReturnValue(true);
    expect((await route.POST(post(body))).status).toBe(204);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("caller=owner"));
  });

  it("415 without a JSON content type, with its refusal line", async () => {
    expect((await route.POST(post(body, { "content-type": "text/plain" }))).status).toBe(415);
    expect(console.error).toHaveBeenCalledWith(
      "portal: client_error=refused reason=bad_request cause=bad_type caller=anon",
    );
  });

  it("413 logs its refusal line without the oversize text; a build in the body reaches the line only as a word", async () => {
    const big = JSON.stringify({ ...body, pad: "kamil@example.com".repeat(200) });
    expect((await route.POST(post(big))).status).toBe(413);
    expect(console.error).toHaveBeenCalledWith(
      "portal: client_error=refused reason=bad_request cause=too_large caller=anon",
    );
    expect(vi.mocked(console.error).mock.calls.flat().join("\n")).not.toContain("kamil@");
    vi.mocked(console.error).mockClear();
    expect((await route.POST(post({ ...body, build: "/etc/passwd SECRET" }))).status).toBe(204);
    const line = String(vi.mocked(console.error).mock.calls[0]![0]);
    expect(line).toMatch(/ tag=none build=other$/);
    expect(line).not.toMatch(/passwd|SECRET/);
  });

  it("413 over 1 KiB, by content-length and by counted bytes", async () => {
    const big = JSON.stringify({ ...body, pad: "x".repeat(2000) });
    expect(
      (await route.POST(post(big, { "content-type": "application/json", "content-length": String(big.length) })))
        .status,
    ).toBe(413);
    expect((await route.POST(post(big))).status).toBe(413);
  });

  it("413 for a streamed body without content-length, stopped at the cap instead of read to its end", async () => {
    let pulled = 0;
    const chunk = new TextEncoder().encode("x".repeat(512));
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        if (pulled > 100) controller.close();
        else controller.enqueue(chunk);
      },
    });
    const req = new Request("http://x/api/client-error", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect((await route.POST(req)).status).toBe(413);
    expect(pulled).toBeLessThan(10);
    expect(readSessionCookie).not.toHaveBeenCalled();
  });

  it("400 for invalid JSON and for a bad body", async () => {
    expect((await route.POST(post("{nope"))).status).toBe(400);
    expect((await route.POST(post({ ...body, kind: "x" }))).status).toBe(400);
  });

  it("checks cheap refusals before the session read", async () => {
    await route.POST(post(body, { "content-type": "text/plain" }));
    await route.POST(post("{nope"));
    expect(readSessionCookie).not.toHaveBeenCalled();
  });

  it("exports POST only", () => {
    expect(Object.keys(route).filter((k) => /^[A-Z]+$/.test(k))).toEqual(["POST"]);
  });
});
