"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/reading-desk/primitives";
import { Button } from "@/components/ui/button";
import { Composer } from "./composer";
import { useChatStream, type EndInfo, type LiveEnd, type LiveTurn } from "./use-chat-stream";
import { useAnswerFollow } from "./use-answer-follow";
import { MessageList } from "./message-list";
import { endAnnouncement, errorText, pausedText, statusLine } from "./status-copy";
import { ThreadPicker } from "./thread-picker";
import { stateBlock } from "./availability-copy";
import { UsageMeter } from "./usage-meter";
import type { ChatPaneProps } from "./types";

/** The line under the live answer: the reason-specific sentence of a refusal or a failure, else the generic state line. */
function liveLine(live: LiveTurn): string | null {
  if (live.phase === "done") return null;
  const kept = live.text.trim() !== "";
  if (live.phase === "error" && live.reason) return errorText(live.reason);
  if (live.phase === "paused") return pausedText(live.reason, live.until) ?? statusLine("paused", kept);
  return statusLine(live.phase, kept);
}

function LiveAnswer({ live }: { live: LiveTurn }) {
  return (
    <div className="space-y-3" data-chat-live={live.phase}>
      {live.question !== null && (
        <div className="max-w-reading rounded-md bg-watch-background px-4 py-3">
          <p className="text-small font-semibold text-text-muted">Ty</p>
          <p className="wrap-anywhere whitespace-pre-wrap">{live.question}</p>
        </div>
      )}
      <div>
        <p className="font-mono text-mono font-semibold text-accent">Claude</p>
        {live.text && <p className="max-w-reading wrap-anywhere whitespace-pre-wrap">{live.text}</p>}
        <p className="text-small text-text-muted">{liveLine(live)}</p>
      </div>
    </div>
  );
}

/** The chat pane: thread disclosure, history, the answer being generated, the composer, one status region. */
export function ChatPane({ itemId, threads, selected, availability, shareable, usage }: ChatPaneProps) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const block = stateBlock(availability);

  const onThread = useCallback((threadId: number) => {
    // The thread id from `meta` goes into the URL without a navigation; the refresh below reads it.
    const url = new URL(window.location.href);
    if (url.searchParams.get("thread") !== String(threadId)) {
      url.searchParams.set("thread", String(threadId));
      window.history.replaceState(null, "", url);
    }
  }, []);
  const onEnd = useCallback(
    (end: LiveEnd, info: EndInfo) => {
      // DESIGN-GAP 9: the announcements (and the per-reason sentences of G1/G2) are the run's proposal, see status-copy.ts.
      setStatus(endAnnouncement(end, info.reason, info.until));
      router.refresh();
    },
    [router],
  );
  const { live, clearLive, start, stop } = useChatStream({ itemId, onThread, onEnd });
  const streaming = live?.phase === "streaming";
  const { showJump, jumpToLatest, pin } = useAnswerFollow({ text: live?.text, phase: live?.phase });

  // A refreshed page carries the persisted turn; the live copy then gives way to it.
  useEffect(() => {
    if (live && live.phase !== "streaming") clearLive();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new `selected` (a refresh) clears
  }, [selected]);

  const turns = selected?.turns ?? [];
  const available = availability.state === "ok";
  const last = turns.at(-1);
  const canRegenerate = available && !streaming && selected !== null && last?.answers.at(-1)?.status !== "streaming";
  const empty = turns.length === 0 && !live;

  return (
    <Card title="Rozmowa" id="chat" focusableHeading className="space-y-4">
      <ThreadPicker
        itemId={itemId}
        threads={threads}
        selected={selected}
        announce={setStatus}
        busy={streaming}
        canCreate={availability.state !== "disabled" && availability.state !== "unavailable"}
      />
      {selected ? (
        turns.length > 0 ? (
          <MessageList
            turns={turns}
            onRegenerate={
              canRegenerate && selected
                ? (turnId) => {
                    pin();
                    void start({ threadId: selected.id, regenerateOf: turnId });
                  }
                : undefined
            }
          />
        ) : (
          !live && <p className="text-small text-text-muted">Ten wątek jest jeszcze pusty.</p>
        )
      ) : (
        !live && (
          <p className="text-small text-text-muted">
            {threads.length > 0 ? "Wybierz wątek, aby zobaczyć rozmowę." : "Nie ma jeszcze rozmów o tym materiale."}
          </p>
        )
      )}
      {live && <LiveAnswer live={live} />}
      {shareable &&
        selected &&
        !streaming &&
        availability.state !== "disabled" &&
        availability.state !== "unavailable" && (
          // DESIGN-GAP 11: the kit shows a bare link „Podsumuj i wyślij” under a complete answer; here it sits under the history.
          <Link
            href={`/items/${encodeURIComponent(itemId)}/share?thread=${selected.id}`}
            className="inline-flex min-h-11 items-center text-small underline underline-offset-4"
          >
            Podsumuj i wyślij
          </Link>
        )}
      {block && (
        <div className="rounded-md border bg-surface-raised px-3 py-2" data-chat-state={availability.state}>
          <p className="text-small font-semibold">{block.title}</p>
          <p className="text-small text-text-muted">{block.text}</p>
        </div>
      )}
      <UsageMeter usage={usage} />
      <Composer
        key={selected ? String(selected.id) : "new"}
        itemId={itemId}
        threadKey={selected ? String(selected.id) : "new"}
        showStarters={empty}
        streaming={streaming}
        disabled={!available}
        onSend={(question) => {
          pin();
          void start({ ...(selected ? { threadId: selected.id } : {}), question });
        }}
        onStop={() => void stop()}
      />
      <p role="status" aria-live="polite" className="min-h-5 text-small text-text-muted">
        {status}
      </p>
      {showJump && (
        // DESIGN-GAP 2: the kit has no "return to the live answer" control; this fixed bottom-centre button (shown only
        // while streaming and scrolled up) is the run's proposal. z-40 keeps the action toast (z-50) on top.
        <Button
          type="button"
          variant="outline"
          className="fixed bottom-4 left-1/2 z-40 min-h-11 -translate-x-1/2"
          onClick={jumpToLatest}
        >
          ↓ do najnowszej
        </Button>
      )}
    </Card>
  );
}
