import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { EngineState } from "@/components/reading-desk/engine-state";
import { Card, EmptyState, LoadingState } from "@/components/reading-desk/primitives";
import { readItem } from "../../../../core/status/items";
import { requireOwner } from "../../../session";
import { stateBlock } from "../chat/availability-copy";
import { shareProps } from "../share-props";
import { ShareComposer } from "./share-composer";

/** `?thread=<id>`: a positive integer, else none. */
function threadParam(value: string | string[] | undefined): number | null {
  if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value)) return null;
  return Number(value);
}

const backLink = (id: string) => (
  <Link
    href={`/items/${encodeURIComponent(id)}`}
    className="inline-flex min-h-11 items-center text-small underline underline-offset-4"
  >
    Wróć do materiału
  </Link>
);

/** The only reader on this page: a request-time, session-checked pass over one item and its thread. */
async function ShareView({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await requireOwner();
  const { id } = await params;
  const now = new Date();
  const result = readItem(process.env, id, now);
  // The proxy answers 404 for an unknown id before rendering; this is the safety net for an item that vanished since.
  if (result.state === "not_found") notFound();
  if (result.state !== "ok")
    return (
      <Card>
        <EngineState kind={result.state} />
      </Card>
    );
  const { thread } = await searchParams;
  const view = shareProps(process.env, id, threadParam(thread), result.item, now);
  switch (view.kind) {
    case "unavailable":
      // DESIGN-GAP 12: no wording exists for a share store that cannot be read; the sentence is the run's proposal.
      return (
        <Card title="Podsumuj i wyślij" id="share">
          <EmptyState
            title="Notatka niedostępna"
            description="Nie można odczytać zapisanych notatek ani rozmów. Materiał i rozmowa pozostają dostępne."
            action={backLink(id)}
          />
        </Card>
      );
    case "no_answer":
      // DESIGN-GAP 13: SCREENS.md says sharing is offered for completed answers; the empty-state wording is the run's proposal.
      return (
        <Card title="Podsumuj i wyślij" id="share">
          <EmptyState
            title="Brak gotowej odpowiedzi"
            description="Notatka powstaje z ukończonych odpowiedzi w rozmowie. Zadaj pytanie i poczekaj na odpowiedź."
            action={backLink(id)}
          />
        </Card>
      );
    case "refused": {
      const block = stateBlock(view.availability);
      return (
        <Card title="Podsumuj i wyślij" id="share">
          <EmptyState
            title={block?.title ?? "Notatka niedostępna"}
            description={block?.text ?? "Nie można teraz przygotować notatki."}
            action={backLink(id)}
          />
        </Card>
      );
    }
    case "composer":
      return <ShareComposer {...view} key={`${view.threadId}`} />;
  }
}

export default function SharePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <AppShell active="/items" role="owner">
      <Suspense
        fallback={
          <Card>
            <LoadingState label="Wczytywanie notatki…" />
          </Card>
        }
      >
        <ShareView params={params} searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}
