"use client";

import { useActionState, useState } from "react";
import { useActionMessage, useRestoreFocus } from "@/components/reading-desk/action-message";
import { ReadOnlyNote } from "@/components/reading-desk/read-only-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { guardAction } from "@/lib/guard-action";
import { saveFiltersAction } from "./actions";
import { settingsFail } from "./fail";
import { settled, settledFail } from "./settle";
import { FormFooter, FormMessage } from "./form-message";
import type { FiltersView, SettingsFormState } from "./types";

// DESIGN-GAP: the kit has no filters control; two number fields with labels above (the kit's form rule) and the
// dozwolony zakres under each are chosen here (change.md DESIGN-GAP S-07 layout).
export function FiltersForm({ filters, readOnly = false }: { filters: FiltersView; readOnly?: boolean }) {
  const msg = useActionMessage("settings:filters");
  const [, formAction, pending] = useActionState<SettingsFormState, FormData>(
    guardAction(settled(msg, saveFiltersAction), settledFail(msg, settingsFail)),
    null,
  );
  useRestoreFocus(msg, pending);
  // Controlled, so a refused save keeps what was typed (React resets an uncontrolled form after its action); a saved
  // value from the server replaces the text (the `seen` pattern of the prompt editor).
  const [minText, setMinText] = useState(String(filters.minDurationSec));
  const [ageText, setAgeText] = useState(String(filters.maxAgeDays));
  const [seen, setSeen] = useState(filters);
  if (seen.minDurationSec !== filters.minDurationSec || seen.maxAgeDays !== filters.maxAgeDays) {
    setSeen(filters);
    setMinText(String(filters.minDurationSec));
    setAgeText(String(filters.maxAgeDays));
  }
  const [minLo, minHi] = filters.bounds.minDurationSec;
  const [ageLo, ageHi] = filters.bounds.maxAgeDays;
  return (
    <form action={readOnly ? undefined : formAction} onSubmit={readOnly ? undefined : msg.start}>
      <div className="grid gap-4 narrow:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="filter-min-duration" className="text-small font-semibold">
            Minimalna długość filmu (sekundy)
          </label>
          <Input
            id="filter-min-duration"
            name="minDurationSec"
            type="number"
            inputMode="numeric"
            min={minLo}
            max={minHi}
            step={1}
            required
            disabled={readOnly}
            value={minText}
            onChange={(e) => setMinText(e.target.value)}
            className="min-h-11"
            aria-describedby="filter-min-duration-hint"
          />
          <p id="filter-min-duration-hint" className="text-small text-text-muted">
            Sekundy · od {minLo} do {minHi}. Krótsze filmy są pomijane.
          </p>
        </div>
        <div className="space-y-1">
          <label htmlFor="filter-max-age" className="text-small font-semibold">
            Maksymalny wiek materiału (dni)
          </label>
          <Input
            id="filter-max-age"
            name="maxAgeDays"
            type="number"
            inputMode="numeric"
            min={ageLo}
            max={ageHi}
            step={1}
            required
            disabled={readOnly}
            value={ageText}
            onChange={(e) => setAgeText(e.target.value)}
            className="min-h-11"
            aria-describedby="filter-max-age-hint"
          />
          <p id="filter-max-age-hint" className="text-small text-text-muted">
            Dni · od {ageLo} do {ageHi}. Starsze materiały są pomijane.
          </p>
        </div>
      </div>
      <FormFooter
        note="Dotyczy kolejnych pobrań materiałów."
        message={readOnly ? <ReadOnlyNote /> : <FormMessage state={msg.inline} />}
      >
        <Button type="submit" disabled={pending || readOnly} className="min-h-11">
          {pending ? "Zapisywanie…" : "Zapisz filtry"}
        </Button>
      </FormFooter>
    </form>
  );
}
