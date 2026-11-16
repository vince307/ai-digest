import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { engineRoot } from "../status/engine-root";
import { openDatabase, type Db } from "./open";

type Env = Record<string, string | undefined>;

/** The chat migration track, resolved from this module so a traced standalone copy finds it too. */
export const chatMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "chat-migrations");

/** A turn never runs longer than this; a `streaming` row older than it (plus a minute) is a crash leftover. */
export const TURN_MAX_MS = 5 * 60_000;
const STALE_GRACE_MS = 60_000;
const TITLE_MAX = 80;

export type MessageStatus = "complete" | "streaming" | "stopped" | "interrupted" | "error" | "paused";
export type ChatReason = "run_active" | "limit" | "budget" | "window" | "stopped" | "disconnected" | "error" | "auth";

export interface Thread {
  id: number;
  itemId: string;
  title: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface Message {
  id: number;
  threadId: number;
  role: "user" | "assistant";
  replyTo: number | null;
  content: string;
  status: MessageStatus;
  reason: string | null;
  model: string | null;
  createdAt: string;
  updatedAt: string;
}
/** One user message with its assistant versions, newest last. */
export interface Turn {
  user: Message;
  versions: Message[];
}
export interface ThreadView {
  thread: Thread;
  turns: Turn[];
}
export interface Pause {
  until: string;
  reason: string;
}

/** `<engine root>/data/chat.db`, or null when no root is configured. */
export function chatDbPath(env: Env): string | null {
  const root = engineRoot(env);
  return root === null ? null : join(root, "data", "chat.db");
}

// One read-write handle per path per process (migrated on first open).
const handles = new Map<string, Db>();

function handle(path: string): Db {
  let db = handles.get(path);
  if (!db) {
    db = openDatabase(path, chatMigrationsDir);
    handles.set(path, db);
  }
  return db;
}

/** Closes every cached handle (tests, shutdown). */
export function closeChatDbs(): void {
  for (const db of handles.values()) db.close();
  handles.clear();
}

/** A reader's handle: only for an existing file, so a read never creates `chat.db`. Null when absent. */
function readHandle(env: Env): Db | null {
  const path = chatDbPath(env);
  if (path === null || !existsSync(path)) return null;
  return handle(path);
}

function writeHandle(env: Env): Db {
  const path = chatDbPath(env);
  if (path === null) throw new Error("no engine root configured");
  return handle(path);
}

const iso = (d: Date): string => d.toISOString();

function cleanTitle(title: string): string {
  const t = title.trim().slice(0, TITLE_MAX).trim();
  if (t.length === 0) throw new Error("thread title is empty");
  return t;
}

interface ThreadRow {
  id: number;
  item_id: string;
  title: string;
  pinned: number;
  created_at: string;
  updated_at: string;
}
interface MessageRow {
  id: number;
  thread_id: number;
  role: "user" | "assistant";
  reply_to: number | null;
  content: string;
  status: MessageStatus;
  reason: string | null;
  model: string | null;
  created_at: string;
  updated_at: string;
}
const toThread = (r: ThreadRow): Thread => ({
  id: r.id,
  itemId: r.item_id,
  title: r.title,
  pinned: r.pinned === 1,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
const toMessage = (r: MessageRow): Message => ({
  id: r.id,
  threadId: r.thread_id,
  role: r.role,
  replyTo: r.reply_to,
  content: r.content,
  status: r.status,
  reason: r.reason,
  model: r.model,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function settle(db: Db, now: Date): number {
  const cutoff = iso(new Date(now.getTime() - TURN_MAX_MS - STALE_GRACE_MS));
  return db
    .prepare(
      "UPDATE messages SET status = 'interrupted', reason = 'disconnected', updated_at = ? WHERE status = 'streaming' AND updated_at < ?",
    )
    .run(iso(now), cutoff).changes;
}

/** Marks crash-left `streaming` rows `interrupted`; 0 (and no file created) when `chat.db` does not exist. */
export function settleStale(env: Env, now: Date): number {
  const db = readHandle(env);
  return db ? settle(db, now) : 0;
}

export function listThreads(env: Env, itemId: string): Thread[] {
  const db = readHandle(env);
  if (!db) return [];
  return (
    db
      .prepare("SELECT * FROM threads WHERE item_id = ? ORDER BY pinned DESC, updated_at DESC, id DESC")
      .all(itemId) as ThreadRow[]
  ).map(toThread);
}

export function readThread(env: Env, threadId: number, now: Date): ThreadView | null {
  const db = readHandle(env);
  if (!db) return null;
  settle(db, now);
  const row = db.prepare("SELECT * FROM threads WHERE id = ?").get(threadId) as ThreadRow | undefined;
  if (!row) return null;
  const messages = (db.prepare("SELECT * FROM messages WHERE thread_id = ? ORDER BY id").all(threadId) as MessageRow[]).map(toMessage);
  const turns: Turn[] = [];
  const byUser = new Map<number, Turn>();
  for (const m of messages) {
    if (m.role === "user") {
      const turn: Turn = { user: m, versions: [] };
      byUser.set(m.id, turn);
      turns.push(turn);
    } else if (m.replyTo !== null) {
      byUser.get(m.replyTo)?.versions.push(m);
    }
  }
  return { thread: toThread(row), turns };
}

/** The active pause, or null when none is set or it has passed. */
export function readPause(env: Env, now: Date): Pause | null {
  const db = readHandle(env);
  if (!db) return null;
  const row = db.prepare("SELECT until, reason FROM chat_pause WHERE id = 1 AND until > ?").get(iso(now)) as Pause | undefined;
  return row ?? null;
}

/** Number of assistant rows (one per started turn, regenerations included) created at or after `since`. */
export function countTurnsSince(env: Env, since: Date): number {
  const db = readHandle(env);
  if (!db) return 0;
  return (
    db.prepare("SELECT count(*) AS n FROM messages WHERE role = 'assistant' AND created_at >= ?").get(iso(since)) as { n: number }
  ).n;
}

export function createThread(env: Env, itemId: string, title: string, now: Date): number {
  const db = writeHandle(env);
  return Number(
    db
      .prepare("INSERT INTO threads (item_id, title, pinned, created_at, updated_at) VALUES (?, ?, 0, ?, ?)")
      .run(itemId, cleanTitle(title), iso(now), iso(now)).lastInsertRowid,
  );
}

export function renameThread(env: Env, threadId: number, title: string, now: Date): void {
  writeHandle(env).prepare("UPDATE threads SET title = ?, updated_at = ? WHERE id = ?").run(cleanTitle(title), iso(now), threadId);
}

/** Pinning leaves `updated_at` alone: it orders threads within the pinned and unpinned groups. */
export function setPinned(env: Env, threadId: number, pinned: boolean): void {
  writeHandle(env).prepare("UPDATE threads SET pinned = ? WHERE id = ?").run(pinned ? 1 : 0, threadId);
}

function touch(db: Db, threadId: number, now: Date): void {
  db.prepare("UPDATE threads SET updated_at = ? WHERE id = ?").run(iso(now), threadId);
}

export function appendUserMessage(env: Env, threadId: number, content: string, now: Date): number {
  const db = writeHandle(env);
  return db.transaction(() => {
    const id = Number(
      db
        .prepare(
          "INSERT INTO messages (thread_id, role, reply_to, content, status, created_at, updated_at) VALUES (?, 'user', NULL, ?, 'complete', ?, ?)",
        )
        .run(threadId, content, iso(now), iso(now)).lastInsertRowid,
    );
    touch(db, threadId, now);
    return id;
  })();
}

export function startAssistantMessage(env: Env, threadId: number, replyTo: number, model: string | null, now: Date): number {
  const db = writeHandle(env);
  return db.transaction(() => {
    const id = Number(
      db
        .prepare(
          "INSERT INTO messages (thread_id, role, reply_to, content, status, model, created_at, updated_at) VALUES (?, 'assistant', ?, '', 'streaming', ?, ?, ?)",
        )
        .run(threadId, replyTo, model, iso(now), iso(now)).lastInsertRowid,
    );
    touch(db, threadId, now);
    return id;
  })();
}

export function updateAssistantContent(env: Env, messageId: number, content: string, now: Date): void {
  writeHandle(env).prepare("UPDATE messages SET content = ?, updated_at = ? WHERE id = ?").run(content, iso(now), messageId);
}

/** Ends an assistant row with its final status and a fixed reason; `content` (when given) replaces the stored text. */
export function finishAssistantMessage(
  env: Env,
  messageId: number,
  status: Exclude<MessageStatus, "streaming">,
  reason: ChatReason | null,
  content: string | undefined,
  now: Date,
): void {
  const db = writeHandle(env);
  db.transaction(() => {
    if (content !== undefined) db.prepare("UPDATE messages SET content = ? WHERE id = ?").run(content, messageId);
    db.prepare("UPDATE messages SET status = ?, reason = ?, updated_at = ? WHERE id = ?").run(status, reason, iso(now), messageId);
  })();
}

export function setPause(env: Env, until: Date, reason: ChatReason, now: Date): void {
  writeHandle(env)
    .prepare(
      "INSERT INTO chat_pause (id, until, reason, set_at) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET until = excluded.until, reason = excluded.reason, set_at = excluded.set_at",
    )
    .run(iso(until), reason, iso(now));
}
