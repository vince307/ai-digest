import type { query } from "@anthropic-ai/claude-agent-sdk";
import { describe, expect, it } from "vitest";
import { createChatAgent, type ChatAgentInput } from "./agent";
import type { CallUsage } from "../usage/extract";

type Msg = Record<string, unknown>;
type Script = Msg[] | Error | ((o: { abortController: AbortController }) => AsyncGenerator<Msg>);
const init = (): Msg => ({ type: "system", subtype: "init", apiKeySource: "none", model: "m" });
const start = (i = 100): Msg => ({ type: "stream_event", event: { type: "message_start", message: { usage: { input_tokens: i, output_tokens: 1, cache_read_input_tokens: 5, cache_creation_input_tokens: 0 } } } });
const mdelta = (o: number): Msg => ({ type: "stream_event", event: { type: "message_delta", usage: { output_tokens: o } } });
const delta = (text: string): Msg => ({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } } });
const full = (): Msg => ({
  type: "result", subtype: "success", is_error: false, result: "ok", total_cost_usd: 0.01, num_turns: 1, duration_ms: 5,
  modelUsage: { m: { inputTokens: 100, outputTokens: 20, cacheReadInputTokens: 5, cacheCreationInputTokens: 0, costUSD: 0.01 } },
});
type Seen = CallUsage & { outcome: string };
function setup(script: Script, onUsage: (u: Seen) => void, signal = new AbortController().signal) {
  const fake = ((p: { options: { abortController: AbortController } }) => {
    if (typeof script === "function") return script(p.options);
    return (async function* () {
      if (script instanceof Error) throw script;
      for (const m of script) yield m;
    })();
  }) as unknown as typeof query;
  const agent = createChatAgent({ query: fake, claudeExecutable: "/b", env: { HOME: "/h" } });
  const input: ChatAgentInput = { systemPrompt: "S", prompt: "P", signal, onDelta: () => {}, onUsage } as ChatAgentInput;
  return { ask: () => agent(input) };
}
const rec = () => {
  const seen: Seen[] = [];
  return { seen, onUsage: (u: Seen) => void seen.push(u) };
};

describe("chat adapter usage capture", () => {
  it("a complete turn records one full row from the result", async () => {
    const r = rec();
    const out = await setup([init(), start(), delta("A"), mdelta(20), full()], r.onUsage).ask();
    expect(out.kind).toBe("complete");
    expect(r.seen).toHaveLength(1);
    expect(r.seen[0]).toMatchObject({ measured: "full", outcome: "ok", input: 100, output: 20, cacheRead: 5 });
  });

  it("a rejected limit after a message_start records one partial row from the stream sample", async () => {
    const r = rec();
    const out = await setup([init(), start(150), mdelta(7), { type: "rate_limit_event", rate_limit_info: { status: "rejected" } }], r.onUsage).ask();
    expect(out.kind).toBe("limit");
    expect(r.seen).toHaveLength(1);
    expect(r.seen[0]).toMatchObject({ measured: "partial", outcome: "limit", input: 150, output: 7 });
  });

  it("Stop after a message_start records one partial row", async () => {
    const r = rec();
    const c = new AbortController();
    const gen = async function* (o: { abortController: AbortController }) {
      yield init();
      yield start(80);
      c.abort();
      yield delta("x");
      void o;
    };
    const out = await setup(gen, r.onUsage, c.signal).ask();
    expect(out.kind).toBe("stopped");
    expect(r.seen).toHaveLength(1);
    expect(r.seen[0]).toMatchObject({ measured: "partial", outcome: "aborted", input: 80 });
  });

  it("no stream at all records one none row, also for a throw", async () => {
    const a = rec();
    await setup([init()], a.onUsage).ask();
    expect(a.seen).toHaveLength(1);
    expect(a.seen[0]).toMatchObject({ measured: "none", outcome: "no_result", input: null });
    const b = rec();
    await setup(new Error("boom"), b.onUsage).ask();
    expect(b.seen).toHaveLength(1);
    expect(b.seen[0]).toMatchObject({ measured: "none", outcome: "thrown" });
  });

  it("a throwing recorder changes no outcome", async () => {
    const boom = () => {
      throw new Error("db down");
    };
    for (const script of [[init(), start(), delta("A"), full()], [init()], new Error("x")] as Script[]) {
      const plain = await setup(script, () => {}).ask();
      expect(await setup(script, boom).ask()).toEqual(plain);
    }
  });
});
