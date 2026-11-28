import { latestPlanReadings, withPlanRead } from "../db/plan";
import { PLAN_WINDOWS, classifyPlanReading, type PlanFreshness, type PlanWindow } from "../usage/plan";

type Env = Record<string, string | undefined>;

export interface PlanWindowView {
  freshness: PlanFreshness;
  /** 0-1 fraction; null when unknown. */
  utilization: number | null;
  resetsAt: Date | null;
  observedAt: Date | null;
  ageMs: number | null;
  source: string | null;
}
export interface PlanStatus {
  state: "ok" | "none" | "busy" | "unavailable";
  windows: Record<PlanWindow, PlanWindowView>;
}

const UNKNOWN: PlanWindowView = { freshness: "unknown", utilization: null, resetsAt: null, observedAt: null, ageMs: null, source: null };
const empty = (): Record<PlanWindow, PlanWindowView> => ({ five_hour: { ...UNKNOWN }, seven_day: { ...UNKNOWN } });

/** The last known plan reading per window with its freshness. Never throws: a store fault is a state, both windows unknown. */
export function readPlanStatus(env: Env, now: Date): PlanStatus {
  try {
    const r = withPlanRead(env, (db) => latestPlanReadings(db));
    if (!r.ok) return { state: r.state, windows: empty() };
    const windows = empty();
    for (const w of PLAN_WINDOWS) {
      const s = r.value[w];
      if (!s) continue;
      windows[w] = {
        freshness: classifyPlanReading(s, w, now),
        utilization: s.utilization,
        resetsAt: s.resetsAt,
        observedAt: s.observedAt,
        ageMs: Math.max(0, now.getTime() - s.observedAt.getTime()),
        source: s.source,
      };
    }
    return { state: "ok", windows };
  } catch {
    return { state: "unavailable", windows: empty() };
  }
}
