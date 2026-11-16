"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/reading-desk/primitives";
import { Composer } from "./composer";
import { useChatStream, type LiveEnd, type LiveTurn } from "./use-chat-stream";
import { MessageList } from "./message-list";
import { ThreadPicker } from "./thread-picker";
import type { AvailabilityView, ChatPaneProps } from "./types";

// DESIGN-GAP 8: the board has no chat screen and SCREENS.md has no wording for the refusal states; the headings and
// sentences below are the run's proposal (change.md lists them).
function stateBlock(a: AvailabilityView): { title: string; text: string } | null {
  switch (a.state) {
    case "ok":
      return null;
    case "disabled":
      return { title: "Rozmowa niedostępna", text: "Rozmowa niedostępna: portal nie ma dostępu do subskrypcji." };
    case "no_context":
      return {
        title: "Brak gotowego kontekstu",
        text: "Zapisane rozmowy pozostają dostępne. Nowa rozmowa wymaga gotowego streszczenia i tekstu materiału.",
      };
    case "run_active":
      return { title: "Rozmowa wstrzymana", text: "Rozmowa wstrzymana: biegnie przebieg z harmonogramu." };
    case "window":
      return {
        title: "Rozmowa wstrzymana",
        text: `Rozmowa wstrzymana przed zaplanowanym przebiegiem${a.until ? ` (do ${a.until})` : ""}.`,
      };
    case "paused":
      return {
        title: "Rozmowa wstrzymana",
        text: `Rozmowa wstrzymana: limit subskrypcji${a.until ? ` (do ${a.until})` : ""}.`,
      };
    case "budget":
      return { title: "Limit rozmów", text: "Dzisiejszy limit rozmów wykorzystany." };
  }
}

// DESIGN-GAP 9: SCREENS.md asks for one announcement of completion/stop/error; the sentences are the run's proposal.
const END_ANNOUNCEMENT: Record<LiveEnd, string> = {
  done: "Odpowiedź gotowa.",
  stopped: "Generowanie zatrzymane.",
  interrupted: "Połączenie przerwane.",
  error: "Nie udało się dokończyć odpowiedzi.",
  paused: "Rozmowa wstrzymana.",
};

// DESIGN-GAP 5 (same wording as the saved history): the ended states of the answer on screen.
const END_LINE: Record<Exclude<LiveEnd, "done">, string> = {
  stopped: "Zatrzymano. Zachowano częściową odpowiedź.",
  interrupted: "Połączenie przerwane. Zachowano otrzymany tekst.",
  error: "Nie udało się dokończyć odpowiedzi.",
  paused: "Rozmowa wstrzymana. Zachowano otrzymany tekst.",
};

function LiveAnswer({ live }: { live: LiveTurn }) {
  return (
    <div className="space-y-3" data-chat-live={live.phase}>
      {live.question !== null && (
        <div>
          <p className="text-small font-semibold text-text-muted">Ty</p>
          <p className="wrap-anywhere whitespace-pre-wrap">{live.question}</p>
        </div>
      )}
      <div>
        <p className="text-small font-semibold text-text-muted">Claude</p>
        {live.text && <p className="wrap-anywhere whitespace-pre-wrap">{live.text}</p>}
        <p className="text-small text-text-muted">
          {live.phase === "streaming" ? "Generowanie odpowiedzi…" : live.phase === "done" ? null : END_LINE[live.phase]}
        </p>
      </div>
    </div>
  );
}

/** The chat pane: thread disclosure, history, the answer being generated, the composer, one status region. */
export function ChatPane({ itemId, threads, selected, availability }: ChatPaneProps) {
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
    (end: LiveEnd) => {
      setStatus(END_ANNOUNCEMENT[end]);
      router.refresh();
    },
    [router],
  );
  const { live, clearLive, start, stop } = useChatStream({ itemId, onThread, onEnd });
  const streaming = live?.phase === "streaming";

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
    <Card title="Rozmowa" id="chat" className="space-y-4">
      <ThreadPicker
        itemId={itemId}
        threads={threads}
        selected={selected}
        announce={setStatus}
        busy={streaming}
        canCreate={availability.state !== "disabled"}
      />
      {selected ? (
        turns.length > 0 ? (
          <MessageList
            turns={turns}
            onRegenerate={
              canRegenerate && selected
                ? (turnId) => void start({ threadId: selected.id, regenerateOf: turnId })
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
      {block && (
        <div className="rounded-md border bg-surface-raised px-3 py-2" data-chat-state={availability.state}>
          <p className="text-small font-semibold">{block.title}</p>
          <p className="text-small text-text-muted">{block.text}</p>
        </div>
      )}
      <Composer
        key={selected ? String(selected.id) : "new"}
        itemId={itemId}
        threadKey={selected ? String(selected.id) : "new"}
        showStarters={empty}
        streaming={streaming}
        disabled={!available}
        onSend={(question) => void start({ ...(selected ? { threadId: selected.id } : {}), question })}
        onStop={() => void stop()}
      />
      <p role="status" aria-live="polite" className="min-h-5 text-small text-text-muted">
        {status}
      </p>
    </Card>
  );
}
