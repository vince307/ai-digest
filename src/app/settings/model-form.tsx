"use client";

import { useActionState } from "react";
import { FilterSelect } from "@/components/reading-desk/primitives";
import { useActionMessage, useRestoreFocus } from "@/components/reading-desk/action-message";
import { ReadOnlyNote } from "@/components/reading-desk/read-only-note";
import { Button } from "@/components/ui/button";
import { guardAction } from "@/lib/guard-action";
import { setModelAction } from "./actions";
import { settingsFail } from "./fail";
import { settled, settledFail } from "./settle";
import { FormFooter, FormMessage } from "./form-message";
import type { ModelView, SettingsFormState } from "./types";

// DESIGN-GAP: no model control or model labels in the kit; the select, its label and „(domyślny)” are chosen here.
export function ModelForm({ model, readOnly = false }: { model: ModelView; readOnly?: boolean }) {
  const msg = useActionMessage("settings:model");
  const [, formAction, pending] = useActionState<SettingsFormState, FormData>(
    guardAction(settled(msg, setModelAction), settledFail(msg, settingsFail)),
    null,
  );
  useRestoreFocus(msg, pending);
  return (
    <form action={readOnly ? undefined : formAction} onSubmit={readOnly ? undefined : msg.start} className="space-y-4">
      <FilterSelect
        label="Model streszczeń"
        id="model-select"
        name="model"
        defaultValue={model.current}
        disabled={readOnly}
      >
        {model.options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.id}
            {o.isDefault ? " (domyślny)" : ""}
          </option>
        ))}
      </FilterSelect>
      <p className="text-small text-text-muted">
        {model.source === "data" ? "Wybrany w portalu." : "Wbudowany domyślny."} Rozmowa i notatka dla zespołu mają
        własny, stały model.
      </p>
      <FormFooter
        note="Wybór dotyczy automatycznych streszczeń."
        message={readOnly ? <ReadOnlyNote /> : <FormMessage state={msg.inline} />}
      >
        <Button type="submit" disabled={pending || readOnly} className="min-h-11">
          {pending ? "Zapisywanie…" : "Zapisz model"}
        </Button>
      </FormFooter>
    </form>
  );
}
