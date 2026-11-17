import type { Db } from "./open";

/** One accepted item with everything the classifiers need; never a transcript or post text. */
export interface BrowseRow {
  id: string;
  kind: "video" | "post";
  sourceId: string;
  title: string;
  url: string;
  publishedAt: string;
  durationSec: number | null;
  filterStatus: string;
  tStatus: string | null;
  tAttempts: number | null;
  sAttempts: number | null;
  json: string | null;
  /** `post_texts.item_id` when the post has a stored text. */
  hasText: string | null;
  /** `post_texts.complete`: 1, 0, or null without a text. */
  textComplete: 0 | 1 | null;
  week: string | null;
  ncYoung: 0 | 1;
}

export interface ItemBrowseStore {
  /** Every accepted item; `cutoff` is the ISO instant before which a no-captions video is no longer young. */
  rows(cutoff: string): BrowseRow[];
  row(id: string, cutoff: string): BrowseRow | undefined;
  /** Claimed items per digest week, newest week first. */
  weeks(): { week: string; count: number }[];
}

/** Read side of the item list and detail (S-03): the only SQL of the slice, run through a read-only handle. */
export function createItemBrowseStore(db: Db): ItemBrowseStore {
  const select = `SELECT i.id, i.kind, i.source_id AS sourceId, i.title, i.url, i.published_at AS publishedAt,
            i.duration_sec AS durationSec, i.filter_status AS filterStatus,
            t.status AS tStatus, t.attempts AS tAttempts, f.attempts AS sAttempts, s.json,
            p.item_id AS hasText, p.complete AS textComplete, d.week,
            (julianday(i.published_at) > julianday(@cutoff)) AS ncYoung
     FROM items i
     LEFT JOIN transcripts t ON t.item_id = i.id
     LEFT JOIN summaries s ON s.item_id = i.id
     LEFT JOIN summary_failures f ON f.item_id = i.id
     LEFT JOIN post_texts p ON p.item_id = i.id
     LEFT JOIN digest_items d ON d.item_id = i.id
     WHERE i.filter_status = 'accepted'`;
  const all = db.prepare(select);
  const one = db.prepare(`${select} AND i.id = @id`);
  const weeks = db.prepare("SELECT week, count(*) AS count FROM digest_items GROUP BY week ORDER BY week DESC");
  return {
    rows: (cutoff) => all.all({ cutoff }) as BrowseRow[],
    row: (id, cutoff) => one.get({ cutoff, id }) as BrowseRow | undefined,
    weeks: () => weeks.all() as { week: string; count: number }[],
  };
}

export interface PreviewCandidate {
  id: string;
  title: string;
  publishedAt: string;
}

/**
 * Items a prompt preview can run on: accepted items of the kind with an `ok` transcript (video) or a stored post text
 * (post), newest first. Never a transcript or a text, never a write (S-07 picker).
 */
export function listPreviewCandidates(db: Db, kind: "video" | "post", limit: number): PreviewCandidate[] {
  const cap = Math.max(1, Math.min(100, Math.trunc(limit)));
  const sql =
    kind === "video"
      ? `SELECT i.id, i.title, i.published_at AS publishedAt FROM items i
         JOIN transcripts t ON t.item_id = i.id AND t.status = 'ok'
         WHERE i.filter_status = 'accepted' AND i.kind = 'video'
         ORDER BY i.published_at DESC, i.id LIMIT ?`
      : `SELECT i.id, i.title, i.published_at AS publishedAt FROM items i
         JOIN post_texts p ON p.item_id = i.id
         WHERE i.filter_status = 'accepted' AND i.kind = 'post'
         ORDER BY i.published_at DESC, i.id LIMIT ?`;
  return db.prepare(sql).all(cap) as PreviewCandidate[];
}
