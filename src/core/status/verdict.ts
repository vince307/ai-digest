import type { ItemClass, Section } from "../db/digests";
import type { Summary, Verdict } from "../summarise/schema";

/** The verdict shown for an item; `none` is "no verdict": no-transcript, summary-failed, held and invalid items. */
export type ItemVerdict = Verdict | "none";

/** The verdict of a ready item with a valid summary; `none` for every other state. */
export function itemVerdict(state: ItemClass, summary: Summary | undefined): ItemVerdict {
  if (state.kind !== "ready" || state.cause !== "summary" || summary === undefined) return "none";
  return summary.verdict;
}

/**
 * The verdict of one ready digest entry (`DigestStore.eligible().ready`): a no-transcript entry has none, any other
 * entry has its stored summary's verdict (none without a valid one, e.g. an exhausted post). The one copy of that rule
 * for the dashboard and the E2E expectation (impl-review F3).
 */
export function readyEntryVerdict(
  r: { id: string; section: Section },
  summaryOf: (id: string) => Summary | undefined,
): ItemVerdict {
  if (r.section === "no_transcript") return "none";
  return itemVerdict({ kind: "ready", section: r.section, cause: "summary" }, summaryOf(r.id));
}

export interface DigestCounts {
  watch: number;
  skim: number;
  skip: number;
  /** Held items plus ready items with no verdict (no-transcript entries, an exhausted post). */
  withoutVerdict: number;
  total: number;
}

/**
 * Counts what the next digest would hold. `verdictOf` gives the verdict of one ready entry (`none` when it has
 * none); this is the one counting loop (dashboard, E2E expectation).
 */
export function digestCounts(
  eligible: { ready: { id: string; section: Section }[]; held: Record<string, number> },
  verdictOf: (ready: { id: string; section: Section }) => ItemVerdict,
): DigestCounts {
  const counts = {
    watch: 0,
    skim: 0,
    skip: 0,
    withoutVerdict: Object.values(eligible.held).reduce((a, b) => a + b, 0),
  };
  for (const r of eligible.ready) {
    const verdict = verdictOf(r);
    if (verdict === "none") counts.withoutVerdict++;
    else counts[verdict]++;
  }
  return { ...counts, total: counts.watch + counts.skim + counts.skip + counts.withoutVerdict };
}
