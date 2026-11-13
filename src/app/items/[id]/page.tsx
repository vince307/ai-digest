import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EngineState } from "@/components/reading-desk/engine-state";
import { NAV_LINKS } from "@/components/reading-desk/nav";
import { LoadingState } from "@/components/reading-desk/primitives";
import { TopNav } from "@/components/reading-desk/top-nav";
import { Button } from "@/components/ui/button";
import { readItem } from "../../../core/status/items";
import { logout } from "../../logout";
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
  if (result.state !== "ok") return <EngineState kind={result.state} />;
  return <ItemDetailView item={result.item} />;
}

export default function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <TopNav
        active="/items"
        links={NAV_LINKS}
        end={
          <form action={logout}>
            <Button type="submit" variant="ghost" size="sm" className="h-11">
              Wyloguj
            </Button>
          </form>
        }
      />
      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/items" className="mb-6 inline-flex min-h-11 items-center text-small underline underline-offset-4">
          ← Materiały
        </Link>
        <Suspense fallback={<LoadingState label="Wczytywanie materiału…" />}>
          <Detail params={params} />
        </Suspense>
      </main>
    </>
  );
}
