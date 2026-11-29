import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Db } from "./open";

export const RUNS_KEEP = 100;

export type RunMode = "daily" | "friday" | "check" | "backup";

/**
 * The two digest slots share the `friday` mode: `runs.db` has no `tuesday` value (its CHECK, and a new value would break the
 * previous image's `record-run` and both portals' exact-track reader), so a Tuesday run is a `friday` row that started
 * on Warsaw Tuesday to Thursday. The wrapper's two weekday gates make the split exact.
 */
export type DigestSlot = "tuesday" | "friday";

const WARSAW_WEEKDAY = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Warsaw", weekday: "short" });

/** The slot of a `friday`-mode row by the Warsaw weekday of its `startedAt` (Tuesday to Thursday is the Tuesday slot). */
export function slotOf(startedAt: string): DigestSlot {
  const t = Date.parse(startedAt);
  if (Number.isNaN(t)) return "friday";
  const wd = WARSAW_WEEKDAY.format(new Date(t));
  return wd === "Tue" || wd === "Wed" || wd === "Thu" ? "tuesday" : "friday";
}

export interface RunStep {
  name: string;
  exit: number;
  seconds: number;
  skipped: boolean;
}

export interface RunRecord {
  mode: RunMode;
  /** ISO UTC. */
  startedAt: string;
  endedAt: string;
  exit: number;
  /** The daily alert decision; null for modes that make none. */
  alert: boolean | null;
  reasons: string[];
  appTag: string | null;
  steps: RunStep[];
}

/** `<root>/data/runs.db`: its own file and track, never `ai-digest.db` (the previous image never opens it). */
export const runsDbPath = (root: string): string => join(root, "data", "runs.db");

/** The runs migration track, resolved from this module so a traced standalone copy finds it too. */
export const runsMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "runs-migrations");

interface RunRow {
  id: number;
  mode: RunMode;
  started_at: string;
  ended_at: string;
  exit: number;
  alert: number | null;
  reasons: string;
  app_tag: string | null;
}

export function createRunStore(db: Db) {
  const insertRun = db.prepare(
    "INSERT INTO runs (mode, started_at, ended_at, exit, alert, reasons, app_tag) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  const insertStep = db.prepare(
    "INSERT INTO run_steps (run_id, seq, name, exit, seconds, skipped) VALUES (?, ?, ?, ?, ?, ?)",
  );
  // Per mode: the newest `keep` rows survive; steps go with their run (ON DELETE CASCADE).
  const prune = db.prepare(
    `DELETE FROM runs WHERE mode = ? AND id NOT IN
       (SELECT id FROM runs WHERE mode = ? ORDER BY started_at DESC, id DESC LIMIT ?)`,
  );
  const newest = db.prepare(
    `SELECT * FROM runs r WHERE id = (SELECT id FROM runs WHERE mode = r.mode ORDER BY started_at DESC, id DESC LIMIT 1)`,
  );
  const stepsOf = db.prepare("SELECT name, exit, seconds, skipped FROM run_steps WHERE run_id = ? ORDER BY seq");

  const fridayRows = db.prepare("SELECT * FROM runs WHERE mode = 'friday' ORDER BY started_at DESC, id DESC");
  const toRecord = (r: RunRow): RunRecord => {
    const steps = (stepsOf.all(r.id) as { name: string; exit: number; seconds: number; skipped: number }[]).map((s) => ({
      name: s.name,
      exit: s.exit,
      seconds: s.seconds,
      skipped: s.skipped === 1,
    }));
    return {
      mode: r.mode,
      startedAt: r.started_at,
      endedAt: r.ended_at,
      exit: r.exit,
      alert: r.alert === null ? null : r.alert === 1,
      reasons: r.reasons === "" ? [] : r.reasons.split(","),
      appTag: r.app_tag,
      steps,
    };
  };

  return {
    /** One synchronous transaction: the run, its steps, then the per-mode prune. */
    record(run: RunRecord, keep: number = RUNS_KEEP): void {
      db.transaction(() => {
        const id = insertRun.run(
          run.mode,
          run.startedAt,
          run.endedAt,
          run.exit,
          run.alert === null ? null : run.alert ? 1 : 0,
          run.reasons.join(","),
          run.appTag,
        ).lastInsertRowid;
        run.steps.forEach((s, i) => insertStep.run(id, i + 1, s.name, s.exit, s.seconds, s.skipped ? 1 : 0));
        // Both digest slots record as `friday`, so that mode keeps twice the history.
        prune.run(run.mode, run.mode, run.mode === "friday" ? keep * 2 : keep);
      }).immediate();
    },

    /** The newest `friday`-mode row of each digest slot (Warsaw weekday of `startedAt`), `latestByMode`'s SQL untouched. */
    latestDigestSlots(): Partial<Record<DigestSlot, RunRecord>> {
      const out: Partial<Record<DigestSlot, RunRecord>> = {};
      for (const r of fridayRows.iterate() as Iterable<RunRow>) {
        const slot = slotOf(r.started_at);
        if (out[slot] === undefined) out[slot] = toRecord(r);
        if (out.tuesday !== undefined && out.friday !== undefined) break;
      }
      return out;
    },

    /** The newest run of each mode that has one, with its ordered steps. */
    latestByMode(): Partial<Record<RunMode, RunRecord>> {
      const out: Partial<Record<RunMode, RunRecord>> = {};
      for (const r of newest.all() as RunRow[]) out[r.mode] = toRecord(r);
      return out;
    },
  };
}
