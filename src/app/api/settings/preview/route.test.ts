import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PreviewEvent, PreviewRequest, PreviewResult } from "@/core/settings/preview";

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: (n: string) => ({ value: `${n}-tok` }) })) }));
vi.mock("@/core/portal/login", () => ({ sessionRole: vi.fn() }));
vi.mock("@/core/settings/preview", () => ({ runSettingsPreview: vi.fn() }));

import { sessionRole } from "@/core/portal/login";
import { resetPortalLog } from "@/core/portal/log";
import { runSettingsPreview } from "@/core/settings/preview";
import { POST } from "./route";

const run = vi.mocked(runSettingsPreview);
const role = vi.mocked(sessionRole);

const GOOD = { kind: "summarise", itemId: "vidReady0001", text: "Prompt", model: "claude-sonnet-5-5" };
const call = (body: unknown, init: { raw?: string; headers?: Record<string, string> } = {}) =>
  POST(
    new Request("http://127.0.0.1/api/settings/preview", {
      method: "POST",
      headers: init.headers ?? { "content-type": "application/json" },
      body: init.raw ?? JSON.stringify(body),
    }),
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
  result: PreviewResult = { state: "finished", status: "done", reason: null, previewId: 4 },
) {
  run.mockImplementation(async (_env, _req: PreviewRequest, emit: (e: PreviewEvent) => void) => {
    for (const e of events) emit(e as PreviewEvent);
    return result;
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AI_DIGEST_ROOT", "/tmp/route-test-root");
  vi.stubEnv("PORTAL_PUBLIC_URL", "http://localhost:3000");
  role.mockReturnValue("owner");
});

describe("POST /api/settings/preview", () => {
  it("answers 401 JSON without a session and never starts a preview", async () => {
    role.mockReturnValue(null);
    const res = await call(GOOD);
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 401 when the cookie is not a live session", async () => {
    role.mockReturnValue(null);
    expect((await call(GOOD)).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 403 JSON to a guest session and never starts anything", async () => {
    role.mockReturnValue("guest");
    const res = await call(GOOD);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 415 to a body that is not JSON-typed and starts nothing", async () => {
    expect((await call(null, { raw: JSON.stringify(GOOD), headers: {} })).status).toBe(415);
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 413 over 128 KiB, declared or actual", async () => {
    const big = JSON.stringify({ ...GOOD, text: "x".repeat(129 * 1024) });
    expect((await call(null, { raw: big })).status).toBe(413);
    const declared = await call(null, {
      raw: "{}",
      headers: { "content-type": "application/json", "content-length": String(200 * 1024) },
    });
    expect(declared.status).toBe(413);
    expect(run).not.toHaveBeenCalled();
  });

  it("accepts a prompt at the 32 000 character cap with multi-byte text", async () => {
    fakeRun([]);
    const res = await call({ ...GOOD, text: "ą".repeat(32_000) });
    expect(res.status).toBe(200);
    expect(run).toHaveBeenCalledOnce();
  });

  it.each([
    ["not JSON", undefined, "{nope"],
    ["an array body", [1], undefined],
    ["an unknown kind", { ...GOOD, kind: "chat" }, undefined],
    ["a malformed item id", { ...GOOD, itemId: "../etc" }, undefined],
    ["a missing text", { ...GOOD, text: undefined }, undefined],
    ["a non-string model", { ...GOOD, model: 5 }, undefined],
  ])("answers 400 on %s", async (_n, body, raw) => {
    expect((await call(body, { raw })).status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it("logs a refused request as a fixed settings_preview line, never the body", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      resetPortalLog();
      await call(null, { raw: "{nope-TAJNE" });
      await call(null, { raw: JSON.stringify({ ...GOOD, text: "x".repeat(129 * 1024) }) });
      await call(null, { raw: "TAJNE", headers: {} });
      role.mockReturnValue(null);
      await call(GOOD);
      expect(err.mock.calls.map((c) => c[0])).toEqual([
        "portal: settings_preview=refused reason=bad_request cause=bad_body",
        "portal: settings_preview=refused reason=bad_request cause=too_large",
        "portal: settings_preview=refused reason=bad_request cause=bad_type",
      ]);
    } finally {
      err.mockRestore();
    }
  });

  it("streams meta and done as SSE frames with the stream headers and passes the request", async () => {
    const summary = { tldr: "t" };
    fakeRun([
      { type: "meta", previewId: 4, turnId: "t-1" },
      { type: "done", summary, model: "claude-opus-5-5", stored: null },
    ]);
    const res = await call(GOOD);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await frames(res)).toEqual([
      { event: "meta", data: { previewId: 4, turnId: "t-1" } },
      { event: "done", data: { summary, model: "claude-opus-5-5", stored: null } },
    ]);
    expect(run.mock.calls[0][1]).toEqual(GOOD);
  });

  it.each([
    [
      "paused",
      { type: "paused", reason: "limit", until: new Date("2026-11-16T10:00:00Z") },
      { reason: "limit", until: "2026-11-16T10:00:00.000Z" },
    ],
    ["error", { type: "error", reason: "no_text" }, { reason: "no_text" }],
    ["stopped", { type: "stopped", reason: "stopped" }, { reason: "stopped" }],
  ])("a refusal or end is one %s frame with fixed words", async (event, e, data) => {
    fakeRun([e], { state: "refused", refusal: "disabled" });
    expect(await frames(await call(GOOD))).toEqual([{ event, data }]);
  });

  it("answers busy as an error frame", async () => {
    fakeRun([], { state: "busy" });
    expect(await frames(await call(GOOD))).toEqual([{ event: "error", data: { reason: "busy" } }]);
  });

  it("a throw is one error frame without the message and one fixed journal line", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      resetPortalLog();
      run.mockRejectedValue(new Error("secret path /srv/x"));
      const text = await (await call(GOOD)).text();
      expect(text).toBe('event: error\ndata: {"reason":"error"}\n\n');
      expect(err.mock.calls.map((c) => c[0])).toEqual(["portal: settings_preview=failed reason=error | Error"]);
    } finally {
      err.mockRestore();
    }
  });
});
