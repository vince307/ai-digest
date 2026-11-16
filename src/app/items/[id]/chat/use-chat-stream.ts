"use client";

import { useCallback, useRef, useState } from "react";
import { loginRedirectUrl } from "@/lib/login-redirect";
import { stopTurnAction } from "./actions";
import { takeFrames } from "./sse-frames";

export type LiveEnd = "done" | "stopped" | "interrupted" | "error" | "paused";

export interface LiveTurn {
  /** The question being answered; null when an earlier answer is generated again. */
  question: string | null;
  text: string;
  /** `streaming` until the stream ends. */
  phase: "streaming" | LiveEnd;
  /** The fixed word the route sent with `paused`/`error`, or null. */
  reason: string | null;
  /** The ISO instant a pause ends, or null. */
  until: string | null;
}

/** How a turn ended beyond the kind: the route's fixed word and the end of a pause. */
export interface EndInfo {
  reason: string | null;
  until: string | null;
}

/**
 * The stream client of the chat: one turn at a time, posted to the route, read frame by frame. Stop is two-sided
 * (the action stops the server work, then the fetch is aborted). Nothing is ever retried.
 */
export function useChatStream(opts: {
  itemId: string;
  onThread: (threadId: number) => void;
  onEnd: (end: LiveEnd, info: EndInfo) => void;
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
      let reason: string | null = null;
      let until: string | null = null;
      let expired = false;
      const liveOf = (phase: LiveTurn["phase"]): LiveTurn => ({
        question: body.question ?? null,
        text,
        phase,
        reason,
        until,
      });
      setLive(liveOf("streaming"));
      try {
        const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/chat`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: abort.signal,
        });
        if (res.status === 401) {
          // The session ended: the login page brings the owner back to this page.
          expired = true;
        } else if (!res.ok || !res.body) {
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
                setLive(liveOf("streaming"));
              } else if (f.event === "done") end = "done";
              else if (f.event === "stopped") end = "stopped";
              else if (f.event === "paused" || f.event === "error") {
                end = f.event;
                reason = typeof f.data.reason === "string" ? f.data.reason : null;
                until = typeof f.data.until === "string" ? f.data.until : null;
              }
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
      if (expired) {
        window.location.assign(loginRedirectUrl(`${window.location.pathname}${window.location.search}`));
        return;
      }
      setLive(liveOf(end ?? "interrupted"));
      onEnd(end ?? "interrupted", { reason, until });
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
