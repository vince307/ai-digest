"use client";

import { useCallback, useRef, useState } from "react";
import { reportActionFailure } from "@/lib/guard-action";
import { loginRedirectUrl } from "@/lib/login-redirect";
import { stopTurnAction } from "../items/[id]/chat/actions";
import { performStop } from "../items/[id]/chat/stop-turn";
import { runStream } from "../items/[id]/chat/run-stream";
import type { SummaryData } from "../items/[id]/summary-view";
import type { PreviewEnd } from "./copy";
import type { PromptKindView } from "./types";

export interface PreviewResultView {
  summary: SummaryData;
  stored: SummaryData | null;
  model: string;
}

export interface LivePreview {
  /** `running` until the stream ends. */
  phase: "running" | PreviewEnd;
  /** The fixed word the route sent with the ending, or null. */
  reason: string | null;
  until: string | null;
  result: PreviewResultView | null;
}

/**
 * The stream client of the settings preview (the share hook's sibling): one preview at a time, posted to the route and
 * read frame by frame. Stop is two-sided (the action stops the server work with the `meta` turn id, then the fetch is
 * aborted). Never retried; nothing is stored by the client.
 */
export function usePreviewStream() {
  const [live, setLive] = useState<LivePreview | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const turnRef = useRef<string | null>(null);
  const stoppingRef = useRef(false);

  const start = useCallback(async (body: { kind: PromptKindView; itemId: string; text: string; model: string }) => {
    if (abortRef.current) return;
    const abort = new AbortController();
    abortRef.current = abort;
    stoppingRef.current = false;
    turnRef.current = null;
    let result: PreviewResultView | null = null;
    setLive({ phase: "running", reason: null, until: null, result: null });
    const streamed = await runStream({
      isStopping: () => stoppingRef.current,
      url: "/api/settings/preview",
      body,
      signal: abort.signal,
      onFrame: (f) => {
        if (f.event === "meta") {
          turnRef.current = typeof f.data.turnId === "string" ? f.data.turnId : null;
        } else if (f.event === "done") {
          result = {
            summary: f.data.summary as SummaryData,
            stored: (f.data.stored as SummaryData | null) ?? null,
            model: typeof f.data.model === "string" ? f.data.model : body.model,
          };
        }
      },
    });
    abortRef.current = null;
    turnRef.current = null;
    if (streamed.expired) {
      window.location.assign(loginRedirectUrl(`${window.location.pathname}${window.location.search}`));
      return;
    }
    setLive({ phase: streamed.end, reason: streamed.reason, until: streamed.until, result });
  }, []);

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

  return { live, clear: useCallback(() => setLive(null), []), start, stop };
}
