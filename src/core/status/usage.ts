import { engineMigrationsDir } from "../db/open";
import { readOnlyHandle, withReadPass } from "../db/read-only";
import {
  failedSince,
  totalsBySource,
  totalsForItems,
  totalsSince,
  withUsageRead,
  type Totals,
} from "../db/usage";
import { weekSummaryCost } from "../db/week-cost";
import { isoWeek } from "../digest/week";
import { engineDbPath } from "../paths";
import { readPoolSizes } from "../settings/pool";
import { warsawMidnight } from "../usage/warsaw-day";
import { engineRoot } from "./engine-root";
import { readRunStatus } from "./runs";

type Env = Record<string, string | undefined>;

/** One figure group: tokens and the SDK's API-price estimate in USD (not a bill: the subscription charges nothing per call). */
export interface UsageFigure {
  tokens: number;
  costUsd: number;
  calls: number;
  /** Calls whose numbers the SDK did not report; they count as unknown, never as 0. */
  unmeasured: number;
}

export interface UsageStatusOk {
  state: "ok";
  today: UsageFigure & { pool: number | null };
  /** The newest nightly summarise batch: calls since the newest daily run started (24 h before now when none is recorded). */
  lastRun: (UsageFigure & { failed: number }) | null;
  week: {
    label: string;
    /** Sum of the stored summaries' `cost_usd` of the week's digest items; null when unknown. */
    digestCostUsd: number | null;
    summaries: number;
    items: number;
    /** How many of the items have a known cost; `digestCostUsd` sums only these. */
    known: number;
    /** `usage.db`'s total over every attempt of those items (failed ones included). */
    allAttempts: UsageFigure | null;
  };
  bySource: { source: string; totals: UsageFigure }[];
}

/** A figure group without its USD estimate: what a demo visitor's props may hold (the type has no cost field to leak). */
export type DemoUsageFigure = Omit<UsageFigure, "costUsd">;

/**
 * The usage view built for a demo visitor (FR-031, D12): token counts and call counts stay, every USD amount is absent
 * from the type itself, so no later edit of the card can serialise one. `demo: true` tells the card which shape it holds.
 */
export type DemoUsageStatus =
  | {
      state: "ok";
      demo: true;
      today: DemoUsageFigure & { pool: number | null };
      lastRun: (DemoUsageFigure & { failed: number }) | null;
      week: { label: string; summaries: number; items: number; known: number };
      bySource: { source: string; totals: DemoUsageFigure }[];
    }
  | { state: "none" | "busy" | "unavailable"; demo: true };

const noCost = (f: UsageFigure): DemoUsageFigure => ({ tokens: f.tokens, calls: f.calls, unmeasured: f.unmeasured });

/** Strips every USD amount; builds the demo shape field by field (never a spread) so a new cost field cannot slip through. */
export function redactUsage(u: UsageStatus): DemoUsageStatus {
  if (u.state !== "ok") return { state: u.state, demo: true };
  return {
    state: "ok",
    demo: true,
    today: { ...noCost(u.today), pool: u.today.pool },
    lastRun: u.lastRun ? { ...noCost(u.lastRun), failed: u.lastRun.failed } : null,
    week: { label: u.week.label, summaries: u.week.summaries, items: u.week.items, known: u.week.known },
    bySource: u.bySource.map((r) => ({ source: r.source, totals: noCost(r.totals) })),
  };
}

export type UsageStatus = UsageStatusOk | { state: "none" } | { state: "busy" } | { state: "unavailable" };

const fig = (t: Totals): UsageFigure => ({ tokens: t.tokens, costUsd: t.costUsd, calls: t.calls, unmeasured: t.unmeasured });

/** The week cost from the engine store, or null when the engine database cannot be read (the card then omits the line). */
export function readWeekCost(env: Env, label: string): ReturnType<typeof weekSummaryCost> | null {
  const root = engineRoot(env);
  if (root === null) return null;
  const handle = readOnlyHandle(engineDbPath(root), engineMigrationsDir, { env });
  if (!handle.ok) return null;
  const pass = withReadPass(handle, (db) => weekSummaryCost(db, label));
  return pass.ok ? pass.value : null;
}

/**
 * What the dashboard card shows, shaped like `readRunStatus`: `none` (no `usage.db` yet), `busy`, `unavailable` (any
 * other fault, incl. a newer file). Never throws.
 */
export function readUsageStatus(env: Env, now: Date, opts: { week?: string } = {}): UsageStatus {
  try {
    const label = opts.week ?? isoWeek(now).label;
    let pool: number | null = null;
    try {
      pool = readPoolSizes(env).day;
    } catch {
      pool = null;
    }
    const runs = readRunStatus(env, { now });
    const daily = runs.state === "ok" ? runs.runs.daily : undefined;
    const runSince = daily ? new Date(daily.startedAt) : new Date(now.getTime() - 86_400_000);
    const since = Number.isNaN(runSince.getTime()) ? new Date(now.getTime() - 86_400_000) : runSince;
    const weekCost = readWeekCost(env, label);
    const read = withUsageRead(env, (db) => {
      const summarise = ["summarise", "summarise_post"] as const;
      const batch = totalsSince(db, since, [...summarise]);
      return {
        today: totalsSince(db, warsawMidnight(now), ["chat", "share", "preview"]),
        lastRun: batch.calls === 0 ? null : { ...fig(batch), failed: failedSince(db, since, [...summarise]) },
        allAttempts: weekCost && weekCost.items.length > 0 ? fig(totalsForItems(db, weekCost.items)) : null,
        bySource: totalsBySource(db, new Date(now.getTime() - 7 * 86_400_000)).map((r) => ({ source: r.source, totals: fig(r.totals) })),
      };
    });
    if (!read.ok) return { state: read.state };
    const v = read.value;
    return {
      state: "ok",
      today: { ...fig(v.today), pool },
      lastRun: v.lastRun,
      week: {
        label,
        digestCostUsd: weekCost?.costUsd ?? null,
        summaries: weekCost?.summaries ?? 0,
        items: weekCost?.items.length ?? 0,
        known: weekCost?.known ?? 0,
        allAttempts: v.allAttempts,
      },
      bySource: v.bySource,
    };
  } catch {
    return { state: "unavailable" };
  }
}
