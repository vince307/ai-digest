import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { portalLog, type LogDeps } from "../portal/log";
import { engineRoot } from "./engine-root";

const MIN = 60_000;
const HOUR = 3_600_000;

/** A marker older than its mode's `TimeoutStartSec` plus the lock wait is a leftover and ignored. */
export const STALE_AGE_MS: Record<string, number> = {
  daily: 3 * HOUR + 30 * MIN,
  friday: 3 * HOUR + 20 * MIN,
  tuesday: 3 * HOUR + 20 * MIN,
  backup: 30 * MIN,
  newsletter: 45 * MIN,
  check: 15 * MIN,
};
export const UNKNOWN_STALE_AGE_MS = 4 * HOUR;

/**
 * The wrapper's marker `<engine root>/data/run-active` (`mode=<m> started=<epoch>`), unless absent or stale. `started` is
 * the line's epoch, else the file's mtime. One reader for the chat guards and the dashboard.
 */
export function runActiveMarker(
  env: Record<string, string | undefined>,
  now: Date,
  log?: LogDeps,
): { mode: string; started: Date } | null {
  const root = engineRoot(env);
  if (root === null) return null;
  const path = join(root, "data", "run-active");
  if (!existsSync(path)) return null;
  let body = "";
  let mtime = now.getTime();
  try {
    body = readFileSync(path, "utf8");
    mtime = statSync(path).mtimeMs;
  } catch {
    return null;
  }
  const m = /^mode=([a-z0-9-]{1,40}) started=(\d{1,12})\s*$/.exec(body);
  const mode = m?.[1] ?? "unknown";
  const startedMs = m ? Number(m[2]) * 1000 : mtime;
  const maxAge = STALE_AGE_MS[mode] ?? UNKNOWN_STALE_AGE_MS;
  if (now.getTime() - startedMs > maxAge) {
    portalLog(`run_active=stale mode=${mode}`, {}, log);
    return null;
  }
  return { mode, started: new Date(startedMs) };
}
