import type { Db } from "./open";
import type { Summary } from "../summarise/schema";
import { sanitizeDetail } from "../transcripts/types";
import { ATTEMPT_LIMIT } from "./attempts";
import { validateSummary } from "./digests";

export interface SummaryRow {
  itemId: string;
  summary: Summary;
  model: string;
  promptSha256: string;
  inputChars: number;
  trimmed: boolean;
  usage: unknown | null;
  costUsd: number | null;
  createdAt: string;
}
export interface SummaryCandidate {
  id: string;
  title: string;
  publishedAt: string;
  /** When the transcript was stored (`transcripts.last_attempt_at`); the batch counts a failure of one waiting >= STUCK_AFTER_MS at once. */
  waitingSince: string;
}
export interface SummaryInputRow {
  id: string;
  title: string;
  url: string;
  publishedAt: string;
  durationSec: number | null;
  sourceId: string;
  text: string;
  language: string | null;
  /** Posts only: the stored text is the whole post (`post_texts.complete`). */
  complete?: boolean;
}
export type FindInputResult =
  | { kind: "video" | "post"; input: SummaryInputRow }
  | { reason: "unknown" | "not_accepted_video" | "no_ok_transcript"; transcriptStatus?: string };
export interface SummaryStore {
  save(row: SummaryRow): void;
  recordFailure(itemId: string, reason: string, at: string): number;
  failure(itemId: string): { attempts: number; lastAttemptAt: string; reason: string } | undefined;
  countExhausted(): number;
  get(itemId: string): SummaryRow | undefined;
  waitingForSummary(): SummaryCandidate[];
  countNoTranscript(): number;
  waitingPosts(): SummaryCandidate[];
  countPostsExhausted(): number;
  findInput(id: string): FindInputResult;
  /** Stored video summaries created at or after `sinceIso`, by verdict (posts are never counted). */
  recentVideoVerdicts(sinceIso: string): { watch: number; skim: number; skip: number };
}
interface RawSummary {
  itemId: string;
  json: string;
  model: string;
  promptSha256: string;
  inputChars: number;
  trimmed: number;
  usage: string | null;
  costUsd: number | null;
  createdAt: string;
}

type RawCandidate = SummaryCandidate & { json: string | null };

/** No stored summary, or one that fails the schema: the item still needs a summary. */
const needsSummary = (r: { json: string | null }) => r.json == null || !validateSummary(r.json).ok;
const candidates = (rows: RawCandidate[]): SummaryCandidate[] =>
  rows.filter(needsSummary).map(({ id, title, publishedAt, waitingSince }) => ({ id, title, publishedAt, waitingSince }));

