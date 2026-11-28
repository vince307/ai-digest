import Database from "better-sqlite3";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeChatDbs, TURN_MAX_MS } from "../db/chat";
import { closePlanDbs, planDbPath } from "../db/plan";
import { closeShareDbs } from "../db/share";
import { closeUsageDbs, usageDbPath } from "../db/usage";
import { resetPortalLog } from "../portal/log";
import type { ItemDetail, ItemResult } from "../status/items";
import type { CallUsage } from "../usage/extract";
import type { ChatAgent, ChatAgentInput, ChatOutcome } from "./agent";
import { DEADLINE_GRACE_MS } from "./deadline";
import { resetUsageWriteFaults } from "../usage/write-faults";
import { runShareGeneration } from "./share";
import { runChatTurn } from "./turn";

let root: string;
let env: Record<string, string | undefined>;
const NOON = new Date("2026-11-17T11:00:00.000Z");
const ITEM = {
  id: "v1", title: "Tytuł", url: "https://example.test/v1", kind: "video", source: "@kanal", sourceKey: "@kanal",
  publishedAt: "2026-11-10T08:00:00.000Z", durationSec: 60, week: null, state: "ready", verdict: "watch", tags: [], tldr: "t", partial: false,
  summary: { tldr: "t", whats_new: [], for_whom: "f", verdict: "watch", verdict_reason: "r", highlights: [], tags: [] },
  invalidReason: null, failureReason: null, transcriptStatus: "ok", text: { kind: "transcript", text: "Treść.", complete: true },
} as ItemDetail;
const okItem = (): ItemResult => ({ state: "ok", item: ITEM });
const FULL: CallUsage & { outcome: "ok" } = { measured: "full", model: null, input: 100, output: 20, cacheRead: 5, cacheCreation: 0, costUsd: 0.01, numTurns: 1, durationMs: 5, isError: false, subtype: "success", outcome: "ok" };
const lines: string[] = [];
const base = (over: Record<string, unknown> = {}) => ({
  now: () => NOON, readItem: okItem, claudeExecutable: "/x/claude", prompt: { text: "SYS" }, log: { logError: (l: string) => lines.push(l) }, ...over,
});
const reporting = (text: string, usage: Partial<typeof FULL> = {}): ChatAgent => async (input: ChatAgentInput) => {
  input.onDelta(text);
  input.onUsage?.({ ...FULL, ...usage });
  return { kind: "complete", text, reason: "", cause: "none" };
};
const rows = () => {
  const db = new Database(usageDbPath(env)!, { readonly: true });
  try {
    return db.prepare("SELECT * FROM calls ORDER BY id").all() as Record<string, unknown>[];
  } finally {
    db.close();
  }
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "usage-capture-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ENGINE_ROOT: root, CLAUDE_CODE_OAUTH_TOKEN: "tok" };
  resetPortalLog();
  resetUsageWriteFaults();
  lines.length = 0;
});
afterEach(() => {
  resetUsageWriteFaults();
  vi.useRealTimers();
  closeChatDbs();
  closeShareDbs();
  closeUsageDbs();
  rmSync(root, { recursive: true, force: true });
});
const shareReply = "Subject: Temat\n\n## Kontekst\nTekst.\n\n## Wniosek\nTekst.\n\n## Zastosowanie\nTekst.\n\n## Krok\nTekst.";

