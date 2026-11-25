/**
 * The usage write-fault breaker (OB-178). A `usage.db` that cannot be written would let chat, share and preview spend
 * unmetered while the day pool never fills; after `CLOSE_AFTER_FAULTS` consecutive write faults the guards refuse
 * until `HALF_OPEN_MS` after the last fault. Calls then run again (half-open) until the first write result: a success
 * resets the count, a fault closes the pool again (concurrent calls started before that result all run). State is per process, shared across module instances through `globalThis`.
 */
export const CLOSE_AFTER_FAULTS = 3;
export const HALF_OPEN_MS = 15 * 60 * 1000;

/** The cause of the guard's `StoreFault`: a fixed name, no message text, so no line can carry free text. */
export class UsageWriteClosed extends Error {
  override name = "UsageWriteClosed";
  constructor() {
    super("");
  }
}

interface State {
  count: number;
  lastFaultAt: number | null;
}
const KEY = Symbol.for("ai-digest.usage.write-faults");
const state = (): State => {
  const g = globalThis as unknown as Record<symbol, State | undefined>;
  return (g[KEY] ??= { count: 0, lastFaultAt: null });
};

export function noteUsageWriteFault(now: Date): void {
  const s = state();
  s.count += 1;
  s.lastFaultAt = now.getTime();
}

export function noteUsageWriteOk(): void {
  const s = state();
  s.count = 0;
  s.lastFaultAt = null;
}

/** Closed while the consecutive faults reach the limit and the last one is younger than the half-open time. */
export function usageWriteClosed(now: Date): boolean {
  const s = state();
  return s.count >= CLOSE_AFTER_FAULTS && s.lastFaultAt !== null && now.getTime() - s.lastFaultAt < HALF_OPEN_MS;
}

/** The consecutive fault count, for readiness. */
export function usageWriteState(): { count: number; lastFaultAt: number | null } {
  return { ...state() };
}

export function resetUsageWriteFaults(): void {
  noteUsageWriteOk();
}
