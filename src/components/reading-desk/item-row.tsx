// Copied from the Reading Desk kit (designs/src/components/reading-desk/item-row.tsx), adapted to the portal:
// - the prop is the read model's `ItemView` (src/core/status/items.ts), not the kit's `ItemSpecimen`;
// - no remote thumbnail (DESIGN-GAP 8): the kit's fallback icon box is always shown;
// - the title links to `/items/<id>` through `next/link`; the icons are the inline copies of `./icons`.
// DESIGN-GAP 2: the kit has no „waiting” row; its text is chosen here. DESIGN-GAP 3: „tylko fragment wpisu”.
import Link from "next/link";
import { TagChip } from "@/components/ui/tag-chip";
import { VerdictBadge } from "@/components/ui/verdict-badge";
import { REMOVED_SOURCE_LABEL, type ItemView } from "../../core/status/items";
import { formatDuration, formatWarsawDate } from "../../core/status/format";
import { AlertTriangleIcon, FileTextIcon, VideoIcon } from "./icons";
import { SourceAvatar } from "./primitives";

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
    <article className="grid min-h-[76px] grid-cols-[80px_minmax(0,1fr)] items-start gap-4 border-b py-3 lg:grid-cols-[80px_minmax(0,1fr)_180px]">
      <Link
        href={href}
        aria-label={item.title}
        className="flex h-[45px] w-20 items-center justify-center rounded-md border bg-surface text-text-muted"
      >
        {item.kind === "post" ? <FileTextIcon className="size-5" /> : <VideoIcon className="size-5" />}
      </Link>
      <div className="min-w-0">
        <Link
          href={href}
          className="line-clamp-2 text-small font-semibold [overflow-wrap:anywhere] underline-offset-4 hover:underline"
        >
          {item.title}
        </Link>
        <div className="my-1 flex flex-wrap items-center gap-2 text-small text-text-muted">
          <SourceAvatar name={item.source} />
          {/* S-03 follow-up 12: a removed channel keeps its raw id only in the title attribute. */}
          <span title={item.source === REMOVED_SOURCE_LABEL ? item.sourceKey : undefined}>
            {item.source} · {kind} · {formatWarsawDate(item.publishedAt)}
          </span>
        </div>
        {line === null ? (
          item.tldr && <p className="text-small text-text-muted">{item.tldr}</p>
        ) : (
          <p className="flex items-center gap-2 text-small text-text-muted">
            <AlertTriangleIcon />
            {line}
          </p>
        )}
        {item.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {item.tags.map((tag) => (
              <TagChip key={tag}>{tag}</TagChip>
            ))}
          </div>
        )}
      </div>
      <div className="col-start-2 lg:col-start-auto">
        {item.verdict !== "none" && <VerdictBadge verdict={item.verdict} />}
      </div>
    </article>
  );
}
