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
  filterStatus: FilterStatus;
}

export interface ItemStore {
  insertItem(item: NewItem): boolean;
  knownIds(ids: string[]): Set<string>;
  pendingIds(sourceId: string): string[];
  resolvePending(id: string, durationSec: number | null, status: FilterStatus): void;
  inTransaction<T>(fn: () => T): T;
}

export function createItemStore(db: Db): ItemStore {
  const insert = db.prepare(
    `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, duration_sec, filter_status)
     VALUES (@id, @sourceId, @title, @url, @publishedAt, @seenAt, @kind, @durationSec, @filterStatus)
     ON CONFLICT(id) DO NOTHING`,
  );
  const pending = db.prepare(
    "SELECT id FROM items WHERE source_id = ? AND filter_status = 'pending' ORDER BY id",
  );
  const resolve = db.prepare(
    "UPDATE items SET duration_sec = ?, filter_status = ? WHERE id = ? AND filter_status = 'pending'",
  );

  return {
    insertItem: (item) => insert.run(item).changes > 0,
    knownIds(ids) {
      const known = new Set<string>();
      const lookup = db.prepare("SELECT id FROM items WHERE id = ?");
      for (const id of ids) if (lookup.get(id)) known.add(id);
      return known;
    },
    pendingIds: (sourceId) => (pending.all(sourceId) as { id: string }[]).map((r) => r.id),
    resolvePending(id, durationSec, status) {
      resolve.run(durationSec, status, id);
    },
    inTransaction: (fn) => db.transaction(fn)(),
  };
}
