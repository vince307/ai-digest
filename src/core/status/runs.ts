import { existsSync } from "node:fs";
import { createRunStore, runsDbPath, runsMigrationsDir, type DigestSlot, type RunMode, type RunRecord } from "../db/runs";
import { portalLog, type LogDeps } from "../portal/log";
import { readOnlyHandle, withReadPass } from "../db/read-only";
import { engineRoot } from "./engine-root";

export type RunView = RunRecord & { stale: boolean };
export type RunOutcome = "done" | "partial" | "failed";

export type RunStatus =
  | { state: "ok"; runs: Partial<Record<RunMode, RunView>>; slots: Partial<Record<DigestSlot, RunView>> }
  | { state: "none" }
  | { state: "busy" }
  | { state: "unavailable"; reason: string };

// daily: 24 h cadence + the unit's 3 h TimeoutStartSec + the 30 min lock wait + slack = 30 h; friday (both digest slots) and check: 8 days.
const STALE_AFTER_MS: Record<string, number> = { daily: 30 * 3600_000, friday: 8 * 86400_000, check: 8 * 86400_000 };

/** A run line whose record stopped: the run ended longer ago than its cadence allows. An invalid `endedAt` is stale. */
export function isStale(mode: string, endedAt: string, now: Date): boolean {
  const ended = Date.parse(endedAt);
  const limit = STALE_AFTER_MS[mode];
  if (Number.isNaN(ended) || limit === undefined) return Number.isNaN(ended);
  return now.getTime() - ended > limit;
}

/** exit 0 done; an alert or exit >= 2 failed; exit 1 without an alert partial; a check run fails on any nonzero exit. */
export function runOutcome(run: Pick<RunRecord, "mode" | "exit" | "alert">): RunOutcome {
  if (run.exit === 0 && run.alert !== true) return "done";
  if (run.mode === "check" || run.alert === true || run.exit >= 2) return "failed";
  return "partial";
}

/** Reads the latest run per mode. A missing `runs.db` is `none` (nothing recorded yet); it is never created here. */
export function readRunStatus(env: Record<string, string | undefined>, deps: { log?: LogDeps; now?: Date } = {}): RunStatus {
  const root = engineRoot(env);
  if (!root) return { state: "unavailable", reason: "not_configured" };
  const path = runsDbPath(root);
  if (env.NEXT_PHASE !== "phase-production-build" && !existsSync(path)) {
    portalLog("runs_db=missing", {}, deps.log);
    return { state: "none" };
  }
  const handle = readOnlyHandle(path, runsMigrationsDir, { env });
  if (!handle.ok) return handle.state === "busy" ? { state: "busy" } : { state: "unavailable", reason: handle.code };
  const pass = withReadPass(
    handle,
    (db) => {
      const store = createRunStore(db);
      return { latest: store.latestByMode(), slots: store.latestDigestSlots() };
    },
    { log: deps.log },
  );
  if (!pass.ok) return pass.state === "busy" ? { state: "busy" } : { state: "unavailable", reason: pass.code };
  const now = deps.now ?? new Date();
  const runs: Partial<Record<RunMode, RunView>> = {};
  for (const mode of Object.keys(pass.value.latest) as RunMode[]) {
    const run = pass.value.latest[mode];
    if (run) runs[mode] = { ...run, stale: isStale(run.mode, run.endedAt, now) };
  }
  // The two digest slots are both `friday` rows told apart by weekday; each keeps Friday's 8 days.
  const slots: Partial<Record<DigestSlot, RunView>> = {};
  for (const slot of Object.keys(pass.value.slots) as DigestSlot[]) {
    const run = pass.value.slots[slot];
    if (run) slots[slot] = { ...run, stale: isStale(run.mode, run.endedAt, now) };
  }
  return { state: "ok", runs, slots };
}
