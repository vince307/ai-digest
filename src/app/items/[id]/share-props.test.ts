import Database from "better-sqlite3";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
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
import { closeShareDbs, createShare, finishGeneration } from "@/core/db/share";
import { resetPortalLog } from "@/core/portal/log";
import type { ItemDetail } from "@/core/status/items";
import { shareProps } from "./share-props";

let root: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-17T11:00:00.000Z");
const ITEM = {
  id: "v1",
  title: "T",
  url: "https://example.com/v1",
  state: "ready",
  summary: { tldr: "t" },
  text: { kind: "transcript", text: "Treść.", complete: true },
} as unknown as ItemDetail;

/** A thread with one question and an answer in `status`. */
function threadWith(status: "complete" | "stopped"): number {
  const t = createThread(env, "v1", "Wątek", NOW);
  const q = appendUserMessage(env, t, "Pytanie?", NOW);
  const a = startAssistantMessage(env, t, q, null, NOW);
  finishAssistantMessage(env, a, status, status === "stopped" ? "stopped" : null, "Odpowiedź.", NOW);
  return t;
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "share-props-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ENGINE_ROOT: root, CLAUDE_CODE_OAUTH_TOKEN: "tok", SMTP_HOST: "" };
  resetPortalLog();
});
afterEach(() => {
  closeChatDbs();
  closeShareDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("shareProps", () => {
  it("has nothing to share without a thread or without a complete answer", () => {
    expect(shareProps(env, "v1", null, ITEM, NOW)).toEqual({ kind: "no_answer" });
    threadWith("stopped");
    expect(shareProps(env, "v1", null, ITEM, NOW)).toEqual({ kind: "no_answer" });
  });

  it("offers a generation for a thread with a complete answer and no share, and names the missing SMTP variables", () => {
    const t = threadWith("complete");
    const v = shareProps(env, "v1", null, ITEM, NOW);
    expect(v.kind).toBe("composer");
    if (v.kind !== "composer") return;
    expect(v.threadId).toBe(t);
    expect(v.share).toBeNull();
    expect(v.canGenerate).toBe(true);
    expect(v.smtpMissing).toContain("SMTP_HOST");
    expect(v.source).toEqual({ title: "T", url: "https://example.com/v1" });
  });

  it("refuses with the guard's state when there is no share and the chat cannot run", () => {
    threadWith("complete");
    const v = shareProps({ ...env, CLAUDE_CODE_OAUTH_TOKEN: undefined }, "v1", null, ITEM, NOW);
    expect(v).toEqual({ kind: "refused", availability: { state: "disabled", reason: "no_token" } });
  });

  it("keeps an existing share editable when generation is refused", () => {
    const t = threadWith("complete");
    const id = createShare(env, { itemId: "v1", threadId: t, language: "pl", model: null }, NOW);
    finishGeneration(env, id, { status: "draft", reason: null, subject: "Temat", markdown: "Treść" }, NOW);
    const v = shareProps({ ...env, CLAUDE_CODE_OAUTH_TOKEN: undefined }, "v1", null, ITEM, NOW);
    expect(v.kind).toBe("composer");
    if (v.kind !== "composer") return;
    expect(v.canGenerate).toBe(false);
    expect(v.share).toMatchObject({ id, status: "draft", subject: "Temat", language: "pl", recipientsText: "" });
  });

  it("degrades to `unavailable` and logs one _db=error line on a share.db newer than the code", () => {
    threadWith("complete");
    const db = new Database(join(root, "data", "share.db"));
    db.pragma("user_version = 9");
    db.close();
    const lines: string[] = [];
    const v = shareProps(env, "v1", null, ITEM, NOW, { logError: (l) => lines.push(l) });
    expect(v).toEqual({ kind: "unavailable" });
    // the guard counts generations in share.db, so the first failing read is reported as chat_db (one line, no message)
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^portal: (chat|share)_db=error \| Error DB_TOO_NEW$/);
  });
});
