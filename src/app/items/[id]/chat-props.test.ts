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
import { resetPortalLog } from "@/core/portal/log";
import type { ItemDetail } from "@/core/status/items";
import { chatProps } from "./chat-props";

let root: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-17T11:00:00.000Z");
const ITEM = {
  id: "v1",
  title: "T",
  summary: { tldr: "t" },
  text: { kind: "transcript", text: "Treść.", complete: true },
} as unknown as ItemDetail;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "chat-props-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ENGINE_ROOT: root, CLAUDE_CODE_OAUTH_TOKEN: "tok" };
  resetPortalLog();
});
afterEach(() => {
  closeChatDbs();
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
});
