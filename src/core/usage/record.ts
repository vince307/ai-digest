import { recordCall, type CallRow, type UsageSource } from "../db/usage";
import { recordPlanReadings } from "../db/plan";
import type { PlanRecorder } from "./plan";
import { portalLog, type LogDeps } from "../portal/log";
import { poolTokens, type UsageRecorder } from "./extract";
import { noteUsageWriteFault, noteUsageWriteOk } from "./write-faults";

type Env = Record<string, string | undefined>;
export interface UsageBind {
  source: Exclude<UsageSource, "summarise" | "summarise_post">;
  /** The model written when the call itself did not report one (a partial or none row). */
  model: string;
  itemId?: string | null;
  threadId?: number | null;
  messageId?: number | null;
  shareId?: number | null;
  previewId?: number | null;
  turnId?: string | null;
}
export interface BoundUsage {
  onUsage: UsageRecorder;
  /** Tokens of the measured samples seen so far, or null when none. */
  tokens(): number | null;
}

/**
 * The recorder a portal caller hands to its adapter: binds the ids, writes one row per call and never throws. A write
 * fault logs `portal: usage_db=error | <Name CODE>` once per binding and feeds the write-fault breaker (three
 * consecutive faults close the pool gate, a success resets it); the turn itself is unchanged.
 */
export function bindUsage(env: Env, bind: UsageBind, deps: { now: () => Date; log?: LogDeps; record?: typeof recordCall }): BoundUsage {
  let tokens: number | null = null;
  let logged = false;
  return {
    onUsage: (u) => {
      if (u.measured !== "none") tokens = (tokens ?? 0) + poolTokens(u);
      try {
        const row: CallRow = { ...u, ...bind, model: u.model ?? bind.model };
        (deps.record ?? recordCall)(env, row, deps.now());
        noteUsageWriteOk();
      } catch (e) {
        noteUsageWriteFault(deps.now());
        if (!logged) {
          logged = true;
          portalLog("usage_db=error", { error: e, dedup: false }, deps.log);
        }
      }
    },
    tokens: () => tokens,
  };
}

/** ` tokens=<n>` for a journal line, or nothing when no sample was seen. */
export const tokensWord = (n: number | null): string => (n === null ? "" : ` tokens=${n}`);

/**
 * The plan-window recorder a portal caller hands to its adapter beside `bindUsage`: one write per call, never throws. A
 * fault logs `portal: plan_db=error | <Name CODE>` once per binding and never touches the usage write-fault breaker (the
 * plan figures are informational; only the metered pool is a guard).
 */
export function bindPlan(env: Env, source: "chat" | "share" | "preview", deps: { now: () => Date; log?: LogDeps; record?: typeof recordPlanReadings }): { onPlan: PlanRecorder } {
  let logged = false;
  let loggedUnparsed = false;
  return {
    onPlan: (readings, note) => {
      if (readings.length === 0) {
        // An event that yielded no reading: one informational line per binding, nothing written.
        if ((note?.unparsed ?? 0) > 0 && !loggedUnparsed) {
          loggedUnparsed = true;
          portalLog("plan_db=unparsed", { detail: `source=${source}`, dedup: false }, deps.log);
        }
        return;
      }
      try {
        (deps.record ?? recordPlanReadings)(env, readings, source, deps.now());
      } catch (e) {
        if (!logged) {
          logged = true;
          portalLog("plan_db=error", { error: e, dedup: false }, deps.log);
        }
      }
    },
  };
}
