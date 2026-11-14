import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EngineState } from "@/components/reading-desk/engine-state";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, LoadingState } from "@/components/reading-desk/primitives";
import { readItem } from "../../../core/status/items";
import { requireSession } from "../../session";
import { ItemDetailView } from "./item-detail";

/** The only reader of the engine on this page: a request-time, session-checked, read-only pass for one item. */
async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireSession();
  const { id } = await params;
  const result = readItem(process.env, id, new Date());
  // The proxy answers 404 for an unknown id before rendering; this is the safety net for an item that vanished since.
  if (result.state === "not_found") notFound();
  if (result.state !== "ok")
    return (
      <Card>
        <EngineState kind={result.state} />
      </Card>
    );
  return <ItemDetailView item={result.item} />;
}

export default function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <AppShell active="/items">
      <Link href="/items" className="mb-6 inline-flex min-h-11 items-center text-small underline underline-offset-4">
        ← Materiały
      </Link>
      <Suspense
        fallback={
          <Card>
            <LoadingState label="Wczytywanie materiału…" />
          </Card>
        }
      >
        <Detail params={params} />
      </Suspense>
    </AppShell>
  );
}
