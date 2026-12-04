import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, LoadingState } from "@/components/reading-desk/primitives";
import { parseItemQuery } from "../../core/status/item-query";
import { readItemList } from "../../core/status/items";
import { DemoStrip } from "@/components/reading-desk/demo-strip";
import { ItemListView } from "./items-view";
import { requireReader } from "../session";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * The only reader of the engine on this page: a request-time, session-checked, read-only pass. The shell is rendered
 * here, after the guard, because its nav depends on the role the guard returned (guest-access plan-review F5).
 */
async function ItemList({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { role } = await requireReader();
  const query = parseItemQuery(await searchParams);
  const list = readItemList(process.env, query, new Date());
  return (
    <AppShell active="/items" role={role}>
      {role === "demo" && <DemoStrip />}
      <h1 className="mb-8 font-display text-h1">Materiały</h1>
      <ItemListView query={query} list={list} />
    </AppShell>
  );
}

export default function Items({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <AppShell active="/items" role={null}>
          <h1 className="mb-8 font-display text-h1">Materiały</h1>
          <Card>
            <LoadingState />
          </Card>
        </AppShell>
      }
    >
      <ItemList searchParams={searchParams} />
    </Suspense>
  );
}
