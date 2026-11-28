import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ShareEvent, ShareRequest, ShareResult } from "@/core/chat/share";

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: (n: string) => ({ value: `${n}-tok` }) })) }));
vi.mock("@/core/portal/login", () => ({ sessionRole: vi.fn() }));
vi.mock("@/core/chat/share", () => ({ runShareGeneration: vi.fn() }));

import { runShareGeneration } from "@/core/chat/share";
import { sessionRole } from "@/core/portal/login";
import { resetPortalLog } from "@/core/portal/log";
import { POST } from "./route";

const run = vi.mocked(runShareGeneration);
const role = vi.mocked(sessionRole);

const ID = "yt-abc123";
const call = (body: unknown, init: { raw?: string; headers?: Record<string, string>; id?: string } = {}) =>
  POST(
    new Request("http://127.0.0.1/api/items/x/share", {
      method: "POST",
      headers: init.headers ?? { "content-type": "application/json" },
      body: init.raw ?? JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: init.id ?? ID }) },
  );

async function frames(res: Response): Promise<{ event: string; data: Record<string, unknown> }[]> {
  const text = await res.text();
  return text
    .split("\n\n")
    .filter(Boolean)
    .map((f) => {
      const m = /^event: (\w+)\ndata: ([\s\S]*)$/.exec(f);
      if (!m) throw new Error(`bad frame ${JSON.stringify(f)}`);
      return { event: m[1], data: JSON.parse(m[2]) };
    });
}

function fakeRun(
  events: unknown[],
  result: ShareResult = { state: "finished", status: "draft", reason: null, shareId: 7 },
) {
  run.mockImplementation(async (_env, _req: ShareRequest, emit: (e: ShareEvent) => void) => {
    for (const e of events) emit(e as ShareEvent);
    return result;
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AI_DIGEST_ROOT", "/tmp/route-test-root");
  vi.stubEnv("PORTAL_PUBLIC_URL", "http://localhost:3000");
  role.mockReturnValue("owner");
});

describe("POST /api/items/[id]/share", () => {
  it("answers 401 JSON without a session and never starts a generation", async () => {
    role.mockReturnValue(null);
    const res = await call({ threadId: 1, language: "en" });
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 401 when the cookie is not a live session", async () => {
    role.mockReturnValue(null);
    expect((await call({ threadId: 1, language: "en" })).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 403 JSON to a guest session and never starts anything", async () => {
    role.mockReturnValue("guest");
    const res = await call({ threadId: 1, language: "en" });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 415 to a body that is not JSON-typed and starts nothing", async () => {
    const res = await call(null, { raw: JSON.stringify({ threadId: 1, language: "en" }), headers: {} });
    expect(res.status).toBe(415);
    expect(run).not.toHaveBeenCalled();
  });

  it("logs a refused request as a fixed share_generate line and a 401 as nothing", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      resetPortalLog();
      await call(null, { raw: "{nope" });
      await call(null, { raw: JSON.stringify({ threadId: 1, language: "en", pad: "x".repeat(5000) }) });
      await call(null, { raw: "TAJNE", headers: {} });
      role.mockReturnValue(null);
      await call({ threadId: 1, language: "en" });
      expect(err.mock.calls.map((c) => c[0])).toEqual([
        "portal: share_generate=refused reason=bad_request cause=bad_body",
        "portal: share_generate=refused reason=bad_request cause=too_large",
        "portal: share_generate=refused reason=bad_request cause=bad_type",
      ]);
    } finally {
      err.mockRestore();
    }
  });

  it("answers 413 over 4 KiB, declared or actual", async () => {
    const big = JSON.stringify({ threadId: 1, language: "en", pad: "x".repeat(5000) });
    expect((await call(null, { raw: big })).status).toBe(413);
    const declared = await call(null, {
      raw: "{}",
      headers: { "content-type": "application/json", "content-length": "5000" },
    });
    expect(declared.status).toBe(413);
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 404 for a malformed item id", async () => {
    expect((await call({ threadId: 1, language: "en" }, { id: "../etc" })).status).toBe(404);
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    ["not JSON", undefined, "{nope"],
    ["no thread", { language: "en" }, undefined],
    ["a non-integer thread", { threadId: 1.5, language: "en" }, undefined],
    ["a zero thread", { threadId: 0, language: "en" }, undefined],
    ["a missing language", { threadId: 1 }, undefined],
    ["an unknown language", { threadId: 1, language: "de" }, undefined],
    ["an array body", [1], undefined],
  ])("answers 400 on %s", async (_n, body, raw) => {
    expect((await call(body, { raw })).status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it("streams meta, deltas and done as SSE frames with the stream headers and passes the request", async () => {
    fakeRun([
      { type: "meta", shareId: 7, turnId: "t-1" },
      { type: "delta", text: "Cz" },
      { type: "done", shareId: 7 },
    ]);
    const res = await call({ threadId: 3, language: "pl" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await frames(res)).toEqual([
      { event: "meta", data: { shareId: 7, turnId: "t-1" } },
      { event: "delta", data: { text: "Cz" } },
      { event: "done", data: { shareId: 7 } },
    ]);
    expect(run.mock.calls[0][1]).toEqual({ itemId: ID, threadId: 3, language: "pl" });
  });

  it.each([
    [
      "paused",
      { type: "paused", reason: "limit", until: new Date("2026-11-16T10:00:00Z") },
      { reason: "limit", until: "2026-11-16T10:00:00.000Z" },
    ],
    ["error", { type: "error", reason: "no_answer" }, { reason: "no_answer" }],
    ["stopped", { type: "stopped", reason: "stopped" }, { reason: "stopped" }],
  ])("a refusal or end is one %s frame with fixed words", async (event, e, data) => {
    fakeRun([e], { state: "refused", refusal: "disabled" });
    expect(await frames(await call({ threadId: 1, language: "en" }))).toEqual([{ event, data }]);
  });

  it("answers busy as an error frame", async () => {
    fakeRun([], { state: "busy" });
    expect(await frames(await call({ threadId: 1, language: "en" }))).toEqual([
      { event: "error", data: { reason: "busy" } },
    ]);
  });

  it("a throw is one error frame without the message", async () => {
    run.mockRejectedValue(new Error("secret path /srv/x"));
    const res = await call({ threadId: 1, language: "en" });
    const text = await res.text();
    expect(text).toBe('event: error\ndata: {"reason":"error"}\n\n');
    expect(text).not.toContain("secret");
  });
});
