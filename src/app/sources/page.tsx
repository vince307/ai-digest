import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { EngineState } from "@/components/reading-desk/engine-state";
import { Card, EmptyState, LoadingState } from "@/components/reading-desk/primitives";
import { SourceRow } from "@/components/reading-desk/source-row";
import { readSourceStates } from "../../core/status/sources";
import { requireSession } from "../session";
import { AddSourceForm } from "./add-source-form";
import { channelsUnavailableNote } from "./messages";
import { RemoveSource } from "./remove-source";

/** The only reader on this page: a request-time, session-checked pass over the store and, when readable, the health rows. */
async function Sources() {
  await connection();
  await requireSession();
  const list = readSourceStates(process.env);
  if ("state" in list)
    return (
      <Card>
        <EngineState kind="unavailable" />
      </Card>
    );
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card title="Źródła" id="sources">
        {list.sources.length === 0 ? (
          <EmptyState title="Brak źródeł" description="Dodaj pierwsze źródło w formularzu." />
        ) : (
          <ul className="divide-y">
            {list.sources.map((s) => (
              <SourceRow
                key={s.source}
                source={s}
                hideState={!list.statesKnown}
                action={<RemoveSource source={s.source} label={s.label} />}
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
      <Card title="Dodaj źródło" id="add-source">
        {!list.channelsEnabled && <p className="mb-3 text-small text-text-muted">{channelsUnavailableNote}</p>}
        <AddSourceForm />
      </Card>
    </div>
  );
}

export default function SourcesPage() {
  return (
    <AppShell active="/sources">
      <div className="mb-6">
        <h1 className="font-display text-h1">Źródła</h1>
      </div>
      <Suspense
        fallback={
          <Card>
            <LoadingState label="Wczytywanie…" />
          </Card>
        }
      >
        <Sources />
      </Suspense>
    </AppShell>
  );
}
