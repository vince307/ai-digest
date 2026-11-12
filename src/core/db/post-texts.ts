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
}

/** Store of the `post_texts` table (migration 0007): the text a post is summarised from. */
export function createPostTextStore(db: Db): PostTextStore {
  const insert = db.prepare(
    `INSERT INTO post_texts (item_id, origin, complete, text, chars, fetched_at, detail)
     VALUES (@itemId, @origin, @complete, @text, @chars, @fetchedAt, @detail)
     ON CONFLICT(item_id) DO NOTHING`,
  );
  return {
    insert: (row) => {
      insert.run({ ...row, complete: row.complete ? 1 : 0, chars: row.text.length });
    },
  };
}
