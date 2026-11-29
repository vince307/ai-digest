"use client";

import { useActionState, useRef, useState } from "react";
import { useActionMessage, useRestoreFocus } from "@/components/reading-desk/action-message";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { groupDigits } from "@/lib/group-digits";
import { guardAction } from "@/lib/guard-action";
import { resetPromptAction, savePromptAction } from "./actions";
import { settingsFail } from "./fail";
import { settled, settledFail } from "./settle";
import { FormMessage } from "./form-message";
import { PreviewPane } from "./preview-pane";
import type { PromptView, SettingsFormState } from "./types";
import { VersionList } from "./version-list";

// DESIGN-GAP: the package draws the editor bar, the 300 px mono editor, the counter, „Cofnij zmiany” / „Zapisz prompt”
// and two collapsed blocks („Wersje promptu”, „Jak działa podgląd?”); „Przywróć domyślny”, its inline question, the
// version rows and the preview panel are production-only (change.md DESIGN-GAP S-07 layout and copy). The unsaved-edit
// question focuses „Anuluj”, never the replacing action, and „Anuluj” hands the focus back to „Przywróć domyślny”.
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
  const saveMsg = useActionMessage("settings:prompt-save");
  const resetMsg = useActionMessage("settings:prompt-reset");
  const [, saveAction, saving] = useActionState<SettingsFormState, FormData>(
    guardAction(settled(saveMsg, savePromptAction), settledFail(saveMsg, settingsFail)),
    null,
  );
  const [, resetAction, resetting] = useActionState<SettingsFormState, FormData>(
    guardAction(settled(resetMsg, resetPromptAction), settledFail(resetMsg, settingsFail)),
    null,
  );
  useRestoreFocus(saveMsg, saving);
  useRestoreFocus(resetMsg, resetting);
  const [askReset, setAskReset] = useState(false);
  // „Przywróć domyślny” takes the focus back when it mounts again after „Anuluj”.
  const refocusReset = useRef(false);
  const tooLong = text.length > view.maxChars;
  const empty = text.trim() === "";
  // Not `prompt-${kind}`: that is the Card id.
  const fieldId = `prompt-editor-${kind}`;
  return (
    <div className="space-y-4">
      <form action={saveAction} onSubmit={saveMsg.start} className="space-y-3">
        <input type="hidden" name="kind" value={kind} />
        <div>
          <label
            htmlFor={fieldId}
            className="flex items-center justify-between rounded-t-sm border border-b-0 bg-surface-raised px-4 py-2.75 font-mono text-small text-text-muted"
          >
            <span>Treść promptu</span>
            <span aria-hidden="true">PL / JSON</span>
          </label>
          <Textarea
            id={fieldId}
            name="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            className="field-sizing-fixed min-h-editor resize-y rounded-t-none rounded-b-sm p-5 font-mono text-mono leading-editor"
            aria-invalid={tooLong || empty}
            aria-describedby={`${fieldId}-count`}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p id={`${fieldId}-count`} className={tooLong ? "text-small text-destructive" : "text-small text-text-muted"}>
            {groupDigits(text.length)} / {groupDigits(view.maxChars)} znaków
            {dirty && " · niezapisane zmiany"}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={!dirty || saving}
              onClick={() => setText(view.text)}
            >
              Cofnij zmiany
            </Button>
            <Button type="submit" disabled={saving || tooLong || empty || !dirty} className="min-h-11">
              {saving ? "Zapisywanie…" : "Zapisz prompt"}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 empty:hidden">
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
        <FormMessage state={saveMsg.inline} className="text-small" />
      </form>
      <form
        id={`${fieldId}-reset`}
        action={resetAction}
        onSubmit={() => {
          resetMsg.start();
          setAskReset(false);
        }}
      >
        <input type="hidden" name="kind" value={kind} />
        <FormMessage state={resetMsg.inline} className="text-small" />
      </form>
      {/* items-start: an open block grows alone, its closed neighbour keeps its own height. */}
      <div className="grid items-start gap-5 nav:grid-cols-2">
        <details className="rounded-sm border p-4 text-small">
          <summary className="cursor-pointer">
            Wersje promptu{" "}
            <span className="ml-1 rounded-sm border px-2 py-0.5 font-mono text-small">{view.versions.length}</span>
          </summary>
          <div className="mt-3">
            <VersionList kind={kind} versions={view.versions} dirty={dirty} />
          </div>
        </details>
        <details className="rounded-sm border p-4 text-small">
          <summary className="cursor-pointer">Jak działa podgląd?</summary>
          <p className="mt-3 text-text-muted">
            Uruchamia model na wybranym materiale z tekstem z edytora. Nic nie jest zapisywane. Podgląd liczy się do
            dziennego limitu rozmów.
          </p>
        </details>
      </div>
      <PreviewPane
        kind={kind}
        text={text}
        candidates={view.candidates}
        models={view.models}
        defaultModel={view.model}
        disabled={tooLong || empty}
      />
    </div>
  );
}
