import type { Db } from "./open";
import type { Summary } from "../summarise/schema";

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
}
export type FindInputResult =
  | { input: SummaryInputRow }
  | { reason: "unknown" | "not_accepted_video" | "no_ok_transcript"; transcriptStatus?: string };
export interface SummaryStore {
  save(row: SummaryRow): void;
  get(itemId: string): SummaryRow | undefined;
  waitingForSummary(): SummaryCandidate[];
  countNoTranscript(): number;
  findInput(id: string): FindInputResult;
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

export function createSummaryStore(db: Db): SummaryStore {
  const upsert = db.prepare(
    `INSERT OR REPLACE INTO summaries
       (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, usage, cost_usd, created_at)
     VALUES (@itemId, @verdict, @json, @model, @promptSha256, @inputChars, @trimmed, @usage, @costUsd, @createdAt)`,
  );
  const get = db.prepare(
    `SELECT item_id AS itemId, json, model, prompt_sha256 AS promptSha256, input_chars AS inputChars,
            trimmed, usage, cost_usd AS costUsd, created_at AS createdAt
     FROM summaries WHERE item_id = ?`,
  );
  const waiting = db.prepare(
    `SELECT i.id, i.title, i.published_at AS publishedAt
     FROM items i
     JOIN transcripts t ON t.item_id = i.id AND t.status = 'ok'
     LEFT JOIN summaries s ON s.item_id = i.id
     WHERE i.kind = 'video' AND i.filter_status = 'accepted' AND s.item_id IS NULL
     ORDER BY i.published_at, i.id`,
  );
  const noTranscript = db.prepare(
    `SELECT count(*) AS n
     FROM items i
     LEFT JOIN transcripts t ON t.item_id = i.id
     LEFT JOIN summaries s ON s.item_id = i.id
     WHERE i.kind = 'video' AND i.filter_status = 'accepted' AND s.item_id IS NULL
       AND (t.item_id IS NULL OR t.status <> 'ok')`,
  );
  const item = db.prepare(
    `SELECT id, title, url, published_at AS publishedAt, duration_sec AS durationSec, source_id AS sourceId,
            kind, filter_status AS filterStatus
     FROM items WHERE id = ?`,
  );
  const transcript = db.prepare(`SELECT status, text, language FROM transcripts WHERE item_id = ?`);

  return {
    save: (r) =>
      void upsert.run({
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
      }),
    get: (itemId) => {
      const r = get.get(itemId) as RawSummary | undefined;
      if (!r) return undefined;
      return {
        itemId: r.itemId,
        summary: JSON.parse(r.json) as Summary,
        model: r.model,
        promptSha256: r.promptSha256,
        inputChars: r.inputChars,
        trimmed: r.trimmed === 1,
        usage: r.usage == null ? null : (JSON.parse(r.usage) as unknown),
        costUsd: r.costUsd,
        createdAt: r.createdAt,
      };
    },
    waitingForSummary: () => waiting.all() as SummaryCandidate[],
    countNoTranscript: () => (noTranscript.get() as { n: number }).n,
    findInput: (id) => {
      const i = item.get(id) as
        | (Omit<SummaryInputRow, "text" | "language"> & { kind: string; filterStatus: string })
        | undefined;
      if (!i) return { reason: "unknown" };
      if (i.kind !== "video" || i.filterStatus !== "accepted") return { reason: "not_accepted_video" };
      const t = transcript.get(id) as { status: string; text: string | null; language: string | null } | undefined;
      if (!t || t.status !== "ok" || t.text == null) {
        return { reason: "no_ok_transcript", transcriptStatus: t?.status ?? "none" };
      }
      return {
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
