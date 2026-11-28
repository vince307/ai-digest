import { totalsBySource, withUsageRead, type Totals } from "./db/usage";
import { readPlanStatus } from "./status/plan";
import { PLAN_WINDOWS } from "./usage/plan";
import { isoWeek } from "./digest/week";
import { readWeekCost } from "./status/usage";

export interface RunUsageDeps {
  /** Directory holding `data/`. */
  root: string;
  out: (line: string) => void;
  err: (line: string) => void;
  now: () => Date;
}

export function defaultRunUsageDeps(root: string): RunUsageDeps {
  return { root, out: (line) => console.log(line), err: (line) => console.error(line), now: () => new Date() };
}

const USAGE = "Usage: usage [--week <YYYY-Www>]";
const WEEK = /^\d{4}-W\d{2}$/;

// A figure is unknown (`-`) when every call of the group was unmeasured: never a 0 for a number nobody reported.
const unknown = (t: Totals): boolean => t.calls > 0 && t.unmeasured === t.calls;
const planLines = (env: { AI_DIGEST_ROOT: string }, now: Date): string[] => {
  const status = readPlanStatus(env, now);
  const store = status.state === "busy" || status.state === "unavailable" ? ` store=${status.state}` : "";
  return PLAN_WINDOWS.map((window) => {
    const v = status.windows[window];
    const known = v.freshness !== "unknown" && v.utilization !== null && v.resetsAt !== null && v.ageMs !== null;
    const cells = known
      ? `utilization=${Math.round(v.utilization! * 100)} resets_at=${v.resetsAt!.toISOString()} age_min=${Math.floor(v.ageMs! / 60_000)} source=${v.source ?? "-"}`
      : "utilization=- resets_at=- age_min=- source=-";
    return `usage: plan window=${window} state=${v.freshness} ${cells}${store}`;
  });
};
const num = (t: Totals, v: number): string => (unknown(t) ? "-" : String(Math.round(v * 1e6) / 1e6));

/**
 * Prints what the Claude calls used: per source over the last seven days, then the digest cost of one ISO week (the
 * current one by default) from the stored summaries. Read-only (`openReadOnly` through the store), no network, no secret.
 * The USD figures are the SDK's API-price estimate, not a bill. Exit 0 ok (also `usage: none`), 2 usage or open failure.
 */
export async function runUsage(deps: RunUsageDeps, args: string[]): Promise<number> {
  const env = { AI_DIGEST_ROOT: deps.root };
  let week: string | null = null;
  if (args.length === 2 && args[0] === "--week" && WEEK.test(args[1]!)) week = args[1]!;
  else if (args.length > 0) {
    deps.err(USAGE);
    return 2;
  }
  const now = deps.now();
  const label = week ?? isoWeek(now).label;
  try {
    const read = withUsageRead(env, (db) => totalsBySource(db, new Date(now.getTime() - 7 * 86_400_000)));
    if (!read.ok) {
      if (read.state === "none") {
        deps.out("usage: none");
        for (const l of planLines(env, now)) deps.out(l);
        return 0;
      }
      deps.err(`usage: ${read.state}`);
      return 2;
    }
    for (const r of read.value) {
      const t = r.totals;
      deps.out(`usage: source=${r.source} calls=${t.calls} tokens=${num(t, t.tokens)} cost_usd=${num(t, t.costUsd)} unmeasured=${t.unmeasured}`);
    }
    for (const l of planLines(env, now)) deps.out(l);
    const w = readWeekCost(env, label);
    deps.out(
      w === null
        ? `usage: week=${label} digest_cost_usd=- summaries=-/- known=-`
        : `usage: week=${label} digest_cost_usd=${w.costUsd === null ? "-" : Math.round(w.costUsd * 1e6) / 1e6} summaries=${w.summaries}/${w.items.length} known=${w.known}`,
    );
    return 0;
  } catch {
    deps.err("usage: unavailable");
    return 2;
  }
}
