import Database from "better-sqlite3";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeChatDbs, readThread } from "../db/chat";
import { closeSettingsDbs } from "../db/settings";
import { closeShareDbs } from "../db/share";
import { closeUsageDbs, recordCall, type UsageSource } from "../db/usage";
import { resetPortalLog } from "../portal/log";
import { setPool } from "../settings/operations";
import type { ItemDetail, ItemResult } from "../status/items";
import type { ChatAgent, ChatAgentInput } from "./agent";
import { CHAT_DAILY_TURNS, chatAvailability, faultWord, runAvailability, StoreFault, threadPoolRefusal, warsawMidnight } from "./guards";
import { runShareGeneration } from "./share";
import { runChatTurn, type TurnEvent } from "./turn";

let root: string;
let env: Record<string, string | undefined>;
const NOON = new Date("2026-11-17T11:00:00.000Z");
const MIDNIGHT_NEXT = "2026-11-17T23:00:00.000Z";
const ITEM = {
  id: "v1", title: "Tytuł", url: "https://example.test/v1", kind: "video", source: "@kanal", sourceKey: "@kanal",
  publishedAt: "2026-11-10T08:00:00.000Z", durationSec: 60, week: null, state: "ready", verdict: "watch", tags: [], tldr: "t", partial: false,
  summary: { tldr: "t", whats_new: [], for_whom: "f", verdict: "watch", verdict_reason: "r", highlights: [], tags: [] },
  invalidReason: null, failureReason: null, transcriptStatus: "ok", text: { kind: "transcript", text: "Treść.", complete: true },
} as ItemDetail;
const okItem = (): ItemResult => ({ state: "ok", item: ITEM });
const lines: string[] = [];
const base = (over: Record<string, unknown> = {}) => ({
  now: () => NOON, readItem: okItem, claudeExecutable: "/x/claude", prompt: { text: "SYS" }, log: { logError: (l: string) => lines.push(l) }, ...over,
});
let calls = 0;
const counting = (tokens = 100): ChatAgent => async (input: ChatAgentInput) => {
  calls += 1;
  input.onDelta("A");
  input.onUsage?.({ measured: "full", model: null, input: tokens, output: 0, cacheRead: 0, cacheCreation: 0, costUsd: 0.01, numTurns: 1, durationMs: 5, isError: false, subtype: "success", outcome: "ok" });
  return { kind: "complete", text: "A", reason: "", cause: "none" };
};
const seed = (source: UsageSource, tokens: number, threadId: number | null = null, at: Date = NOON) =>
  recordCall(env, { source, outcome: "ok", threadId, measured: "full", model: "m", input: tokens, output: 0, cacheRead: 0, cacheCreation: 0, costUsd: 0, numTurns: 1, durationMs: 1, isError: false, subtype: "success" }, at);
