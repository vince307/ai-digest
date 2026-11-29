import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  appendUserMessage,
  closeChatDbs,
  createThread,
  finishAssistantMessage,
  readPause,
  startAssistantMessage,
  TURN_MAX_MS,
  type MessageStatus,
} from "../db/chat";
import { closeShareDbs, countGenerationsSince, createShare, latestShare, readShare } from "../db/share";
import { resetPortalLog } from "../portal/log";
import type { ItemDetail, ItemResult } from "../status/items";
import type { query } from "@anthropic-ai/claude-agent-sdk";
import { createChatAgent, type ChatAgent, type ChatAgentInput, type ChatOutcome } from "./agent";
import { DEADLINE_GRACE_MS } from "./deadline";
import { CHAT_DAILY_TURNS } from "./guards";
import { runShareGeneration, type ShareEvent } from "./share";
import { activeTurn, runChatTurn, stopTurn } from "./turn";

let root: string;
let env: Record<string, string | undefined>;
// Tuesday 2026-11-17 12:00 Warsaw: outside every quiet window.
const NOON = new Date("2026-11-17T11:00:00.000Z");
const ITEM = {
  id: "v1",
  title: "Tytuł filmu",
  url: "https://example.test/v1",
  kind: "video",
  source: "@kanal",
  sourceKey: "@kanal",
  publishedAt: "2026-11-10T08:00:00.000Z",
  durationSec: 60,
  week: null,
  state: "ready",
  verdict: "watch",
  tags: [],
  tldr: "t",
  partial: false,
  summary: { tldr: "t", whats_new: [], for_whom: "f", verdict: "watch", verdict_reason: "r", highlights: [], tags: [] },
  invalidReason: null,
  failureReason: null,
  transcriptStatus: "ok",
  text: { kind: "transcript", text: "Treść.", complete: true },
} as ItemDetail;
const okItem = (): ItemResult => ({ state: "ok", item: ITEM });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "chat-share-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ENGINE_ROOT: root, CLAUDE_CODE_OAUTH_TOKEN: "tok" };
  resetPortalLog();
});
afterEach(() => {
  vi.useRealTimers();
  closeChatDbs();
  closeShareDbs();
  rmSync(root, { recursive: true, force: true });
});

const base = (over: Record<string, unknown> = {}) => ({
  now: () => NOON,
  readItem: okItem,
  claudeExecutable: "/x/claude",
  prompt: { text: "SYS" },
  ...over,
});
const chatDb = () => join(root, "data", "chat.db");
const shareDb = () => join(root, "data", "share.db");

/** A thread of item `v1` with one answered question per entry of `answers` (status per answer). */
function thread(answers: [string, MessageStatus][], itemId = "v1"): number {
  const id = createThread(env, itemId, "Wątek", NOON);
  answers.forEach(([content, status], i) => {
    const u = appendUserMessage(env, id, `Pytanie ${i}`, NOON);
    const a = startAssistantMessage(env, id, u, "m", NOON);
    finishAssistantMessage(env, a, status as Exclude<MessageStatus, "streaming">, null, content, NOON);
  });
  return id;
}
const immediate = (text: string, inputs: ChatAgentInput[] = []): ChatAgent => async (input) => {
  inputs.push(input);
  input.onDelta(text);
  return { kind: "complete", text, reason: "" };
};
function collect() {
  const events: ShareEvent[] = [];
  return { events, emit: (e: ShareEvent) => events.push(e) };
}
const never = (): ChatAgent => async () => {
  throw new Error("the agent must not be called");
};

