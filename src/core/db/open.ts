import Database from "better-sqlite3";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type Db = Database.Database;

const MIGRATION_NAME = /^(\d{4})_[a-z0-9_]+\.sql$/;

const defaultMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "migrations");

/** Number of migration files the code ships (the highest `user_version` this code accepts). */
export function migrationCount(migrationsDir: string = defaultMigrationsDir): number {
  return readdirSync(/*turbopackIgnore: true*/ migrationsDir).filter((f) => f.endsWith(".sql")).length;
}

/** Applies pending `NNNN_name.sql` files; returns how many were applied. */
export function migrate(db: Db, migrationsDir: string = defaultMigrationsDir): number {
  const files = readdirSync(/*turbopackIgnore: true*/ migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  files.forEach((file, index) => {
    const match = MIGRATION_NAME.exec(file);
    if (!match) throw new Error(`bad migration file name: ${file}`);
    if (Number(match[1]) !== index + 1) {
      throw new Error(`migration gap: expected ${String(index + 1).padStart(4, "0")}, found ${file}`);
    }
  });

  const current = db.pragma("user_version", { simple: true }) as number;
  if (current > files.length) {
    throw new Error(`database version ${current} is newer than the code (${files.length} migrations)`);
  }

  let applied = 0;
  for (let i = current; i < files.length; i++) {
    const sql = readFileSync(/*turbopackIgnore: true*/ `${migrationsDir}/${files[i]}`, "utf8");
    db.transaction(() => {
      db.exec(sql);
      db.pragma(`user_version = ${i + 1}`);
    })();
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
