import { VERDICT_LABELS } from "@/components/ui/verdict-badge";
import { formatWeekLabel } from "../../core/status/format";
import type { ItemQuery } from "../../core/status/item-query";

/** The one builder of `/items` links: fixed param order, page only above 1, empty values dropped. */
export function itemsHref(query: Partial<ItemQuery>, overrides: Partial<ItemQuery> = {}): string {
  const m = { ...query, ...overrides };
  const p = new URLSearchParams();
  if (m.q) p.set("q", m.q);
  if (m.source) p.set("source", m.source);
  if (m.verdict) p.set("verdict", m.verdict);
  if (m.week) p.set("week", m.week);
  if (m.tag) p.set("tag", m.tag);
  if (m.page && m.page > 1) p.set("page", String(m.page));
  const s = p.toString();
  return s ? `/items?${s}` : "/items";
}

export interface FilterChip {
  key: "source" | "verdict" | "week" | "tag";
  label: string;
  href: string;
}

/** One chip per active filter (never `q`); each href is the query without that filter, back on page 1. */
export function activeFilterChips(query: ItemQuery, labels: { source?: Record<string, string> }): FilterChip[] {
  const chips: FilterChip[] = [];
  if (query.source) {
    chips.push({
      key: "source",
      label: labels.source?.[query.source] ?? query.source,
      href: itemsHref(query, { source: null, page: 1 }),
    });
  }
  if (query.verdict) {
    chips.push({
      key: "verdict",
      label: query.verdict === "none" ? "Bez werdyktu" : VERDICT_LABELS[query.verdict],
      href: itemsHref(query, { verdict: null, page: 1 }),
    });
  }
  if (query.week) {
    chips.push({
      key: "week",
      label: query.week === "none" ? "Jeszcze nie w digeście" : formatWeekLabel(query.week),
      href: itemsHref(query, { week: null, page: 1 }),
    });
  }
  if (query.tag) {
    chips.push({ key: "tag", label: query.tag, href: itemsHref(query, { tag: null, page: 1 }) });
  }
  return chips;
}
