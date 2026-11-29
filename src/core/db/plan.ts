import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { engineRoot } from "../status/engine-root";
import type { PlanReading, PlanWindow } from "../usage/plan";
import { openDatabase, type Db } from "./open";
import { readOnlyHandle, withReadPass } from "./read-only";
import type { UsageSource } from "./usage";

type Env = Record<string, string | undefined>;

export const planMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "plan-migrations");
/** Rows older than this are deleted by the next write. */
const RETAIN_MS = 35 * 86_400_000;

export interface StoredPlanReading {
  window: PlanWindow;
  utilization: number;
  resetsAt: Date;
  observedAt: Date;
  source: string;
  status: string | null;
  origin: string;
}
/** `code` is the store's own fault word (`SQLITE_BUSY`, `DB_TOO_NEW`, …) when there is one; `none` has none. */
export type PlanRead<T> = { ok: true; value: T } | { ok: false; state: "none" | "busy" | "unavailable"; code?: string };

/** Same resolver as `usageDbPath`: the portal reads `AI_DIGEST_ENGINE_ROOT`, the CLI `AI_DIGEST_ROOT`. */
export function planDbPath(env: Env): string | null {
  const root = engineRoot(env);
  return root === null ? null : join(root, "data", "plan.db");
}

// One read-write handle per path per process (migrated on first open); only the writer creates the file.
const handles = new Map<string, Db>();

function writeHandle(env: Env): Db {
  const path = planDbPath(env);
  if (path === null) throw new Error("no engine root configured");
  let db = handles.get(path);
  if (!db) {
    db = openDatabase(path, planMigrationsDir);
    handles.set(path, db);
  }
  return db;
}

/** Closes every cached handle (tests, shutdown). */
export function closePlanDbs(): void {
  for (const db of handles.values()) db.close();
  handles.clear();
}

/** Stores the readings of one call in one transaction and prunes old rows; returns the rows written. Creates the file. */
export function recordPlanReadings(env: Env, readings: PlanReading[], source: UsageSource, now: Date): number {
  if (readings.length === 0) return 0;
  const db = writeHandle(env);
  const insert = db.prepare(
    "INSERT INTO readings (observed_at, source, window, utilization, resets_at, status, origin) VALUES (@at, @source, @window, @utilization, @resetsAt, @status, @origin)",
  );
  db.transaction(() => {
    for (const r of readings) {
      insert.run({ at: now.toISOString(), source, window: r.window, utilization: r.utilization, resetsAt: r.resetsAt.toISOString(), status: r.status, origin: r.origin });
    }
    db.prepare("DELETE FROM readings WHERE observed_at < ?").run(new Date(now.getTime() - RETAIN_MS).toISOString());
  })();
  return readings.length;
}

/** One read-only pass over an existing `plan.db`: absent is `none`, busy is `busy`, any other fault `unavailable`. Never creates or migrates. */
export function withPlanRead<T>(env: Env, fn: (db: Db) => T): PlanRead<T> {
  const path = planDbPath(env);
  if (path === null) return { ok: false, state: "unavailable" };
  if (!existsSync(path)) return { ok: false, state: "none" };
  const handle = readOnlyHandle(path, planMigrationsDir, { env });
  if (!handle.ok) return { ok: false, state: handle.state, code: handle.code };
  const pass = withReadPass(handle, fn, { head: "plan_db=error" });
  return pass.ok ? { ok: true, value: pass.value } : { ok: false, state: pass.state, code: pass.code };
}

interface Row {
  window: PlanWindow;
  utilization: number;
  resets_at: string;
  observed_at: string;
  source: string;
  status: string | null;
  origin: string;
}

/** The newest reading per window across all sources (greatest `observed_at`, ties by insert order). */
export function latestPlanReadings(db: Db): Partial<Record<PlanWindow, StoredPlanReading>> {
  const rows = db
    .prepare(
      `SELECT r.window, r.utilization, r.resets_at, r.observed_at, r.source, r.status, r.origin FROM readings r
       WHERE r.id = (SELECT id FROM readings WHERE window = r.window ORDER BY observed_at DESC, id DESC LIMIT 1)`,
    )
    .all() as Row[];
  const out: Partial<Record<PlanWindow, StoredPlanReading>> = {};
  for (const r of rows) {
    out[r.window] = { window: r.window, utilization: r.utilization, resetsAt: new Date(r.resets_at), observedAt: new Date(r.observed_at), source: r.source, status: r.status, origin: r.origin };
  }
  return out;
}
