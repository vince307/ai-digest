import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, LoadingState } from "@/components/reading-desk/primitives";
import { parseItemQuery } from "../../core/status/item-query";
import { readItemList } from "../../core/status/items";
import { ItemListView } from "./items-view";
import { requireSession } from "../session";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The only reader of the engine on this page: a request-time, session-checked, read-only pass. */
async function ItemList({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  await requireSession();
  const query = parseItemQuery(await searchParams);
  const list = readItemList(process.env, query, new Date());
  return <ItemListView query={query} list={list} />;
}

export default function Items({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AppShell active="/items">
      <h1 className="mb-8 font-display text-h1">Materiały</h1>
      <Suspense
        fallback={
          <Card>
            <LoadingState />
          </Card>
        }
      >
        <ItemList searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}
