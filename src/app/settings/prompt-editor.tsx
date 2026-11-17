"use client";

import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { resetPromptAction, savePromptAction } from "./actions";
import { FormMessage } from "./form-message";
import { PreviewPane } from "./preview-pane";
import type { PromptView, SettingsFormState } from "./types";
import { VersionList } from "./version-list";

// DESIGN-GAP: the kit's only hint is „Prompt editor takes the full form width, min-height 240px”, monospace (here the
// `min-h-editor` token). Counter, „Zapisz prompt”, „Przywróć domyślny”, the versions block and the preview block are
// chosen here (change.md DESIGN-GAP S-07 layout and copy). The unsaved-edit question focuses „Anuluj”, never the
// replacing action, and „Anuluj” hands the focus back to „Przywróć domyślny”.
export function PromptEditor({ view }: { view: PromptView }) {
  const { kind } = view;
  const [text, setText] = useState(view.text);
  const [seen, setSeen] = useState(view.text);
  // The server's active text changed (a save, a restore, the default): the editor shows it, dropping the draft.
  if (seen !== view.text) {
    setSeen(view.text);
    setText(view.text);
  }
  const dirty = text !== view.text;
  const [saveState, saveAction, saving] = useActionState<SettingsFormState, FormData>(savePromptAction, null);
  const [resetState, resetAction] = useActionState<SettingsFormState, FormData>(resetPromptAction, null);
  const [askReset, setAskReset] = useState(false);
  // „Przywróć domyślny” takes the focus back when it mounts again after „Anuluj”.
  const refocusReset = useRef(false);
  const tooLong = text.length > view.maxChars;
  const empty = text.trim() === "";
  // Not `prompt-${kind}`: that is the Card id.
  const fieldId = `prompt-editor-${kind}`;
  return (
    <div className="space-y-6">
      <form action={saveAction} className="space-y-3">
        <input type="hidden" name="kind" value={kind} />
        <div className="space-y-1">
          <label htmlFor={fieldId} className="text-small font-semibold">
            Treść promptu
          </label>
          <Textarea
            id={fieldId}
            name="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            className="min-h-editor font-mono text-mono"
            aria-invalid={tooLong || empty}
            aria-describedby={`${fieldId}-count`}
          />
          <p id={`${fieldId}-count`} className={tooLong ? "text-small text-destructive" : "text-small text-text-muted"}>
            {text.length} / {view.maxChars} znaków
            {dirty && " · niezapisane zmiany"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={saving || tooLong || empty || !dirty} className="min-h-11">
            {saving ? "Zapisywanie…" : "Zapisz prompt"}
          </Button>
          {view.activeId !== "default" &&
            !askReset &&
            (dirty ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                ref={(el) => {
                  if (el && refocusReset.current) {
                    refocusReset.current = false;
                    el.focus();
                  }
                }}
                onClick={() => setAskReset(true)}
              >
                Przywróć domyślny
              </Button>
            ) : (
              <Button type="submit" form={`${fieldId}-reset`} variant="outline" className="min-h-11">
                Przywróć domyślny
              </Button>
            ))}
          {askReset && (
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-small text-text-muted">Niezapisane zmiany w edytorze zostaną zastąpione.</span>
              <Button type="submit" form={`${fieldId}-reset`} variant="outline" className="min-h-11">
                Przywróć domyślny mimo to
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                autoFocus
                onClick={() => {
                  refocusReset.current = true;
                  setAskReset(false);
                }}
              >
                Anuluj
              </Button>
            </span>
          )}
        </div>
        <FormMessage state={saveState} />
      </form>
      <form id={`${fieldId}-reset`} action={resetAction} onSubmit={() => setAskReset(false)}>
        <input type="hidden" name="kind" value={kind} />
        <FormMessage state={resetState} />
      </form>
      <section aria-labelledby={`${fieldId}-versions`} className="space-y-3">
        <h3 id={`${fieldId}-versions`} className="font-display text-h2">
          Wersje
        </h3>
        <VersionList kind={kind} versions={view.versions} dirty={dirty} />
      </section>
      <section aria-labelledby={`${fieldId}-preview`} className="space-y-3">
        <h3 id={`${fieldId}-preview`} className="font-display text-h2">
          Podgląd
        </h3>
        <p className="text-small text-text-muted">
          Uruchamia model na wybranym materiale z tekstem z edytora. Nic nie jest zapisywane. Podgląd liczy się do
          dziennego limitu rozmów.
        </p>
        <PreviewPane
          kind={kind}
          text={text}
          candidates={view.candidates}
          models={view.models}
          defaultModel={view.model}
          disabled={tooLong || empty}
        />
      </section>
    </div>
  );
}
