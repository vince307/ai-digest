import type { query } from "@anthropic-ai/claude-agent-sdk";
import { describe, expect, it } from "vitest";
import { createAgentSummariser } from "./agent";
import type { Summary } from "./schema";
import type { CallUsage } from "../usage/extract";

const SUMMARY: Summary = {
  tldr: "Krótko.",
  whats_new: ["Nowość"],
  for_whom: "Dla devów",
  verdict: "watch",
  verdict_reason: "Warto",
  highlights: [{ t: "01:05", note: "Demo" }],
  tags: ["ai"],
};
type Msg = Record<string, unknown>;
type Script = Msg[] | Error;
const init = (): Msg => ({ type: "system", subtype: "init", apiKeySource: "none", model: "m" });
const mu = (i: number, o: number) => ({ m: { inputTokens: i, outputTokens: o, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0.01 } });
const good = (): Msg => ({ type: "result", subtype: "success", is_error: false, structured_output: SUMMARY, total_cost_usd: 0.01, modelUsage: mu(10, 5) });
const invalid = (): Msg => ({ type: "result", subtype: "success", is_error: false, structured_output: { nope: 1 }, total_cost_usd: 0.02, modelUsage: mu(20, 6) });
const run = (scripts: Script[]) => {
  let n = 0;
  const fake = (() =>
    (async function* () {
      const s = scripts[n++] ?? scripts[scripts.length - 1];
      if (s instanceof Error) throw s;
      for (const m of s) yield m;
    })()) as unknown as typeof query;
  return createAgentSummariser({ query: fake, prompt: { text: "S", sha256: "abc" } });
};
type Seen = CallUsage & { outcome: string; attempt?: number };
const collect = () => {
  const seen: Seen[] = [];
  return { seen, onUsage: (u: Seen) => void seen.push(u) };
};

describe("summariser usage capture", () => {
  it("records every attempt: an invalid first answer and a good second give two rows with their attempt numbers", async () => {
    const c = collect();
    const out = await run([[init(), invalid()], [init(), good()]])("MSG", { onUsage: c.onUsage });
    expect(out.ok).toBe(true);
    expect(c.seen.map((s) => [s.attempt, s.outcome, s.measured, s.input])).toEqual([
      [1, "invalid", "full", 20],
      [2, "ok", "full", 10],
    ]);
  });

  it("a no-result attempt and a throwing attempt each record one none row", async () => {
    const c = collect();
    await run([[init()], new Error("boom")])("MSG", { onUsage: c.onUsage });
    expect(c.seen.map((s) => [s.attempt, s.outcome, s.measured, s.input])).toEqual([
      [1, "no_result", "none", null],
      [2, "thrown", "none", null],
    ]);
  });

  it("an error result records its classification outcome", async () => {
    const c = collect();
    await run([[init(), { type: "result", subtype: "success", is_error: true, api_error_status: 429, modelUsage: mu(3, 0) }]])("MSG", { onUsage: c.onUsage });
    expect(c.seen.map((s) => [s.outcome, s.measured])).toEqual([["limit", "full"]]);
  });

  it("a throwing recorder changes no outcome", async () => {
    const scripts: Script[] = [[init(), invalid()], [init(), good()]];
    const plain = await run(scripts)("MSG");
    const faulty = await run(scripts)("MSG", { onUsage: () => { throw new Error("db down"); } });
    expect(faulty).toEqual(plain);
    const failing: Script[] = [[init()], new Error("boom")];
    expect(await run(failing)("MSG", { onUsage: () => { throw new Error("x"); } })).toEqual(await run(failing)("MSG"));
  });
});
