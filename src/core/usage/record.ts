import { recordCall, type CallRow, type UsageSource } from "../db/usage";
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
