import { describe, expect, it, vi } from "vitest";
import { runStream } from "./run-stream";

const enc = new TextEncoder();

function sse(chunks: string[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const ch of chunks) c.enqueue(enc.encode(ch));
      c.close();
    },
  });
  return new Response(body, { status: 200 });
}

function run(fetchImpl: typeof fetch, extra: Partial<Parameters<typeof runStream>[0]> = {}) {
  const report = vi.fn(async () => true);
  const frames: string[] = [];
  const p = runStream({
    url: "/x",
    body: {},
    signal: new AbortController().signal,
    onFrame: (f) => void frames.push(f.event),
    fetchImpl,
    report,
    ...extra,
  });
  return { p, report, frames };
}

describe("runStream", () => {
  it("ends done and reports nothing on a clean stream", async () => {
    const { p, report, frames } = run(async () => sse(["event: meta\ndata: {}\n\n", "event: done\ndata: {}\n\n"]));
    const r = await p;
    expect(r).toMatchObject({ end: "done", fault: null, expired: false });
    expect(frames).toEqual(["meta", "done"]);
    expect(report).not.toHaveBeenCalled();
  });

  it("carries reason and until of a paused frame", async () => {
    const { p } = run(async () => sse(['event: paused\ndata: {"reason":"limit","until":"2026-01-01T00:00:00Z"}\n\n']));
    expect(await p).toMatchObject({ end: "paused", reason: "limit", until: "2026-01-01T00:00:00Z" });
  });

  it("counts a malformed frame: fault bad_frame, end unchanged, one report", async () => {
    const { p, report } = run(async () =>
      sse(["event: delta\ndata: {oops\n\n", "event: delta\ndata: {bad\n\n", "event: done\ndata: {}\n\n"]),
    );
    const r = await p;
    expect(r).toMatchObject({ end: "done", fault: "bad_frame" });
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith({ kind: "stream", reason: "bad_frame" });
  });

  it("counts an unknown event as bad_frame", async () => {
    const { p } = run(async () => sse(["event: weird\ndata: {}\n\nevent: done\ndata: {}\n\n"]));
    expect(await p).toMatchObject({ end: "done", fault: "bad_frame" });
  });

  it("maps a 502 to error with http_502 and reports it", async () => {
    const { p, report } = run(async () => new Response("<html>secret</html>", { status: 502 }));
    expect(await p).toMatchObject({ end: "error", fault: "http_502", expired: false });
    expect(report).toHaveBeenCalledWith({ kind: "stream", reason: "http_502" });
  });

  it("maps a 401 to expired without a report", async () => {
    const { p, report } = run(async () => new Response("", { status: 401 }));
    expect(await p).toMatchObject({ expired: true, fault: null });
    expect(report).not.toHaveBeenCalled();
  });

  it("keeps stopped on abort and reports nothing", async () => {
    const ac = new AbortController();
    const { p, report } = run(
      async () => {
        ac.abort();
        throw new DOMException("aborted", "AbortError");
      },
      { signal: ac.signal },
    );
    expect(await p).toMatchObject({ end: "stopped", fault: null });
    expect(report).not.toHaveBeenCalled();
  });

  it("maps a fetch throw to interrupted with network and passes the error", async () => {
    const boom = new TypeError("fetch failed");
    const { p, report } = run(async () => {
      throw boom;
    });
    expect(await p).toMatchObject({ end: "interrupted", fault: "network" });
    expect(report).toHaveBeenCalledWith({ kind: "stream", reason: "network", error: boom });
  });

  it("maps a reader throw to network", async () => {
    const body = new ReadableStream<Uint8Array>({
      pull() {
        throw new TypeError("reset");
      },
    });
    const { p, report } = run(async () => new Response(body, { status: 200 }));
    expect(await p).toMatchObject({ end: "interrupted", fault: "network" });
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ reason: "network" }));
  });

  it("reports nothing when Stop is in progress and the stream ends without an end frame", async () => {
    const { p, report } = run(async () => sse(["event: delta\ndata: {}\n\n"]), { isStopping: () => true });
    expect(await p).toMatchObject({ end: "stopped", fault: null });
    expect(report).not.toHaveBeenCalled();
  });

  it("turns a throw in onFrame into interrupted with fault client", async () => {
    const { p, report } = run(async () => sse(["event: delta\ndata: {}\n\n"]), {
      onFrame: () => {
        throw new Error("boom");
      },
    });
    expect(await p).toMatchObject({ end: "interrupted", fault: "client" });
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ kind: "stream", reason: "client" }));
    expect(report.mock.calls[0]).toBeDefined();
  });

  it("ends interrupted with reason cut when the stream closes without an end frame", async () => {
    const { p, report } = run(async () => sse(["event: delta\ndata: {}\n\n"]));
    expect(await p).toMatchObject({ end: "interrupted", fault: "cut" });
    expect(report).toHaveBeenCalledWith({ kind: "stream", reason: "cut" });
  });
});
