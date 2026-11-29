"use client";

import { useActionState, useState } from "react";
import { useActionMessage, useRestoreFocus } from "@/components/reading-desk/action-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { guardAction, type ActionFailure } from "@/lib/guard-action";
import { resetRecipientsAction, saveRecipientsAction, sendTestMailAction } from "./actions";
import {
  RECIPIENTS_HINT,
  RECIPIENTS_INTRO,
  RECIPIENTS_SERVER,
  TEST_TRANSPORT_NOTE,
  recipientsText,
  testMailText,
} from "./copy";
import { settled, settledFail } from "./settle";
import { FormFooter, FormMessage } from "./form-message";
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

// DESIGN-GAP G1/G2 (change.md, digest-recipients-test-mail): the kit has no „Adresy digestu” card; one line field with the
// label above (the kit's form rule), the server state as a sentence, and the test button with its own status line.
// The typed text stays after a refusal; the test button waits until the field equals the saved list.
// A thrown action keeps what was typed (`prev.text`); `stale` is the refresh prompt, `failed` the form's own sentence.
const recipientsFail = (kind: ActionFailure, prev: RecipientsFormState): RecipientsFormState => ({
  tone: "error",
  code: kind === "skew" ? "stale" : "failed",
  text: prev?.text ?? "",
});
const testMailFail = (kind: ActionFailure): TestMailFormState => ({
  tone: "error",
  code: kind === "skew" ? "stale" : "failed",
});

export function RecipientsForm({ view }: { view: RecipientsView }) {
  const saveMsg = useActionMessage("settings:recipients-save");
  const resetMsg = useActionMessage("settings:recipients-reset");
  const testMsg = useActionMessage("settings:test-mail");
  const recipientsLine = (s: NonNullable<RecipientsFormState>) => recipientsText(s.code, s.invalid);
  const testLine = (s: NonNullable<TestMailFormState>) => testMailText(s.code, s.rejected);
  const [, saveAction, saving] = useActionState<RecipientsFormState, FormData>(
    guardAction(
      settled(saveMsg, saveRecipientsAction, recipientsLine),
      settledFail(saveMsg, recipientsFail, recipientsLine),
    ),
    null,
  );
  const [, resetAction, resetting] = useActionState<RecipientsFormState, FormData>(
    guardAction(
      settled(resetMsg, resetRecipientsAction, recipientsLine),
      settledFail(resetMsg, recipientsFail, recipientsLine),
    ),
    null,
  );
  const [, testAction, testing] = useActionState<TestMailFormState, FormData>(
    guardAction(settled(testMsg, sendTestMailAction, testLine), settledFail(testMsg, testMailFail, testLine)),
    null,
  );
  useRestoreFocus(saveMsg, saving);
  useRestoreFocus(resetMsg, resetting);
  useRestoreFocus(testMsg, testing);
  const [text, setText] = useState(view.text);
  const dirty = normalise(text) !== view.text;
  // One status line serves save and reset: only the last action has a message.
  const shown = saveMsg.inline ?? resetMsg.inline;
  return (
    <div className="space-y-4">
      <p className="text-small text-text-muted">{RECIPIENTS_INTRO}</p>
      <form action={saveAction} onSubmit={saveMsg.start} className="space-y-4">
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
        <FormFooter message={<FormMessage state={shown} />}>
          <Button type="submit" disabled={saving} className="min-h-11">
            {saving ? "Zapisywanie…" : "Zapisz adresy"}
          </Button>
        </FormFooter>
      </form>
      <div className="flex flex-wrap items-center gap-3 max-narrow:*:w-full">
        <form
          action={resetAction}
          onSubmit={() => {
            resetMsg.start();
            setText("");
          }}
        >
          <Button
            type="submit"
            variant="outline"
            disabled={resetting || view.source === "server"}
            className="min-h-11 max-narrow:w-full"
          >
            {resetting ? "Przywracanie…" : "Przywróć adres z serwera"}
          </Button>
        </form>
        <form action={testAction} onSubmit={testMsg.start}>
          <Button type="submit" variant="secondary" disabled={testing || dirty} className="min-h-11 max-narrow:w-full">
            {testing ? "Wysyłanie…" : "Wyślij mail testowy"}
          </Button>
        </form>
        <FormMessage state={testMsg.inline} data-test-mail-status />
      </div>
      <p className="text-small text-text-muted">{TEST_TRANSPORT_NOTE}</p>
    </div>
  );
}
