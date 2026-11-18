import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_MODEL, PROMPT_KINDS, type PromptKind } from "../settings/models";
import { engineRoot } from "../status/engine-root";
import { TURN_MAX_MS } from "./chat";
import { openDatabase, type Db } from "./open";

type Env = Record<string, string | undefined>;

/** The settings migration track, resolved from this module so a traced standalone copy finds it too. */
export const settingsMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "settings-migrations");

/** Matches `chat/deadline.ts` `DEADLINE_GRACE_MS` (not imported: this store stays free of the chat modules). */
const STALE_GRACE_MS = 10_000;
const iso = (d: Date): string => d.toISOString();

export interface Version {
  id: number;
  kind: PromptKind;
  text: string;
  sha256: string;
  origin: "save" | "restore";
  restoredFrom: number | null;
  createdAt: string;
}

export type SettingsState =
  | { state: "absent" }
  | { state: "too_new" | "unreadable"; fault: unknown }
  | {
      state: "ok";
      model: string;
      modelSource: "data" | "image";
      active: Record<PromptKind, number | "default">;
      versions: Record<PromptKind, Version[]>;
    };

/** `<engine root>/data/settings.db`, or null when no root is configured. */
export function settingsDbPath(env: Env): string | null {
  const root = engineRoot(env);
  return root === null ? null : join(root, "data", "settings.db");
}

// One read-write handle per path per process (migrated on first open).
const handles = new Map<string, Db>();

function handle(path: string): Db {
  let db = handles.get(path);
  if (!db) {
    db = openDatabase(path, settingsMigrationsDir);
    handles.set(path, db);
  }
  return db;
}

/** Closes every cached handle (tests, shutdown). */
export function closeSettingsDbs(): void {
  for (const db of handles.values()) db.close();
  handles.clear();
}

/** A reader's handle: only for an existing file, so nothing but a writer creates `settings.db`. */
function readHandle(env: Env): Db | null {
  const path = settingsDbPath(env);
  if (path === null || !existsSync(path)) return null;
  return handle(path);
}

function writeHandle(env: Env): Db {
  const path = settingsDbPath(env);
  if (path === null) throw new Error("no engine root configured");
  return handle(path);
}

interface VersionRow {
  id: number;
  kind: PromptKind;
  text: string;
  sha256: string;
  origin: "save" | "restore";
  restored_from: number | null;
  created_at: string;
}

const toVersion = (r: VersionRow): Version => ({
  id: r.id,
  kind: r.kind,
  text: r.text,
  sha256: r.sha256,
  origin: r.origin,
  restoredFrom: r.restored_from,
  createdAt: r.created_at,
});

function pointer(value: string | undefined): number | "default" {
  const n = value === undefined ? NaN : Number(value);
  return Number.isInteger(n) && n > 0 ? n : "default";
}

/** Never throws: an absent file, a newer track (`DB_TOO_NEW`) and any other fault are three different words. */
export function readSettingsState(env: Env): SettingsState {
  const path = settingsDbPath(env);
  if (path === null || !existsSync(path)) return { state: "absent" };
  let db: Db;
  try {
    db = handle(path);
  } catch (e) {
    return { state: (e as { code?: unknown } | null)?.code === "DB_TOO_NEW" ? "too_new" : "unreadable", fault: e };
  }
  try {
    const rows = db.prepare("SELECT key, value FROM settings").all() as { key: string; value: string }[];
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const versions = { summarise: [], "summarise-post": [] } as Record<PromptKind, Version[]>;
    for (const kind of PROMPT_KINDS) {
      const found = db.prepare("SELECT * FROM prompt_versions WHERE kind = ? ORDER BY id DESC").all(kind) as VersionRow[];
      versions[kind] = found.map(toVersion);
    }
    const model = map.get("model");
    return {
      state: "ok",
      model: model ?? DEFAULT_MODEL,
      modelSource: model === undefined ? "image" : "data",
      active: { summarise: pointer(map.get("active_summarise")), "summarise-post": pointer(map.get("active_summarise_post")) },
      versions,
    };
  } catch (e) {
    return { state: "unreadable", fault: e };
  }
}

const activeKey = (kind: PromptKind): string => (kind === "summarise" ? "active_summarise" : "active_summarise_post");

function upsert(db: Db, key: string, value: string, now: Date): void {
  db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at").run(
    key,
    value,
    iso(now),
  );
}

