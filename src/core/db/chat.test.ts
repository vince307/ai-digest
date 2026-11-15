import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  appendUserMessage,
  chatDbPath,
  chatMigrationsDir,
  closeChatDbs,
  countTurnsSince,
  createThread,
  finishAssistantMessage,
  listThreads,
  readPause,
  readThread,
  renameThread,
  setPause,
  setPinned,
  settleStale,
  startAssistantMessage,
  TURN_MAX_MS,
  updateAssistantContent,
} from "./chat";
import { openDatabase } from "./open";

let root: string;
let env: Record<string, string | undefined>;
const T0 = new Date("2026-11-16T10:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "chat-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeChatDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("chat.db track", () => {
  it("lives at <engine root>/data/chat.db, and nowhere without a root", () => {
    expect(chatDbPath({ AI_DIGEST_ROOT: "/r" })).toBe(join("/r", "data", "chat.db"));
    expect(chatDbPath({ AI_DIGEST_ENGINE_ROOT: "/e", AI_DIGEST_ROOT: "/r" })).toBe(join("/e", "data", "chat.db"));
    expect(chatDbPath({})).toBeNull();
  });

  it("migrates a fresh file to user_version 1 with one forward-only file", () => {
    createThread(env, "item-1", "Pierwszy", at(0));
    const db = new Database(chatDbPath(env) as string, { readonly: true });
    expect(db.pragma("user_version", { simple: true })).toBe(1);
    db.close();
    expect(readdirSync(chatMigrationsDir).filter((f) => f.endsWith(".sql"))).toEqual(["0001_chat.sql"]);
  });

  it("readers answer empty on an absent file and never create it", () => {
    expect(listThreads(env, "item-1")).toEqual([]);
    expect(readThread(env, 1, T0)).toBeNull();
    expect(readPause(env, T0)).toBeNull();
    expect(countTurnsSince(env, at(-1000))).toBe(0);
    expect(settleStale(env, T0)).toBe(0);
    expect(existsSync(join(root, "data", "chat.db"))).toBe(false);
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("refuses a file newer than the code with DB_TOO_NEW", () => {
    mkdirSync(join(root, "data"));
    const db = openDatabase(join(root, "data", "chat.db"), chatMigrationsDir);
    db.pragma("user_version = 2");
    db.close();
    expect(() => listThreads(env, "item-1")).toThrow(expect.objectContaining({ code: "DB_TOO_NEW" }));
  });
});

describe("threads", () => {
  it("lists pinned first, then by updated_at newest first, per item", () => {
    const a = createThread(env, "item-1", "A", at(0));
    const b = createThread(env, "item-1", "B", at(1000));
    const c = createThread(env, "item-1", "C", at(2000));
    createThread(env, "item-2", "Other", at(3000));
    setPinned(env, a, true);
    expect(listThreads(env, "item-1").map((t) => t.id)).toEqual([a, c, b]);
    appendUserMessage(env, b, "hej", at(5000));
    expect(listThreads(env, "item-1").map((t) => t.id)).toEqual([a, b, c]);
  });

  it("trims titles to 80 characters and rejects an empty one", () => {
    const id = createThread(env, "item-1", `  ${"x".repeat(120)}  `, at(0));
    expect(listThreads(env, "item-1")[0]!.title).toBe("x".repeat(80));
    renameThread(env, id, "  Nowy  ", at(10));
    expect(listThreads(env, "item-1")[0]!.title).toBe("Nowy");
    expect(() => renameThread(env, id, "   ", at(20))).toThrow();
  });

  it("deleting a thread at SQL level cascades to its messages", () => {
    const id = createThread(env, "item-1", "A", at(0));
    appendUserMessage(env, id, "hej", at(1));
    const db = openDatabase(chatDbPath(env) as string, chatMigrationsDir);
    db.prepare("DELETE FROM threads WHERE id = ?").run(id);
    expect((db.prepare("SELECT count(*) AS n FROM messages").get() as { n: number }).n).toBe(0);
    db.close();
  });
});

describe("messages and versions", () => {
  it("groups assistant rows by reply_to as versions, newest last", () => {
    const t = createThread(env, "item-1", "A", at(0));
    const u = appendUserMessage(env, t, "pytanie", at(1));
    const v1 = startAssistantMessage(env, t, u, "model-x", at(2));
    finishAssistantMessage(env, v1, "complete", null, "odpowiedź 1", at(3));
    const v2 = startAssistantMessage(env, t, u, "model-x", at(4));
    finishAssistantMessage(env, v2, "complete", null, "odpowiedź 2", at(5));
    const read = readThread(env, t, at(6));
    expect(read?.turns).toHaveLength(1);
    expect(read?.turns[0]!.user.content).toBe("pytanie");
    expect(read?.turns[0]!.versions.map((m) => m.content)).toEqual(["odpowiedź 1", "odpowiedź 2"]);
  });

  it("persists streaming content and the final status with a fixed reason", () => {
    const t = createThread(env, "item-1", "A", at(0));
    const u = appendUserMessage(env, t, "q", at(1));
    const a = startAssistantMessage(env, t, u, "m", at(2));
    updateAssistantContent(env, a, "częściowa", at(3));
    expect(readThread(env, t, at(4))?.turns[0]!.versions[0]).toMatchObject({ status: "streaming", content: "częściowa" });
    finishAssistantMessage(env, a, "stopped", "stopped", undefined, at(5));
    expect(readThread(env, t, at(6))?.turns[0]!.versions[0]).toMatchObject({ status: "stopped", reason: "stopped", content: "częściowa" });
  });

  it("settleStale turns an old streaming row into interrupted and leaves a fresh one", () => {
    const t = createThread(env, "item-1", "A", at(0));
    const u = appendUserMessage(env, t, "q", at(1));
    const old = startAssistantMessage(env, t, u, "m", at(2));
    const u2 = appendUserMessage(env, t, "q2", at(10));
    const fresh = startAssistantMessage(env, t, u2, "m", at(TURN_MAX_MS + 60_000 + 5));
    const later = at(TURN_MAX_MS + 60_000 + 6);
    expect(settleStale(env, later)).toBe(1);
    const turns = readThread(env, t, later)!.turns;
    expect(turns[0]!.versions[0]).toMatchObject({ id: old, status: "interrupted" });
    expect(turns[1]!.versions[0]).toMatchObject({ id: fresh, status: "streaming" });
  });
});

describe("pause and turn count", () => {
  it("returns the pause until it passes, and a later setPause replaces it", () => {
    setPause(env, at(60_000), "limit", T0);
    expect(readPause(env, at(1000))).toEqual({ until: at(60_000).toISOString(), reason: "limit" });
    expect(readPause(env, at(60_001))).toBeNull();
    setPause(env, at(120_000), "limit", at(2));
    expect(readPause(env, at(61_000))?.until).toBe(at(120_000).toISOString());
  });

  it("counts assistant rows since a moment", () => {
    const t = createThread(env, "item-1", "A", at(0));
    for (const [i, ms] of [100, 200, 300].entries()) {
      const u = appendUserMessage(env, t, String(i), at(ms));
      startAssistantMessage(env, t, u, null, at(ms));
    }
    expect(countTurnsSince(env, at(150))).toBe(2);
  });
});
