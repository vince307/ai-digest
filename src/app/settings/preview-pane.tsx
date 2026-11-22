"use client";

import { FilterSelect } from "@/components/reading-desk/primitives";
import { Button } from "@/components/ui/button";
import { SummaryView } from "../items/[id]/summary-view";
import { previewEndText } from "./copy";
import type { PromptKindView } from "./types";
import { usePreviewStream } from "./use-preview-stream";

// DESIGN-GAP: the package panel „Sprawdź na materiale” (item, model, one button) shows a static sample; the streaming
// status, „Zatrzymaj” and the candidate beside the stored summary (stacked below 1024 px) are chosen here (change.md DESIGN-GAP S-07 layout and copy).
export function PreviewPane({
  kind,
  text,
  candidates,
  models,
  defaultModel,
  disabled,
}: {
  kind: PromptKindView;
  /** The editor's current text: the candidate prompt, saved or not. */
  text: string;
  candidates: { id: string; title: string }[];
  models: string[];
  defaultModel: string;
  /** The prompt cannot be previewed (empty, too long). */
  disabled: boolean;
}) {
  const { live, start, stop } = usePreviewStream();
  const running = live?.phase === "running";
  const idPrefix = `preview-${kind}`;
  const headingId = `${idPrefix}-heading`;
  if (candidates.length === 0) {
    return (
      <section aria-labelledby={headingId} className="space-y-3 rounded-md bg-surface-raised p-5">
        <h3 id={headingId} className="font-display text-h2">
          Sprawdź na materiale
        </h3>
        <p className="text-small text-text-muted">
          Brak materiałów z gotowym tekstem. Podgląd pojawi się, gdy silnik pobierze pierwszy transkrypt lub wpis.
        </p>
      </section>
    );
  }
  return (
    <section aria-labelledby={headingId} className="space-y-4 rounded-md bg-surface-raised p-5">
      <h3 id={headingId} className="font-display text-h2">
        Sprawdź na materiale
      </h3>
      <form
        className="grid items-end gap-4 narrow:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void start({
            kind,
            itemId: String(data.get("itemId") ?? ""),
            text,
            model: String(data.get("model") ?? defaultModel),
          });
        }}
      >
        <FilterSelect label="Materiał do podglądu" id={`${idPrefix}-item`} name="itemId">
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Model podglądu" id={`${idPrefix}-model`} name="model" defaultValue={defaultModel}>
          {models.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </FilterSelect>
        <div className="narrow:col-span-2">
          {running ? (
            <Button type="button" variant="outline" className="min-h-11" onClick={() => void stop()}>
              Zatrzymaj
            </Button>
          ) : (
            <Button type="submit" disabled={disabled} className="min-h-11">
              Podgląd
            </Button>
          )}
        </div>
      </form>
      <div role="status" aria-live="polite" className="min-h-5 text-small text-text-muted">
        {running && "Generowanie podglądu…"}
        {live &&
          !running &&
          previewEndText(live.phase as Exclude<typeof live.phase, "running">, live.reason, live.until)}
      </div>
      {live?.result && (
        <div className="grid items-start gap-4 wide:grid-cols-2" data-testid={`${idPrefix}-result`}>
          <section
            aria-labelledby={`${idPrefix}-stored`}
            className="space-y-3 rounded-md border border-border-strong bg-background p-4"
          >
            <h3 id={`${idPrefix}-stored`} className="font-display text-h2">
              Obecne streszczenie
            </h3>
            {live.result.stored ? (
              <SummaryView summary={live.result.stored} />
            ) : (
              <p className="text-small text-text-muted">Ten materiał nie ma zapisanego streszczenia.</p>
            )}
          </section>
          <section
            aria-labelledby={`${idPrefix}-candidate`}
            className="space-y-3 rounded-md border border-border-strong bg-background p-4"
          >
            <h3 id={`${idPrefix}-candidate`} className="font-display text-h2">
              Podgląd z nowym promptem
            </h3>
            <p className="text-small text-text-muted">Model: {live.result.model}</p>
            <SummaryView summary={live.result.summary} />
          </section>
        </div>
      )}
    </section>
  );
}
