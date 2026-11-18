"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resetRecipientsAction, saveRecipientsAction, sendTestMailAction } from "./actions";
import {
  RECIPIENTS_HINT,
  RECIPIENTS_INTRO,
  RECIPIENTS_SERVER,
  TEST_TRANSPORT_NOTE,
  recipientsText,
  testMailText,
} from "./copy";
import type { RecipientsFormState, RecipientsView, TestMailFormState } from "./types";

/** The stored form of a typed list (the engine's parser: separators, lower case, no duplicates), only to compare. */
const normalise = (t: string): string =>
  [
    ...new Set(
      t
        .split(/[,;\s]+/)
        .map((a) => a.trim().toLowerCase())
        .filter((a) => a !== ""),
    ),
  ].join(",");

const TONE = { ok: "text-success", warning: "text-warning", error: "text-destructive" } as const;

// DESIGN-GAP G1/G2 (change.md, digest-recipients-test-mail): the kit has no „Adresy digestu” card; one line field with the
// label above (the kit's form rule), the server state as a sentence, and the test button with its own status line.
// The typed text stays after a refusal; the test button waits until the field equals the saved list.
export function RecipientsForm({ view }: { view: RecipientsView }) {
  const [saveState, saveAction, saving] = useActionState<RecipientsFormState, FormData>(saveRecipientsAction, null);
  const [resetState, resetAction, resetting] = useActionState<RecipientsFormState, FormData>(
    resetRecipientsAction,
    null,
  );
  const [testState, testAction, testing] = useActionState<TestMailFormState, FormData>(sendTestMailAction, null);
  const [text, setText] = useState(view.text);
  const [last, setLast] = useState<"save" | "reset">("save");
  const dirty = normalise(text) !== view.text;
  const shown = last === "reset" ? resetState : saveState;
  return (
    <div className="space-y-4">
      <p className="text-small text-text-muted">{RECIPIENTS_INTRO}</p>
      <form
        action={(data) => {
          setLast("save");
          saveAction(data);
        }}
        className="space-y-4"
      >
        <div className="space-y-1">
          <label htmlFor="recipients-field" className="text-small font-semibold">
            Odbiorcy
          </label>
          <Input
            id="recipients-field"
            name="recipients"
            type="text"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-h-11"
            aria-describedby="recipients-hint"
          />
          <p id="recipients-hint" className="text-small text-text-muted">
            {RECIPIENTS_HINT} Najwyżej {view.max}.
          </p>
        </div>
        <p className="text-small text-text-muted" data-recipients-source={view.source}>
          {view.source === "server" ? RECIPIENTS_SERVER : `Zapisane adresy: ${view.count}.`}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={saving} className="min-h-11">
            {saving ? "Zapisywanie…" : "Zapisz adresy"}
          </Button>
          <div role="status" aria-live="polite" className="min-h-5 text-small">
            {shown && <p className={TONE[shown.tone]}>{recipientsText(shown.code, shown.invalid)}</p>}
          </div>
        </div>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <form
          action={(data) => {
            setLast("reset");
            setText("");
            resetAction(data);
          }}
        >
          <Button type="submit" variant="outline" disabled={resetting || view.source === "server"} className="min-h-11">
            {resetting ? "Przywracanie…" : "Przywróć adres z serwera"}
          </Button>
        </form>
        <form action={testAction}>
          <Button type="submit" variant="secondary" disabled={testing || dirty} className="min-h-11">
            {testing ? "Wysyłanie…" : "Wyślij mail testowy"}
          </Button>
        </form>
        <div role="status" aria-live="polite" className="min-h-5 text-small" data-test-mail-status>
          {testState && <p className={TONE[testState.tone]}>{testMailText(testState.code, testState.rejected)}</p>}
        </div>
      </div>
      <p className="text-small text-text-muted">{TEST_TRANSPORT_NOTE}</p>
    </div>
  );
}
