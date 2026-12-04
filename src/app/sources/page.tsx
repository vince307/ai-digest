import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, LoadingState } from "@/components/reading-desk/primitives";
import { readSourceStates } from "../../core/status/sources";
import { DemoStrip } from "@/components/reading-desk/demo-strip";
import { requireViewer } from "../session";
import { SourcesView } from "./sources-view";

/** The only reader on this page: a request-time, session-checked pass over the store and, when readable, the health rows. */
async function Sources() {
  await connection();
  const { role } = await requireViewer();
  const list = readSourceStates(process.env);
  const demo = role === "demo";
  return (
    <>
      {demo && <DemoStrip />}
      <SourcesView list={list} readOnly={demo} />
    </>
  );
}

export default function SourcesPage() {
  return (
    <AppShell active="/sources" role="owner">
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
