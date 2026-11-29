import Database from "better-sqlite3";
import { portalLog, type LogDeps } from "../portal/log";
import { coded, migrationCount, type Db } from "./open";

/*
 * Tolerance policy for a database the reader does not own (owner-login-link follow-up 2).
 *
 * The engine track (`ai-digest.db`): the CLI refuses a newer file (`DB_TOO_NEW`, exit 2) and migrates an older one.
 * A read-only reader can migrate nothing, so it accepts exactly the track length its own code ships and shows
 * "unavailable" for any other `user_version` (`DB_TOO_NEW`, `DB_TOO_OLD`): a view of a schema it was not written
 * against is worse than no view. The check runs at open and on every read pass.
 * `portal.db` is a separate track the previous image never opens, so it carries no such constraint. `runs.db` is opened read-only
 * by the previous image too since S-02, and its own track is checked for the exact length like the engine's.
 */

export type OpenFailure = { ok: false; state: "busy" | "unavailable"; code: string };
export type OpenResult = { ok: true; db: Db } | OpenFailure;
export interface ReadHandle {
  ok: true;
  db: Db;
  path: string;
  expected: number;
}

export interface ReadOnlyDeps {
  /** Opens the file; defaults to a read-only, must-exist connection with a 1 s busy timeout. */
  open?: (path: string) => Db;
  env?: Record<string, string | undefined>;
}

const SAFE_CODE = /^[A-Z][A-Z0-9_]{0,40}$/;

/** True for the SQLite busy/locked codes (the engine is writing): the one classifier the portal uses. */
export const isBusyCode = (code: string): boolean => code.startsWith("SQLITE_BUSY") || code.startsWith("SQLITE_LOCKED");

/** BUSY/LOCKED are `busy` (the engine is writing); everything else is `unavailable`, with a well-formed code. */
export function classifyDbError(e: unknown): OpenFailure {
  const raw = (e as { code?: unknown } | null)?.code;
  // better-sqlite3 throws a code-less TypeError when the directory itself is missing.
  const missingDir = raw === undefined && e instanceof Error && e.message.startsWith("Cannot open database");
  const code = missingDir ? "SQLITE_CANTOPEN" : typeof raw === "string" && SAFE_CODE.test(raw) ? raw : "UNKNOWN";
  return { ok: false, state: isBusyCode(code) ? "busy" : "unavailable", code };
}

/** True when the error is one the portal can name: a well-formed `code`, or better-sqlite3's code-less "Cannot open database". */
export function isClassifiable(e: unknown): boolean {
  const raw = (e as { code?: unknown } | null)?.code;
  if (typeof raw === "string") return SAFE_CODE.test(raw);
  return raw === undefined && e instanceof Error && e.message.startsWith("Cannot open database");
}

const defaultOpen = (path: string): Db => new Database(path, { readonly: true, fileMustExist: true, timeout: 1000 });

function versionFailure(version: number, expected: number): OpenFailure | null {
  if (version > expected) return { ok: false, state: "unavailable", code: "DB_TOO_NEW" };
  if (version < expected) return { ok: false, state: "unavailable", code: "DB_TOO_OLD" };
  return null;
}

/** Opens a database read-only: never creates a file or directory, never migrates, refused during `next build`. */
export function openReadOnly(path: string, migrationsDir: string, deps: ReadOnlyDeps = {}): OpenResult {
  if ((deps.env ?? process.env).NEXT_PHASE === "phase-production-build") {
    return { ok: false, state: "unavailable", code: "BUILD_PHASE" };
  }
  let db: Db | undefined;
  try {
    const expected = migrationCount(migrationsDir);
    db = (deps.open ?? defaultOpen)(path);
    const bad = versionFailure(db.pragma("user_version", { simple: true }) as number, expected);
    if (bad) {
      db.close();
      return bad;
    }
    return { ok: true, db };
  } catch (e) {
    try {
      db?.close();
    } catch {
      // the original failure is the answer
    }
    return classifyDbError(e);
  }
}

const handles = new Map<string, ReadHandle>();

/** Closes and forgets every cached handle (tests). */
export function clearReadOnlyHandles(): void {
  for (const h of handles.values()) {
    try {
      h.db.close();
    } catch {
      // ignored
    }
  }
  handles.clear();
}

function drop(h: ReadHandle): void {
  if (handles.get(h.path) === h) handles.delete(h.path);
  try {
    h.db.close();
  } catch {
    // ignored
  }
}

/** One cached read-only handle per path per process; a failed or busy open is never cached. */
export function readOnlyHandle(path: string, migrationsDir: string, deps: ReadOnlyDeps = {}): ReadHandle | OpenFailure {
  const cached = handles.get(path);
  if (cached) return cached;
  const r = openReadOnly(path, migrationsDir, deps);
  if (!r.ok) return r;
  const h: ReadHandle = { ok: true, db: r.db, path, expected: migrationCount(migrationsDir) };
  handles.set(path, h);
  return h;
}

/**
 * Runs `fn` as one synchronous read pass: a single transaction (one snapshot), with the `user_version` checked first.
 * `fn` must not await. A version mismatch or a non-busy classifiable error drops the cached handle; an error that
 * carries no usable code is a bug: it is logged (name only, under `deps.head`, default `engine_db=error`) and rethrown, and the handle stays (the transaction rolled back).
 */
export function withReadPass<T>(
  handle: ReadHandle,
  fn: (db: Db) => T,
  deps: { log?: LogDeps; head?: string } = {},
): { ok: true; value: T } | OpenFailure {
  try {
    const value = handle.db.transaction((): T => {
      const bad = versionFailure(handle.db.pragma("user_version", { simple: true }) as number, handle.expected);
      if (bad) throw coded("database version changed under the reader", bad.code);
      return fn(handle.db);
    })();
    return { ok: true, value };
  } catch (e) {
    if (!isClassifiable(e)) {
      portalLog(deps.head ?? "engine_db=error", { error: e }, deps.log);
      throw e;
    }
    const failure = classifyDbError(e);
    if (failure.state !== "busy") drop(handle);
    return failure;
  }
}
