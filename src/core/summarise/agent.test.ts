import type { query } from "@anthropic-ai/claude-agent-sdk";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createAgentSummariser, SUMMARY_MODEL } from "./agent";
import { summarySchema, type Summary } from "./schema";

const SUMMARY: Summary = {
  tldr: "Krótko.",
  whats_new: ["Nowość"],
  for_whom: "Dla devów",
  verdict: "watch",
  verdict_reason: "Warto",
  highlights: [{ t: "01:05", note: "Demo" }],
  tags: ["ai"],
};
const PROMPT = { text: "SYSTEM PROMPT", sha256: "abc" };

type Msg = Record<string, unknown>;
const init = (apiKeySource: string, model = "claude-sonnet-5-5-20261001"): Msg => ({ type: "system", subtype: "init", apiKeySource, model });
const result = (over: Msg = {}): Msg => ({
  type: "result",
  subtype: "success",
  structured_output: SUMMARY,
  total_cost_usd: 0.0123,
  modelUsage: { m: { inputTokens: 10, outputTokens: 5 } },
  ...over,
});

interface Call {
  prompt: unknown;
  options: Record<string, unknown>;
}
/** A fake `query`: each call plays the next script; a script is a message list or an Error to throw. */
function fakeQuery(scripts: (Msg[] | Error)[]) {
  const calls: Call[] = [];
  const fake = ((params: Call) => {
    calls.push(params);
    const script = scripts[calls.length - 1] ?? scripts[scripts.length - 1];
    return (async function* () {
      if (script instanceof Error) throw script;
      for (const m of script) yield m;
    })();
  }) as unknown as typeof query;
  return { fake, calls };
}
const run = (scripts: (Msg[] | Error)[]) => {
  const q = fakeQuery(scripts);
  return { ...q, summarise: createAgentSummariser({ query: q.fake, prompt: PROMPT }) };
};

describe("createAgentSummariser", () => {
  it("passes the prompt, the message and exactly the pinned options to query", async () => {
    const { summarise, calls } = run([[init("none"), result()]]);
    await summarise("USER MESSAGE");
    expect(calls).toHaveLength(1);
    expect(calls[0].prompt).toBe("USER MESSAGE");
    const o = calls[0].options;
    expect(o.systemPrompt).toBe("SYSTEM PROMPT");
    expect(o.tools).toEqual([]);
    expect(o.settingSources).toEqual([]);
    expect(o.strictMcpConfig).toBe(true);
    expect(o.settings).toEqual({ disableClaudeAiConnectors: true });
    expect(o.persistSession).toBe(false);
    expect(o.title).toBe("ai-digest summarise");
    expect(o.model).toBe(SUMMARY_MODEL);
    expect(SUMMARY_MODEL).toBe("claude-sonnet-5-5");
    expect(o.maxTurns).toBe(5);
    const fmt = o.outputFormat as { type: string; schema: unknown };
    expect(fmt.type).toBe("json_schema");
    // The CLI gets zod's schema unchanged except for the `$schema` URI its draft-07 validator rejects.
    const { $schema, ...expected } = z.toJSONSchema(summarySchema) as Record<string, unknown>;
    expect($schema).toBeDefined();
    expect(fmt.schema).toEqual(expected);
    expect(fmt.schema).not.toHaveProperty("$schema");
    // Exactly these keys: no env (inherits), no pathToClaudeCodeExecutable (bundled binary), no extra tools/MCP.
    expect(Object.keys(o).sort()).toEqual(
      ["maxTurns", "model", "outputFormat", "persistSession", "settingSources", "settings", "strictMcpConfig", "systemPrompt", "title", "tools"],
    );
  });

  it("scrubs URL userinfo from a thrown error and keeps the reason on one line", async () => {
    const boom = new Error("spawn failed\nhttps://u:s3cret@proxy.example/x");
    const out = await run([boom, boom]).summarise("m");
    expect(out).toMatchObject({ ok: false, auth: false, attempts: 2 });
    const reason = (out as { reason: string }).reason;
    expect(reason).toContain("https://***@proxy.example/x");
    expect(reason).not.toContain("s3cret");
    expect(reason).not.toContain("\n");
  });

  it("returns the validated summary with the resolved model, usage and cost", async () => {
    const { summarise } = run([[init("none"), result()]]);
    const out = await summarise("m");
    expect(out).toEqual({
      ok: true,
      summary: SUMMARY,
      model: "claude-sonnet-5-5-20261001",
      usage: { m: { inputTokens: 10, outputTokens: 5 } },
      costUsd: 0.0123,
      attempts: 1,
    });
    expect(summarySchema.safeParse(out.ok && out.summary).success).toBe(true);
  });

  it("retries once on invalid output, then fails with a reason", async () => {
    const bad = [init("none"), result({ structured_output: { tldr: "x" } })];
    const { summarise, calls } = run([bad]);
    const out = await summarise("m");
    expect(calls).toHaveLength(2);
    expect(out).toMatchObject({ ok: false, auth: false, attempts: 2 });
    expect(out.ok === false && out.reason.length).toBeGreaterThan(0);
  });

  it("retries once on error_max_turns and on a throw; a valid second attempt wins", async () => {
    for (const first of [[init("none"), result({ subtype: "error_max_turns", structured_output: undefined })], new Error("boom")]) {
      const { summarise, calls } = run([first, [init("none"), result()]]);
      const out = await summarise("m");
      expect(calls).toHaveLength(2);
      expect(out).toMatchObject({ ok: true, attempts: 2 });
    }
  });

  it("refuses an API-key source at once, without a retry; the oauth label passes", async () => {
    for (const source of ["ANTHROPIC_API_KEY", "apiKeyHelper", "/login managed key", "user"]) {
      const { summarise, calls } = run([[init(source), result()]]);
      const out = await summarise("m");
      expect(out).toMatchObject({ ok: false, auth: true });
      expect(calls).toHaveLength(1);
    }
    const { summarise } = run([[init("oauth"), result()]]);
    expect(await summarise("m")).toMatchObject({ ok: true });
  });
});
