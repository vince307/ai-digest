import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilterSelect } from "@/components/reading-desk/primitives";
import { VERDICT_LABELS } from "@/components/ui/verdict-badge";
import { formatWeekLabel } from "../../core/status/format";
import type { ItemQuery } from "../../core/status/item-query";
import type { ItemListOk } from "../../core/status/items";

// DESIGN-GAP: the kit sketches one source select only; the other selects, their „Wszystkie …” first options, the fourth
// verdict option „Bez werdyktu”, „Jeszcze nie w digeście” and „Tydzień N · RRRR” are chosen here (change.md DESIGN-GAP 1).

/** A plain GET form: every filter is a URL parameter and the page needs no JavaScript. */
export function Filters({ query, list }: { query: ItemQuery; list: Pick<ItemListOk, "sources" | "weeks" | "tags"> }) {
  const weekValues = list.weeks.map((w) => w.week);
  return (
    // The key remounts the form when the query changes: „Wyczyść filtry” is a soft navigation, and uncontrolled
    // fields keep their last value unless the element is new (defaultValue applies on mount only).
    <form
      key={JSON.stringify(query)}
      method="get"
      action="/items"
      role="search"
      aria-label="Filtry materiałów"
      className="mb-8 space-y-4"
    >
      <label htmlFor="items-q" className="block text-small">
        <span className="mb-2 block text-text-muted">Szukaj w archiwum</span>
        <Input
          id="items-q"
          name="q"
          type="search"
          className="h-11"
          placeholder="Hooki, agenci, TypeScript…"
          defaultValue={query.q}
        />
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FilterSelect id="items-source" name="source" label="Źródło" defaultValue={query.source ?? ""}>
          <option value="">Wszystkie źródła</option>
          {list.sources.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect id="items-verdict" name="verdict" label="Werdykt" defaultValue={query.verdict ?? ""}>
          <option value="">Wszystkie werdykty</option>
          <option value="watch">{VERDICT_LABELS.watch}</option>
          <option value="skim">{VERDICT_LABELS.skim}</option>
          <option value="skip">{VERDICT_LABELS.skip}</option>
          <option value="none">Bez werdyktu</option>
        </FilterSelect>
        <FilterSelect id="items-tag" name="tag" label="Tag" defaultValue={query.tag ?? ""}>
          <option value="">Wszystkie tagi</option>
          {list.tags.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect id="items-week" name="week" label="Tydzień" defaultValue={query.week ?? ""}>
          <option value="">Wszystkie tygodnie</option>
          <option value="none">Jeszcze nie w digeście</option>
          {list.weeks.map((w) => (
            <option key={w.week} value={w.week}>
              {formatWeekLabel(w.week)}
            </option>
          ))}
          {query.week !== null && query.week !== "none" && !weekValues.includes(query.week) && (
            <option value={query.week}>{formatWeekLabel(query.week)}</option>
          )}
        </FilterSelect>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" className="h-11">
          Filtruj
        </Button>
        <Link href="/items" className="inline-flex min-h-11 items-center text-small underline underline-offset-4">
          Wyczyść filtry
        </Link>
      </div>
    </form>
  );
}
