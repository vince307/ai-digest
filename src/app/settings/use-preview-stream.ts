"use client";

import { useCallback, useRef, useState } from "react";
import { loginRedirectUrl } from "@/lib/login-redirect";
import { stopTurnAction } from "../items/[id]/chat/actions";
import { takeFrames } from "../items/[id]/chat/sse-frames";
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
  const stopRequested = useRef(false);

  const start = useCallback(async (body: { kind: PromptKindView; itemId: string; text: string; model: string }) => {
    if (abortRef.current) return;
    const abort = new AbortController();
    abortRef.current = abort;
    turnRef.current = null;
    stopRequested.current = false;
    let end: PreviewEnd | null = null;
    let reason: string | null = null;
    let until: string | null = null;
    let result: PreviewResultView | null = null;
    let expired = false;
    setLive({ phase: "running", reason: null, until: null, result: null });
    try {
      const res = await fetch("/api/settings/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: abort.signal,
      });
      if (res.status === 401) {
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
              turnRef.current = typeof f.data.turnId === "string" ? f.data.turnId : null;
            } else if (f.event === "done") {
              end = "done";
              result = {
                summary: f.data.summary as SummaryData,
                stored: (f.data.stored as SummaryData | null) ?? null,
                model: typeof f.data.model === "string" ? f.data.model : body.model,
              };
            } else if (f.event === "stopped" || f.event === "paused" || f.event === "error") {
              end = f.event;
              reason = r;
              if (typeof f.data.until === "string") until = f.data.until;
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
    setLive({ phase: end ?? "interrupted", reason, until, result });
  }, []);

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

  return { live, clear: useCallback(() => setLive(null), []), start, stop };
}
