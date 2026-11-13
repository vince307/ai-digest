import Database from "better-sqlite3";
import { accessSync, constants, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type Db = Database.Database;

const MIGRATION_NAME = /^(\d{4})_[a-z0-9_]+\.sql$/;

/** An Error carrying a stable `code`, so readiness and the logs can name the fault without printing its message. */
export function coded(message: string, code: string, cause?: unknown): Error {
  const err = new Error(message, cause === undefined ? undefined : { cause });
  (err as { code?: string }).code = code;
  return err;
}

/** Lists the `.sql` files of a track; a missing directory is `MIGRATIONS_MISSING`. */
function listMigrations(migrationsDir: string): string[] {
  try {
    return readdirSync(/*turbopackIgnore: true*/ migrationsDir).filter((f) => f.endsWith(".sql"));
  } catch (e) {
    if ((e as { code?: unknown })?.code === "ENOENT") throw coded("migrations directory is missing", "MIGRATIONS_MISSING", e);
    throw e;
  }
}

const defaultMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "migrations");

/** The engine migration track, resolved from this module (a traced standalone copy finds it too). */
export const engineMigrationsDir = defaultMigrationsDir;

/** Number of migration files the code ships (the highest `user_version` this code accepts). */
export function migrationCount(migrationsDir: string = defaultMigrationsDir): number {
  return listMigrations(migrationsDir).length;
}

/** The sorted, validated file list of a track (names and numbering); throws `MIGRATION_NAME` / `MIGRATION_GAP`. */
function validatedTrack(migrationsDir: string): string[] {
  const files = listMigrations(migrationsDir).sort();
  files.forEach((file, index) => {
    const match = MIGRATION_NAME.exec(file);
    if (!match) throw coded(`bad migration file name: ${file}`, "MIGRATION_NAME");
    if (Number(match[1]) !== index + 1) {
      throw coded(`migration gap: expected ${String(index + 1).padStart(4, "0")}, found ${file}`, "MIGRATION_GAP");
    }
  });
  return files;
}

/** Only SQL-semantic failures are the shipped file's fault; disk, lock and permission faults keep their own code. */
const SEMANTIC = /^SQLITE_(ERROR|CONSTRAINT|MISMATCH)(_|$)/;

/** Applies migration file `index` (0-based) in one transaction (a savepoint when already inside one). */
function applyMigrationFile(db: Db, migrationsDir: string, files: string[], index: number): void {
  const sql = readFileSync(/*turbopackIgnore: true*/ `${migrationsDir}/${files[index]}`, "utf8");
  try {
    db.transaction(() => {
      db.exec(sql);
      db.pragma(`user_version = ${index + 1}`);
    })();
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    if (typeof code === "string" && SEMANTIC.test(code)) throw coded(`migration ${files[index]} failed`, "MIGRATION_FAILED", e);
    throw e;
  }
}

/** Applies pending `NNNN_name.sql` files; returns how many were applied. */
export function migrate(db: Db, migrationsDir: string = defaultMigrationsDir): number {
  const files = validatedTrack(migrationsDir);

  const current = db.pragma("user_version", { simple: true }) as number;
  if (current > files.length) {
    throw coded(`database version ${current} is newer than the code (${files.length} migrations)`, "DB_TOO_NEW");
  }

  let applied = 0;
  for (let i = current; i < files.length; i++) {
    applyMigrationFile(db, migrationsDir, files, i);
    applied++;
  }
  return applied;
}

/** Opens (creating if needed) a database file with all migrations of a track applied (default: the engine track). */
export function openDatabase(path: string, migrationsDir: string = defaultMigrationsDir): Db {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  try {
    db.pragma("journal_mode = WAL");
    db.pragma("busy_timeout = 5000");
    db.pragma("foreign_keys = ON");
    migrate(db, migrationsDir);
  } catch (err) {
    db.close();
    throw err;
  }
  return db;
}

export interface ProbeDeps {
  stat?: (path: string) => { isDirectory(): boolean };
  access?: (path: string, mode: number) => void;
  open?: (path: string, timeoutMs: number) => Db;
  busyTimeoutMs?: number;
}

const PROBE_TIMEOUT_MS = 3000;

/**
 * Dry run of `openDatabase` that never creates or persists anything: an absent file runs the whole track in
 * `:memory:` and checks the nearest existing ancestor directory is writable; an existing file is opened without
 * creating it, and the pending migrations plus a `user_version` write run inside `BEGIN IMMEDIATE ... ROLLBACK`.
 * Returns the file's version (0 when absent) and the track length; throws a coded error otherwise.
 */
export function probeDatabase(path: string, migrationsDir: string, deps: ProbeDeps = {}): { version: number; target: number } {
  const files = validatedTrack(migrationsDir);
  const target = files.length;
  const stat = deps.stat ?? statSync;
  const access = deps.access ?? accessSync;
  const timeout = deps.busyTimeoutMs ?? PROBE_TIMEOUT_MS;

  let exists = true;
  try {
    stat(path);
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code !== "ENOENT") throw e;
    exists = false;
  }

  if (!exists) {
    const mem = new Database(":memory:");
    try {
      migrate(mem, migrationsDir);
    } finally {
      mem.close();
    }
    let ancestor = dirname(path);
    for (;;) {
      try {
        if (!stat(ancestor).isDirectory()) throw coded("parent path is not a directory", "ENOTDIR");
        break;
      } catch (e) {
        if ((e as { code?: unknown } | null)?.code !== "ENOENT") throw e;
        const up = dirname(ancestor);
        if (up === ancestor) throw e;
        ancestor = up;
      }
    }
    access(ancestor, constants.W_OK | constants.X_OK);
    return { version: 0, target };
  }

  const db = (deps.open ?? ((p, t) => new Database(p, { fileMustExist: true, timeout: t })))(path, timeout);
  let begun = false;
  try {
    const version = db.pragma("user_version", { simple: true }) as number;
    if (version > target) {
      throw coded(`database version ${version} is newer than the code (${target} migrations)`, "DB_TOO_NEW");
    }
    db.exec("BEGIN IMMEDIATE");
    begun = true;
    for (let i = version; i < target; i++) applyMigrationFile(db, migrationsDir, files, i);
    // The one real write: a read-only file or directory only shows itself here, BEGIN IMMEDIATE alone passes.
    db.pragma(`user_version = ${version}`);
    return { version, target };
  } finally {
    try {
      if (begun) db.exec("ROLLBACK");
    } catch {
      // a failed rollback must not mask the original error
    }
    try {
      db.close();
    } catch {
      // closing a failed handle must not change the verdict
    }
  }
}
