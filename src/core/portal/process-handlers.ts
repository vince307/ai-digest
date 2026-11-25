import { flushClientErrorDrops } from "./client-error";
import { flushPortalLog } from "./log";
import { logProcessError } from "./request-error";

type Listening = Pick<NodeJS.EventEmitter, "on">;

const GUARD = Symbol.for("ai-digest.process-handlers");

/**
 * Installs, once per process, the listeners that count errors outside any request and flush the pending log and limiter
 * counts at exit. Never exits the process and never re-raises (Next's own listener keeps the server alive).
 */
export function installProcessHandlers(proc: Listening = process): void {
  const g = globalThis as unknown as Record<symbol, true | undefined>;
  if (g[GUARD]) return;
  g[GUARD] = true;
  proc.on("uncaughtException", (error: unknown) => logProcessError("uncaught", error));
  proc.on("unhandledRejection", (reason: unknown) => logProcessError("rejection", reason));
  proc.on("exit", () => {
    flushPortalLog();
    flushClientErrorDrops();
  });
}
