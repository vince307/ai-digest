import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { EngineState } from "@/components/reading-desk/engine-state";
import { ItemRow } from "@/components/reading-desk/item-row";
import { NAV_LINKS } from "@/components/reading-desk/nav";
import { EmptyState, LoadingState } from "@/components/reading-desk/primitives";
import { TopNav } from "@/components/reading-desk/top-nav";
import { Button } from "@/components/ui/button";
import { countMaterials, parseItemQuery } from "../../core/status/item-query";
import { readItemList, type ItemView } from "../../core/status/items";
import { logout } from "../logout";
import { Filters } from "./filters";
import { Pager } from "./pager";
import { requireSession } from "../session";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// DESIGN-GAP 1: the kit has no week heading text; „Tydzień 45 · 2026” and „Jeszcze nie w digeście” are chosen here.
function weekHeading(week: string | null): string {
  const m = week === null ? null : /^(\d{4})-W(\d{2})$/.exec(week);
  return m ? `Tydzień ${Number(m[2])} · ${m[1]}` : "Jeszcze nie w digeście";
}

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
  if (list.state !== "ok") return <EngineState kind={list.state} />;
  if (list.empty === "no_items")
    return (
      <EmptyState title="Brak materiałów" description="Pierwsze materiały pojawią się po najbliższym pobieraniu." />
    );
  const filters = <Filters query={query} list={list} />;
  // DESIGN-GAP: the kit has no no-match view; this copy is chosen (change.md DESIGN-GAP 1).
  if (list.empty === "no_match")
    return (
      <div>
        {filters}
        <EmptyState
          title="Brak materiałów dla tych filtrów"
          description="Wybierz inny tydzień lub usuń filtr źródła."
          action={
            <Link href="/items" className="inline-flex min-h-11 items-center text-small underline underline-offset-4">
              Wyczyść filtry
            </Link>
          }
        />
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
          {g.rows.map((row) => (
            <ItemRow key={row.id} item={row} />
          ))}
        </section>
      ))}
      <Pager query={query} page={list.page} pages={list.pages} />
    </div>
  );
}

export default function Items({ searchParams }: { searchParams: SearchParams }) {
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
        <h1 className="mb-8 font-display text-h1">Materiały</h1>
        <Suspense fallback={<LoadingState />}>
          <ItemList searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
