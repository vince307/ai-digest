import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import { closeChatDbs, listThreads, readPause, readThread, TURN_MAX_MS } from "../db/chat";
import { resetPortalLog } from "../portal/log";
import type { ItemDetail, ItemResult } from "../status/items";
import type { ChatAgent, ChatAgentInput, ChatOutcome } from "./agent";
import { DEADLINE_GRACE_MS } from "./deadline";
import { activeTurn, runChatTurn, stopTurn, type TurnEvent } from "./turn";

let root: string;
let env: Record<string, string | undefined>;
// Tuesday 2026-11-17 12:00 Warsaw: outside every quiet window.
const NOON = new Date("2026-11-17T11:00:00.000Z");
const ITEM = {
  id: "v1",
  title: "Tytuł",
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
const okItem = (item: ItemDetail = ITEM) => (): ItemResult => ({ state: "ok", item });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "chat-turn-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ENGINE_ROOT: root, CLAUDE_CODE_OAUTH_TOKEN: "tok" };
  resetPortalLog();
});
afterEach(() => {
  vi.useRealTimers();
  closeChatDbs();
  rmSync(root, { recursive: true, force: true });
});

const base = (over: Record<string, unknown> = {}) => ({
  now: () => NOON,
  readItem: okItem(),
  claudeExecutable: "/x/claude",
  prompt: { text: "SYS" },
  ...over,
});

/** An agent that streams `chunks`, then waits for an abort (-> stopped) or for `finish`. */
function waitingAgent(chunks: string[] = ["Częś"]) {
  const inputs: ChatAgentInput[] = [];
  let finish: (o: ChatOutcome) => void = () => {};
  let ready: () => void = () => {};
  const started = new Promise<void>((r) => (ready = r));
  const agent: ChatAgent = (input) => {
    inputs.push(input);
    let text = "";
    for (const c of chunks) {
      text += c;
      input.onDelta(c);
    }
    return new Promise<ChatOutcome>((resolve) => {
      finish = resolve;
      input.signal.addEventListener("abort", () => resolve({ kind: "stopped", text, reason: "aborted" }));
      ready();
    });
  };
  return { agent, inputs, started, finish: (o: ChatOutcome) => finish(o) };
}
const immediate = (text: string, inputs: ChatAgentInput[] = []): ChatAgent => async (input) => {
  inputs.push(input);
  input.onDelta(text);
  return { kind: "complete", text, reason: "" };
};
function collect() {
  const events: TurnEvent[] = [];
  return { events, emit: (e: TurnEvent) => events.push(e), meta: () => events.find((e) => e.type === "meta") as Extract<TurnEvent, { type: "meta" }> };
}

