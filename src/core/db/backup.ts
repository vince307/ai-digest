import Database from "better-sqlite3";
import { existsSync, rmSync, statSync } from "node:fs";
import { engineMigrationsDir, migrationCount } from "./open";

export interface SnapshotInfo {
  userVersion: number;
  bytes: number;
  /** Row counts of the main tables, for the snapshot's `meta` file. */
  counts: Record<string, number>;
}

/** `user_version` of a live database, read through a read-only handle (never migrates). */
export function sourceUserVersion(path: string): number {
  const db = new Database(path, { readonly: true, fileMustExist: true });
  try {
    return db.pragma("user_version", { simple: true }) as number;
  } finally {
    db.close();
  }
}

/** The copy was made but does not pass verification (integrity or version). */
export class SnapshotVerifyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SnapshotVerifyError";
  }
}

export interface SnapshotHooks {
  /** Test seam: runs on the finished copy before it is verified. */
  afterCopy?: (targetPath: string) => void;
}

const ENGINE_COUNTED_TABLES = ["items", "transcripts", "summaries", "digests"];

/** Which track a database belongs to: its migration directory and the tables counted for `meta`. Defaults to the engine's. */
export interface SnapshotTrack {
  migrationsDir?: string;
  countedTables?: readonly string[];
}

/**
 * Writes a consistent, self-contained copy of the database with `VACUUM INTO` from a READ-ONLY connection
 * (never `openDatabase`: that would migrate the live file). The copy is re-opened read-only and must pass
 * `integrity_check`, carry the source's `user_version` and not be newer than the code. Throws on any failure
 * and removes a partial target; an existing target is refused and left alone.
 */
export function snapshotDatabase(
  sourcePath: string,
  targetPath: string,
  hooks: SnapshotHooks = {},
  track: SnapshotTrack = {},
): SnapshotInfo {
  if (existsSync(targetPath)) throw new Error(`snapshot target already exists: ${targetPath}`);
  const source = new Database(sourcePath, { readonly: true, fileMustExist: true });
  let sourceVersion: number;
  try {
    source.pragma("busy_timeout = 5000");
    sourceVersion = source.pragma("user_version", { simple: true }) as number;
    source.prepare("VACUUM INTO ?").run(targetPath);
  } catch (err) {
    rmSync(targetPath, { force: true });
    throw err;
  } finally {
    source.close();
  }
  try {
    hooks.afterCopy?.(targetPath);
    return verifyCopy(targetPath, sourceVersion, track);
  } catch (err) {
    rmSync(targetPath, { force: true });
    throw err;
  }
}

function verifyCopy(targetPath: string, sourceVersion: number, track: SnapshotTrack): SnapshotInfo {
  const migrationsDir = track.migrationsDir ?? engineMigrationsDir;
  const countedTables = track.countedTables ?? ENGINE_COUNTED_TABLES;
  let copy: Database.Database;
  try {
    copy = new Database(targetPath, { readonly: true, fileMustExist: true });
  } catch (err) {
    throw new SnapshotVerifyError(`copy cannot be opened: ${(err as Error).message}`);
  }
  try {
    let integrity: unknown;
    try {
      integrity = copy.pragma("integrity_check", { simple: true });
    } catch (err) {
      throw new SnapshotVerifyError(`integrity_check failed: ${(err as Error).message}`);
    }
    if (integrity !== "ok") throw new SnapshotVerifyError(`integrity_check: ${String(integrity)}`);
    const userVersion = copy.pragma("user_version", { simple: true }) as number;
    if (userVersion !== sourceVersion) {
      throw new SnapshotVerifyError(`user_version ${userVersion} differs from the source's ${sourceVersion}`);
    }
    if (userVersion > migrationCount(migrationsDir)) {
      throw new SnapshotVerifyError(`user_version ${userVersion} is newer than the code (${migrationCount(migrationsDir)} migrations)`);
    }
    const counts: Record<string, number> = {};
    for (const table of countedTables) {
      try {
        counts[table] = (copy.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
      } catch {
        // A table of a later migration does not exist at a lower user_version.
      }
    }
    return { userVersion, bytes: statSync(targetPath).size, counts };
  } finally {
    copy.close();
  }
}
