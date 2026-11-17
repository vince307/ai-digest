import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  appendUserMessage,
  closeChatDbs,
  createThread,
  finishAssistantMessage,
  startAssistantMessage,
} from "@/core/db/chat";
import { closeSettingsDbs } from "@/core/db/settings";
import { closeUsageDbs, recordCall } from "@/core/db/usage";
import { setPool } from "@/core/settings/operations";
import { resetPortalLog } from "@/core/portal/log";
import type { ItemDetail } from "@/core/status/items";
import { availabilityView, chatProps } from "./chat-props";

let root: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-17T11:00:00.000Z");
const ITEM = {
  id: "v1",
  title: "T",
  summary: { tldr: "t" },
  text: { kind: "transcript", text: "Treść.", complete: true },
} as unknown as ItemDetail;

const READY = { ...ITEM, state: "ready" } as unknown as ItemDetail;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "chat-props-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ENGINE_ROOT: root, CLAUDE_CODE_OAUTH_TOKEN: "tok" };
  resetPortalLog();
});
afterEach(() => {
  closeChatDbs();
  closeSettingsDbs();
  closeUsageDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("chatProps", () => {
  it("degrades to `unavailable` with no threads on a chat.db newer than the code, and logs one chat_db line", () => {
    const db = new Database(join(root, "data", "chat.db"));
    db.pragma("user_version = 2");
    db.close();
    const lines: string[] = [];
    const props = chatProps(env, "v1", null, ITEM, NOW, { logError: (l) => lines.push(l) });
    expect(props).toEqual({
      itemId: "v1",
      threads: [],
      selected: null,
      availability: { state: "unavailable" },
      shareable: false,
      usage: "unavailable",
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^portal: chat_db=error \| Error DB_TOO_NEW$/);
    chatProps(env, "v1", null, ITEM, NOW, { logError: (l) => lines.push(l) });
    expect(lines).toHaveLength(1); // deduped
  });

  it("creates no chat.db when none exists", () => {
    const props = chatProps(env, "v1", null, ITEM, NOW);
    expect(props.threads).toEqual([]);
    expect(existsSync(join(root, "data", "chat.db"))).toBe(false);
  });

  it("lists the threads of a healthy chat.db and selects the first", () => {
    createThread(env, "v1", "Pierwszy", NOW);
    const props = chatProps(env, "v1", null, ITEM, NOW);
    expect(props.availability.state).not.toBe("unavailable");
    expect(props.threads.map((t) => t.title)).toEqual(["Pierwszy"]);
    expect(props.selected?.title).toBe("Pierwszy");
  });

  it("marks a thread shareable only once it has a complete answer", () => {
    const t = createThread(env, "v1", "Wątek", NOW);
    const q = appendUserMessage(env, t, "Pytanie?", NOW);
    const a = startAssistantMessage(env, t, q, null, NOW);
    finishAssistantMessage(env, a, "stopped", "stopped", "Część.", NOW);
    expect(chatProps(env, "v1", t, ITEM, NOW).shareable).toBe(false);
    const b = startAssistantMessage(env, t, q, null, NOW);
    finishAssistantMessage(env, b, "complete", null, "Całość.", NOW);
    expect(chatProps(env, "v1", t, ITEM, NOW).shareable).toBe(true);
  });

  describe("the pool states", () => {
    const seed = (source: "chat" | "share", tokens: number, threadId: number | null = null) =>
      recordCall(
        env,
        {
          source,
          outcome: "ok",
          threadId,
          measured: "full",
          model: "m",
          input: tokens,
          output: 0,
          cacheRead: 0,
          cacheCreation: 0,
          costUsd: 0,
          numTurns: 1,
          durationMs: 1,
          isError: false,
          subtype: "success",
        },
        NOW,
      );
    const pool = (thread: number, day: number) => expect(setPool(env, { thread, day }, NOW)).toEqual({ result: "ok" });

    it("folds pool_thread into the availability of the selected thread, with the pool size", () => {
      pool(10_000, 1_000_000);
      const t = createThread(env, "v1", "Wątek", NOW);
      seed("chat", 10_000, t);
      expect(chatProps(env, "v1", t, READY, NOW).availability).toEqual({ state: "pool_thread", size: 10_000 });
    });

    it("a new thread (another thread selected) is ok: the pool is per thread", () => {
      pool(10_000, 1_000_000);
      const full = createThread(env, "v1", "Pełny", NOW);
      const fresh = createThread(env, "v1", "Nowy", NOW);
      seed("chat", 10_000, full);
      expect(chatProps(env, "v1", fresh, READY, NOW).availability).toEqual({ state: "ok" });
    });

    it("pool_thread folds only over an ok availability: a day pool wins and carries until", () => {
      pool(10_000, 50_000);
      const t = createThread(env, "v1", "Wątek", NOW);
      seed("chat", 50_000, t);
      expect(chatProps(env, "v1", t, READY, NOW).availability).toEqual({
        state: "pool_day",
        size: 50_000,
        until: "00:00",
      });
    });

    it("no thread selected: no thread pool is consulted", () => {
      pool(10_000, 1_000_000);
      expect(chatProps(env, "v1", null, READY, NOW).availability).toEqual({ state: "ok" });
    });

    it("a newer usage.db degrades the pane to unavailable and logs usage_db=error, not chat_db", () => {
      const raw = new Database(join(root, "data", "usage.db"));
      raw.pragma("user_version = 99");
      raw.close();
      const lines: string[] = [];
      const props = chatProps(env, "v1", null, READY, NOW, { logError: (l) => lines.push(l) });
      expect(props.availability).toEqual({ state: "unavailable" });
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatch(/^portal: usage_db=error/);
    });

    it("availabilityView maps both pool words, until as Warsaw text, size from the argument", () => {
      const until = new Date("2026-11-17T23:00:00.000Z");
      expect(availabilityView({ state: "pool_day", until }, { thread: 1, day: 900_000, source: "data" })).toEqual({
        state: "pool_day",
        size: 900_000,
        until: "00:00",
      });
      expect(availabilityView({ state: "pool_day" })).toEqual({ state: "pool_day", size: null, until: null });
      expect(availabilityView({ state: "pool_thread" }, { thread: 70_000, day: 900_000, source: "data" })).toEqual({
        state: "pool_thread",
        size: 70_000,
      });
    });
  });
});

describe("chatProps usage meter", () => {
  const call = (over: Record<string, unknown>, at = NOW) =>
    recordCall(
      env,
      {
        source: "chat",
        outcome: "ok",
        measured: "full",
        model: "m",
        input: 100,
        output: 50,
        cacheRead: 0,
        cacheCreation: 0,
        costUsd: 0.25,
        numTurns: 1,
        durationMs: 10,
        isError: false,
        subtype: "success",
        ...over,
      } as never,
      at,
    );

  it("a thread and the day: tokens against both pools, and the day's USD estimate", () => {
    const t = createThread(env, "v1", "T", NOW);
    call({ threadId: t });
    call({ source: "share", threadId: null, costUsd: 0.5, input: 1000 });
    const p = chatProps(env, "v1", t, READY, NOW);
    expect(p.usage).toEqual({
      thread: { tokens: 150, pool: 200_000 },
      day: { tokens: 1200, pool: 1_000_000 },
      costUsd: 0.75,
    });
  });

  it("no thread selected: the thread line is null, the day stays", () => {
    call({ threadId: 7 });
    const p = chatProps(env, "v1", null, READY, NOW);
    expect(p.usage).toMatchObject({ thread: null, day: { tokens: 150 } });
  });

  it("an unknown count is null, never 0 (every call of the group unmeasured)", () => {
    const t = createThread(env, "v1", "T", NOW);
    call({
      threadId: t,
      measured: "none",
      input: null,
      output: null,
      cacheRead: null,
      cacheCreation: null,
      costUsd: null,
    });
    const p = chatProps(env, "v1", t, READY, NOW);
    expect(p.usage).toEqual({
      thread: { tokens: null, pool: 200_000 },
      day: { tokens: null, pool: 1_000_000 },
      costUsd: null,
    });
  });

  it("pool sizes come from the stored settings", () => {
    setPool(env, { thread: 50_000, day: 400_000 });
    const t = createThread(env, "v1", "T", NOW);
    const p = chatProps(env, "v1", t, READY, NOW);
    expect(p.usage).toMatchObject({ thread: { pool: 50_000 }, day: { pool: 400_000 } });
  });

  it("a usage.db newer than the code gives an unavailable meter and never throws", () => {
    const t = createThread(env, "v1", "T", NOW);
    const db = new Database(join(root, "data", "usage.db"));
    db.pragma("user_version = 9");
    db.close();
    const lines: string[] = [];
    let p: ReturnType<typeof chatProps> | undefined;
    expect(() => (p = chatProps(env, "v1", t, READY, NOW, { logError: (l) => lines.push(l) }))).not.toThrow();
    expect(p!.usage).toBe("unavailable");
    // The guard fails closed on the same fault (Phase 3): the composer is off, the meter says „niedostępne”.
    expect(p!.availability).toEqual({ state: "unavailable" });
  });
});
