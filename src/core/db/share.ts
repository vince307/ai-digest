import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { engineRoot } from "../status/engine-root";
import { TURN_MAX_MS } from "./chat";
import { openDatabase, type Db } from "./open";

type Env = Record<string, string | undefined>;

/** The share migration track, resolved from this module so a traced standalone copy finds it too. */
export const shareMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "share-migrations");

const STALE_GRACE_MS = 60_000;
/** A `sending` row older than this is a lost reply (the transport's own timeouts are 30 s, 30 s and 60 s). */
const SENDING_STALE_MS = 10 * 60_000;

export type ShareStatus = "generating" | "draft" | "generation_failed" | "sending" | "sent" | "uncertain";
export type ShareLanguage = "en" | "pl";

export interface Share {
  id: number;
  itemId: string;
  threadId: number;
  language: ShareLanguage;
  status: ShareStatus;
  reason: string | null;
  subject: string;
  markdown: string;
  edited: boolean;
  recipients: string[] | null;
  html: string | null;
  messageId: string | null;
  model: string | null;
  createdAt: string;
  updatedAt: string;
  sendStartedAt: string | null;
  sentAt: string | null;
}
export interface DraftFields {
  subject: string;
  markdown: string;
  recipients: string[];
}

/** `<engine root>/data/share.db`, or null when no root is configured. */
export function shareDbPath(env: Env): string | null {
  const root = engineRoot(env);
  return root === null ? null : join(root, "data", "share.db");
}

// One read-write handle per path per process (migrated on first open).
const handles = new Map<string, Db>();

function handle(path: string): Db {
  let db = handles.get(path);
  if (!db) {
    db = openDatabase(path, shareMigrationsDir);
    handles.set(path, db);
  }
  return db;
}

/** Closes every cached handle (tests, shutdown). */
export function closeShareDbs(): void {
  for (const db of handles.values()) db.close();
  handles.clear();
}

/** A reader's (and the settler's) handle: only for an existing file, so nothing but a writer creates `share.db`. */
function readHandle(env: Env): Db | null {
  const path = shareDbPath(env);
  if (path === null || !existsSync(path)) return null;
  return handle(path);
}

function writeHandle(env: Env): Db {
  const path = shareDbPath(env);
  if (path === null) throw new Error("no engine root configured");
  return handle(path);
}

const iso = (d: Date): string => d.toISOString();

interface ShareRow {
  id: number;
  item_id: string;
  thread_id: number;
  language: ShareLanguage;
  status: ShareStatus;
  reason: string | null;
  subject: string;
  markdown: string;
  edited: number;
  recipients: string | null;
  html: string | null;
  message_id: string | null;
  model: string | null;
  created_at: string;
  updated_at: string;
  send_started_at: string | null;
  sent_at: string | null;
}

function parseStoredRecipients(text: string | null): string[] | null {
  if (text === null) return null;
  try {
    const v: unknown = JSON.parse(text);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : null;
  } catch {
    return null;
  }
}

const toShare = (r: ShareRow): Share => ({
  id: r.id,
  itemId: r.item_id,
  threadId: r.thread_id,
  language: r.language,
  status: r.status,
  reason: r.reason,
  subject: r.subject,
  markdown: r.markdown,
  edited: r.edited === 1,
  recipients: parseStoredRecipients(r.recipients),
  html: r.html,
  messageId: r.message_id,
  model: r.model,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  sendStartedAt: r.send_started_at,
  sentAt: r.sent_at,
});

/** The first writer: reached only past the chat gate, never by a refused generation. */
export function createShare(
  env: Env,
  input: { itemId: string; threadId: number; language: ShareLanguage; model: string | null },
  now: Date,
): number {
  return Number(
    writeHandle(env)
      .prepare(
        "INSERT INTO shares (item_id, thread_id, language, status, model, created_at, updated_at) VALUES (?, ?, ?, 'generating', ?, ?, ?)",
      )
      .run(input.itemId, input.threadId, input.language, input.model, iso(now), iso(now)).lastInsertRowid,
  );
}

export function updateGenerating(env: Env, id: number, markdown: string, now: Date): void {
  writeHandle(env).prepare("UPDATE shares SET markdown = ?, updated_at = ? WHERE id = ? AND status = 'generating'").run(markdown, iso(now), id);
}

export function finishGeneration(
  env: Env,
  id: number,
  result: { status: "draft" | "generation_failed"; reason: string | null; subject: string; markdown: string },
  now: Date,
): void {
  writeHandle(env)
    .prepare("UPDATE shares SET status = ?, reason = ?, subject = ?, markdown = ?, updated_at = ? WHERE id = ? AND status = 'generating'")
    .run(result.status, result.reason, result.subject, result.markdown, iso(now), id);
}

export function latestShare(env: Env, itemId: string, threadId: number): Share | null {
  const db = readHandle(env);
  if (!db) return null;
  const row = db.prepare("SELECT * FROM shares WHERE item_id = ? AND thread_id = ? ORDER BY id DESC LIMIT 1").get(itemId, threadId) as
    | ShareRow
    | undefined;
  return row ? toShare(row) : null;
}

export function readShare(env: Env, id: number): Share | null {
  const db = readHandle(env);
  if (!db) return null;
  const row = db.prepare("SELECT * FROM shares WHERE id = ?").get(id) as ShareRow | undefined;
  return row ? toShare(row) : null;
}

