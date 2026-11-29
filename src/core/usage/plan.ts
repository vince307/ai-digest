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
/** What one `rate_limit_event` gave: `unparsed` counts the windows (or the whole event) that yielded no reading. */
export interface PlanNote {
  unparsed: number;
}
export type PlanRecorder = (readings: PlanReading[], note?: PlanNote) => void;
export type PlanFreshness = "fresh" | "stale" | "unknown";

export const PLAN_WINDOWS: readonly PlanWindow[] = ["five_hour", "seven_day"];

/** A reading older than this is `stale`: the 5 h window moves fast, the 7 day window slowly. */
export const PLAN_STALE_MS: Record<PlanWindow, number> = { five_hour: 30 * 60_000, seven_day: 6 * 3_600_000 };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** Below 1e12 the SDK means epoch seconds, else milliseconds (same rule as the chat adapter's `parseResetsAt`). */
const toDate = (v: number): Date => new Date(v < 1e12 ? v * 1000 : v);
const statusOf = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** A utilization above this is a unit slip (a percentage sent as a fraction), not a reading. */
export const MAX_UTILIZATION = 1.5;
// Window types of a `rate_limit_event` that are not plan windows: an event carrying only these is not "unparsed".
const OTHER_WINDOWS = ["seven_day_opus", "seven_day_sonnet", "seven_day_overage_included", "overage"];

const usable = (utilization: unknown, resetsAt: unknown): utilization is number =>
  finite(utilization) && utilization >= 0 && utilization <= MAX_UTILIZATION && finite(resetsAt) && Number.isFinite(toDate(resetsAt).getTime());

/**
 * The plan windows of a `rate_limit_event`'s `rate_limit_info` (taken as `unknown`: `unifiedWindows` is not in the
 * published SDK type). `unifiedWindows` first; the top-level `rateLimitType` + `utilization` only when it is absent.
 * A value outside the rules yields no window, never a 0, and is counted in `unparsed`: a window present but unusable
 * (a non-finite or invalid date, a utilization above `MAX_UTILIZATION`), or the whole event when its shape is unknown.
 */
export function parsePlanEvent(info: unknown): { readings: PlanReading[]; unparsed: number } {
  if (!isObject(info)) return { readings: [], unparsed: 1 };
  const readings: PlanReading[] = [];
  let unparsed = 0;
  let recognised = false;
  const unified = info.unifiedWindows;
  if (isObject(unified)) {
    for (const key of [...PLAN_WINDOWS, ...OTHER_WINDOWS]) if (key in unified) recognised = true;
    for (const window of PLAN_WINDOWS) {
      const w = unified[window];
      if (w === undefined) continue;
      if (!isObject(w) || !usable(w.utilization, w.resetsAt)) {
        unparsed += 1;
        continue;
      }
      readings.push({ window, utilization: w.utilization, resetsAt: toDate(w.resetsAt as number), status: statusOf(w.status), origin: "unified" });
    }
  } else {
    const type = info.rateLimitType;
    if (typeof type === "string" && OTHER_WINDOWS.includes(type)) recognised = true;
    if (type === "five_hour" || type === "seven_day") {
      if (usable(info.utilization, info.resetsAt)) {
        readings.push({ window: type, utilization: info.utilization as number, resetsAt: toDate(info.resetsAt as number), status: statusOf(info.status), origin: "top_level" });
      }
    }
  }
  if (readings.length === 0 && unparsed === 0 && !recognised) unparsed = 1;
  return { readings, unparsed };
}

export const planReadingsOf = (info: unknown): PlanReading[] => parsePlanEvent(info).readings;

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