/** The first writer for a prompt: reached only past the operation's refusals. */
export function insertVersion(env: Env, kind: PromptKind, text: string, sha256: string, origin: "save" | "restore", restoredFrom: number | null, now: Date): number {
  return Number(
    writeHandle(env)
      .prepare("INSERT INTO prompt_versions (kind, text, sha256, origin, restored_from, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(kind, text, sha256, origin, restoredFrom, iso(now)).lastInsertRowid,
  );
}

export function setActive(env: Env, kind: PromptKind, value: number | "default", now: Date): void {
  upsert(writeHandle(env), activeKey(kind), String(value), now);
}

export function setModelRow(env: Env, model: string, now: Date): void {
  upsert(writeHandle(env), "model", model, now);
}

/** Keeps the newest `keep` versions of a kind (by id) and always the active one. */
export function pruneVersions(env: Env, kind: PromptKind, keep: number): void {
  const db = writeHandle(env);
  db.transaction(() => {
    const active = pointer((db.prepare("SELECT value FROM settings WHERE key = ?").get(activeKey(kind)) as { value: string } | undefined)?.value);
    db.prepare(
      "DELETE FROM prompt_versions WHERE kind = ? AND id <> ? AND id NOT IN (SELECT id FROM prompt_versions WHERE kind = ? ORDER BY id DESC LIMIT ?)",
    ).run(kind, active === "default" ? -1 : active, kind, keep);
  })();
}

/** Writes a `running` row; the caller reaches this only after every refusal. */
export function beginPreview(env: Env, input: { kind: PromptKind; model: string; promptSha256: string }, now: Date): number {
  return Number(
    writeHandle(env)
      .prepare("INSERT INTO previews (kind, model, prompt_sha256, status, started_at) VALUES (?, ?, ?, 'running', ?)")
      .run(input.kind, input.model, input.promptSha256, iso(now)).lastInsertRowid,
  );
}

export type PreviewStatus = "done" | "failed" | "stopped" | "paused" | "interrupted";

export function finishPreview(env: Env, id: number, status: PreviewStatus, now: Date): void {
  writeHandle(env).prepare("UPDATE previews SET status = ?, ended_at = ? WHERE id = ? AND status = 'running'").run(status, iso(now), id);
}

/** `running` rows older than the turn limit plus grace become `interrupted`; existence-gated like every settler. */
export function settleStalePreviews(env: Env, now: Date): number {
  const db = readHandle(env);
  if (!db) return 0;
  return db
    .prepare("UPDATE previews SET status = 'interrupted', ended_at = ? WHERE status = 'running' AND started_at < ?")
    .run(iso(now), iso(new Date(now.getTime() - TURN_MAX_MS - STALE_GRACE_MS))).changes;
}

/** Rows started at or after `since`, any status: each row is one model call. */
export function countPreviewsSince(env: Env, since: Date): number {
  const db = readHandle(env);
  if (!db) return 0;
  return (db.prepare("SELECT count(*) AS n FROM previews WHERE started_at >= ?").get(iso(since)) as { n: number }).n;
}

/** The two pool rows as stored strings (absent file or row: undefined). A newer or unreadable file throws (fail closed). */
export function readPoolRows(env: Env): { thread?: string; day?: string } {
  const db = readHandle(env);
  if (!db) return {};
  const rows = db.prepare("SELECT key, value FROM settings WHERE key IN ('pool_thread', 'pool_day')").all() as { key: string; value: string }[];
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return { thread: map.get("pool_thread"), day: map.get("pool_day") };
}

/** Both pool sizes in one transaction: a half-written pair is never stored. */
export function setPoolRows(env: Env, thread: number, day: number, now: Date): void {
  const db = writeHandle(env);
  db.transaction(() => {
    upsert(db, "pool_thread", String(thread), now);
    upsert(db, "pool_day", String(day), now);
  })();
}

/** True for a lock fault (`SQLITE_BUSY*`): the readers retry it, every other fault is final. */
export function isBusyFault(fault: unknown): boolean {
  const code = (fault as { code?: unknown } | null)?.code;
  return typeof code === "string" && code.startsWith("SQLITE_BUSY");
}

/** One prompt save in one transaction: a fault in any step leaves neither the version nor the pointer (follow-up 11). */
export function commitPromptVersion(
  env: Env,
  kind: PromptKind,
  text: string,
  sha256: string,
  origin: "save" | "restore",
  restoredFrom: number | null,
  keep: number,
  now: Date,
): number {
  const db = writeHandle(env);
  return db.transaction(() => {
    const id = insertVersion(env, kind, text, sha256, origin, restoredFrom, now);
    setActive(env, kind, id, now);
    pruneVersions(env, kind, keep);
    return id;
  })();
}

const RECIPIENTS_KEY = "digest_recipients";

/** The stored list text (absent file or row: undefined). A newer or unreadable file throws (fail closed). */
export function readRecipientsRow(env: Env): string | undefined {
  const db = readHandle(env);
  if (!db) return undefined;
  return (db.prepare("SELECT value FROM settings WHERE key = ?").get(RECIPIENTS_KEY) as { value: string } | undefined)?.value;
}

export function setRecipientsRow(env: Env, value: string, now: Date): void {
  upsert(writeHandle(env), RECIPIENTS_KEY, value, now);
}

/** Existence-gated: deleting with no file creates none. */
export function deleteRecipientsRow(env: Env): void {
  readHandle(env)?.prepare("DELETE FROM settings WHERE key = ?").run(RECIPIENTS_KEY);
}

const TEST_MAIL_KEY = "test_mail_day";

/**
 * Counts one test mail against today's cap in one transaction. `day` is the Warsaw calendar date `YYYY-MM-DD`; the
 * stored value is `<day> <count>`, and a new day or a malformed value starts from zero. A lock fault throws
 * (`SQLITE_BUSY`) and nothing is counted.
 */
export function claimTestMailSlot(env: Env, day: string, cap: number, now: Date): "ok" | "cap" {
  const db = writeHandle(env);
  return db.transaction((): "ok" | "cap" => {
    const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(TEST_MAIL_KEY) as { value: string } | undefined;
    const m = /^(\d{4}-\d{2}-\d{2}) (\d{1,9})$/.exec(row?.value ?? "");
    const used = m !== null && m[1] === day ? Number(m[2]) : 0;
    if (used >= cap) return "cap";
    upsert(db, TEST_MAIL_KEY, `${day} ${used + 1}`, now);
    return "ok";
  })();
}
