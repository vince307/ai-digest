"use client";

import { useState } from "react";
import { Card } from "@/components/reading-desk/primitives";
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

/** The chat pane: thread disclosure, the selected thread's saved history, the state of the chat, one status region. */
export function ChatPane({ itemId, threads, selected, availability }: ChatPaneProps) {
  const [status, setStatus] = useState("");
  const block = stateBlock(availability);
  return (
    <Card title="Rozmowa" id="chat" className="space-y-4">
      <ThreadPicker itemId={itemId} threads={threads} selected={selected} announce={setStatus} />
      {selected ? (
        selected.turns.length > 0 ? (
          <MessageList turns={selected.turns} />
        ) : (
          <p className="text-small text-text-muted">Ten wątek jest jeszcze pusty.</p>
        )
      ) : (
        <p className="text-small text-text-muted">
          {threads.length > 0 ? "Wybierz wątek, aby zobaczyć rozmowę." : "Nie ma jeszcze rozmów o tym materiale."}
        </p>
      )}
      {block && (
        <div className="rounded-md border bg-surface-raised px-3 py-2" data-chat-state={availability.state}>
          <p className="text-small font-semibold">{block.title}</p>
          <p className="text-small text-text-muted">{block.text}</p>
        </div>
      )}
      <p role="status" aria-live="polite" className="min-h-5 text-small text-text-muted">
        {status}
      </p>
    </Card>
  );
}
