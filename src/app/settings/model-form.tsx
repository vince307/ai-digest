"use client";

import { useActionState } from "react";
import { FilterSelect } from "@/components/reading-desk/primitives";
import { Button } from "@/components/ui/button";
import { guardAction } from "@/lib/guard-action";
import { setModelAction } from "./actions";
import { settingsFail } from "./fail";
import { FormFooter, FormMessage } from "./form-message";
import type { ModelView, SettingsFormState } from "./types";

// DESIGN-GAP: no model control or model labels in the kit; the select, its label and „(domyślny)” are chosen here.
export function ModelForm({ model }: { model: ModelView }) {
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(
    guardAction(setModelAction, settingsFail),
    null,
  );
  return (
    <form action={formAction} className="space-y-4">
      <FilterSelect label="Model streszczeń" id="model-select" name="model" defaultValue={model.current}>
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
      <FormFooter note="Wybór dotyczy automatycznych streszczeń." message={<FormMessage state={state} />}>
        <Button type="submit" disabled={pending} className="min-h-11">
          {pending ? "Zapisywanie…" : "Zapisz model"}
        </Button>
      </FormFooter>
    </form>
  );
}
