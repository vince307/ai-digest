// The Signal „Archiwum — wariant do wdrożenia” row, over the read model's `ItemView` (src/core/status/items.ts):
// thumbnail link first (aria-hidden, one keyboard stop), the title link, one clamped sentence of the summary for a
// ready item or a quiet state line for the others (never a verdict), the meta line, tags and the verdict on the right.
// DESIGN-GAP 2: the package has no „waiting” row; its text is chosen here. DESIGN-GAP 3: „tylko fragment wpisu”.
import Link from "next/link";
import { TagChip } from "@/components/ui/tag-chip";
import { VerdictBadge } from "@/components/ui/verdict-badge";
import { REMOVED_SOURCE_LABEL, type ItemView } from "../../core/status/items";
import { formatDuration, formatWarsawDate } from "../../core/status/format";
import { AlertTriangleIcon } from "./icons";
import { ItemThumb } from "./item-thumb";

function stateLine(item: ItemView): string | null {
  switch (item.state) {
    case "ready":
      return null;
    case "no_transcript":
      return "Bez transkryptu — brak werdyktu";
    case "waiting":
      return "W kolejce — transkrypt lub podsumowanie w toku";
    default:
      return "Nie udało się podsumować — brak werdyktu";
  }
}

export function ItemRow({ item }: { item: ItemView }) {
  const href = `/items/${encodeURIComponent(item.id)}`;
  const line = stateLine(item);
  const kind =
    item.kind === "post"
      ? item.partial
        ? "Artykuł · tylko fragment wpisu"
        : "Artykuł"
      : `Film${item.durationSec !== null ? ` · ${formatDuration(item.durationSec)}` : ""}`;
  return (
    <article className="group flex min-h-27 flex-wrap items-center gap-x-4 gap-y-2 border-b bg-surface px-5 py-4 transition-colors duration-(--motion-fast) last:border-b-0 hover:bg-surface-raised max-narrow:gap-x-3 max-narrow:px-3">
      <Link href={href} aria-hidden="true" tabIndex={-1} className="shrink-0">
        <ItemThumb id={item.id} kind={item.kind} />
      </Link>
      <div className="min-w-0 flex-1">
        <Link
          href={href}
          className="line-clamp-2 text-body font-medium wrap-anywhere underline-offset-4 hover:underline"
        >
          {item.title}
        </Link>
        {line === null ? (
          item.tldr && (
            <p className="mt-1 line-clamp-1 text-small text-foreground max-narrow:line-clamp-2">{item.tldr}</p>
          )
        ) : (
          <p className="mt-1 flex items-center gap-2 text-small text-text-muted">
            <AlertTriangleIcon />
            {line}
          </p>
        )}
        {/* S-03 follow-up 12: a removed channel keeps its raw id only in the title attribute. */}
        <p className="mt-1 text-small text-text-muted">
          <span title={item.source === REMOVED_SOURCE_LABEL ? item.sourceKey : undefined}>
            {item.source} · {kind} · {formatWarsawDate(item.publishedAt)}
          </span>
        </p>
        {item.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {item.tags.map((tag) => (
              <TagChip key={tag}>{tag}</TagChip>
            ))}
          </div>
        )}
      </div>
      <div className="shrink-0 max-narrow:ml-14.5 max-narrow:w-full">
        {item.verdict !== "none" && <VerdictBadge verdict={item.verdict} />}
      </div>
    </article>
  );
}
