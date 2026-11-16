"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addSourceAction } from "./actions";
import { messageLines } from "./messages";
import type { SourceFormState } from "./types";

const TONE = { ok: "text-success", warning: "text-warning", error: "text-destructive" } as const;

// DESIGN-GAP: the kit has no add-source form; the label (no placeholder), „Dodaj”, „Sprawdzanie…” and the message region
// are chosen here (change.md DESIGN-GAP 10).
export function AddSourceForm() {
  const [value, setValue] = useState("");
  const [state, formAction, pending] = useActionState(
    async (prev: SourceFormState, data: FormData): Promise<SourceFormState> => {
      const next = await addSourceAction(prev, data);
      if (next?.code === "added") setValue("");
      return next;
    },
    null,
  );
  return (
    <form action={formAction} className="space-y-3">
      <div className="space-y-1">
        <label htmlFor="source-input" className="text-small font-semibold">
          Adres kanału (@nazwa) lub kanału RSS/Atom
        </label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="source-input"
            name="input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            required
            className="min-h-11 flex-1"
          />
          <Button type="submit" disabled={pending} className="min-h-11">
            {pending ? "Sprawdzanie…" : "Dodaj"}
          </Button>
        </div>
      </div>
      <div role="status" aria-live="polite" className="min-h-5 space-y-1 text-small">
        {state &&
          messageLines(state).map((line, i) => (
            <p key={line} className={i === 0 ? TONE[state.tone] : "text-text-muted"}>
              {line}
            </p>
          ))}
      </div>
    </form>
  );
}
