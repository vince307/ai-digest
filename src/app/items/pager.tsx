import Link from "next/link";
import type { ItemQuery } from "../../core/status/item-query";
import { itemsHref } from "./query-links";

const LINK = "inline-flex min-h-11 items-center text-small underline underline-offset-4";

// DESIGN-GAP: the kit has no pager; „Nowsze” / „Starsze” / „Strona N z M” are chosen here (change.md DESIGN-GAP 6).
/** Newest first: page 1 is the newest, so „Nowsze” goes back and „Starsze” goes on. Hidden for one page. */
export function Pager({ query, page, pages }: { query: ItemQuery; page: number; pages: number }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Strony listy" className="mt-8 flex items-center justify-between gap-4 border-t pt-4">
      {page > 1 ? (
        <Link href={itemsHref(query, { page: page - 1 })} rel="prev" className={LINK}>
          Nowsze
        </Link>
      ) : (
        <span />
      )}
      <p className="text-small text-text-muted">
        Strona {page} z {pages}
      </p>
      {page < pages ? (
        <Link href={itemsHref(query, { page: page + 1 })} rel="next" className={LINK}>
          Starsze
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
