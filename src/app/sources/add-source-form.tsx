"use client";

import { useActionState, useState } from "react";
import { useActionMessage, useRestoreFocus } from "@/components/reading-desk/action-message";
import { ReadOnlyNote } from "@/components/reading-desk/read-only-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { MESSAGE_TONE } from "@/lib/action-message";
import { guardAction } from "@/lib/guard-action";
import { settledBy, settledFailBy } from "@/lib/settle-action";
import { addSourceAction } from "./actions";
import { messageLines } from "./messages";
import type { SourceFormState } from "./types";

// DESIGN-GAP: the kit has no add-source form; the label (no placeholder), „Dodaj”, „Sprawdzanie…” and the message region
// are chosen here (change.md DESIGN-GAP 10).
// `readOnly` (a demo visitor, decided by the server page): disabled field and button, no action bound, the caption.
export function AddSourceForm({ readOnly = false }: { readOnly?: boolean }) {
  const [value, setValue] = useState("");
  const msg = useActionMessage("sources:add");
  const text = (s: NonNullable<SourceFormState>) => messageLines(s)[0] ?? "";
  const [state, formAction, pending] = useActionState(
    guardAction(
      settledBy(
        msg,
        async (prev: SourceFormState, data: FormData): Promise<SourceFormState> => {
          const next = await addSourceAction(prev, data);
          if (next?.code === "added") setValue("");
          return next;
        },
        text,
      ),
      settledFailBy(
        msg,
        (kind): SourceFormState => ({ tone: "error", code: kind === "skew" ? "stale" : "failed" }),
        text,
      ),
    ),
    null,
  );
  useRestoreFocus(msg, pending);
  // FR-018: a success is the page toast; a refusal or a warning (with its extra lines) stays here until the next start.
  // The settle commits before the action's own state, so for one render `state` can still be the previous result: show
  // it only when it is the result the inline message names (no flash of an older refusal's lines).
  const shown = msg.inline !== null && state !== null && text(state) === msg.inline.text ? state : null;
  return (
    <form action={readOnly ? undefined : formAction} onSubmit={readOnly ? undefined : msg.start} className="grid gap-3">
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
            disabled={readOnly}
            className="min-h-11"
          />
        </div>
      </div>
      <Button type="submit" disabled={pending || readOnly} className="min-h-11 w-full">
        {pending ? "Sprawdzanie…" : "Dodaj"}
      </Button>
      {readOnly && <ReadOnlyNote />}
      <div role="status" aria-live="polite" className="min-h-5 space-y-1 text-small">
        {shown?.code === "stale" && <StalePageNotice />}
        {shown &&
          shown.code !== "stale" &&
          messageLines(shown).map((line, i) => (
            <p key={line} className={i === 0 ? MESSAGE_TONE[shown.tone] : "text-text-muted"}>
              {line}
            </p>
          ))}
      </div>
    </form>
  );
}
