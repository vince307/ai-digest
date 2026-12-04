import { EngineState } from "@/components/reading-desk/engine-state";
import { Card, EmptyState } from "@/components/reading-desk/primitives";
import { DisabledDelete } from "@/components/reading-desk/read-only-note";
import { SourceRow } from "@/components/reading-desk/source-row";
import type { SourceStates } from "../../core/status/sources";
import { AddSourceForm } from "./add-source-form";
import { channelsUnavailableNote } from "./messages";
import { RemoveSource } from "./remove-source";

/** The sources body over an already-read list; the page reads, this renders (so a test can pin the degraded states). */
export function SourcesView({ list, readOnly = false }: { list: SourceStates; readOnly?: boolean }) {
  if ("state" in list)
    return (
      <Card>
        <EngineState kind="unavailable" />
      </Card>
    );
  return (
    <div className="grid items-start gap-6 wide:grid-cols-sources">
      <Card title="Źródła" id="sources" aside="YouTube i blogi" focusableHeading>
        {list.sources.length === 0 ? (
          <EmptyState title="Brak źródeł" description="Dodaj pierwsze źródło w formularzu." />
        ) : (
          <ul className="-mx-5 -mt-4 -mb-5 divide-y">
            {list.sources.map((s) => (
              <SourceRow
                key={s.source}
                source={s}
                hideState={!list.statesKnown}
                layout="list"
                action={readOnly ? <DisabledDelete /> : <RemoveSource source={s.source} label={s.label} />}
              />
            ))}
          </ul>
        )}
        {!list.statesKnown && (
          <p className="mt-3 text-small text-text-muted">
            {/* DESIGN-GAP: chosen here (change.md DESIGN-GAP 10). */}
            Stan źródeł jest niedostępny: nie udało się odczytać danych silnika.
          </p>
        )}
      </Card>
      <Card title="Dodaj źródło" id="add-source" kicker="Rozbuduj swój przegląd">
        {!list.channelsEnabled && (
          <p className="mb-3 border-l-2 border-warning bg-surface-raised px-4 py-3 text-small text-text-muted">
            {channelsUnavailableNote}
          </p>
        )}
        <AddSourceForm readOnly={readOnly} />
      </Card>
    </div>
  );
}
