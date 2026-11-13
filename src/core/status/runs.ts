import { existsSync } from "node:fs";
import { createRunStore, runsDbPath, runsMigrationsDir, type RunMode, type RunRecord } from "../db/runs";
import { readOnlyHandle, withReadPass } from "../db/read-only";
import { engineRoot } from "./engine-root";

export type RunView = RunRecord;
export type RunOutcome = "done" | "partial" | "failed";

export type RunStatus =
  | { state: "ok"; runs: Partial<Record<RunMode, RunView>> }
  | { state: "none" }
  | { state: "busy" }
  | { state: "unavailable"; reason: string };

/** exit 0 done; an alert or exit >= 2 failed; exit 1 without an alert partial; a check run fails on any nonzero exit. */
export function runOutcome(run: Pick<RunRecord, "mode" | "exit" | "alert">): RunOutcome {
  if (run.exit === 0 && run.alert !== true) return "done";
  if (run.mode === "check" || run.alert === true || run.exit >= 2) return "failed";
  return "partial";
}

/** Reads the latest run per mode. A missing `runs.db` is `none` (nothing recorded yet); it is never created here. */
export function readRunStatus(env: Record<string, string | undefined>): RunStatus {
  const root = engineRoot(env);
  if (!root) return { state: "unavailable", reason: "not_configured" };
  const path = runsDbPath(root);
  if (env.NEXT_PHASE !== "phase-production-build" && !existsSync(path)) return { state: "none" };
  const handle = readOnlyHandle(path, runsMigrationsDir, { env });
  if (!handle.ok) return handle.state === "busy" ? { state: "busy" } : { state: "unavailable", reason: handle.code };
  const pass = withReadPass(handle, (db) => createRunStore(db).latestByMode());
  if (!pass.ok) return pass.state === "busy" ? { state: "busy" } : { state: "unavailable", reason: pass.code };
  return { state: "ok", runs: pass.value };
}
