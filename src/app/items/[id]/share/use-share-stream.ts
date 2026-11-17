"use client";

import { useCallback, useRef, useState } from "react";
import { loginRedirectUrl } from "@/lib/login-redirect";
import { stopTurnAction } from "../chat/actions";
import { takeFrames } from "../chat/sse-frames";

export type ShareEnd = "done" | "stopped" | "paused" | "error" | "interrupted";

export interface LiveShare {
  text: string;
  /** `streaming` until the stream ends. */
  phase: "streaming" | ShareEnd;
  /** The fixed word the route sent with the ending, or null. */
  reason: string | null;
}

/**
 * The stream client of the share generation (the chat hook's sibling): one generation at a time, posted to the route,
 * read frame by frame. Stop is two-sided (the action stops the server work, then the fetch is aborted). Never retried.
 * `onEnd` gets `hasRow`: the route created a share row (it sent `meta`), so the page must be read again.
 */
export function useShareStream(opts: {
  itemId: string;
  onEnd: (end: ShareEnd, reason: string | null, hasRow: boolean) => void;
}) {
  const { itemId, onEnd } = opts;
  const [live, setLive] = useState<LiveShare | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const turnRef = useRef<string | null>(null);
  const stopRequested = useRef(false);

  const start = useCallback(
    async (body: { threadId: number; language: "en" | "pl" }) => {
      if (abortRef.current) return;
      const abort = new AbortController();
      abortRef.current = abort;
      turnRef.current = null;
      stopRequested.current = false;
      let text = "";
      let end: ShareEnd | null = null;
      let reason: string | null = null;
      let hasRow = false;
      let expired = false;
      setLive({ text: "", phase: "streaming", reason: null });
      try {
        const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/share`, {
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
              const r = typeof f.data.reason === "string" ? f.data.reason : null;
              if (f.event === "meta") {
                hasRow = true;
                turnRef.current = typeof f.data.turnId === "string" ? f.data.turnId : null;
              } else if (f.event === "delta") {
                if (typeof f.data.text === "string") text += f.data.text;
                setLive({ text, phase: "streaming", reason: null });
              } else if (f.event === "done") end = "done";
              else if (f.event === "stopped" || f.event === "paused" || f.event === "error") {
                end = f.event;
                reason = r;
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
      setLive({ text, phase: end ?? "interrupted", reason });
      onEnd(end ?? "interrupted", reason, hasRow);
    },
    [itemId, onEnd],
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
