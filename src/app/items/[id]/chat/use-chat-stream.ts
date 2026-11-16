"use client";

import { useCallback, useRef, useState } from "react";
import { stopTurnAction } from "./actions";

export type LiveEnd = "done" | "stopped" | "interrupted" | "error" | "paused";

export interface LiveTurn {
  /** The question being answered; null when an earlier answer is generated again. */
  question: string | null;
  text: string;
  /** `streaming` until the stream ends. */
  phase: "streaming" | LiveEnd;
}

interface Frame {
  event: string;
  data: Record<string, unknown>;
}

/** Splits the buffer into complete SSE frames; the rest stays in the buffer. */
function takeFrames(buffer: string): { frames: Frame[]; rest: string } {
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  const frames: Frame[] = [];
  for (const part of parts) {
    let event = "";
    let data = "";
    for (const line of part.split("\n")) {
      if (line.startsWith("event: ")) event = line.slice(7);
      else if (line.startsWith("data: ")) data += line.slice(6);
    }
    if (!event) continue;
    try {
      frames.push({ event, data: JSON.parse(data || "{}") as Record<string, unknown> });
    } catch {
      // a malformed frame is skipped
    }
  }
  return { frames, rest };
}

/**
 * The stream client of the chat: one turn at a time, posted to the route, read frame by frame. Stop is two-sided
 * (the action stops the server work, then the fetch is aborted). Nothing is ever retried.
 */
export function useChatStream(opts: {
  itemId: string;
  onThread: (threadId: number) => void;
  onEnd: (end: LiveEnd) => void;
}) {
  const { itemId, onThread, onEnd } = opts;
  const [live, setLive] = useState<LiveTurn | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const turnRef = useRef<string | null>(null);
  const stopRequested = useRef(false);

  const start = useCallback(
    async (body: { threadId?: number; question?: string; regenerateOf?: number }) => {
      if (abortRef.current) return;
      const abort = new AbortController();
      abortRef.current = abort;
      turnRef.current = null;
      stopRequested.current = false;
      let text = "";
      let end: LiveEnd | null = null;
      setLive({ question: body.question ?? null, text: "", phase: "streaming" });
      try {
        const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/chat`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: abort.signal,
        });
        if (!res.ok || !res.body) {
          end = "error";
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
            for (const f of taken.frames) {
              if (f.event === "meta") {
                turnRef.current = typeof f.data.turnId === "string" ? f.data.turnId : null;
                if (typeof f.data.threadId === "number") onThread(f.data.threadId);
              } else if (f.event === "delta") {
                if (typeof f.data.text === "string") text += f.data.text;
                setLive({ question: body.question ?? null, text, phase: "streaming" });
              } else if (f.event === "done") end = "done";
              else if (f.event === "stopped") end = "stopped";
              else if (f.event === "paused") end = "paused";
              else if (f.event === "error") end = "error";
            }
          }
          // A stream that closed without an end frame was cut.
          end ??= "interrupted";
        }
      } catch {
        end = stopRequested.current ? "stopped" : "interrupted";
      } finally {
        abortRef.current = null;
        turnRef.current = null;
      }
      setLive({ question: body.question ?? null, text, phase: end ?? "interrupted" });
      onEnd(end ?? "interrupted");
    },
    [itemId, onThread, onEnd],
  );

  const stop = useCallback(async () => {
    const abort = abortRef.current;
    if (!abort) return;
    stopRequested.current = true;
    const turnId = turnRef.current;
    if (turnId) {
      try {
        await stopTurnAction(turnId);
      } catch {
        // the fetch abort below is still the client's side of Stop
      }
    }
    abort.abort();
  }, []);

  return { live, clearLive: useCallback(() => setLive(null), []), start, stop };
}
