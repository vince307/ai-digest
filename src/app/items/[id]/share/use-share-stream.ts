"use client";

import { useCallback, useRef, useState } from "react";
import { reportActionFailure } from "@/lib/guard-action";
import { loginRedirectUrl } from "@/lib/login-redirect";
import { stopTurnAction } from "../chat/actions";
import { performStop } from "../chat/stop-turn";
import { runStream } from "../chat/run-stream";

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
  const stoppingRef = useRef(false);

  const start = useCallback(
    async (body: { threadId: number; language: "en" | "pl" }) => {
      if (abortRef.current) return;
      const abort = new AbortController();
      abortRef.current = abort;
      stoppingRef.current = false;
      turnRef.current = null;
      let text = "";
      let hasRow = false;
      setLive({ text: "", phase: "streaming", reason: null });
      const result = await runStream({
        isStopping: () => stoppingRef.current,
        url: `/api/items/${encodeURIComponent(itemId)}/share`,
        body,
        signal: abort.signal,
        onFrame: (f) => {
          if (f.event === "meta") {
            hasRow = true;
            turnRef.current = typeof f.data.turnId === "string" ? f.data.turnId : null;
          } else if (f.event === "delta") {
            if (typeof f.data.text === "string") text += f.data.text;
            setLive({ text, phase: "streaming", reason: null });
          }
        },
      });
      abortRef.current = null;
      turnRef.current = null;
      if (result.expired) {
        window.location.assign(loginRedirectUrl(`${window.location.pathname}${window.location.search}`));
        return;
      }
      setLive({ text, phase: result.end, reason: result.reason });
      onEnd(result.end, result.reason, hasRow);
    },
    [itemId, onEnd],
  );

  const stop = useCallback(async () => {
    const abort = abortRef.current;
    if (!abort) return;
    // The flag goes up before the action; the abort below is still the client's side of Stop.
    await performStop({
      abort,
      turnId: turnRef.current,
      stopping: stoppingRef,
      stopAction: stopTurnAction,
      report: reportActionFailure,
    });
  }, []);

  return { live, clearLive: useCallback(() => setLive(null), []), start, stop };
}
