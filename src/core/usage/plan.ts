// Plan-window readings: one pure parser for every adapter and the freshness rule S-03 will import. No I/O.
export type PlanWindow = "five_hour" | "seven_day";
export interface PlanReading {
  window: PlanWindow;
  /** 0-1 fraction of the window's allowance. */
  utilization: number;
  resetsAt: Date;
  status: string | null;
  origin: "unified" | "top_level";
}
export type PlanRecorder = (readings: PlanReading[]) => void;
export type PlanFreshness = "fresh" | "stale" | "unknown";

export const PLAN_WINDOWS: readonly PlanWindow[] = ["five_hour", "seven_day"];

/** A reading older than this is `stale`: the 5 h window moves fast, the 7 day window slowly. */
export const PLAN_STALE_MS: Record<PlanWindow, number> = { five_hour: 30 * 60_000, seven_day: 6 * 3_600_000 };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** Below 1e12 the SDK means epoch seconds, else milliseconds (same rule as the chat adapter's `parseResetsAt`). */
const toDate = (v: number): Date => new Date(v < 1e12 ? v * 1000 : v);
const statusOf = (v: unknown): string | null => (typeof v === "string" ? v : null);

/**
 * The plan windows of a `rate_limit_event`'s `rate_limit_info` (taken as `unknown`: `unifiedWindows` is not in the
 * published SDK type). `unifiedWindows` first; the top-level `rateLimitType` + `utilization` only when it is absent.
 * A value outside the rules yields no window, never a 0.
 */
export function planReadingsOf(info: unknown): PlanReading[] {
  if (!isObject(info)) return [];
  const unified = info.unifiedWindows;
  if (isObject(unified)) {
    const out: PlanReading[] = [];
    for (const window of PLAN_WINDOWS) {
      const w = unified[window];
      if (!isObject(w) || !finite(w.utilization) || w.utilization < 0 || !finite(w.resetsAt)) continue;
      out.push({ window, utilization: w.utilization, resetsAt: toDate(w.resetsAt), status: statusOf(w.status), origin: "unified" });
    }
    return out;
  }
  const type = info.rateLimitType;
  if (type === "five_hour" || type === "seven_day") {
    if (finite(info.utilization) && info.utilization >= 0 && finite(info.resetsAt)) {
      return [{ window: type, utilization: info.utilization, resetsAt: toDate(info.resetsAt), status: statusOf(info.status), origin: "top_level" }];
    }
  }
  return [];
}

/**
 * `unknown` with no reading or when its reset has passed (the figure describes a window that is over); `stale` when
 * older than the window's bound; else `fresh`. A future `observedAt` (clock skew) counts as age 0.
 */
export function classifyPlanReading(reading: { observedAt: Date; resetsAt: Date } | null, window: PlanWindow, now: Date): PlanFreshness {
  if (reading === null) return "unknown";
  if (reading.resetsAt.getTime() <= now.getTime()) return "unknown";
  const age = Math.max(0, now.getTime() - reading.observedAt.getTime());
  return age > PLAN_STALE_MS[window] ? "stale" : "fresh";
}
