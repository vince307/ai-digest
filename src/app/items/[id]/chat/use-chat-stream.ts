"use client";

import { useCallback, useRef, useState } from "react";
import { reportActionFailure } from "@/lib/guard-action";
import { loginRedirectUrl } from "@/lib/login-redirect";
import { stopTurnAction } from "./actions";
import { performStop } from "./stop-turn";
import { runStream } from "./run-stream";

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
  const stoppingRef = useRef(false);

  const start = useCallback(
    async (body: { threadId?: number; question?: string; regenerateOf?: number }) => {
      if (abortRef.current) return;
      const abort = new AbortController();
      abortRef.current = abort;
      stoppingRef.current = false;
      turnRef.current = null;
      let text = "";
      const liveOf = (
        phase: LiveTurn["phase"],
        reason: string | null = null,
        until: string | null = null,
      ): LiveTurn => ({
        question: body.question ?? null,
        text,
        phase,
        reason,
        until,
      });
      setLive(liveOf("streaming"));
      const result = await runStream({
        isStopping: () => stoppingRef.current,
        url: `/api/items/${encodeURIComponent(itemId)}/chat`,
        body,
        signal: abort.signal,
        onFrame: (f) => {
          if (f.event === "meta") {
            turnRef.current = typeof f.data.turnId === "string" ? f.data.turnId : null;
            if (typeof f.data.threadId === "number") onThread(f.data.threadId);
          } else if (f.event === "delta") {
            if (typeof f.data.text === "string") text += f.data.text;
            setLive(liveOf("streaming"));
          }
        },
      });
      abortRef.current = null;
      turnRef.current = null;
      if (result.expired) {
        window.location.assign(loginRedirectUrl(`${window.location.pathname}${window.location.search}`));
        return;
      }
      const { end, until } = result;
      const reason = end === "stopped" ? null : result.reason;
      setLive(liveOf(end, reason, until));
      onEnd(end, { reason, until });
    },
    [itemId, onThread, onEnd],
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
