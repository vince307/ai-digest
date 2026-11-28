import type { Db } from "./open";

export interface WeekCost {
  /** Items of the week's digest that carry a summary (videos and posts; not the transcript-less list). */
  items: string[];
  /** How many of them have a stored summary row. */
  summaries: number;
  /** Sum of `summaries.cost_usd` over the items that have one; null when none is known (a NULL is unknown, never 0). */
  costUsd: number | null;
  /** How many of the items have a numeric `cost_usd` (the figure above sums exactly these). */
  known: number;
}

/**
 * The week's digest cost from the engine's own store: the stored (last successful) attempt per item, through
 * `digest_items`. `build-digest` and `send` call no model, so this is the whole model cost of the week's content
 * apart from failed attempts, which only `usage.db` knows.
 */
export function weekSummaryCost(db: Db, week: string): WeekCost {
  const rows = db
    .prepare(
      `SELECT di.item_id AS id, s.item_id AS stored, s.cost_usd AS cost
         FROM digest_items di LEFT JOIN summaries s ON s.item_id = di.item_id
        WHERE di.week = ? AND di.section IN ('summary', 'post')`,
    )
    .all(week) as { id: string; stored: string | null; cost: number | null }[];
  const known = rows.filter((r) => typeof r.cost === "number");
  return {
    items: rows.map((r) => r.id),
    summaries: rows.filter((r) => r.stored !== null).length,
    known: known.length,
    costUsd: known.length === 0 ? null : known.reduce((a, r) => a + (r.cost as number), 0),
  };
}