describe("runChatTurn", () => {
  it("passes the resolved CLI binary to the SDK when no executable is injected", async () => {
    const paths: unknown[] = [];
    const fakeQuery = ((params: { options?: { pathToClaudeCodeExecutable?: string } }) => {
      paths.push(params.options?.pathToClaudeCodeExecutable);
      return (async function* () {
        yield { type: "system", subtype: "init", apiKeySource: "none" };
        yield { type: "result", subtype: "success", is_error: false, result: "Odpowiedź" };
      })();
    }) as never;
    const deps: Record<string, unknown> = base({ queryDeps: { loadSdk: async () => ({ query: fakeQuery }) } });
    delete deps.claudeExecutable;
    const r = await runChatTurn(env, { itemId: "v1", question: "Pytanie?" }, collect().emit, { ...deps, resolveExecutable: () => "/resolved/claude" });
    expect(r).toMatchObject({ state: "finished", status: "complete" });
    expect(paths).toEqual(["/resolved/claude"]);
  });

  it("creates the thread, persists both rows and emits meta, deltas and done", async () => {
    const c = collect();
    const q = "Pierwsze pytanie\nw dwóch liniach " + "x".repeat(80);
    const r = await runChatTurn(env, { itemId: "v1", question: q }, c.emit, base({ agent: immediate("Odpowiedź") }));
    expect(r).toMatchObject({ state: "finished", status: "complete" });
    expect(c.events.map((e) => e.type)).toEqual(["meta", "delta", "done"]);
    const [thread] = listThreads(env, "v1");
    expect(thread.title).toBe(q.replace(/\s+/g, " ").slice(0, 60));
    const view = readThread(env, thread.id, NOON)!;
    expect(view.turns).toHaveLength(1);
    expect(view.turns[0].user.content).toBe(q);
    expect(view.turns[0].versions).toMatchObject([{ status: "complete", content: "Odpowiedź", reason: null, model: "claude-sonnet-5-5" }]);
    expect(activeTurn()).toBeNull();
  });

  it("passes the item context, the history and the question to the agent on a second question", async () => {
    const inputs: ChatAgentInput[] = [];
    const c1 = collect();
    await runChatTurn(env, { itemId: "v1", question: "Pierwsze?" }, c1.emit, base({ agent: immediate("Pierwsza odpowiedź", inputs) }));
    const threadId = c1.meta().threadId;
    await runChatTurn(env, { itemId: "v1", threadId, question: "Drugie?" }, collect().emit, base({ agent: immediate("B", inputs) }));
    expect(inputs).toHaveLength(2);
    expect(inputs[1].systemPrompt).toBe("SYS");
    expect(inputs[1].prompt).toContain("Pierwsze?");
    expect(inputs[1].prompt).toContain("Pierwsza odpowiedź");
    expect(inputs[1].prompt.trimEnd().endsWith("Drugie?")).toBe(true);
    expect(listThreads(env, "v1")).toHaveLength(1);
  });

  it("answers busy to a second call while a turn runs, without calling its agent", async () => {
    const w = waitingAgent();
    const c = collect();
    const first = runChatTurn(env, { itemId: "v1", question: "Q1" }, c.emit, base({ agent: w.agent }));
    await w.started;
    expect(activeTurn()).toBe(c.meta().turnId);
    const second = await runChatTurn(env, { itemId: "v1", question: "Q2" }, collect().emit, base({ agent: immediate("nie") }));
    expect(second).toEqual({ state: "busy" });
    expect(w.inputs).toHaveLength(1);
    w.finish({ kind: "complete", text: "gotowe", reason: "" });
    await first;
    expect(activeTurn()).toBeNull();
    expect(listThreads(env, "v1")).toHaveLength(1);
  });

  it("regenerates without a new user row and keeps the previous version", async () => {
    const c1 = collect();
    await runChatTurn(env, { itemId: "v1", question: "Pytanie" }, c1.emit, base({ agent: immediate("Wersja 1") }));
    const { threadId } = c1.meta();
    const user = readThread(env, threadId, NOON)!.turns[0].user;
    const inputs: ChatAgentInput[] = [];
    await runChatTurn(env, { itemId: "v1", threadId, regenerateOf: user.id }, collect().emit, base({ agent: immediate("Wersja 2", inputs) }));
    const view = readThread(env, threadId, NOON)!;
    expect(view.turns).toHaveLength(1);
    expect(view.turns[0].versions.map((v) => v.content)).toEqual(["Wersja 1", "Wersja 2"]);
    expect(inputs[0].prompt.trimEnd().endsWith("Pytanie")).toBe(true);
    expect(inputs[0].prompt).not.toContain("Wersja 1");
  });

  it("stops by stopTurn and keeps the partial text", async () => {
    const w = waitingAgent(["Czę", "ść"]);
    const c = collect();
    const run = runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ agent: w.agent }));
    await w.started;
    expect(stopTurn("no-such-turn")).toBe(false);
    expect(stopTurn(c.meta().turnId)).toBe(true);
    expect(await run).toMatchObject({ state: "finished", status: "stopped" });
    const msg = readThread(env, c.meta().threadId, NOON)!.turns[0].versions[0];
    expect(msg).toMatchObject({ status: "stopped", reason: "stopped", content: "Część" });
    expect(c.events.at(-1)).toEqual({ type: "stopped", reason: "stopped" });
    expect(stopTurn(c.meta().turnId)).toBe(false);
  });

  it("ends as interrupted/disconnected when the caller's signal aborts", async () => {
    const w = waitingAgent(["abc"]);
    const ac = new AbortController();
    const c = collect();
    const run = runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ agent: w.agent, signal: ac.signal }));
    await w.started;
    ac.abort();
    await run;
    expect(readThread(env, c.meta().threadId, NOON)!.turns[0].versions[0]).toMatchObject({ status: "interrupted", reason: "disconnected", content: "abc" });
  });

  it("records a limit as a pause until resetsAt, never retries, and refuses the next turn", async () => {
    const until = new Date(NOON.getTime() + 3600_000);
    const agent = vi.fn<ChatAgent>(async () => ({ kind: "limit", text: "pół", resetsAt: until, reason: "rate" }));
    const c = collect();
    const r = await runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ agent }));
    expect(r).toMatchObject({ state: "finished", status: "paused" });
    expect(agent).toHaveBeenCalledTimes(1);
    expect(readPause(env, NOON)).toEqual({ until: until.toISOString(), reason: "limit" });
    expect(c.events.at(-1)).toEqual({ type: "paused", reason: "limit", until });
    expect(readThread(env, c.meta().threadId, NOON)!.turns[0].versions[0]).toMatchObject({ status: "paused", reason: "limit", content: "pół" });
    const again = await runChatTurn(env, { itemId: "v1", question: "Q2" }, collect().emit, base({ agent }));
    expect(again).toMatchObject({ state: "refused", refusal: "paused" });
    expect(agent).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["auth", "auth"],
    ["error", "error"],
  ] as const)("stores a %s outcome as an error row with the fixed reason", async (kind, reason) => {
    const c = collect();
    await runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ agent: async () => ({ kind, text: "", reason: "SECRET detail" }) }));
    const msg = readThread(env, c.meta().threadId, NOON)!.turns[0].versions[0];
    expect(msg).toMatchObject({ status: "error", reason });
    expect(JSON.stringify(msg)).not.toContain("SECRET");
    expect(c.events.at(-1)).toEqual({ type: "error", reason });
  });

  describe("refusals", () => {
    it("refuses without calling the agent or creating a thread", async () => {
      const agent = vi.fn<ChatAgent>(immediate("x"));
      const c = collect();
      const noToken = await runChatTurn({ ...env, CLAUDE_CODE_OAUTH_TOKEN: undefined }, { itemId: "v1", question: "Q" }, c.emit, base({ agent }));
      expect(noToken).toEqual({ state: "refused", refusal: "disabled" });
      expect(c.events).toEqual([{ type: "error", reason: "disabled" }]);
      const waiting = await runChatTurn(env, { itemId: "v1", question: "Q" }, collect().emit, base({ agent, readItem: okItem({ ...ITEM, state: "waiting" }) }));
      expect(waiting).toMatchObject({ state: "refused", refusal: "no_context" });
      const gone = await runChatTurn(env, { itemId: "v1", question: "Q" }, collect().emit, base({ agent, readItem: () => ({ state: "not_found" }) }));
      expect(gone).toMatchObject({ state: "refused", refusal: "no_context" });
      expect(agent).not.toHaveBeenCalled();
      expect(listThreads(env, "v1")).toEqual([]);
      expect(activeTurn()).toBeNull();
    });

    it("emits a paused event for a window, with the end of the window", async () => {
      const c = collect();
      const at = new Date("2026-11-17T04:00:00.000Z");
      const r = await runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ now: () => at, agent: immediate("x") }));
      expect(r).toMatchObject({ state: "refused", refusal: "window" });
      expect(c.events).toEqual([{ type: "paused", reason: "window", until: new Date("2026-11-17T05:00:00.000Z") }]);
    });
  });

  describe("with fake timers", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(NOON);
    });
    const live = { now: () => new Date() };

    it("ends a turn after TURN_MAX_MS as an error, keeping the partial text", async () => {
      const w = waitingAgent(["częściowo"]);
      const c = collect();
      const run = runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ ...live, agent: w.agent }));
      await vi.advanceTimersByTimeAsync(TURN_MAX_MS - 1000);
      expect(activeTurn()).not.toBeNull();
      await vi.advanceTimersByTimeAsync(2000);
      await run;
      expect(readThread(env, c.meta().threadId, new Date())!.turns[0].versions[0]).toMatchObject({ status: "error", reason: "error", content: "częściowo" });
    });

    it("ends with the run-active reason when the wrapper marker appears (poll every 15 s)", async () => {
      const w = waitingAgent(["pół"]);
      const c = collect();
      const run = runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ ...live, agent: w.agent }));
      await vi.advanceTimersByTimeAsync(1000);
      writeFileSync(join(root, "data", "run-active"), `mode=daily started=${Math.floor(Date.now() / 1000)}\n`);
      await vi.advanceTimersByTimeAsync(15_000);
      expect(await run).toMatchObject({ state: "finished", status: "paused" });
      expect(readThread(env, c.meta().threadId, new Date())!.turns[0].versions[0]).toMatchObject({ status: "paused", reason: "run_active", content: "pół" });
      expect(c.events.at(-1)).toEqual({ type: "paused", reason: "run_active" });
    });

    it("persists streamed content at most once per second", async () => {
      const c = collect();
      const seen: string[] = [];
      const read = () => readThread(env, c.meta().threadId, new Date())!.turns[0].versions[0].content;
      const agent: ChatAgent = async (input) => {
        input.onDelta("a");
        input.onDelta("b");
        seen.push(read());
        await vi.advanceTimersByTimeAsync(1000);
        input.onDelta("c");
        seen.push(read());
        input.onDelta("d");
        seen.push(read());
        return { kind: "complete", text: "abcd", reason: "" };
      };
      await runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ ...live, agent }));
      expect(seen).toEqual(["", "abc", "abc"]);
      expect(readThread(env, c.meta().threadId, new Date())!.turns[0].versions[0].content).toBe("abcd");
    });
  });

  it("runs the real adapter over the E2E fake query only under the guards", async () => {
    const e2e = mkdtempSync(join(tmpdir(), "chat-turn-e2e-"));
    try {
      mkdirSync(join(e2e, "root", "data"), { recursive: true });
      const fakeEnv = { AI_DIGEST_CHAT_FAKE: "1", AI_DIGEST_E2E_DIR: e2e, AI_DIGEST_ENGINE_ROOT: join(e2e, "root") };
      const c = collect();
      const r = await runChatTurn(fakeEnv, { itemId: "v1", question: "Co to?" }, c.emit, {
        now: () => new Date("2026-11-17T04:00:00.000Z"), // inside a quiet window: the fake skips it
        readItem: okItem(),
        prompt: { text: "SYS" },
        queryDeps: { delayMs: 0 },
      });
      expect(r).toMatchObject({ state: "finished", status: "complete" });
      expect(c.events.filter((e) => e.type === "delta")).toHaveLength(20);
      const text = c.events.flatMap((e) => (e.type === "delta" ? [e.text] : [])).join("");
      expect(readThread(fakeEnv, c.meta().threadId, NOON)!.turns[0].versions[0].content).toBe(text);
      closeChatDbs();
      // The same request with the flag but a root outside the E2E dir is refused (no token, no fake).
      const refused = await runChatTurn({ ...fakeEnv, AI_DIGEST_ENGINE_ROOT: root }, { itemId: "v1", question: "Q" }, collect().emit, {
        now: () => NOON,
        readItem: okItem(),
        prompt: { text: "SYS" },
        claudeExecutable: null,
        queryDeps: { delayMs: 0, log: () => {} },
      });
      expect(refused).toMatchObject({ state: "refused", refusal: "disabled" });
    } finally {
      closeChatDbs();
      rmSync(e2e, { recursive: true, force: true });
    }
  });

  describe("hardening (S-05 phase 1)", () => {
    it("a never-settling agent ends the turn as error after the deadline and frees the slot", async () => {
      vi.useFakeTimers();
      const agent: ChatAgent = () => new Promise<ChatOutcome>(() => {});
      const c = collect();
      const pending = runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ agent }));
      await vi.advanceTimersByTimeAsync(TURN_MAX_MS + DEADLINE_GRACE_MS);
      const r = await pending;
      expect(r).toMatchObject({ state: "finished", status: "error", reason: "error" });
      expect(activeTurn()).toBeNull();
      expect(c.events.at(-1)).toEqual({ type: "error", reason: "error" });
      const next = await runChatTurn(env, { itemId: "v1", question: "Q2" }, collect().emit, base({ agent: immediate("A") }));
      expect(next).toMatchObject({ state: "finished", status: "complete" });
    });

    function newerChatDb() {
      const db = new Database(join(root, "data", "chat.db"));
      db.pragma("user_version = 99");
      db.close();
    }

    it("a newer chat.db is a refusal `unavailable`, not a throw", async () => {
      newerChatDb();
      const c = collect();
      const lines: string[] = [];
      const r = await runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ agent: immediate("A"), log: { logError: (l: string) => lines.push(l) } }));
      expect(r).toEqual({ state: "refused", refusal: "unavailable" });
      expect(c.events).toEqual([{ type: "error", reason: "unavailable" }]);
      expect(lines).toEqual(["portal: chat_db=error | Error DB_TOO_NEW", "portal: chat_turn=refused reason=unavailable"]);
    });

    it("a throw from chatAvailability is the same refusal", async () => {
      const c = collect();
      const r = await runChatTurn(
        env,
        { itemId: "v1", question: "Q" },
        c.emit,
        base({
          agent: immediate("A"),
          chatAvailability: () => {
            throw new Error("boom");
          },
        }),
      );
      expect(r).toEqual({ state: "refused", refusal: "unavailable" });
    });

    it("logs the limit words: a warning-complete turn and a rejected-paused turn carry exactly the fixed fields", async () => {
      const lines: string[] = [];
      const log = { logError: (l: string) => lines.push(l) };
      const warned: ChatAgent = async () => ({ kind: "complete", text: "A", reason: "", limitWarning: "five_hour" });
      await runChatTurn(env, { itemId: "v1", question: "TAJNE" }, collect().emit, base({ agent: warned, log }));
      const until = new Date(NOON.getTime() + 3600_000);
      const rejected: ChatAgent = async () => ({ kind: "limit", text: "x", resetsAt: until, reason: "SECRET rate text", limitType: "seven_day", cause: "rejected" });
      await runChatTurn(env, { itemId: "v1", question: "TAJNE" }, collect().emit, base({ agent: rejected, log }));
      expect(lines).toEqual([
        "portal: chat_turn=complete reason=none limit_status=allowed_warning limit_type=five_hour cause=none",
        `portal: chat_turn=paused reason=limit limit_type=seven_day until=${until.toISOString()} cause=rejected`,
      ]);
    });

    it("logs one chat_turn line per outcome, never the question or the answer", async () => {
      const lines: string[] = [];
      const log = { logError: (l: string) => lines.push(l) };
      await runChatTurn(env, { itemId: "v1", question: "TAJNE-PYTANIE" }, collect().emit, base({ agent: immediate("TAJNA-ODPOWIEDZ"), log }));
      await runChatTurn(env, { itemId: "v1", question: "TAJNE-PYTANIE" }, collect().emit, base({ agent: immediate("TAJNA-ODPOWIEDZ"), log }));
      const auth: ChatAgent = async () => ({ kind: "auth", text: "", reason: "SECRET auth text", cause: "api_key_source" });
      await runChatTurn(env, { itemId: "v1", question: "Q" }, collect().emit, base({ agent: auth, log }));
      await runChatTurn(env, { itemId: "nope", question: "Q" }, collect().emit, base({ readItem: () => ({ state: "not_found" }) as ItemResult, log }));
      expect(lines).toEqual([
        "portal: chat_turn=complete reason=none cause=none",
        "portal: chat_turn=complete reason=none cause=none",
        "portal: chat_turn=error reason=auth cause=api_key_source",
        "portal: chat_turn=refused reason=no_context",
      ]);
      expect(lines.join("\n")).not.toMatch(/TAJNE|TAJNA/);
    });

    it("a thrown agent and a missed deadline carry fixed causes, never the message", async () => {
      const lines: string[] = [];
      const log = { logError: (l: string) => lines.push(l) };
      const boom: ChatAgent = async () => {
        throw new Error("SECRET sentence a@b.pl");
      };
      await runChatTurn(env, { itemId: "v1", question: "Q" }, collect().emit, base({ agent: boom, log }));
      expect(lines).toEqual(["portal: chat_turn=error reason=error cause=query_failed"]);
      expect(lines.join("\n")).not.toMatch(/SECRET|@/);
    });

    it("a store error in chatAvailability is logged once with its code before the refusal", async () => {
      const lines: string[] = [];
      const log = { logError: (l: string) => lines.push(l) };
      const r = await runChatTurn(env, { itemId: "v1", question: "Q" }, collect().emit, base({
        agent: immediate("A"),
        log,
        chatAvailability: () => {
          throw Object.assign(new Error("SECRET path"), { code: "SQLITE_BUSY" });
        },
      }));
      expect(r).toEqual({ state: "refused", refusal: "unavailable" });
      expect(lines).toEqual(["portal: chat_db=error | Error SQLITE_BUSY", "portal: chat_turn=refused reason=unavailable"]);
    });

    it("the limit pause is stored even when finishing the message throws", async () => {
      const until = new Date(NOON.getTime() + 3600_000);
      const sabotage: ChatAgent = async () => {
        const db = new Database(join(root, "data", "chat.db"));
        db.exec("DROP TABLE messages");
        db.close();
        return { kind: "limit", text: "", resetsAt: until, reason: "r", limitType: "five_hour", cause: "rejected" };
      };
      await expect(runChatTurn(env, { itemId: "v1", question: "Q" }, collect().emit, base({ agent: sabotage }))).rejects.toThrow();
      expect(readPause(env, NOON)).toEqual({ until: until.toISOString(), reason: "limit" });
    });

    it("a failed pause write is logged and the turn still ends paused", async () => {
      const until = new Date(NOON.getTime() + 3600_000);
      const lines: string[] = [];
      const sabotage: ChatAgent = async () => {
        const db = new Database(join(root, "data", "chat.db"));
        db.exec("DROP TABLE chat_pause");
        db.close();
        return { kind: "limit", text: "pół", resetsAt: until, reason: "r", limitType: "five_hour", cause: "rejected" };
      };
      const r = await runChatTurn(env, { itemId: "v1", question: "Q" }, collect().emit, base({ agent: sabotage, log: { logError: (l: string) => lines.push(l) } }));
      expect(r).toMatchObject({ state: "finished", status: "paused", reason: "limit" });
      expect(lines[0]).toMatch(/^portal: chat_db=error \| SqliteError SQLITE_ERROR$/);
      expect(lines.at(-1)).toMatch(/^portal: chat_turn=paused reason=limit limit_type=five_hour until=\S+ cause=rejected$/);
    });

    it("logs busy for a second concurrent turn", async () => {
      const w = waitingAgent();
      const lines: string[] = [];
      const first = runChatTurn(env, { itemId: "v1", question: "Q" }, collect().emit, base({ agent: w.agent }));
      await w.started;
      await runChatTurn(env, { itemId: "v1", question: "Q2" }, collect().emit, base({ agent: immediate("A"), log: { logError: (l: string) => lines.push(l) } }));
      expect(lines).toEqual(["portal: chat_turn=busy reason=busy"]);
      stopTurn(activeTurn()!);
      await first;
    });
  });

  describe("the logged cause of an end we decide (OB-147)", () => {
    const live = { now: () => new Date() };
    const logger = () => {
      const lines: string[] = [];
      return { lines, log: { logError: (l: string) => lines.push(l) } };
    };

    it("a TURN_MAX_MS timer logs cause=timeout; stored row and reason= unchanged", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(NOON);
      const w = waitingAgent(["x"]);
      const c = collect();
      const { lines, log } = logger();
      const run = runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ ...live, log, agent: w.agent }));
      await vi.advanceTimersByTimeAsync(TURN_MAX_MS + 1000);
      await run;
      expect(lines).toEqual(["portal: chat_turn=error reason=error cause=timeout"]);
      expect(readThread(env, c.meta().threadId, new Date())!.turns[0].versions[0]).toMatchObject({ status: "error", reason: "error" });
    });

    it("the run-active marker logs cause=run_active; stored row and reason= unchanged", async () => {
      vi.useFakeTimers();
      vi.setSystemTime(NOON);
      const w = waitingAgent(["x"]);
      const c = collect();
      const { lines, log } = logger();
      const run = runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ ...live, log, agent: w.agent }));
      await vi.advanceTimersByTimeAsync(1000);
      writeFileSync(join(root, "data", "run-active"), `mode=daily started=${Math.floor(Date.now() / 1000)}\n`);
      await vi.advanceTimersByTimeAsync(15_000);
      await run;
      expect(lines).toEqual(["portal: chat_turn=paused reason=run_active cause=run_active"]);
      expect(readThread(env, c.meta().threadId, new Date())!.turns[0].versions[0]).toMatchObject({ status: "paused", reason: "run_active" });
    });

    it("an aborted caller signal logs cause=disconnected; stored row and reason= unchanged", async () => {
      const w = waitingAgent(["abc"]);
      const ac = new AbortController();
      const c = collect();
      const { lines, log } = logger();
      const run = runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ log, agent: w.agent, signal: ac.signal }));
      await w.started;
      ac.abort();
      await run;
      expect(lines).toEqual(["portal: chat_turn=interrupted reason=disconnected cause=disconnected"]);
      expect(readThread(env, c.meta().threadId, NOON)!.turns[0].versions[0]).toMatchObject({ status: "interrupted", reason: "disconnected" });
    });

    it("stopTurn logs cause=stopped; stored row and reason= unchanged", async () => {
      const w = waitingAgent(["abc"]);
      const c = collect();
      const { lines, log } = logger();
      const run = runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ log, agent: w.agent }));
      await w.started;
      expect(stopTurn(c.meta().turnId)).toBe(true);
      await run;
      expect(lines).toEqual(["portal: chat_turn=stopped reason=stopped cause=stopped"]);
      expect(readThread(env, c.meta().threadId, NOON)!.turns[0].versions[0]).toMatchObject({ status: "stopped", reason: "stopped" });
    });

    it("a hung generator keeps cause=deadline; stored row and reason= unchanged", async () => {
      vi.useFakeTimers();
      const c = collect();
      const { lines, log } = logger();
      const pending = runChatTurn(env, { itemId: "v1", question: "Q" }, c.emit, base({ log, agent: () => new Promise<ChatOutcome>(() => {}) }));
      await vi.advanceTimersByTimeAsync(TURN_MAX_MS + DEADLINE_GRACE_MS);
      await pending;
      expect(lines).toEqual(["portal: chat_turn=error reason=error cause=deadline"]);
      expect(readThread(env, c.meta().threadId, NOON)!.turns[0].versions[0]).toMatchObject({ status: "error", reason: "error" });
    });
  });
});
