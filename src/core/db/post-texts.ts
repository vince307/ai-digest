import type { Db } from "./open";

export interface PostTextRow {
  itemId: string;
  origin: "feed" | "page";
  complete: boolean;
  text: string;
  fetchedAt: string;
  detail: string | null;
}

export interface PostTextStore {
  insert(row: PostTextRow): void;
  get(itemId: string): PostTextRow | undefined;
}

/** Store of the `post_texts` table (migration 0007): the text a post is summarised from. */
export function createPostTextStore(db: Db): PostTextStore {
  const insert = db.prepare(
    `INSERT INTO post_texts (item_id, origin, complete, text, chars, fetched_at, detail)
     VALUES (@itemId, @origin, @complete, @text, @chars, @fetchedAt, @detail)
     ON CONFLICT(item_id) DO NOTHING`,
  );
  const get = db.prepare(
    `SELECT item_id AS itemId, origin, complete, text, fetched_at AS fetchedAt, detail FROM post_texts WHERE item_id = ?`,
  );
  return {
    get: (itemId) => {
      const r = get.get(itemId) as (Omit<PostTextRow, "complete"> & { complete: number }) | undefined;
      return r && { ...r, complete: r.complete === 1 };
    },
    insert: (row) => {
      insert.run({ ...row, complete: row.complete ? 1 : 0, chars: row.text.length });
    },
  };
}
