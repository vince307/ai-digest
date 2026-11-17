import type { query } from "@anthropic-ai/claude-agent-sdk";
import { describe, expect, it } from "vitest";
import { createPreviewAgent, type PreviewAgentInput } from "./preview-agent";
import type { CallUsage } from "../usage/extract";

type Msg = Record<string, unknown>;
const SUMMARY = { tldr: "T", whats_new: ["n"], for_whom: "f", verdict: "watch", verdict_reason: "r", highlights: [], tags: [] };
const init = (): Msg => ({ type: "system", subtype: "init", apiKeySource: "none", model: "m" });
const res = (): Msg => ({
  type: "result", subtype: "success", is_error: false, structured_output: SUMMARY, total_cost_usd: 0.01,
  modelUsage: { m: { inputTokens: 40, outputTokens: 10, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0.01 } },
});
type Seen = CallUsage & { outcome: string };
function ask(script: Msg[] | Error, onUsage: (u: Seen) => void) {
  const fake = (() =>
    (async function* () {
      if (script instanceof Error) throw script;
      for (const m of script) yield m;
    })()) as unknown as typeof query;
  const agent = createPreviewAgent({ query: fake, claudeExecutable: "/b", env: { HOME: "/h" } });
  return agent({ systemPrompt: "S", message: "M", model: "m", signal: new AbortController().signal, onUsage } as PreviewAgentInput);
}

describe("preview adapter usage capture", () => {
  it("records one full row for a result, one none row for no result or a throw", async () => {
    const a: Seen[] = [];
    expect((await ask([init(), res()], (u) => a.push(u))).kind).toBe("complete");
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ measured: "full", outcome: "ok", input: 40, output: 10 });
    const b: Seen[] = [];
    await ask([init()], (u) => b.push(u));
    await ask(new Error("x"), (u) => b.push(u));
    expect(b.map((s) => [s.measured, s.outcome])).toEqual([["none", "no_result"], ["none", "thrown"]]);
  });

  it("a throwing recorder changes no outcome", async () => {
    const boom = () => {
      throw new Error("db down");
    };
    for (const script of [[init(), res()], [init()], new Error("x")] as (Msg[] | Error)[]) {
      expect(await ask(script, boom)).toEqual(await ask(script, () => {}));
    }
  });
});
