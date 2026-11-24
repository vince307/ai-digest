import Link from "next/link";
import { EngineState } from "@/components/reading-desk/engine-state";
import { ItemRow } from "@/components/reading-desk/item-row";
import { Card, EmptyState } from "@/components/reading-desk/primitives";
import { formatWeekLabel } from "../../core/status/format";
import { countMaterials, type ItemQuery } from "../../core/status/item-query";
import type { ItemListResult, ItemView } from "../../core/status/items";
import { Filters } from "./filters";
import { Pager } from "./pager";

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

/** The list body over an already-read result; the page reads, this renders (so a test can pin the degraded states). */
export function ItemListView({ query, list }: { query: ItemQuery; list: ItemListResult }) {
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
