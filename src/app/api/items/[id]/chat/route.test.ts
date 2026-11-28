import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TurnDeps, TurnEvent, TurnRequest, TurnResult } from "@/core/chat/turn";

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: (n: string) => ({ value: `${n}-tok` }) })) }));
vi.mock("@/core/portal/login", () => ({ sessionRole: vi.fn() }));
vi.mock("@/core/chat/turn", () => ({ runChatTurn: vi.fn() }));

import { runChatTurn } from "@/core/chat/turn";
import { sessionRole } from "@/core/portal/login";
import { resetPortalLog } from "@/core/portal/log";
import { POST } from "./route";

const run = vi.mocked(runChatTurn);
const role = vi.mocked(sessionRole);

const ID = "yt-abc123";
const call = (body: unknown, init: { signal?: AbortSignal; raw?: string } = {}) =>
  POST(
    new Request("http://127.0.0.1/api/items/x/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: init.raw ?? JSON.stringify(body),
      signal: init.signal,
    }),
    { params: Promise.resolve({ id: ID }) },
  );

/** Splits an SSE body into `{event, data}` frames. */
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

/** A fake turn: emits `events` and finishes with `result`. */
function fakeTurn(
  events: unknown[],
  result: TurnResult = { state: "finished", status: "complete", reason: null, threadId: 1, messageId: 2 },
) {
  run.mockImplementation(async (_env, _req: TurnRequest, emit: (e: TurnEvent) => void) => {
    for (const e of events) emit(e as TurnEvent);
    return result;
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AI_DIGEST_ROOT", "/tmp/route-test-root");
  vi.stubEnv("PORTAL_PUBLIC_URL", "http://localhost:3000");
  role.mockReturnValue("owner");
});

describe("POST /api/items/[id]/chat", () => {
  it("answers 401 JSON without a session and never starts a turn", async () => {
    role.mockReturnValue(null);
    const res = await call({ question: "Co?" });
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 401 when the cookie is not a live session", async () => {
    role.mockReturnValue(null);
    expect((await call({ question: "Co?" })).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 403 JSON to a guest session and never starts anything", async () => {
    role.mockReturnValue("guest");
    const res = await call({ question: "Co?" });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    ["not JSON", undefined, "{nope"],
    ["empty question", { question: "   " }, undefined],
    ["question over 4000 chars", { question: "a".repeat(4001) }, undefined],
    ["a non-integer thread id", { threadId: 1.5, question: "Co?" }, undefined],
    ["neither a question nor a regenerate target", { threadId: 1 }, undefined],
    ["both a question and a regenerate target", { threadId: 1, question: "Co?", regenerateOf: 2 }, undefined],
    ["regenerate without a thread", { regenerateOf: 2 }, undefined],
    ["a non-string question", { question: 7 }, undefined],
  ])("answers 400 on %s", async (_name, body, raw) => {
    const res = await call(body, { raw });
    expect(res.status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 415 to a body that is not JSON-typed (a cross-site form post) and starts no turn", async () => {
    const res = await POST(
      new Request("http://127.0.0.1/x", { method: "POST", body: JSON.stringify({ question: "Co?" }) }),
      { params: Promise.resolve({ id: ID }) },
    );
    expect(res.status).toBe(415);
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 404 for a malformed item id", async () => {
    const res = await POST(
      new Request("http://127.0.0.1/x", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "Co?" }),
      }),
      {
        params: Promise.resolve({ id: "../etc" }),
      },
    );
    expect(res.status).toBe(404);
    expect(run).not.toHaveBeenCalled();
  });

  it("streams the turn's events as SSE frames in order, with the stream headers", async () => {
    fakeTurn([
      { type: "meta", threadId: 4, messageId: 9, turnId: "t-1" },
      { type: "delta", text: "Cz" },
      { type: "delta", text: "eść" },
      { type: "done" },
    ]);
    const res = await call({ question: "  Co nowego?  " });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await frames(res)).toEqual([
      { event: "meta", data: { threadId: 4, messageId: 9, turnId: "t-1" } },
      { event: "delta", data: { text: "Cz" } },
      { event: "delta", data: { text: "eść" } },
      { event: "done", data: {} },
    ]);
    expect(run.mock.calls[0][1]).toEqual({ itemId: ID, question: "  Co nowego?  " });
  });

  it("passes the thread and a regenerate target to the turn", async () => {
    fakeTurn([{ type: "done" }]);
    await (await call({ threadId: 3, regenerateOf: 8 })).text();
    expect(run.mock.calls[0][1]).toEqual({ itemId: ID, threadId: 3, regenerateOf: 8 });
  });

  it.each([
    [
      "paused",
      { type: "paused", reason: "limit", until: new Date("2026-11-16T10:00:00Z") },
      { reason: "limit", until: "2026-11-16T10:00:00.000Z" },
    ],
    ["paused", { type: "paused", reason: "budget" }, { reason: "budget" }],
    ["error", { type: "error", reason: "disabled" }, { reason: "disabled" }],
    ["stopped", { type: "stopped", reason: "stopped" }, { reason: "stopped" }],
  ])("a refusal or end is one %s frame with fixed words", async (event, e, data) => {
    fakeTurn([e], { state: "refused", refusal: "disabled" });
    expect(await frames(await call({ question: "Co?" }))).toEqual([{ event, data }]);
  });

  it("answers a busy turn with one error frame", async () => {
    run.mockResolvedValue({ state: "busy" });
    expect(await frames(await call({ question: "Co?" }))).toEqual([{ event: "error", data: { reason: "busy" } }]);
  });

  it("never puts an error message, path or env value into a frame", async () => {
    fakeTurn([{ type: "error", reason: "error", message: "SECRET-MSG /srv/engine/data", env: "TOKEN-VALUE" }]);
    const body = await (await call({ question: "Co?" })).text();
    expect(body).toBe('event: error\ndata: {"reason":"error"}\n\n');
  });

  it("turns a thrown turn into a fixed error frame without its message", async () => {
    run.mockRejectedValue(new Error("boom SECRET-MSG"));
    const body = await (await call({ question: "Co?" })).text();
    expect(body).toBe('event: error\ndata: {"reason":"error"}\n\n');
  });

  it("logs a thrown turn as one chat_turn=error line with the error name only", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      resetPortalLog();
      run.mockRejectedValue(new TypeError("boom SECRET-MSG"));
      await (await call({ question: "Co?" })).text();
      expect(err.mock.calls.map((c) => c[0])).toEqual(["portal: chat_turn=error reason=error | TypeError"]);
    } finally {
      err.mockRestore();
    }
  });

  it("logs a refused request as a fixed chat_turn line and a 401 as nothing", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      resetPortalLog();
      await call({ question: "TAJNE" }, { raw: "{nope" });
      await call(null, { raw: JSON.stringify({ question: "x".repeat(16_400) }) });
      await POST(new Request("http://127.0.0.1/x", { method: "POST", body: "TAJNE" }), {
        params: Promise.resolve({ id: ID }),
      });
      role.mockReturnValue(null);
      await call({ question: "TAJNE" });
      expect(err.mock.calls.map((c) => c[0])).toEqual([
        "portal: chat_turn=refused reason=bad_request cause=bad_body",
        "portal: chat_turn=refused reason=bad_request cause=too_large",
        "portal: chat_turn=refused reason=bad_request cause=bad_type",
      ]);
    } finally {
      err.mockRestore();
    }
  });

  it("answers 413 to a declared body over 16 KiB before reading it", async () => {
    const res = await POST(
      new Request("http://127.0.0.1/api/items/x/chat", {
        method: "POST",
        headers: { "content-type": "application/json", "content-length": "16385" },
        body: JSON.stringify({ question: "Co?" }),
      }),
      { params: Promise.resolve({ id: ID }) },
    );
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "too_large" });
    expect(run).not.toHaveBeenCalled();
  });

  it("answers 413 to an actual body over 16 KiB when the header is absent or small", async () => {
    const res = await call(null, { raw: JSON.stringify({ question: "x".repeat(16_400) }) });
    expect(res.status).toBe(413);
    expect(run).not.toHaveBeenCalled();
  });

  it("still takes a question of 4000 characters", async () => {
    fakeTurn([{ type: "done" }]);
    const res = await call({ question: "x".repeat(4000) });
    expect(res.status).toBe(200);
    await res.text();
  });

  it("aborts the turn's signal when the request signal aborts", async () => {
    let seen: AbortSignal | undefined;
    run.mockImplementation(async (_e, _r, _emit, deps?: TurnDeps) => {
      seen = deps?.signal;
      await new Promise((ok) => setTimeout(ok, 20));
      return { state: "finished", status: "interrupted", reason: "disconnected", threadId: 1, messageId: 2 };
    });
    const ac = new AbortController();
    const res = await call({ question: "Co?" }, { signal: ac.signal });
    expect(seen?.aborted).toBe(false);
    ac.abort();
    expect(seen?.aborted).toBe(true);
    await res.body?.cancel().catch(() => undefined);
  });

  it("aborts the turn's signal when the client cancels the stream", async () => {
    let seen: AbortSignal | undefined;
    run.mockImplementation(async (_e, _r, emit, deps?: TurnDeps) => {
      seen = deps?.signal;
      emit({ type: "delta", text: "x" });
      await new Promise((ok) => setTimeout(ok, 50));
      return { state: "finished", status: "interrupted", reason: "disconnected", threadId: 1, messageId: 2 };
    });
    const res = await call({ question: "Co?" });
    const reader = res.body!.getReader();
    await reader.read();
    await reader.cancel();
    expect(seen?.aborted).toBe(true);
  });
});