/** Saves the editor's fields of a `draft` row (and only that); false when the row is not a draft. */
export function saveDraft(env: Env, id: number, fields: DraftFields, now: Date): boolean {
  return (
    writeHandle(env)
      .prepare("UPDATE shares SET subject = ?, markdown = ?, recipients = ?, edited = 1, updated_at = ? WHERE id = ? AND status = 'draft'")
      .run(fields.subject, fields.markdown, JSON.stringify(fields.recipients), iso(now), id).changes === 1
  );
}

/**
 * The send lock: the daily cap count and the `draft` (or confirmed `uncertain`) → `sending` transition run in one
 * `BEGIN IMMEDIATE` transaction, so two sends cannot both pass a cap of N-1. The edited fields are written in that same statement.
 */
export function beginSend(
  env: Env,
  id: number,
  fields: DraftFields,
  now: Date,
  allowUncertain: boolean,
  sendsPerDay: number,
  dayStart: Date = new Date(now.getTime() - 24 * 3_600_000),
): "ok" | "busy" | "cap" {
  const db = writeHandle(env);
  return db.transaction((): "ok" | "busy" | "cap" => {
    // A row that cannot move (already `sending`, or `uncertain` without the confirm) is busy before any cap: the owner
    // must not read „daily limit” for a send that is in flight. The UPDATE below keeps the same guard.
    const row = db.prepare("SELECT status FROM shares WHERE id = ?").get(id) as { status: string } | undefined;
    if (!row || !(row.status === "draft" || (allowUncertain && row.status === "uncertain"))) return "busy";
    const sends = (
      db
        .prepare("SELECT count(*) AS n FROM shares WHERE status IN ('sending', 'sent', 'uncertain') AND send_started_at >= ?")
        .get(iso(dayStart)) as { n: number }
    ).n;
    if (sends >= sendsPerDay) return "cap";
    const statuses = allowUncertain ? "('draft', 'uncertain')" : "('draft')";
    const changes = db
      .prepare(
        `UPDATE shares SET status = 'sending', subject = ?, markdown = ?, recipients = ?, reason = NULL, send_started_at = ?, updated_at = ? WHERE id = ? AND status IN ${statuses}`,
      )
      .run(fields.subject, fields.markdown, JSON.stringify(fields.recipients), iso(now), iso(now), id).changes;
    return changes === 1 ? "ok" : "busy";
  }).immediate();
}

export function finishSend(
  env: Env,
  id: number,
  result: { status: "sent"; messageId: string; html: string; reason?: "partial"; recipients?: string[] } | { status: "draft"; reason: "send_failed" } | { status: "uncertain" },
  now: Date,
): void {
  const db = writeHandle(env);
  if (result.status === "sent") {
    db.prepare(
      "UPDATE shares SET status = 'sent', message_id = ?, html = ?, reason = ?, recipients = COALESCE(?, recipients), sent_at = ?, updated_at = ? WHERE id = ? AND status = 'sending'",
    ).run(
      result.messageId,
      result.html,
      result.reason ?? null,
      result.recipients ? JSON.stringify(result.recipients) : null,
      iso(now),
      iso(now),
      id,
    );
  } else if (result.status === "draft") {
    db.prepare("UPDATE shares SET status = 'draft', reason = ?, updated_at = ? WHERE id = ? AND status = 'sending'").run(result.reason, iso(now), id);
  } else {
    db.prepare("UPDATE shares SET status = 'uncertain', updated_at = ? WHERE id = ? AND status = 'sending'").run(iso(now), id);
  }
}

/** Rows created at or after `since`, any status: each row is one model call. */
export function countGenerationsSince(env: Env, since: Date): number {
  const db = readHandle(env);
  if (!db) return 0;
  return (db.prepare("SELECT count(*) AS n FROM shares WHERE created_at >= ?").get(iso(since)) as { n: number }).n;
}

/** Sends begun at or after `since` that are in flight or may have left (`sending`, `sent`, `uncertain`). */
export function countSendsSince(env: Env, since: Date): number {
  const db = readHandle(env);
  if (!db) return 0;
  return (
    db.prepare("SELECT count(*) AS n FROM shares WHERE status IN ('sending', 'sent', 'uncertain') AND send_started_at >= ?").get(iso(since)) as {
      n: number;
    }
  ).n;
}

/** The owner's own recently sent recipients, newest first, deduplicated. */
export function recentRecipients(env: Env, limit = 8): string[] {
  const db = readHandle(env);
  if (!db) return [];
  const out: string[] = [];
  const rows = db.prepare("SELECT recipients FROM shares WHERE status = 'sent' ORDER BY sent_at DESC, id DESC").all() as {
    recipients: string | null;
  }[];
  for (const r of rows) {
    for (const a of parseStoredRecipients(r.recipients) ?? []) {
      if (!out.includes(a)) out.push(a);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/**
 * Settles crash leftovers: a `generating` row older than the turn limit plus grace becomes `generation_failed` (`interrupted`),
 * a `sending` row older than 10 minutes becomes `uncertain`. Existence-gated: an absent file is a no-op and is never created.
 */
export function settleStaleShares(env: Env, now: Date): number {
  const db = readHandle(env);
  if (!db) return 0;
  return db.transaction(() => {
    const gen = db
      .prepare("UPDATE shares SET status = 'generation_failed', reason = 'interrupted', updated_at = ? WHERE status = 'generating' AND updated_at < ?")
      .run(iso(now), iso(new Date(now.getTime() - TURN_MAX_MS - STALE_GRACE_MS))).changes;
    const snd = db
      .prepare("UPDATE shares SET status = 'uncertain', updated_at = ? WHERE status = 'sending' AND send_started_at < ?")
      .run(iso(now), iso(new Date(now.getTime() - SENDING_STALE_MS))).changes;
    return gen + snd;
  })();
}
