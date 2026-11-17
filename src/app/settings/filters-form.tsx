"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveFiltersAction } from "./actions";
import { FormMessage } from "./form-message";
import type { FiltersView, SettingsFormState } from "./types";

// DESIGN-GAP: the kit has no filters control; two number fields with labels above (the kit's form rule) and the
// dozwolony zakres under each are chosen here (change.md DESIGN-GAP S-07 layout).
export function FiltersForm({ filters }: { filters: FiltersView }) {
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(saveFiltersAction, null);
  const [minLo, minHi] = filters.bounds.minDurationSec;
  const [ageLo, ageHi] = filters.bounds.maxAgeDays;
  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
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
            defaultValue={filters.minDurationSec}
            className="min-h-11"
            aria-describedby="filter-min-duration-hint"
          />
          <p id="filter-min-duration-hint" className="text-small text-text-muted">
            Od {minLo} do {minHi}. Krótsze filmy są pomijane.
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
            defaultValue={filters.maxAgeDays}
            className="min-h-11"
            aria-describedby="filter-max-age-hint"
          />
          <p id="filter-max-age-hint" className="text-small text-text-muted">
            Od {ageLo} do {ageHi}. Starsze materiały są pomijane.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending} className="min-h-11">
          {pending ? "Zapisywanie…" : "Zapisz filtry"}
        </Button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