export function createSummaryStore(db: Db): SummaryStore {
  const upsert = db.prepare(
    `INSERT INTO summaries
       (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, usage, cost_usd, created_at)
     VALUES (@itemId, @verdict, @json, @model, @promptSha256, @inputChars, @trimmed, @usage, @costUsd, @createdAt)
     ON CONFLICT(item_id) DO UPDATE SET
       verdict = excluded.verdict, json = excluded.json, model = excluded.model,
       prompt_sha256 = excluded.prompt_sha256, input_chars = excluded.input_chars, trimmed = excluded.trimmed,
       usage = excluded.usage, cost_usd = excluded.cost_usd, created_at = excluded.created_at`,
  );
  const clearFailure = db.prepare(`DELETE FROM summary_failures WHERE item_id = ?`);
  const recordFailure = db.prepare(
    `INSERT INTO summary_failures (item_id, attempts, last_attempt_at, reason)
     VALUES (@itemId, 1, @at, @reason)
     ON CONFLICT(item_id) DO UPDATE SET
       attempts = attempts + 1, last_attempt_at = excluded.last_attempt_at, reason = excluded.reason
     RETURNING attempts`,
  );
  const failure = db.prepare(
    `SELECT attempts, last_attempt_at AS lastAttemptAt, reason FROM summary_failures WHERE item_id = ?`,
  );
  // A row with no summary, or one that no built week holds (it may be unreadable: the caller keeps only those that fail the schema).
  const UNCLAIMED = `(s.item_id IS NULL OR NOT EXISTS (SELECT 1 FROM digest_items d WHERE d.item_id = i.id))`;
  const exhausted = db.prepare(
    `SELECT s.json AS json
     FROM items i
     JOIN transcripts t ON t.item_id = i.id AND t.status = 'ok'
     JOIN summary_failures f ON f.item_id = i.id
     LEFT JOIN summaries s ON s.item_id = i.id
     WHERE i.kind = 'video' AND i.filter_status = 'accepted' AND ${UNCLAIMED} AND f.attempts >= ?`,
  );
  const get = db.prepare(
    `SELECT item_id AS itemId, json, model, prompt_sha256 AS promptSha256, input_chars AS inputChars,
            trimmed, usage, cost_usd AS costUsd, created_at AS createdAt
     FROM summaries WHERE item_id = ?`,
  );
  const waiting = db.prepare(
    `SELECT i.id, i.title, i.published_at AS publishedAt, t.last_attempt_at AS waitingSince, s.json AS json
     FROM items i
     JOIN transcripts t ON t.item_id = i.id AND t.status = 'ok'
     LEFT JOIN summaries s ON s.item_id = i.id
     LEFT JOIN summary_failures f ON f.item_id = i.id
     WHERE i.kind = 'video' AND i.filter_status = 'accepted' AND ${UNCLAIMED}
       AND COALESCE(f.attempts, 0) < ?
     ORDER BY COALESCE(f.attempts, 0), i.published_at, i.id`,
  );
  const waitingPosts = db.prepare(
    `SELECT i.id, i.title, i.published_at AS publishedAt, p.fetched_at AS waitingSince, s.json AS json
     FROM items i
     JOIN post_texts p ON p.item_id = i.id
     LEFT JOIN summaries s ON s.item_id = i.id
     LEFT JOIN summary_failures f ON f.item_id = i.id
     WHERE i.kind = 'post' AND i.filter_status = 'accepted' AND ${UNCLAIMED}
       AND COALESCE(f.attempts, 0) < ?
     ORDER BY COALESCE(f.attempts, 0), i.published_at, i.id`,
  );
  const postsExhausted = db.prepare(
    `SELECT s.json AS json
     FROM items i
     JOIN post_texts p ON p.item_id = i.id
     JOIN summary_failures f ON f.item_id = i.id
     LEFT JOIN summaries s ON s.item_id = i.id
     WHERE i.kind = 'post' AND i.filter_status = 'accepted' AND ${UNCLAIMED} AND f.attempts >= ?`,
  );
  const postText = db.prepare(`SELECT text, complete FROM post_texts WHERE item_id = ?`);
  const noTranscript = db.prepare(
    `SELECT count(*) AS n
     FROM items i
     LEFT JOIN transcripts t ON t.item_id = i.id
     LEFT JOIN summaries s ON s.item_id = i.id
     WHERE i.kind = 'video' AND i.filter_status = 'accepted' AND s.item_id IS NULL
       AND (t.item_id IS NULL OR t.status <> 'ok')`,
  );
  const recentVerdicts = db.prepare(
    `SELECT s.verdict AS verdict, count(*) AS n
     FROM summaries s JOIN items i ON i.id = s.item_id
     WHERE i.kind = 'video' AND s.created_at >= ?
     GROUP BY s.verdict`,
  );
  const item = db.prepare(
    `SELECT id, title, url, published_at AS publishedAt, duration_sec AS durationSec, source_id AS sourceId,
            kind, filter_status AS filterStatus
     FROM items WHERE id = ?`,
  );
  const transcript = db.prepare(`SELECT status, text, language FROM transcripts WHERE item_id = ?`);

  return {
    save: db.transaction((r: SummaryRow) => {
      upsert.run({
        itemId: r.itemId,
        verdict: r.summary.verdict,
        json: JSON.stringify(r.summary),
        model: r.model,
        promptSha256: r.promptSha256,
        inputChars: r.inputChars,
        trimmed: r.trimmed ? 1 : 0,
        usage: r.usage == null ? null : JSON.stringify(r.usage),
        costUsd: r.costUsd,
        createdAt: r.createdAt,
      });
      clearFailure.run(r.itemId);
    }),
    recordFailure: (itemId, reason, at) =>
      (recordFailure.get({ itemId, at, reason: sanitizeDetail(reason, 500) }) as { attempts: number }).attempts,
    failure: (itemId) =>
      failure.get(itemId) as { attempts: number; lastAttemptAt: string; reason: string } | undefined,
    countExhausted: () => (exhausted.all(ATTEMPT_LIMIT) as { json: string | null }[]).filter(needsSummary).length,
    get: (itemId) => {
      const r = get.get(itemId) as RawSummary | undefined;
      if (!r) return undefined;
      // An unreadable row reads as no summary: the single-id path re-summarises it, `previous` skips it.
      const v = validateSummary(r.json);
      if (!v.ok) return undefined;
      return {
        itemId: r.itemId,
        summary: v.summary,
        model: r.model,
        promptSha256: r.promptSha256,
        inputChars: r.inputChars,
        trimmed: r.trimmed === 1,
        usage: r.usage == null ? null : (JSON.parse(r.usage) as unknown),
        costUsd: r.costUsd,
        createdAt: r.createdAt,
      };
    },
    waitingForSummary: () => candidates(waiting.all(ATTEMPT_LIMIT) as RawCandidate[]),
    waitingPosts: () => candidates(waitingPosts.all(ATTEMPT_LIMIT) as RawCandidate[]),
    countPostsExhausted: () => (postsExhausted.all(ATTEMPT_LIMIT) as { json: string | null }[]).filter(needsSummary).length,
    countNoTranscript: () => (noTranscript.get() as { n: number }).n,
    recentVideoVerdicts: (sinceIso) => {
      const counts = { watch: 0, skim: 0, skip: 0 };
      for (const r of recentVerdicts.all(sinceIso) as { verdict: keyof typeof counts; n: number }[]) counts[r.verdict] = r.n;
      return counts;
    },
    findInput: (id) => {
      const i = item.get(id) as
        | (Omit<SummaryInputRow, "text" | "language"> & { kind: string; filterStatus: string })
        | undefined;
      if (!i) return { reason: "unknown" };
      if (i.filterStatus !== "accepted") return { reason: "not_accepted_video" };
      if (i.kind === "post") {
        const p = postText.get(id) as { text: string; complete: number } | undefined;
        if (!p) return { reason: "no_ok_transcript", transcriptStatus: "none" };
        return {
          kind: "post",
          input: {
            id: i.id,
            title: i.title,
            url: i.url,
            publishedAt: i.publishedAt,
            durationSec: null,
            sourceId: i.sourceId,
            text: p.text,
            language: null,
            complete: p.complete === 1,
          },
        };
      }
      const t = transcript.get(id) as { status: string; text: string | null; language: string | null } | undefined;
      if (!t || t.status !== "ok" || t.text == null) {
        return { reason: "no_ok_transcript", transcriptStatus: t?.status ?? "none" };
      }
      return {
        kind: "video",
        input: {
          id: i.id,
          title: i.title,
          url: i.url,
          publishedAt: i.publishedAt,
          durationSec: i.durationSec,
          sourceId: i.sourceId,
          text: t.text,
          language: t.language,
        },
      };
    },
  };
}
