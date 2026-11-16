"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

// DESIGN-GAP 9: the composer label „Twoje pytanie”, the list name „Propozycje pytań” and „Wyślij” are the run's proposal.
// Verbatim from designs/docs/SCREENS.md, "Chat threads and generation".
export const STARTER_PROMPTS = [
  "Jak to zastosować w moim stacku (Node/React, Heroku)?",
  "Porównaj z tym, co robimy teraz",
  "Jakie ryzyka / koszty?",
  "Zrób mi checklistę do wypróbowania w tym tygodniu",
] as const;

const QUESTION_MAX = 4000;
const draftKey = (itemId: string, threadKey: string) => `ai-digest-chat-draft:${itemId}:${threadKey}`;

function readDraft(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeDraft(key: string, value: string): void {
  try {
    if (value === "") sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // storage unavailable: the draft lives in component state only
  }
}

/**
 * The question field with its starters. Mounted with `key=<thread>`, so each thread has its own draft (component
 * state, mirrored to `sessionStorage`).
 */
export function Composer({
  itemId,
  threadKey,
  showStarters,
  streaming,
  disabled,
  onSend,
  onStop,
}: {
  itemId: string;
  threadKey: string;
  showStarters: boolean;
  streaming: boolean;
  /** The chat cannot take a question now (a refusal state); the draft stays editable. */
  disabled: boolean;
  onSend: (question: string) => void;
  onStop: () => void;
}) {
  const key = draftKey(itemId, threadKey);
  const [draft, setDraft] = useState("");
  useEffect(() => {
    const saved = readDraft(key);
    if (saved !== "") setDraft(saved); // eslint-disable-line react-hooks/set-state-in-effect -- sessionStorage exists only after hydration
  }, [key]);

  function change(value: string) {
    setDraft(value);
    writeDraft(key, value);
  }

  const trimmed = draft.trim();
  const canSend = !streaming && !disabled && trimmed.length > 0 && trimmed.length <= QUESTION_MAX;

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSend) return;
        onSend(draft);
        change("");
      }}
    >
      {showStarters && !streaming && (
        <ul className="flex flex-col items-start gap-1" aria-label="Propozycje pytań">
          {STARTER_PROMPTS.map((text) => (
            <li key={text}>
              <button
                type="button"
                className="min-h-11 rounded-md text-left text-small underline underline-offset-4 outline-none hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring"
                onClick={() => change(text)}
              >
                {text}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-1">
        <label htmlFor="chat-question" className="text-small font-semibold">
          Twoje pytanie
        </label>
        <Textarea
          id="chat-question"
          value={draft}
          maxLength={QUESTION_MAX}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {streaming ? (
          <Button type="button" variant="outline" className="min-h-11" onClick={onStop}>
            Zatrzymaj
          </Button>
        ) : (
          <Button type="submit" disabled={!canSend} className="min-h-11">
            Wyślij
          </Button>
        )}
        {streaming && <span className="text-small text-text-muted">Generowanie odpowiedzi…</span>}
      </div>
    </form>
  );
}
