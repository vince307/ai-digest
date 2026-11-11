import type { TranscriptAttempt, TranscriptStatus } from "../transcripts/types";
import { ATTEMPT_LIMIT } from "./attempts";
import type { Db } from "./open";

export interface WaitingVideo {
  id: string;
  title: string;
  publishedAt: string;
  audioLanguage: string | null;
  /** When the video was collected (`items.seen_at`); the batch counts a failure of one waiting >= STUCK_AFTER_MS at once. */
  waitingSince: string;
}

export interface TranscriptRow {
  itemId: string;
  status: TranscriptStatus;
  attempts: number;
  lastAttemptAt: string;
  mechanism: "primary" | "fallback" | null;
  language: string | null;
  trackKind: "manual" | "asr" | null;
  text: string | null;
  chars: number | null;
  detail: string | null;
}

export interface TranscriptStore {
  /** Records one attempt (spends it unless `count: false`, which stores the result only); returns false (and changes nothing) when the row is already `ok`. */
  recordAttempt(itemId: string, attempt: TranscriptAttempt, at: string, opts?: { count?: boolean }): boolean;
  /** Adds one attempt to a row that is still blocked/error; returns the new count, or undefined for any other row. */
  countAttempt(itemId: string): number | undefined;
  get(itemId: string): TranscriptRow | undefined;
  /** Accepted videos still needing a transcript: no row, blocked/error below ATTEMPT_LIMIT (an uncounted result leaves attempts unchanged), or no_captions younger than 48 h; fewest attempts first. */
  waitingVideos(now: Date): WaitingVideo[];
  findVideo(id: string): WaitingVideo | undefined;
  /** Accepted videos whose transcript failed (blocked/error) ATTEMPT_LIMIT times: no longer retried. */
  countExhausted(): number;
}

export const NO_CAPTIONS_WINDOW_MS = 48 * 3600_000;

export function createTranscriptStore(db: Db): TranscriptStore {
  const upsert = db.prepare(
    `INSERT INTO transcripts (item_id, status, attempts, last_attempt_at, mechanism, language, track_kind, text, chars, detail)
     VALUES (@itemId, @status, @initial, @at, @mechanism, @language, @trackKind, @text, @chars, @detail)
     ON CONFLICT(item_id) DO UPDATE SET
       status = excluded.status,
       attempts = transcripts.attempts + @step,
       last_attempt_at = excluded.last_attempt_at,
       mechanism = excluded.mechanism,
       language = excluded.language,
       track_kind = excluded.track_kind,
       text = excluded.text,
       chars = excluded.chars,
       detail = excluded.detail
     WHERE transcripts.status <> 'ok'`,
  );
  const countRow = db.prepare(
    `UPDATE transcripts SET attempts = attempts + 1
     WHERE item_id = ? AND status IN ('blocked', 'error') RETURNING attempts`,
  );
  const get = db.prepare(
    `SELECT item_id AS itemId, status, attempts, last_attempt_at AS lastAttemptAt, mechanism, language,
            track_kind AS trackKind, text, chars, detail
     FROM transcripts WHERE item_id = ?`,
  );
  const waiting = db.prepare(
    `SELECT i.id, i.title, i.published_at AS publishedAt, i.audio_language AS audioLanguage, i.seen_at AS waitingSince
     FROM items i LEFT JOIN transcripts t ON t.item_id = i.id
     WHERE i.kind = 'video' AND i.filter_status = 'accepted'
       AND (t.item_id IS NULL
            OR (t.status IN ('blocked', 'error') AND t.attempts < @limit)
            OR (t.status = 'no_captions' AND julianday(i.published_at) > julianday(@cutoff)))
     ORDER BY COALESCE(t.attempts, 0), i.published_at, i.id`,
  );
  const exhausted = db.prepare(
    `SELECT count(*) AS n FROM items i JOIN transcripts t ON t.item_id = i.id
     WHERE i.kind = 'video' AND i.filter_status = 'accepted'
       AND t.status IN ('blocked', 'error') AND t.attempts >= ?`,
  );
  const find = db.prepare(
    `SELECT id, title, published_at AS publishedAt, audio_language AS audioLanguage, seen_at AS waitingSince
     FROM items WHERE id = ? AND kind = 'video' AND filter_status = 'accepted'`,
  );

  return {
    countAttempt: (itemId) =>
      (countRow.get(itemId) as { attempts: number } | undefined)?.attempts,
    recordAttempt: (itemId, a, at, opts) =>
      upsert.run({
        itemId,
        initial: opts?.count === false ? 0 : 1,
        step: opts?.count === false ? 0 : 1,
        status: a.status,
        at,
        mechanism: a.mechanism ?? null,
        language: a.language ?? null,
        trackKind: a.trackKind ?? null,
        text: a.text ?? null,
        chars: a.chars ?? null,
        detail: a.detail ?? null,
      }).changes > 0,
    get: (itemId) => get.get(itemId) as TranscriptRow | undefined,
    waitingVideos: (now) =>
      waiting.all({
        cutoff: new Date(now.getTime() - NO_CAPTIONS_WINDOW_MS).toISOString(),
        limit: ATTEMPT_LIMIT,
      }) as WaitingVideo[],
    findVideo: (id) => find.get(id) as WaitingVideo | undefined,
    countExhausted: () => (exhausted.get(ATTEMPT_LIMIT) as { n: number }).n,
  };
}