describe("runShareGeneration", () => {
  it("a complete reply becomes a draft with the parsed subject and the Markdown, and counts as a generation", async () => {
    const t = thread([["Odpowiedź do udostępnienia", "complete"]]);
    const c = collect();
    const inputs: ChatAgentInput[] = [];
    const r = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, c.emit, base({ agent: immediate("Subject: Nowy tool\n\n## Context\nTekst", inputs) }));
    expect(r).toMatchObject({ state: "finished", status: "draft", reason: null });
    const share = readShare(env, (r as { shareId: number }).shareId)!;
    expect(share).toMatchObject({ status: "draft", subject: "Nowy tool", markdown: "## Context\nTekst", language: "en", itemId: "v1", threadId: t });
    expect(c.events.map((e) => e.type)).toEqual(["meta", "delta", "done"]);
    expect(inputs[0].prompt).toContain("Odpowiedź do udostępnienia");
    expect(inputs[0].prompt.trimEnd().endsWith("Zadanie: podsumowanie dla zespołu (en)")).toBe(true);
    expect(countGenerationsSince(env, new Date(NOON.getTime() - 3600_000))).toBe(1);
    expect(activeTurn()).toBeNull();
  });

  it("disabled (no token) is refused, never calls the agent and creates neither chat.db nor share.db", async () => {
    env = { AI_DIGEST_ENGINE_ROOT: root };
    const r = await runShareGeneration(env, { itemId: "v1", threadId: 1, language: "en" }, collect().emit, base({ agent: never() }));
    expect(r).toEqual({ state: "refused", refusal: "disabled" });
    expect(existsSync(chatDb())).toBe(false);
    expect(existsSync(shareDb())).toBe(false);
  });

  it("an ANTHROPIC_API_KEY in the environment is refused and creates no file", async () => {
    env = { ...env, ANTHROPIC_API_KEY: "sk-x" };
    const r = await runShareGeneration(env, { itemId: "v1", threadId: 1, language: "en" }, collect().emit, base({ agent: never() }));
    expect(r).toMatchObject({ state: "refused", refusal: "disabled" });
    expect(existsSync(shareDb())).toBe(false);
  });

  it("a run-active marker refuses with run_active and creates no share.db", async () => {
    const t = thread([["A", "complete"]]);
    const { writeFileSync } = await import("node:fs");
    writeFileSync(join(root, "data", "run-active"), `mode=daily started=${Math.floor(NOON.getTime() / 1000) - 60}\n`);
    const r = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: never() }));
    expect(r).toMatchObject({ state: "refused", refusal: "run_active" });
    expect(existsSync(shareDb())).toBe(false);
  });

  it("a thread of another item is invalid and creates no share.db", async () => {
    const t = thread([["A", "complete"]], "other");
    const r = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: never() }));
    expect(r).toEqual({ state: "refused", refusal: "invalid" });
    expect(existsSync(shareDb())).toBe(false);
  });

  it("an unknown thread is invalid", async () => {
    thread([["A", "complete"]]);
    const r = await runShareGeneration(env, { itemId: "v1", threadId: 999, language: "en" }, collect().emit, base({ agent: never() }));
    expect(r).toEqual({ state: "refused", refusal: "invalid" });
  });

  it("only stopped answers refuse no_answer and create no share.db", async () => {
    const t = thread([["Częściowa", "stopped"], ["Błąd", "error"]]);
    const c = collect();
    const r = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, c.emit, base({ agent: never() }));
    expect(r).toEqual({ state: "refused", refusal: "no_answer" });
    expect(c.events).toEqual([{ type: "error", reason: "no_answer" }]);
    expect(existsSync(shareDb())).toBe(false);
  });

  it("is busy while a chat turn holds the slot, without creating share.db", async () => {
    const t = thread([["A", "complete"]]);
    let release: (o: ChatOutcome) => void = () => {};
    let ready: () => void = () => {};
    const started = new Promise<void>((r) => (ready = r));
    const waiting: ChatAgent = () =>
      new Promise<ChatOutcome>((resolve) => {
        release = resolve;
        ready();
      });
    const chat = runChatTurn(env, { itemId: "v1", threadId: t, question: "Q" }, () => {}, { ...base({ agent: waiting }) });
    await started;
    const r = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: never() }));
    expect(r).toEqual({ state: "busy" });
    expect(existsSync(shareDb())).toBe(false);
    release({ kind: "complete", text: "x", reason: "" });
    await chat;
  });

  it("a generation in flight makes a chat turn busy (one slot)", async () => {
    const t = thread([["A", "complete"]]);
    let release: (o: ChatOutcome) => void = () => {};
    let ready: () => void = () => {};
    const started = new Promise<void>((r) => (ready = r));
    const waiting: ChatAgent = () =>
      new Promise<ChatOutcome>((resolve) => {
        release = resolve;
        ready();
      });
    const gen = runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: waiting }));
    await started;
    expect(await runChatTurn(env, { itemId: "v1", question: "Q" }, () => {}, base({ agent: never() }))).toEqual({ state: "busy" });
    release({ kind: "complete", text: "Subject: S\nTekst", reason: "" });
    await gen;
  });

  it("a limit reply writes the pause, fails the generation with reason limit and never retries", async () => {
    const t = thread([["A", "complete"]]);
    const resetsAt = new Date(NOON.getTime() + 3600_000);
    let calls = 0;
    const agent: ChatAgent = async () => {
      calls += 1;
      return { kind: "limit", text: "", resetsAt, reason: "rate limit" };
    };
    const c = collect();
    const r = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, c.emit, base({ agent }));
    expect(r).toMatchObject({ state: "finished", status: "generation_failed", reason: "limit" });
    expect(calls).toBe(1);
    expect(readPause(env, NOON)?.until).toBe(resetsAt.toISOString());
    expect(c.events.at(-1)).toEqual({ type: "paused", reason: "limit", until: resetsAt });
    expect(readShare(env, (r as { shareId: number }).shareId)).toMatchObject({ status: "generation_failed", reason: "limit" });
    const again = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: never() }));
    expect(again).toMatchObject({ state: "refused", refusal: "paused" });
  });

  it("an auth failure and an agent error fail the generation with fixed words", async () => {
    const t = thread([["A", "complete"]]);
    const auth = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: async () => ({ kind: "auth", text: "", reason: "secret detail" }) }));
    expect(auth).toMatchObject({ status: "generation_failed", reason: "auth" });
    const err = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: async () => ({ kind: "error", text: "", reason: "secret detail" }) }));
    expect(err).toMatchObject({ status: "generation_failed", reason: "error" });
  });

  it("a generation whose result hit stop_reason max_tokens through the real adapter ends generation_failed, not a draft", async () => {
    const t = thread([["A", "complete"]]);
    const fake = (() =>
      (async function* () {
        yield { type: "system", subtype: "init", apiKeySource: "none", model: "m" };
        yield { type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Subject: Ucięte\n\nurwane" } } };
        yield { type: "result", subtype: "success", is_error: false, result: "x", stop_reason: "max_tokens" };
      })()) as unknown as typeof query;
    const agent = createChatAgent({ query: fake, claudeExecutable: "/x/claude", env: {}, now: () => NOON });
    const r = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent }));
    expect(r).toMatchObject({ state: "finished", status: "generation_failed", reason: "error" });
  });

  it("a never-settling agent ends at the deadline as generation_failed and frees the slot", async () => {
    const t = thread([["A", "complete"]]);
    vi.useFakeTimers();
    const c = collect();
    const pending = runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, c.emit, base({ agent: () => new Promise<ChatOutcome>(() => {}) }));
    await vi.advanceTimersByTimeAsync(TURN_MAX_MS + DEADLINE_GRACE_MS);
    const r = await pending;
    expect(r).toMatchObject({ state: "finished", status: "generation_failed", reason: "error" });
    expect(activeTurn()).toBeNull();
    expect(c.events.at(-1)).toEqual({ type: "error", reason: "error" });
  });

  it("Stop through the shared slot ends the generation as generation_failed stopped, keeping the text", async () => {
    const t = thread([["A", "complete"]]);
    const c = collect();
    const agent: ChatAgent = (input) =>
      new Promise<ChatOutcome>((resolve) => {
        input.onDelta("Część");
        input.signal.addEventListener("abort", () => resolve({ kind: "stopped", text: "Część", reason: "aborted" }));
      });
    const pending = runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, c.emit, base({ agent }));
    await vi.waitFor(() => expect(activeTurn()).not.toBeNull());
    expect(stopTurn(activeTurn()!)).toBe(true);
    const r = await pending;
    expect(r).toMatchObject({ status: "generation_failed", reason: "stopped" });
    expect(readShare(env, (r as { shareId: number }).shareId)?.markdown).toBe("Część");
    expect(c.events.at(-1)).toEqual({ type: "stopped", reason: "stopped" });
  });

  it("one generation raises the budget count by one and the 30th unit is refused", async () => {
    const t = thread([["A", "complete"]]);
    for (let i = 0; i < CHAT_DAILY_TURNS - 2; i += 1) createShare(env, { itemId: "v1", threadId: t, language: "en", model: null }, NOON);
    const ok = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: immediate("Subject: S\nT") }));
    expect(ok).toMatchObject({ status: "draft" });
    const over = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: never() }));
    expect(over).toMatchObject({ state: "refused", refusal: "budget" });
  });

  it("the agent's child environment carries no ANTHROPIC_API_KEY or SMTP_PASS", async () => {
    const t = thread([["A", "complete"]]);
    const seen: Record<string, string>[] = [];
    const fakeQuery = ((params: { options?: { env?: Record<string, string> } }) => {
      seen.push(params.options?.env ?? {});
      return (async function* () {
        yield { type: "system", subtype: "init", apiKeySource: "none", model: "m" };
        yield { type: "result", subtype: "success", is_error: false, result: "Subject: S\nT" };
      })();
    }) as never;
    const r = await runShareGeneration(
      { ...env, SMTP_PASS: "hunter2" },
      { itemId: "v1", threadId: t, language: "en" },
      collect().emit,
      base({ queryDeps: { loadSdk: async () => ({ query: fakeQuery }) } }),
    );
    expect(r).toMatchObject({ status: "draft" });
    expect(seen).toHaveLength(1);
    expect(seen[0].CLAUDE_CODE_OAUTH_TOKEN).toBe("tok");
    expect(Object.keys(seen[0])).not.toContain("ANTHROPIC_API_KEY");
    expect(Object.keys(seen[0])).not.toContain("SMTP_PASS");
  });

  it("passes the resolved CLI binary to the SDK when no executable is injected", async () => {
    const t = thread([["Odpowiedź", "complete"]]);
    const paths: unknown[] = [];
    const fakeQuery = ((params: { options?: { pathToClaudeCodeExecutable?: string } }) => {
      paths.push(params.options?.pathToClaudeCodeExecutable);
      return (async function* () {
        yield { type: "system", subtype: "init", apiKeySource: "none" };
        yield { type: "result", subtype: "success", is_error: false, result: "Subject: S\nT" };
      })();
    }) as never;
    const deps: Record<string, unknown> = base({ queryDeps: { loadSdk: async () => ({ query: fakeQuery }) } });
    delete deps.claudeExecutable;
    const r = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, { ...deps, resolveExecutable: () => "/resolved/claude" });
    expect(r).toMatchObject({ status: "draft" });
    expect(paths).toEqual(["/resolved/claude"]);
  });

  it("logs one share_generate line per generation with fixed words and no text", async () => {
    const t = thread([["Sekretna odpowiedź", "complete"]]);
    const lines: string[] = [];
    const log = { logError: (l: string) => lines.push(l) };
    await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ log, agent: immediate("Subject: Sekretny temat\nSekretna treść") }));
    await runShareGeneration(env, { itemId: "v1", threadId: 999, language: "en" }, collect().emit, base({ log, agent: never() }));
    expect(lines).toEqual(["portal: share_generate=draft reason=none cause=none", "portal: share_generate=refused reason=invalid"]);
  });

  it("logs the limit words: a warning-complete draft and a rejected-paused generation carry exactly the fixed fields", async () => {
    const t = thread([["Odpowiedź", "complete"]]);
    const lines: string[] = [];
    const log = { logError: (l: string) => lines.push(l) };
    const warned: ChatAgent = async () => ({ kind: "complete", text: "Subject: S\nTekst", reason: "", limitWarning: "seven_day_opus" });
    await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ log, agent: warned }));
    const until = new Date(NOON.getTime() + 3600_000);
    const rejected: ChatAgent = async () => ({ kind: "limit", text: "", resetsAt: until, reason: "SECRET", limitType: "five_hour", cause: "rejected" });
    await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ log, agent: rejected }));
    expect(lines).toEqual([
      "portal: share_generate=draft reason=none limit_status=allowed_warning limit_type=seven_day_opus cause=none",
      `portal: share_generate=failed reason=limit limit_type=five_hour until=${until.toISOString()} cause=rejected`,
    ]);
  });

  it("a thrown agent logs cause=query_failed and a store error in chatAvailability logs share_db-free chat_db once", async () => {
    const t = thread([["A", "complete"]]);
    const lines: string[] = [];
    const log = { logError: (l: string) => lines.push(l) };
    const boom: ChatAgent = async () => {
      throw new Error("SECRET sentence a@b.pl");
    };
    await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ log, agent: boom }));
    await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({
      log,
      agent: never(),
      chatAvailability: () => {
        throw Object.assign(new Error("SECRET"), { code: "SQLITE_BUSY" });
      },
    }));
    expect(lines).toEqual([
      "portal: share_generate=failed reason=error cause=query_failed",
      "portal: chat_db=error | Error SQLITE_BUSY",
      "portal: share_generate=refused reason=unavailable",
    ]);
  });

  it("the limit pause is stored even when finishing the share throws", async () => {
    const t = thread([["A", "complete"]]);
    const until = new Date(NOON.getTime() + 3600_000);
    const sabotage: ChatAgent = async () => {
      const db = new Database(shareDb());
      db.exec("DROP TABLE shares");
      db.close();
      return { kind: "limit", text: "", resetsAt: until, reason: "r", limitType: "five_hour", cause: "rejected" };
    };
    await expect(runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: sabotage }))).rejects.toThrow();
    expect(readPause(env, NOON)?.until).toBe(until.toISOString());
  });

  it("a failed pause write is logged and the generation still ends", async () => {
    const t = thread([["A", "complete"]]);
    const until = new Date(NOON.getTime() + 3600_000);
    const lines: string[] = [];
    const sabotage: ChatAgent = async () => {
      const db = new Database(join(root, "data", "chat.db"));
      db.exec("DROP TABLE chat_pause");
      db.close();
      return { kind: "limit", text: "", resetsAt: until, reason: "r", limitType: "five_hour", cause: "rejected" };
    };
    const r = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ agent: sabotage, log: { logError: (l: string) => lines.push(l) } }));
    expect(r).toMatchObject({ state: "finished" });
    expect(lines).toContain("portal: chat_db=error | SqliteError SQLITE_ERROR");
    expect(lines.at(-1)).toMatch(/^portal: share_generate=failed reason=limit limit_type=five_hour until=\S+ cause=rejected$/);
  });

  it("settles a stale generating row before the guard and a share is findable by latestShare", async () => {
    const t = thread([["A", "complete"]]);
    const r = await runShareGeneration(env, { itemId: "v1", threadId: t, language: "pl" }, collect().emit, base({ agent: immediate("Temat: S\nT") }));
    expect(latestShare(env, "v1", t)).toMatchObject({ status: "draft", language: "pl" });
    expect(r.state).toBe("finished");
  });

  describe("the logged cause of an end we decide (OB-147)", () => {
    const live = { now: () => new Date() };
    const waiting = (): ChatAgent => (input) =>
      new Promise<ChatOutcome>((resolve) => {
        input.onDelta("Część");
        input.signal.addEventListener("abort", () => resolve({ kind: "stopped", text: "Część", reason: "aborted" }));
      });
    const logger = () => {
      const lines: string[] = [];
      return { lines, log: { logError: (l: string) => lines.push(l) } };
    };
    const stored = (r: unknown) => readShare(env, (r as { shareId: number }).shareId)!;

    it("a TURN_MAX_MS timer logs cause=timeout; stored row and reason= unchanged", async () => {
      const t = thread([["A", "complete"]]);
      vi.useFakeTimers();
      vi.setSystemTime(NOON);
      const { lines, log } = logger();
      const pending = runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ ...live, log, agent: waiting() }));
      await vi.advanceTimersByTimeAsync(TURN_MAX_MS + 1000);
      const r = await pending;
      expect(lines).toEqual(["portal: share_generate=failed reason=error cause=timeout"]);
      expect(r).toMatchObject({ status: "generation_failed", reason: "error" });
      expect(stored(r)).toMatchObject({ status: "generation_failed", reason: "error" });
    });

    it("the run-active marker mid-generation logs cause=run_active; stored row and reason= unchanged", async () => {
      const t = thread([["A", "complete"]]);
      vi.useFakeTimers();
      vi.setSystemTime(NOON);
      const { lines, log } = logger();
      const pending = runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ ...live, log, agent: waiting() }));
      await vi.advanceTimersByTimeAsync(1000);
      const { writeFileSync } = await import("node:fs");
      writeFileSync(join(root, "data", "run-active"), `mode=daily started=${Math.floor(Date.now() / 1000)}\n`);
      await vi.advanceTimersByTimeAsync(15_000);
      const r = await pending;
      expect(lines).toEqual(["portal: share_generate=failed reason=run_active cause=run_active"]);
      expect(stored(r)).toMatchObject({ status: "generation_failed", reason: "run_active" });
    });

    it("an aborted caller signal logs cause=disconnected; stored row and reason= unchanged", async () => {
      const t = thread([["A", "complete"]]);
      const ac = new AbortController();
      const { lines, log } = logger();
      const pending = runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ log, agent: waiting(), signal: ac.signal }));
      await vi.waitFor(() => expect(activeTurn()).not.toBeNull());
      ac.abort();
      const r = await pending;
      expect(lines).toEqual(["portal: share_generate=failed reason=disconnected cause=disconnected"]);
      expect(stored(r)).toMatchObject({ status: "generation_failed", reason: "disconnected" });
    });

    it("stopTurn logs cause=stopped; stored row and reason= unchanged", async () => {
      const t = thread([["A", "complete"]]);
      const { lines, log } = logger();
      const pending = runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ log, agent: waiting() }));
      await vi.waitFor(() => expect(activeTurn()).not.toBeNull());
      expect(stopTurn(activeTurn()!)).toBe(true);
      const r = await pending;
      expect(lines).toEqual(["portal: share_generate=failed reason=stopped cause=stopped"]);
      expect(stored(r)).toMatchObject({ status: "generation_failed", reason: "stopped" });
    });

    it("a hung generator keeps cause=deadline; stored row and reason= unchanged", async () => {
      const t = thread([["A", "complete"]]);
      vi.useFakeTimers();
      const { lines, log } = logger();
      const pending = runShareGeneration(env, { itemId: "v1", threadId: t, language: "en" }, collect().emit, base({ log, agent: () => new Promise<ChatOutcome>(() => {}) }));
      await vi.advanceTimersByTimeAsync(TURN_MAX_MS + DEADLINE_GRACE_MS);
      const r = await pending;
      expect(lines).toEqual(["portal: share_generate=failed reason=error cause=deadline"]);
      expect(stored(r)).toMatchObject({ status: "generation_failed", reason: "error" });
    });
  });
});
