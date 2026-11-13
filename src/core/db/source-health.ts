import { scrubUserinfo } from "../transcripts/types";
import type { Db } from "./open";

export interface SourceCheck {
  source: string;
  kind: "youtube" | "blog";
  problem: "failed" | "empty" | null;
  reason: string | null;
}

export interface FailingSource {
  source: string;
  kind: "youtube" | "blog";
  problem: "failed" | "empty";
  since: string;
}

export interface SourceHealthRow {
  source: string;
  kind: "youtube" | "blog";
  lastCheckedAt: string;
  lastOkAt: string | null;
  problem: "failed" | "empty" | null;
  problemSince: string | null;
  lastReason: string | null;
}

export interface SourceHealthStore {
  /** Every stored row (the last `fetch` outcome per source). */
  list(): SourceHealthRow[];
  /** Sources that failed or answered empty on every check since `prev` (the previous digest's `built_at`). */
  failing(prev: string | null): FailingSource[];
  /** Upserts every check and drops the rows of sources not in `checks`, in one transaction. */
  record(checks: SourceCheck[], now: string): void;
}

/** Store of the `source_health` table (migration 0008): the outcome of the last `fetch` per source. */
export function createSourceHealthStore(db: Db): SourceHealthStore {
  const upsert = db.prepare(
    `INSERT INTO source_health (source, kind, last_checked_at, last_ok_at, problem, problem_since, last_reason)
     VALUES (@source, @kind, @now, @lastOk, @problem, @since, @reason)
     ON CONFLICT(source) DO UPDATE SET
       kind = excluded.kind,
       last_checked_at = excluded.last_checked_at,
       last_ok_at = CASE WHEN excluded.problem IS NULL THEN excluded.last_checked_at ELSE source_health.last_ok_at END,
       problem = excluded.problem,
       problem_since = CASE WHEN excluded.problem IS NULL THEN NULL
                            ELSE COALESCE(source_health.problem_since, excluded.problem_since) END,
       last_reason = excluded.last_reason`,
  );
  const sources = db.prepare("SELECT source FROM source_health").pluck();
  const remove = db.prepare("DELETE FROM source_health WHERE source = ?");
  const run = db.transaction((checks: SourceCheck[], now: string) => {
    for (const c of checks) {
      upsert.run({
        source: c.source,
        kind: c.kind,
        now,
        lastOk: c.problem === null ? now : null,
        problem: c.problem,
        since: c.problem === null ? null : now,
        reason: c.reason === null ? null : scrubUserinfo(c.reason),
      });
    }
    const keep = new Set(checks.map((c) => c.source));
    for (const source of sources.all() as string[]) if (!keep.has(source)) remove.run(source);
  });
  const failingSince = db.prepare(
    `SELECT source, kind, problem, problem_since AS since FROM source_health
     WHERE problem IS NOT NULL AND last_checked_at > @prev AND (last_ok_at IS NULL OR last_ok_at <= @prev)
     ORDER BY problem_since, source`,
  );
  const neverOk = db.prepare(
    `SELECT source, kind, problem, problem_since AS since FROM source_health
     WHERE problem IS NOT NULL AND last_ok_at IS NULL ORDER BY problem_since, source`,
  );
  const all = db.prepare(
    `SELECT source, kind, last_checked_at AS lastCheckedAt, last_ok_at AS lastOkAt, problem,
            problem_since AS problemSince, last_reason AS lastReason
     FROM source_health ORDER BY source`,
  );
  return {
    list: () => all.all() as SourceHealthRow[],
    failing: (prev) => (prev === null ? neverOk.all() : failingSince.all({ prev })) as FailingSource[],
    record: (checks, now) => run(checks, now),
  };
}
