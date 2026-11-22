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
      <Card title="Dodaj źródło" id="add-source" kicker="Rozbuduj swój przegląd">
        {!list.channelsEnabled && (
          <p className="mb-3 border-l-2 border-warning bg-surface-raised px-4 py-3 text-small text-text-muted">
            {channelsUnavailableNote}
          </p>
        )}
        <AddSourceForm />
      </Card>
    </div>
  );
}

export default function SourcesPage() {
  return (
    <AppShell active="/sources">
      <div className="mb-6">
        <p className="font-mono text-small tracking-wide text-accent uppercase">Twój wybór, twój digest</p>
        <h1 className="mt-1 font-display text-h1">Źródła</h1>
        <p className="mt-2 text-body text-text-muted">Obserwuj twórców, od których naprawdę chcesz się uczyć.</p>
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
