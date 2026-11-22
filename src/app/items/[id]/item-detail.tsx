import { Card, EmptyState } from "@/components/reading-desk/primitives";
import { TagChip } from "@/components/ui/tag-chip";
import { VerdictBadge } from "@/components/ui/verdict-badge";
import { SummarySections } from "./summary-view";
import { ATTEMPT_LIMIT } from "../../../core/db/attempts";
import { formatDuration, formatWarsawDate } from "../../../core/status/format";
import type { ItemDetail } from "../../../core/status/items";

// DESIGN-GAP 4: the kit has one „Bez transkryptu” state; one sentence per stored transcript status is chosen here.
function transcriptSentence(status: string | null): string {
  switch (status) {
    case "no_captions":
      return "Film nie ma napisów.";
    case "unavailable":
      return "Film jest niedostępny.";
    case "age_restricted":
      return "Film ma ograniczenie wiekowe.";
    default:
      return "Pobieranie zostanie ponowione.";
  }
}

/** A state of the item without a summary, framed as a card (the state draws no rule of its own). */
function StateCard({ title, description }: { title: string; description: string }) {
  return (
    <Card>
      <EmptyState title={title} description={description} />
    </Card>
  );
}

function Body({ item }: { item: ItemDetail }) {
  const s = item.summary;
  if (item.state === "ready" && s) {
    return (
      <div className="max-w-reading space-y-6">
        <SummarySections summary={s} {...(item.kind === "video" ? { videoUrl: item.url } : {})} />
      </div>
    );
  }
  if (item.state === "no_transcript") {
    const exhausted = item.transcriptStatus === "blocked" || item.transcriptStatus === "error";
    return (
      <StateCard
        title="Bez transkryptu"
        description={
          exhausted ? `Limit prób wyczerpany (${ATTEMPT_LIMIT}).` : transcriptSentence(item.transcriptStatus)
        }
      />
    );
  }
  if (item.state === "summary_failed") {
    return (
      <StateCard
        title="Nie udało się podsumować"
        description={`Podsumowanie nie powstało.${item.failureReason ? ` Powód: ${item.failureReason}` : ""}`}
      />
    );
  }
  if (item.state === "invalid") {
    return <StateCard title="Nie udało się podsumować" description="Zapisane podsumowanie jest nieczytelne." />;
  }
  return <StateCard title="W kolejce" description="Transkrypt lub podsumowanie jest w toku." />;
}

/** The item page body: everything the engine stores for one item, rendered as text (never HTML). */
export function ItemDetailView({ item }: { item: ItemDetail }) {
  const isVideo = item.kind === "video";
  const kind = isVideo ? `Film${item.durationSec !== null ? ` · ${formatDuration(item.durationSec)}` : ""}` : "Artykuł";
  return (
    <article className="space-y-6 rounded-md border bg-surface p-7 text-body max-narrow:p-5">
      <div>
        <p className="text-small text-text-muted">
          {kind} · {item.source} · {formatWarsawDate(item.publishedAt)}
        </p>
        <h1 className="mt-2 max-w-reading font-display text-h2 wrap-anywhere sm:text-h1">{item.title}</h1>
        {item.verdict !== "none" && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <VerdictBadge verdict={item.verdict} />
            {/* DESIGN-GAP 5: the kit does not place verdict_reason; muted text next to the badge is chosen here. */}
            {item.summary && <span className="text-small text-text-muted">{item.summary.verdict_reason}</span>}
          </div>
        )}
      </div>
      <p>
        {/* DESIGN-GAP 8: no player or thumbnail; the source link replaces them, in the kit's player slot. */}
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center underline underline-offset-4"
        >
          {isVideo ? "Otwórz na YouTube" : "Otwórz oryginalny artykuł"}
        </a>
      </p>
      <Body item={item} />
      {item.tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {item.tags.map((t) => (
            <TagChip key={t}>{t}</TagChip>
          ))}
        </div>
      )}
      {item.text && (
        <details className="border-y py-3">
          <summary className="min-h-11 cursor-pointer py-2 text-small font-semibold">
            {isVideo ? "Transkrypcja" : "Treść artykułu"}
          </summary>
          {/* DESIGN-GAP 3: „tylko fragment wpisu” marks a post whose stored text is a fragment. */}
          {!item.text.complete && <p className="mb-2 text-small text-text-muted">tylko fragment wpisu</p>}
          <div className="max-w-reading wrap-anywhere whitespace-pre-wrap">{item.text.text}</div>
        </details>
      )}
    </article>
  );
}
