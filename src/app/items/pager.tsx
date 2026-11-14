import Link from "next/link";
import type { ItemQuery } from "../../core/status/item-query";

function href(query: ItemQuery, page: number): string {
  const p = new URLSearchParams();
  if (query.q) p.set("q", query.q);
  if (query.source) p.set("source", query.source);
  if (query.verdict) p.set("verdict", query.verdict);
  if (query.week) p.set("week", query.week);
  if (query.tag) p.set("tag", query.tag);
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `/items?${s}` : "/items";
}

const LINK = "inline-flex min-h-11 items-center text-small underline underline-offset-4";

// DESIGN-GAP: the kit has no pager; „Nowsze” / „Starsze” / „Strona N z M” are chosen here (change.md DESIGN-GAP 6).
/** Newest first: page 1 is the newest, so „Nowsze” goes back and „Starsze” goes on. Hidden for one page. */
export function Pager({ query, page, pages }: { query: ItemQuery; page: number; pages: number }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Strony listy" className="mt-8 flex items-center justify-between gap-4 border-t pt-4">
      {page > 1 ? (
        <Link href={href(query, page - 1)} rel="prev" className={LINK}>
          Nowsze
        </Link>
      ) : (
        <span />
      )}
      <p className="text-small text-text-muted">
        Strona {page} z {pages}
      </p>
      {page < pages ? (
        <Link href={href(query, page + 1)} rel="next" className={LINK}>
          Starsze
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
