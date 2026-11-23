// The one SSE read loop of the chat, the share generation and the settings preview. Client-safe: no src/core import.
// A fault is a fixed word (`http_<n>`, `bad_frame`, `client`), reported once per stream; no frame text, HTTP body or
// error message ever reaches a report.

import { reportClientError, type ClientErrorInput } from "@/lib/client-error";
import { takeFrames, type Frame } from "./sse-frames";

export type StreamEnd = "done" | "stopped" | "paused" | "error" | "interrupted";

export interface StreamResult {
  end: StreamEnd;
  /** The fixed word of a `stopped`/`paused`/`error` frame, or null. */
  reason: string | null;
  /** The ISO instant a pause ends, or null. */
  until: string | null;
  /** The route answered 401: the caller sends the owner to the login page. */
  expired: boolean;
  /** `http_<status>`, `bad_frame` or `client`; null when the stream was sound. Already reported. */
  fault: string | null;
}

export interface RunStreamOptions {
  url: string;
  body: unknown;
  signal: AbortSignal;
  /** Called for every frame in order, including the end frames; may throw (the stream is then interrupted). */
  onFrame: (frame: Frame) => void;
  /** Test seams. */
  fetchImpl?: typeof fetch;
  report?: (input: ClientErrorInput) => Promise<boolean>;
}

export async function runStream(opts: RunStreamOptions): Promise<StreamResult> {
  const doFetch = opts.fetchImpl ?? fetch;
  const report = opts.report ?? reportClientError;
  let end: StreamEnd | null = null;
  let reason: string | null = null;
  let until: string | null = null;
  let expired = false;
  let fault: string | null = null;
  let bad = 0;
  try {
    const res = await doFetch(opts.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(opts.body),
      signal: opts.signal,
    });
    if (res.status === 401) {
      expired = true;
    } else if (!res.ok || !res.body) {
      end = "error";
      fault = `http_${res.status}`;
    } else {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const taken = takeFrames(buffer);
        buffer = taken.rest;
        bad += taken.bad;
        for (const f of taken.frames) {
          if (f.event === "done") end = "done";
          else if (f.event === "stopped" || f.event === "paused" || f.event === "error") {
            end = f.event;
            reason = typeof f.data.reason === "string" ? f.data.reason : null;
            until = typeof f.data.until === "string" ? f.data.until : null;
          }
          opts.onFrame(f);
        }
      }
      // A stream that closed without an end frame was cut.
      end ??= "interrupted";
      if (bad > 0) fault = "bad_frame";
    }
  } catch {
    end = opts.signal.aborted ? "stopped" : "interrupted";
    if (!opts.signal.aborted) fault = "client";
  }
  if (fault) void report({ kind: "stream", reason: fault });
  return { end: end ?? "interrupted", reason, until, expired, fault };
}