const pool = (thread: number, day: number) => expect(setPool(env, { thread, day }, NOON)).toEqual({ result: "ok" });
const run = async (req: Parameters<typeof runChatTurn>[1], over: Record<string, unknown> = {}) => {
  const events: TurnEvent[] = [];
  const r = await runChatTurn(env, req, (e) => events.push(e), base(over));
  return { r, events };
};
const messageCount = (threadId: number) => readThread(env, threadId, NOON)?.turns.length ?? 0;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "pool-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ENGINE_ROOT: root, CLAUDE_CODE_OAUTH_TOKEN: "tok" };
  resetPortalLog();
  lines.length = 0;
  calls = 0;
});
afterEach(() => {
  closeChatDbs();
  closeShareDbs();
  closeSettingsDbs();
  closeUsageDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("the thread pool", () => {
  it("refuses a thread over its pool while another thread the same day is ok (distinct pools)", async () => {
    pool(10_000, 1_000_000);
    const a = (await run({ itemId: "v1", question: "A" }, { agent: counting() })).r as { threadId: number };
    const b = (await run({ itemId: "v1", question: "B" }, { agent: counting() })).r as { threadId: number };
    seed("chat", 10_000, a.threadId);
    expect(threadPoolRefusal(env, a.threadId)).toEqual({ state: "pool_thread" });
    expect(threadPoolRefusal(env, b.threadId)).toEqual({ state: "ok" });
  });

  it("a refused turn makes no query call, writes no message and sends a paused frame, never error", async () => {
    pool(10_000, 1_000_000);
    const a = (await run({ itemId: "v1", question: "A" }, { agent: counting() })).r as { threadId: number };
    seed("chat", 10_000, a.threadId);
    const before = messageCount(a.threadId);
    calls = 0;
    lines.length = 0;
    const { r, events } = await run({ itemId: "v1", threadId: a.threadId, question: "again" }, { agent: counting() });
    expect(r).toMatchObject({ state: "refused", refusal: "pool_thread" });
    expect(calls).toBe(0);
    expect(messageCount(a.threadId)).toBe(before);
    expect(events).toEqual([{ type: "paused", reason: "pool_thread" }]);
    expect(lines).toEqual(["portal: chat_turn=refused reason=pool_thread"]);
  });

  it("the share generation is never refused by the thread pool", async () => {
    pool(10_000, 1_000_000);
    const a = (await run({ itemId: "v1", question: "A" }, { agent: counting() })).r as { threadId: number };
    seed("chat", 20_000, a.threadId);
    const shareReply = "Subject: Temat\n\n## Kontekst\nTekst.\n\n## Wniosek\nTekst.\n\n## Zastosowanie\nTekst.\n\n## Krok\nTekst.";
    const agent: ChatAgent = async (i) => (i.onDelta(shareReply), { kind: "complete", text: shareReply, reason: "", cause: "none" });
    const r = await runShareGeneration(env, { itemId: "v1", threadId: a.threadId, language: "pl" }, () => {}, base({ agent }));
    expect(r).toMatchObject({ state: "finished", status: "draft" });
  });
});

describe("the day pool", () => {
  it("refuses chat, share and preview guards with until at the next Warsaw midnight", () => {
    pool(10_000, 50_000);
    seed("chat", 20_000);
    seed("share", 20_000);
    seed("preview", 10_000);
    const chat = chatAvailability(env, ITEM, NOON, { claudeExecutable: "/x/claude" });
    expect(chat).toMatchObject({ state: "pool_day" });
    expect((chat as { until: Date }).until.toISOString()).toBe(MIDNIGHT_NEXT);
    const run = runAvailability(env, NOON, { claudeExecutable: "/x/claude" });
    expect(run).toMatchObject({ state: "pool_day" });
    expect((run as { until: Date }).until.toISOString()).toBe(MIDNIGHT_NEXT);
  });

  it("summarise rows do not count towards the day pool", () => {
    pool(10_000, 50_000);
    seed("summarise", 5_000_000);
    seed("summarise_post", 5_000_000);
    expect(chatAvailability(env, ITEM, NOON, { claudeExecutable: "/x/claude" })).toEqual({ state: "ok" });
  });

  it("rows before today's Warsaw midnight do not count", () => {
    pool(10_000, 50_000);
    seed("chat", 60_000, null, new Date(warsawMidnight(NOON).getTime() - 1));
    expect(chatAvailability(env, ITEM, NOON, { claudeExecutable: "/x/claude" })).toEqual({ state: "ok" });
  });

  it("the turn guard, the share generation and the preview path all send a paused frame with pool_day", async () => {
    pool(10_000, 50_000);
    seed("chat", 50_000);
    const { r, events } = await run({ itemId: "v1", question: "Q" }, { agent: counting() });
    expect(r).toMatchObject({ state: "refused", refusal: "pool_day" });
    expect(events).toEqual([{ type: "paused", reason: "pool_day", until: new Date(MIDNIGHT_NEXT) }]);
    expect(calls).toBe(0);
    const shareEvents: { type: string; reason?: string }[] = [];
    const s = await runShareGeneration(env, { itemId: "v1", threadId: 1, language: "pl" }, (e) => shareEvents.push(e), base({ agent: counting() }));
    expect(s).toMatchObject({ state: "refused", refusal: "pool_day" });
    expect(shareEvents[0]).toMatchObject({ type: "paused", reason: "pool_day" });
    expect(calls).toBe(0);
  });

  it("budget outranks pool_day when both are true", async () => {
    pool(10_000, 50_000);
    for (let i = 0; i < CHAT_DAILY_TURNS; i += 1) await run({ itemId: "v1", question: `Q${i}` }, { agent: counting(10) });
    seed("chat", 60_000);
    expect(chatAvailability(env, ITEM, NOON, { claudeExecutable: "/x/claude" })).toEqual({ state: "budget" });
  });

  it("the crossing turn finishes; the next one is refused", async () => {
    pool(10_000, 50_000);
    seed("chat", 49_000);
    const first = await run({ itemId: "v1", question: "Q1" }, { agent: counting(5_000) });
    expect(first.r).toMatchObject({ state: "finished", status: "complete" });
    const second = await run({ itemId: "v1", question: "Q2" }, { agent: counting(5_000) });
    expect(second.r).toMatchObject({ state: "refused", refusal: "pool_day" });
    expect(calls).toBe(1);
  });

  it.each([
    ["spring-forward day", "2026-03-29T10:00:00.000Z", "2026-03-29T22:00:00.000Z"],
    ["day before spring-forward", "2026-03-28T10:00:00.000Z", "2026-03-28T23:00:00.000Z"],
    ["fall-back day", "2026-10-25T10:00:00.000Z", "2026-10-25T23:00:00.000Z"],
    ["day before fall-back", "2026-10-24T10:00:00.000Z", "2026-10-24T22:00:00.000Z"],
  ])("until at the %s", (_n, now, until) => {
    pool(10_000, 50_000);
    const at = new Date(now);
    seed("chat", 50_000, null, at);
    const a = chatAvailability(env, ITEM, at, { claudeExecutable: "/x/claude" }) as { state: string; until: Date };
    expect(a.state).toBe("pool_day");
    expect(a.until.toISOString()).toBe(until);
  });
});

describe("fail closed", () => {
  const newer = (file: string) => {
    const db = new Database(join(root, "data", file));
    db.pragma("user_version = 99");
    db.close();
  };

  it("a newer usage.db refuses unavailable with usage_db=error and no call", async () => {
    newer("usage.db");
    const { r, events } = await run({ itemId: "v1", question: "Q" }, { agent: counting() });
    expect(r).toMatchObject({ state: "refused", refusal: "unavailable" });
    expect(events).toEqual([{ type: "error", reason: "unavailable" }]);
    expect(calls).toBe(0);
    expect(lines.filter((l) => l.startsWith("portal: usage_db=error"))).toHaveLength(1);
    expect(lines.some((l) => l.startsWith("portal: chat_db=error"))).toBe(false);
  });

  it("an unreadable usage.db (not a database) refuses too", async () => {
    writeFileSync(join(root, "data", "usage.db"), "not a database at all, just text");
    const { r } = await run({ itemId: "v1", question: "Q" }, { agent: counting() });
    expect(r).toMatchObject({ state: "refused", refusal: "unavailable" });
    expect(calls).toBe(0);
  });

  it("a newer settings.db refuses unavailable with settings_db=error and no call", async () => {
    newer("settings.db");
    const { r } = await run({ itemId: "v1", question: "Q" }, { agent: counting() });
    expect(r).toMatchObject({ state: "refused", refusal: "unavailable" });
    expect(calls).toBe(0);
    expect(lines.filter((l) => l.startsWith("portal: settings_db=error"))).toHaveLength(1);
  });

  it("a newer usage.db refuses a share generation", async () => {
    newer("usage.db");
    const s = await runShareGeneration(env, { itemId: "v1", threadId: 1, language: "pl" }, () => {}, base({ agent: counting() }));
    expect(s).toMatchObject({ state: "refused", refusal: "unavailable" });
    expect(calls).toBe(0);
    expect(lines.some((l) => l.startsWith("portal: usage_db=error"))).toBe(true);
  });

  it("a newer usage.db makes the thread guard throw a usage StoreFault", () => {
    newer("usage.db");
    expect(() => threadPoolRefusal(env, 1)).toThrow(StoreFault);
    try {
      threadPoolRefusal(env, 1);
    } catch (e) {
      expect((e as StoreFault).store).toBe("usage");
    }
  });

  it("an absent settings.db and usage.db mean the defaults: a turn runs", async () => {
    const { r } = await run({ itemId: "v1", question: "Q" }, { agent: counting() });
    expect(r).toMatchObject({ state: "finished", status: "complete" });
  });
});

describe("faultWord", () => {
  it("names the usage and settings stores, else the fallback", () => {
    expect(faultWord(new StoreFault("usage", new Error("x")), "chat_db=error")).toBe("usage_db=error");
    expect(faultWord(new StoreFault("settings", new Error("x")), "chat_db=error")).toBe("settings_db=error");
    expect(faultWord(new Error("x"), "chat_db=error")).toBe("chat_db=error");
    expect(faultWord("x", "share_db=error")).toBe("share_db=error");
  });
});
