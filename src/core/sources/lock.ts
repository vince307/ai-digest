import { closeSync, mkdirSync, openSync, rmSync, statSync, writeSync } from "node:fs";
import { join } from "node:path";

export interface LockOptions {
  /** Clock for the staleness test (defaults to `Date.now`). */
  now?: () => number;
  /** A lock file older than this by mtime is a dead writer's and is removed once. */
  staleMs?: number;
  /** How long to keep retrying before answering `busy`. */
  waitMs?: number;
}

const POLL_MS = 25;

/**
 * The short critical section around a sources store write: an exclusive `data/sources.yaml.lock`, removed in
 * `finally`. Never hold it across a network call. Resolves `"busy"` when the lock stays taken for `waitMs`.
 */
export async function withSourcesLock<T>(root: string, fn: () => T | Promise<T>, opts: LockOptions = {}): Promise<T | "busy"> {
  const { now = Date.now, staleMs = 30_000, waitMs = 2_000 } = opts;
  const path = join(root, "data", "sources.yaml.lock");
  mkdirSync(join(root, "data"), { recursive: true });
  const deadline = now() + waitMs;
  let staleRemoved = false;
  for (;;) {
    try {
      const fd = openSync(path, "wx");
      try {
        writeSync(fd, `${process.pid}\n`);
      } finally {
        closeSync(fd);
      }
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
    if (!staleRemoved) {
      try {
        if (now() - statSync(path).mtimeMs > staleMs) {
          staleRemoved = true;
          rmSync(path, { force: true });
          continue;
        }
      } catch (e) {
        // Gone between the open and the stat: try again at once. Any other stat error waits like a held lock.
        if ((e as NodeJS.ErrnoException).code === "ENOENT") continue;
      }
    }
    if (now() >= deadline) return "busy";
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  try {
    return await fn();
  } finally {
    rmSync(path, { force: true });
  }
}
