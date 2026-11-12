import type { Db } from "./open";

export type FilterStatus = "pending" | "accepted" | "too_short" | "too_old";

export interface NewItem {
  id: string;
  sourceId: string;
  title: string;
  url: string;
  publishedAt: string;
  seenAt: string;
  kind: "video" | "post";
  durationSec: number | null;
  audioLanguage: string | null;
  filterStatus: FilterStatus;
}

export interface ItemStore {
  insertItem(item: NewItem): boolean;
  knownIds(ids: string[]): Set<string>;
  /** True when any item (any status) carries this source id. */
  hasSource(sourceId: string): boolean;
  /** `built_at` of the most recently built digest, or null when none was built. */
  latestDigestBuiltAt(): string | null;
  pendingIds(sourceId: string): string[];
  resolvePending(id: string, durationSec: number | null, audioLanguage: string | null, status: FilterStatus): boolean;
  deletePending(id: string): boolean;
  inTransaction<T>(fn: () => T): T;
}

export function createItemStore(db: Db): ItemStore {
  const insert = db.prepare(
    `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, duration_sec, audio_language, filter_status)
     VALUES (@id, @sourceId, @title, @url, @publishedAt, @seenAt, @kind, @durationSec, @audioLanguage, @filterStatus)
     ON CONFLICT(id) DO NOTHING`,
  );
  const pending = db.prepare(
    "SELECT id FROM items WHERE source_id = ? AND filter_status = 'pending' ORDER BY id",
  );
  const resolve = db.prepare(
    "UPDATE items SET duration_sec = ?, audio_language = ?, filter_status = ? WHERE id = ? AND filter_status = 'pending'",
  );

  const remove = db.prepare("DELETE FROM items WHERE id = ? AND filter_status = 'pending'");

  const source = db.prepare("SELECT 1 FROM items WHERE source_id = ? LIMIT 1");
  const latestBuilt = db.prepare("SELECT max(built_at) AS built_at FROM digests");

  const known = db.prepare("SELECT id FROM items WHERE id IN (SELECT value FROM json_each(?))");

  return {
    insertItem: (item) => insert.run(item).changes > 0,
    knownIds(ids) {
      if (ids.length === 0) return new Set<string>();
      return new Set((known.all(JSON.stringify(ids)) as { id: string }[]).map((r) => r.id));
    },
    hasSource: (sourceId) => source.get(sourceId) !== undefined,
    latestDigestBuiltAt: () => (latestBuilt.get() as { built_at: string | null }).built_at,
    pendingIds: (sourceId) => (pending.all(sourceId) as { id: string }[]).map((r) => r.id),
    resolvePending(id, durationSec, audioLanguage, status) {
      return resolve.run(durationSec, audioLanguage, status, id).changes > 0;
    },
    deletePending: (id) => remove.run(id).changes > 0,
    inTransaction: (fn) => db.transaction(fn)(),
  };
}