describe("chat turn records its call", () => {
  it("binds source, item, thread, message and turn ids and adds tokens= to the journal", async () => {
    let turnId = "";
    const r = await runChatTurn(env, { itemId: "v1", question: "Q" }, (e) => e.type === "meta" && (turnId = e.turnId), base({ agent: reporting("A") }));
    expect(r).toMatchObject({ state: "finished", status: "complete" });
    const row = rows();
    expect(row).toHaveLength(1);
    expect(row[0]).toMatchObject({ source: "chat", item_id: "v1", thread_id: (r as { threadId: number }).threadId, message_id: (r as { messageId: number }).messageId, turn_id: turnId, measured: "full", input_tokens: 100, model: "claude-sonnet-5-5", outcome: "ok" });
    expect(lines).toEqual(["portal: chat_turn=complete reason=none cause=none tokens=125"]);
  });

  it("a refused turn writes no usage.db", async () => {
    await runChatTurn({ ...env, CLAUDE_CODE_OAUTH_TOKEN: undefined }, { itemId: "v1", question: "Q" }, () => {}, base({ claudeExecutable: null, resolveExecutable: () => null }));
    expect(() => new Database(usageDbPath(env)!, { readonly: true, fileMustExist: true })).toThrow();
  });

  it("a usage.db that cannot be written leaves the turn, the frames and the status word unchanged and logs usage_db=error once", async () => {
    const run = async (over: Record<string, unknown> = {}) => {
      const events: string[] = [];
      lines.length = 0;
      const r = await runChatTurn(env, { itemId: "v1", question: "Q" }, (e) => events.push(e.type), base({ agent: async (i: ChatAgentInput) => { i.onDelta("A"); i.onUsage?.({ ...FULL }); return { kind: "complete", text: "A", reason: "", cause: "none" } as ChatOutcome; }, ...over }));
      return { status: (r as { status?: string }).status, events, lines: [...lines] };
    };
    const clean = await run();
    // The pool guard refuses a newer usage.db before the call, so the recorder fault is injected.
    const faulty = await run({ recordUsage: () => { throw new Error("disk full"); } });
    expect(faulty.status).toBe(clean.status);
    expect(faulty.events).toEqual(clean.events);
    expect(faulty.lines.filter((l) => l.startsWith("portal: chat_turn=")).map((l) => l.replace(/ tokens=\d+/, ""))).toEqual(clean.lines.filter((l) => l.startsWith("portal: chat_turn=")).map((l) => l.replace(/ tokens=\d+/, "")));
    expect(faulty.lines.filter((l) => l.startsWith("portal: usage_db=error"))).toHaveLength(1);
  });

  it("three write faults close the pool: the next turn is refused unavailable with usage_db=error | UsageWriteClosed, not run unmetered", async () => {
    const failing = { recordUsage: () => { throw new Error("disk full"); } };
    const turn = async (over: Record<string, unknown> = {}) => {
      const events: Array<{ type: string }> = [];
      lines.length = 0;
      const r = await runChatTurn(env, { itemId: "v1", question: "Q" }, (e) => events.push(e), base({ agent: reporting("A"), ...over }));
      return { r, events, lines: [...lines] };
    };
    for (let i = 0; i < 3; i += 1) expect((await turn(failing)).r).toMatchObject({ state: "finished" });
    let ran = false;
    const refused = await turn({ agent: async () => { ran = true; return { kind: "complete", text: "A", reason: "", cause: "none" } as ChatOutcome; } });
    expect(ran).toBe(false);
    expect(refused.r).toMatchObject({ state: "refused", refusal: "unavailable" });
    expect(refused.lines).toContain("portal: usage_db=error | UsageWriteClosed");
  });

  it("a result that arrives after the deadline is still recorded", async () => {
    vi.useFakeTimers();
    let late: ChatAgentInput | null = null;
    const agent: ChatAgent = (input) => {
      late = input;
      return new Promise<ChatOutcome>(() => {});
    };
    const pending = runChatTurn(env, { itemId: "v1", question: "Q" }, () => {}, base({ agent }));
    await vi.advanceTimersByTimeAsync(TURN_MAX_MS + DEADLINE_GRACE_MS);
    expect(await pending).toMatchObject({ status: "error" });
    (late as ChatAgentInput | null)?.onUsage?.({ ...FULL });
    expect(rows()).toHaveLength(1);
  });
});

describe("share generation records its call", () => {
  it("binds the share id, thread id and item id, source share", async () => {
    const t = await runChatTurn(env, { itemId: "v1", question: "Q" }, () => {}, base({ agent: reporting("Odpowiedź.") }));
    const threadId = (t as { threadId: number }).threadId;
    lines.length = 0;
    const r = await runShareGeneration(env, { itemId: "v1", threadId, language: "pl" }, () => {}, base({ agent: reporting(shareReply) }));
    expect(r).toMatchObject({ state: "finished", status: "draft" });
    const row = rows().filter((x) => x.source === "share");
    expect(row).toHaveLength(1);
    expect(row[0]).toMatchObject({ item_id: "v1", thread_id: threadId, share_id: (r as { shareId: number }).shareId, outcome: "ok" });
    expect(row[0].turn_id).toBeTruthy();
    expect(lines).toEqual(["portal: share_generate=draft reason=none cause=none tokens=125"]);
  });
});

describe("portal plan capture", () => {
  const planRows = () => {
    const db = new Database(planDbPath(env)!, { readonly: true });
    try {
      return db.prepare("SELECT source, window FROM readings ORDER BY id").all();
    } finally {
      db.close();
    }
  };
  const READING = [{ window: "five_hour" as const, utilization: 0.4, resetsAt: new Date("2026-11-17T13:00:00.000Z"), status: "allowed", origin: "unified" as const }];
  const planning = (text: string): ChatAgent => async (input: ChatAgentInput) => {
    input.onDelta(text);
    input.onPlan?.(READING);
    return { kind: "complete", text, reason: "", cause: "none" };
  };
  afterEach(() => closePlanDbs());

  it("a chat turn stores the windows under source chat", async () => {
    await runChatTurn(env, { itemId: "v1", question: "Q" }, () => {}, base({ agent: planning("A") }));
    expect(planRows()).toEqual([{ source: "chat", window: "five_hour" }]);
  });

  it("a share generation stores the windows under source share", async () => {
    const r = await runChatTurn(env, { itemId: "v1", question: "Q" }, () => {}, base({ agent: reporting("A") }));
    await runShareGeneration(env, { itemId: "v1", threadId: (r as { threadId: number }).threadId, language: "pl" }, () => {}, base({ agent: planning(shareReply) }));
    expect(planRows()).toEqual([{ source: "share", window: "five_hour" }]);
  });

  it("a plan write fault leaves the turn, its status word and the usage row unchanged", async () => {
    const r = await runChatTurn(env, { itemId: "v1", question: "Q" }, () => {}, base({ agent: planning("A"), recordPlan: () => { throw new Error("disk full"); } }));
    expect(r).toMatchObject({ state: "finished", status: "complete" });
    expect(lines.filter((l) => l.startsWith("portal: plan_db=error"))).toHaveLength(1);
    expect(lines.filter((l) => l.startsWith("portal: chat_turn="))).toEqual(["portal: chat_turn=complete reason=none cause=none"]);
  });
});
