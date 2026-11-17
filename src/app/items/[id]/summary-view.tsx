import type { ReactNode } from "react";
import { TagChip } from "@/components/ui/tag-chip";
import { VerdictBadge, type Verdict } from "@/components/ui/verdict-badge";

/** The stored summary shape the views render (structural, so a client view imports nothing from the engine). */
export interface SummaryData {
  tldr: string;
  whats_new: string[];
  for_whom: string;
  verdict: Verdict;
  verdict_reason: string;
  highlights: { t: string; note: string }[];
  tags: string[];
}

/** Seconds of a highlight's „mm:ss” or „h:mm:ss” stamp (the summary schema guarantees the shape). */
export function stampSeconds(t: string): number {
  return t.split(":").reduce((acc, p) => acc * 60 + Number(p), 0);
}

function highlightHref(url: string, t: string): string {
  return `${url}${url.includes("?") ? "&" : "?"}t=${stampSeconds(t)}s`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-small font-semibold text-text-muted">{title}</h2>
      {children}
    </section>
  );
}

/**
 * The four sections of a summary (W skrócie, Co nowego, Dla kogo, Fragmenty), shared by the item page and the settings
 * preview. A video highlight links to the moment when `videoUrl` is given; otherwise it is plain text.
 */
export function SummarySections({ summary: s, videoUrl }: { summary: SummaryData; videoUrl?: string }) {
  return (
    <>
      <Section title="W skrócie">
        <p>{s.tldr}</p>
      </Section>
      {s.whats_new.length > 0 && (
        <Section title="Co nowego">
          <ul className="list-disc space-y-1 pl-5">
            {s.whats_new.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Dla kogo">
        <p>{s.for_whom}</p>
      </Section>
      {s.highlights.length > 0 && (
        <Section title="Fragmenty">
          <ul className="space-y-1">
            {s.highlights.map((h, i) => (
              <li key={i}>
                {videoUrl ? (
                  <a
                    href={highlightHref(videoUrl, h.t)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {h.t} — {h.note}
                  </a>
                ) : (
                  <span>
                    {h.t} — {h.note}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

/** A whole summary as the preview shows it: the verdict and its reason, the sections and the tags. */
export function SummaryView({ summary }: { summary: SummaryData }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <VerdictBadge verdict={summary.verdict} />
        <span className="text-small text-text-muted">{summary.verdict_reason}</span>
      </div>
      <SummarySections summary={summary} />
      {summary.tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {summary.tags.map((t) => (
            <TagChip key={t}>{t}</TagChip>
          ))}
        </div>
      )}
    </div>
  );
}
