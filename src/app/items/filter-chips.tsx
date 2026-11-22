// The applied filters as removable chips (Signal: `#active-filters`), also visible while the panel is folded. Each chip
// is a link to the same list without that filter. Outside the search form and no heading, so `main` keeps only the
// week groups' `h2`s; nothing is rendered without an active filter.
import Link from "next/link";
import { XIcon } from "@/components/reading-desk/icons";
import type { FilterChip } from "./query-links";

export function FilterChips({ chips }: { chips: FilterChip[] }) {
  if (chips.length === 0) return null;
  return (
    <ul aria-label="Zastosowane filtry" className="mt-3 flex flex-wrap gap-2">
      {chips.map((chip) => (
        <li key={chip.key}>
          <Link
            href={chip.href}
            aria-label={`Usuń: ${chip.label}`}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-sm bg-watch-background px-2.5 text-small text-watch-foreground hover:underline"
          >
            {chip.label}
            <XIcon className="size-3.5" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
