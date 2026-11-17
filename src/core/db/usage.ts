import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { engineRoot } from "../status/engine-root";
import { openDatabase, type Db } from "./open";
import { warsawMidnight } from "../usage/warsaw-day";
import type { CallOutcome, CallUsage } from "../usage/extract";

type Env = Record<string, string | undefined>;

export const usageMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "usage-migrations");
export type UsageSource = "summarise" | "summarise_post" | "chat" | "share" | "preview";
export interface CallRow extends CallUsage {
  source: UsageSource;
  outcome: CallOutcome;
  itemId?: string | null;
  threadId?: number | null;
  messageId?: number | null;
  shareId?: number | null;
  previewId?: number | null;
  turnId?: string | null;
  attempt?: number | null;
  promptSha256?: string | null;
}
export interface Totals {
  tokens: number;
  costUsd: number;
  calls: number;
  unmeasured: number;
}

export function usageDbPath(env: Env): string | null {
  const root = engineRoot(env);
  return root === null ? null : join(root, "data", "usage.db");
}
// One read-write handle per path per process (migrated on first open).
const handles = new Map<string, Db>();

function handle(path: string): Db {
  let db = handles.get(path);
  if (!db) {
    db = openDatabase(path, usageMigrationsDir);
    handles.set(path, db);
  }
  return db;
}

/** Closes every cached handle (tests, shutdown). */
export function closeUsageDbs(): void {
  for (const db of handles.values()) db.close();
  handles.clear();
}

/** A reader's handle: only for an existing file, so nothing but `recordCall` creates `usage.db`. */
function readHandle(env: Env): Db | null {
  const path = usageDbPath(env);
  if (path === null || !existsSync(path)) return null;
  return handle(path);
}

function writeHandle(env: Env): Db {
  const path = usageDbPath(env);
  if (path === null) throw new Error("no engine root configured");
  return handle(path);
}

const ZERO = (): Totals => ({ tokens: 0, costUsd: 0, calls: 0, unmeasured: 0 });
const TOKENS = "COALESCE(input_tokens,0)+COALESCE(output_tokens,0)+COALESCE(cache_read_tokens,0)+COALESCE(cache_creation_tokens,0)";
const AGG = `COUNT(*) AS calls, COALESCE(SUM(${TOKENS}),0) AS tokens, COALESCE(SUM(cost_usd),0) AS cost, COALESCE(SUM(measured = 'none'),0) AS unmeasured`;
interface AggRow {
  calls: number;
  tokens: number;
  cost: number;
  unmeasured: number;
}
const toTotals = (r: AggRow): Totals => ({ tokens: r.tokens, costUsd: r.cost, calls: r.calls, unmeasured: r.unmeasured });

/** One synchronous INSERT; `at` is the call's end (`now`). Creates the file when absent. */
export function recordCall(env: Env, row: CallRow, now: Date): void {
  writeHandle(env)
    .prepare(
      `INSERT INTO calls (at, source, item_id, thread_id, message_id, share_id, preview_id, turn_id, attempt, model, outcome, subtype, is_error, measured,
        input_tokens, output_tokens, cache_read_tokens, cache_creation_tokens, cost_usd, num_turns, duration_ms, prompt_sha256)
       VALUES (@at, @source, @itemId, @threadId, @messageId, @shareId, @previewId, @turnId, @attempt, @model, @outcome, @subtype, @isError, @measured,
        @input, @output, @cacheRead, @cacheCreation, @costUsd, @numTurns, @durationMs, @promptSha256)`,
    )
    .run({
      at: now.toISOString(),
      source: row.source,
      itemId: row.itemId ?? null,
      threadId: row.threadId ?? null,
      messageId: row.messageId ?? null,
      shareId: row.shareId ?? null,
      previewId: row.previewId ?? null,
      turnId: row.turnId ?? null,
      attempt: row.attempt ?? null,
      model: row.model,
      outcome: row.outcome,
      subtype: row.subtype,
      isError: row.isError === null ? null : row.isError ? 1 : 0,
      measured: row.measured,
      input: row.input,
      output: row.output,
      cacheRead: row.cacheRead,
      cacheCreation: row.cacheCreation,
      costUsd: row.costUsd,
      numTurns: row.numTurns,
      durationMs: row.durationMs,
      promptSha256: row.promptSha256 ?? null,
    });
}

/** Totals of the given sources from `since` on. An absent file gives zeros; a fault throws (fail closed). */
export function sumTokensSince(env: Env, since: Date, sources: UsageSource[]): Totals {
  const db = readHandle(env);
  if (db === null || sources.length === 0) return ZERO();
  const marks = sources.map(() => "?").join(",");
  return toTotals(db.prepare(`SELECT ${AGG} FROM calls WHERE at >= ? AND source IN (${marks})`).get(since.toISOString(), ...sources) as AggRow);
}

/** Totals of one chat thread (source `chat` only). */
export function sumThreadTokens(env: Env, threadId: number): Totals {
  const db = readHandle(env);
  if (db === null) return ZERO();
  return toTotals(db.prepare(`SELECT ${AGG} FROM calls WHERE source = 'chat' AND thread_id = ?`).get(threadId) as AggRow);
}

/** `today`: chat, share and preview since the latest Warsaw midnight; `bySource`: the last seven days per source. */
export function usageReport(env: Env, now: Date): { today: Totals; bySource: Record<string, Totals> } {
  const db = readHandle(env);
  if (db === null) return { today: ZERO(), bySource: {} };
  const today = sumTokensSince(env, warsawMidnight(now), ["chat", "share", "preview"]);
  const since = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const rows = db.prepare(`SELECT source, ${AGG} FROM calls WHERE at >= ? GROUP BY source`).all(since) as (AggRow & { source: string })[];
  const bySource: Record<string, Totals> = {};
  for (const r of rows) bySource[r.source] = toTotals(r);
  return { today, bySource };
}
