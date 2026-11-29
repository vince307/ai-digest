import Link from "next/link";
import { Card } from "@/components/reading-desk/primitives";
import { CheckIcon } from "@/components/reading-desk/icons";
import { SourceRow } from "@/components/reading-desk/source-row";
import type { SourceState, SourceStateWord } from "../../core/status/dashboard";

/** How many problem sources the card lists; the rest is one „i N więcej” line. */
export const PROBLEM_CAP = 5;

const SEVERITY: Record<SourceStateWord, number> = { failed: 0, empty: 1, never: 2, ok: 3 };

/** The sources that need attention (`failed | empty | never`), most severe first, ties in input order, capped. */
export function problemSources(
  sources: SourceState[],
  cap: number = PROBLEM_CAP,
): { shown: SourceState[]; more: number } {
  const problems = sources
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.state !== "ok")
    .sort((a, b) => SEVERITY[a.s.state] - SEVERITY[b.s.state] || a.i - b.i)
    .map(({ s }) => s);
  return { shown: problems.slice(0, cap), more: Math.max(0, problems.length - cap) };
}

// DESIGN-GAP 1: the kit has no problem-sources card; the title „Źródła z problemem”, the link „Wszystkie źródła →”,
// the cap of 5 with „i N więcej” and the full-width placement are proposals (change.md note); the all-OK sentence is
// the kit's copy.
export function ProblemSources({ sources }: { sources: SourceState[] }) {
  const { shown, more } = problemSources(sources);
  return (
    <Card
      title="Źródła z problemem"
      id="problem-sources"
      aside={
        <Link href="/sources" className="text-accent hover:underline">
          Wszystkie źródła →
        </Link>
      }
    >
      {shown.length === 0 ? (
        <p className="flex items-center gap-2 text-body">
          <CheckIcon className="size-4 shrink-0 text-success" />
          Wszystkie działają poprawnie
        </p>
      ) : (
        <>
          <ul className="divide-y">
            {shown.map((s) => (
              <SourceRow key={s.source} source={s} />
            ))}
          </ul>
          {more > 0 && <p className="mt-2 text-small text-text-muted">i {more} więcej</p>}
        </>
      )}
    </Card>
  );
}
