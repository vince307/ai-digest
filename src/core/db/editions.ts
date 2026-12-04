import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { engineRoot } from "../status/engine-root";
import type { BeginSendResult } from "./digests";
import { openDatabase, type Db } from "./open";
import { readOnlyHandle, withReadPass } from "./read-only";

type Env = Record<string, string | undefined>;

/** The editions migration track, resolved from this module so a traced standalone copy finds it too. */
export const editionsMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "editions-migrations");

export interface EditionRow {
  label: string;
  week: string;
  slot: 2 | 5;
  path: string;
  createdAt: string;
  builtAt: string;
  sendStartedAt: string | null;
  sentAt: string | null;
}
export type EditionsRead<T> = { ok: true; value: T } | { ok: false; state: "none" | "busy" | "unavailable"; code?: string };

export interface EditionStore {
  edition(label: string): EditionRow | undefined;
  editionsOfWeek(week: string): EditionRow[];
  latest(): EditionRow | undefined;
  /** Newest edition (by label) whose `sent_at` is set. */
  latestSent(): EditionRow | undefined;
  /** Whether any Tuesday-slot edition exists (the dashboard's next-digest tile announces Tuesday only then). */
  hasTuesday(): boolean;
  attributions(week: string): Record<string, string>;
  saveBuilt(label: string, path: string, now: Date): void;
  attribute(label: string, itemIds: string[], now: Date): void;
  /** `saveBuilt` and `attribute` in one `editions.db` transaction: a fault part-way leaves neither (impl-review). */
  recordBuild(label: string, path: string, itemIds: string[], now: Date): void;
  beginSend(label: string, at: Date, mode: "auto" | "explicit"): BeginSendResult;
  markSent(label: string, at: Date): void;
  restoreSendStarted(label: string, previous: string | null): void;
  unsentBefore(label: string): string[];
  /** Latest `built_at` among editions with a label before `label`, or null. */
  previousBuiltAt(label: string): string | null;
}

export function editionsDbPath(root: string): string {
  return join(root, "data", "editions.db");
}

const handles = new Map<string, Db>();

/** The writer's handle: creates and migrates `editions.db` on first use. */
export function openEditionsWriter(root: string): Db {
  const path = editionsDbPath(root);
  let db = handles.get(path);
  if (!db) {
    db = openDatabase(path, editionsMigrationsDir);
    handles.set(path, db);
  }
  return db;
}

export function closeEditionsDbs(): void {
  for (const db of handles.values()) db.close();
  handles.clear();
}

/** One read-only pass over an existing `editions.db`: absent is `none`, busy `busy`, any other fault `unavailable`. Never creates or migrates. */
export function withEditionsRead<T>(env: Env, fn: (db: Db) => T): EditionsRead<T> {
  const root = engineRoot(env);
  if (root === null) return { ok: false, state: "unavailable" };
  const path = editionsDbPath(root);
  if (!existsSync(path)) return { ok: false, state: "none" };
  const handle = readOnlyHandle(path, editionsMigrationsDir, { env });
  if (!handle.ok) return { ok: false, state: handle.state, code: handle.code };
  const pass = withReadPass(handle, fn, { head: "editions_db=error" });
  return pass.ok ? { ok: true, value: pass.value } : { ok: false, state: pass.state, code: pass.code };
}

interface Row {
  label: string;
  week: string;
  slot: 2 | 5;
  path: string;
  created_at: string;
  built_at: string;
  send_started_at: string | null;
  sent_at: string | null;
}
const COLS = "label, week, slot, path, created_at, built_at, send_started_at, sent_at";
const toRow = (r: Row): EditionRow => ({
  label: r.label,
  week: r.week,
  slot: r.slot,
  path: r.path,
  createdAt: r.created_at,
  builtAt: r.built_at,
  sendStartedAt: r.send_started_at,
  sentAt: r.sent_at,
});

/** The edition reads and writes over one handle (a read-only pass or the writer's). Statements are prepared lazily so a read pass never needs a writable table. */
export function createEditionStore(db: Db): EditionStore {
  const one = (label: string) => db.prepare(`SELECT ${COLS} FROM editions WHERE label = ?`).get(label) as Row | undefined;
  const store: EditionStore = {
    edition(label) {
      const r = one(label);
      return r ? toRow(r) : undefined;
    },
    editionsOfWeek(week) {
      return (db.prepare(`SELECT ${COLS} FROM editions WHERE week = ? ORDER BY label`).all(week) as Row[]).map(toRow);
    },
    latest() {
      const r = db.prepare(`SELECT ${COLS} FROM editions ORDER BY label DESC LIMIT 1`).get() as Row | undefined;
      return r ? toRow(r) : undefined;
    },
    latestSent() {
      const r = db.prepare(`SELECT ${COLS} FROM editions WHERE sent_at IS NOT NULL ORDER BY label DESC LIMIT 1`).get() as Row | undefined;
      return r ? toRow(r) : undefined;
    },
    hasTuesday() {
      return db.prepare("SELECT 1 FROM editions WHERE slot = 2 LIMIT 1").get() !== undefined;
    },
    attributions(week) {
      const rows = db
        .prepare("SELECT i.item_id AS item_id, i.edition AS edition FROM edition_items i JOIN editions e ON e.label = i.edition WHERE e.week = ?")
        .all(week) as { item_id: string; edition: string }[];
      return Object.fromEntries(rows.map((r) => [r.item_id, r.edition]));
    },
    saveBuilt(label, path, now) {
      const iso = now.toISOString();
      db.prepare(
        `INSERT INTO editions (label, week, slot, path, created_at, built_at)
         VALUES (@label, substr(@label, 1, 8), CAST(substr(@label, 10, 1) AS INTEGER), @path, @iso, @iso)
         ON CONFLICT (label) DO UPDATE SET built_at = excluded.built_at`,
      ).run({ label, path, iso });
    },
    attribute(label, itemIds, now) {
      const insert = db.prepare("INSERT INTO edition_items (item_id, edition, added_at) VALUES (?, ?, ?) ON CONFLICT (item_id) DO NOTHING");
      for (const id of itemIds) insert.run(id, label, now.toISOString());
    },
    recordBuild(label, path, itemIds, now) {
      db.transaction(() => {
        store.saveBuilt(label, path, now);
        store.attribute(label, itemIds, now);
      })();
    },
    beginSend(label, at, mode) {
      return db
        .transaction((): BeginSendResult => {
          const row = one(label);
          if (!row) return { state: "missing", previous: null };
          const previous = row.send_started_at;
          if (mode === "auto") {
            if (row.sent_at != null) return { state: "sent", previous };
            if (previous != null) return { state: "uncertain", previous };
          }
          db.prepare("UPDATE editions SET send_started_at = ? WHERE label = ?").run(at.toISOString(), label);
          return { state: "fresh", previous };
        })
        .immediate();
    },
    markSent(label, at) {
      db.prepare("UPDATE editions SET sent_at = ? WHERE label = ?").run(at.toISOString(), label);
    },
    restoreSendStarted(label, previous) {
      db.prepare("UPDATE editions SET send_started_at = ? WHERE label = ?").run(previous, label);
    },
    previousBuiltAt(label) {
      return (db.prepare("SELECT max(built_at) AS b FROM editions WHERE label < ?").get(label) as { b: string | null }).b;
    },
    unsentBefore(label) {
      return (db.prepare("SELECT label FROM editions WHERE label < ? AND sent_at IS NULL ORDER BY label").all(label) as { label: string }[]).map((r) => r.label);
    },
  };
  return store;
}
