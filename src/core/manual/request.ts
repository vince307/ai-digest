import { randomBytes } from "node:crypto";
import { statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { portalLog, type LogDeps } from "../portal/log";
import { runActiveMarker } from "../status/run-active";
import { manualDir, MANUAL_KINDS, type ManualKind } from "./config";
import { listRuns, notPickedUp, runningIsStale } from "./status";

export type RequestResult =
  | { ok: true; id: string }
  | { ok: false; reason: "not_installed" | "busy" | "scheduled" | "io" };

export interface RequestDeps {
  log?: LogDeps;
  /** 32 lowercase hex characters (tests). */
  randomHex?: () => string;
  /** Creates the empty file, failing with `EEXIST` when it exists (tests). */
  write?: (path: string) => void;
}

const createExclusive = (path: string): void => writeFileSync(path, "", { flag: "wx", mode: 0o644 });

/**
 * Writes one empty request file into `requests/`, the only thing the portal writes for a manual run. Never creates a
 * directory: a missing `requests/` means the server did not install the feature.
 */
export function requestManualRun(
  env: Record<string, string | undefined>,
  kind: ManualKind,
  now: Date,
  deps: RequestDeps = {},
): RequestResult {
  if (!MANUAL_KINDS.includes(kind)) throw new Error(`invalid manual kind: ${String(kind)}`);
  const finish = (r: RequestResult): RequestResult => {
    portalLog("manual_request", { detail: `kind=${kind} result=${r.ok ? "ok" : r.reason}`, dedup: false }, deps.log);
    return r;
  };
  const dir = manualDir(env);
  if (dir === null) return finish({ ok: false, reason: "not_installed" });
  const requests = join(dir, "requests");
  try {
    if (!statSync(requests).isDirectory()) return finish({ ok: false, reason: "not_installed" });
  } catch {
    return finish({ ok: false, reason: "not_installed" });
  }
  let runs;
  try {
    runs = listRuns(dir);
  } catch {
    return finish({ ok: false, reason: "io" });
  }
  if (runs.some((r) => (r.requestPresent && !r.hasStateFile && !notPickedUp(r, now)) || (r.state?.state === "running" && !runningIsStale(r, now)))) return finish({ ok: false, reason: "busy" });
  if (runActiveMarker(env, now, deps.log) !== null) return finish({ ok: false, reason: "scheduled" });
  const epoch = Math.floor(now.getTime() / 1000);
  const hex = deps.randomHex ?? (() => randomBytes(16).toString("hex"));
  const write = deps.write ?? createExclusive;
  for (let attempt = 0; attempt < 2; attempt++) {
    const id = `${epoch}-${hex()}`;
    try {
      write(join(requests, `${kind}.${id}`));
      return finish({ ok: true, id });
    } catch (e) {
      if ((e as { code?: unknown } | null)?.code !== "EEXIST") return finish({ ok: false, reason: "io" });
    }
  }
  return finish({ ok: false, reason: "io" });
}
