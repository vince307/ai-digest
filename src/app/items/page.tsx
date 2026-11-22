import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { EngineState } from "@/components/reading-desk/engine-state";
import { ItemRow } from "@/components/reading-desk/item-row";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, EmptyState, LoadingState } from "@/components/reading-desk/primitives";
import { formatWeekLabel } from "../../core/status/format";
import { countMaterials, parseItemQuery } from "../../core/status/item-query";
import { readItemList, type ItemView } from "../../core/status/items";
import { Filters } from "./filters";
import { Pager } from "./pager";
import { requireSession } from "../session";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// DESIGN-GAP 1: the kit has no week heading text; „Tydzień 45 · 2026” and „Jeszcze nie w digeście” are chosen here.
const weekHeading = (week: string | null): string => (week === null ? "Jeszcze nie w digeście" : formatWeekLabel(week));

function groups(rows: ItemView[]): { week: string | null; rows: ItemView[] }[] {
  const out: { week: string | null; rows: ItemView[] }[] = [];
  for (const row of rows) {
    const last = out[out.length - 1];
    if (last && last.week === row.week) last.rows.push(row);
    else out.push({ week: row.week, rows: [row] });
  }
  return out;
}

/** The only reader of the engine on this page: a request-time, session-checked, read-only pass. */
async function ItemList({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  await requireSession();
  const query = parseItemQuery(await searchParams);
  const list = readItemList(process.env, query, new Date());
  if (list.state !== "ok")
    return (
      <Card>
        <EngineState kind={list.state} />
      </Card>
    );
  if (list.empty === "no_items")
    return (
      <Card>
        <EmptyState title="Brak materiałów" description="Pierwsze materiały pojawią się po najbliższym pobieraniu." />
      </Card>
    );
  const filters = <Filters query={query} list={list} />;
  // DESIGN-GAP: the kit has no no-match view; this copy is chosen (change.md DESIGN-GAP 1).
  if (list.empty === "no_match")
    return (
      <div>
        {filters}
        <Card>
          <EmptyState
            title="Brak materiałów dla tych filtrów"
            description="Wybierz inny tydzień lub usuń filtr źródła."
            action={
              <Link href="/items" className="inline-flex min-h-11 items-center text-small underline underline-offset-4">
                Wyczyść filtry
              </Link>
            }
          />
        </Card>
      </div>
    );
  return (
    <div>
      {filters}
      {/* DESIGN-GAP: the kit has no result count; the Polish plural form is chosen (change.md DESIGN-GAP 1). */}
      <p role="status" className="mb-4 text-small text-text-muted">
        {countMaterials(list.total)}
      </p>
      {groups(list.rows).map((g) => (
        <section key={g.week ?? "none"} aria-labelledby={`week-${g.week ?? "none"}`} className="mb-8">
          <h2 id={`week-${g.week ?? "none"}`} className="mb-2 text-small font-semibold text-text-muted">
            {weekHeading(g.week)}
          </h2>
          <div className="overflow-hidden rounded-md border">
            {g.rows.map((row) => (
              <ItemRow key={row.id} item={row} />
            ))}
          </div>
        </section>
      ))}
      <Pager query={query} page={list.page} pages={list.pages} />
    </div>
  );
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
