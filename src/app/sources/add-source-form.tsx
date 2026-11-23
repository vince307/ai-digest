"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { guardAction } from "@/lib/guard-action";
import { addSourceAction } from "./actions";
import { messageLines } from "./messages";
import type { SourceFormState } from "./types";

const TONE = { ok: "text-success", warning: "text-warning", error: "text-destructive" } as const;

// DESIGN-GAP: the kit has no add-source form; the label (no placeholder), „Dodaj”, „Sprawdzanie…” and the message region
// are chosen here (change.md DESIGN-GAP 10).
export function AddSourceForm() {
  const [value, setValue] = useState("");
  const [state, formAction, pending] = useActionState(
    guardAction(
      async (prev: SourceFormState, data: FormData): Promise<SourceFormState> => {
        const next = await addSourceAction(prev, data);
        if (next?.code === "added") setValue("");
        return next;
      },
      (kind): SourceFormState => ({ tone: "error", code: kind === "skew" ? "stale" : "failed" }),
    ),
    null,
  );
  return (
    <form action={formAction} className="grid gap-3">
      <div className="space-y-1.5">
        <label htmlFor="source-input" className="text-small font-semibold">
          Adres kanału (@nazwa) lub kanału RSS/Atom
        </label>
        <div className="grid gap-3">
          <Input
            id="source-input"
            name="input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            required
            className="min-h-11"
          />
        </div>
      </div>
      <Button type="submit" disabled={pending} className="min-h-11 w-full">
        {pending ? "Sprawdzanie…" : "Dodaj"}
      </Button>
      <div role="status" aria-live="polite" className="min-h-5 space-y-1 text-small">
        {state?.code === "stale" && <StalePageNotice />}
        {state &&
          state.code !== "stale" &&
          messageLines(state).map((line, i) => (
            <p key={line} className={i === 0 ? TONE[state.tone] : "text-text-muted"}>
              {line}
            </p>
          ))}
      </div>
    </form>
  );
}
