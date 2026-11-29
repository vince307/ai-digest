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
/** A script is a message list, an Error to throw, or stderr text the CLI wrote before an Error was thrown. */
type Script = Msg[] | Error | { stderr: string; error: Error };
/** A fake `query`: each call plays the next script. */
function fakeQuery(scripts: Script[]) {
  const calls: Call[] = [];
  const fake = ((params: Call) => {
    calls.push(params);
    const script = scripts[calls.length - 1] ?? scripts[scripts.length - 1];
    return (async function* () {
      if (script instanceof Error) throw script;
      if (!Array.isArray(script)) {
        (params.options.stderr as (d: string) => void)(script.stderr);
        throw script.error;
      }
      for (const m of script) yield m;
    })();
  }) as unknown as typeof query;
  return { fake, calls };
}
const run = (scripts: Script[]) => {
  const q = fakeQuery(scripts);
  return { ...q, summarise: createAgentSummariser({ query: q.fake, prompt: PROMPT }) };
};

const rateEvent = (over: Msg = {}): Msg => ({
  type: "rate_limit_event",
  rate_limit_info: {
    status: "allowed",
    rateLimitType: "five_hour",
    unifiedWindows: {
      five_hour: { utilization: 0.23, resetsAt: 1795000000, status: "allowed" },
      seven_day: { utilization: 0.31, resetsAt: 1795400000, status: "allowed" },
    },
    ...over,
  },
});

describe("createAgentSummariser onPlan", () => {
  it("calls onPlan once with both windows of a rate_limit_event", async () => {
    const { summarise } = run([[init("none"), rateEvent(), result()]]);
    const seen: unknown[][] = [];
    const r = await summarise("m", { onPlan: (readings) => void seen.push(readings) });
    expect(r.ok).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject([
      { window: "five_hour", utilization: 0.23 },
      { window: "seven_day", utilization: 0.31 },
    ]);
  });

  it("hands an unparsed count with an empty list for an event whose windows are unusable", async () => {
    const seen: [unknown[], unknown][] = [];
    const bad = { five_hour: { utilization: 2.0, resetsAt: 1795000000, status: "allowed" } };
    await run([[init("none"), rateEvent({ unifiedWindows: bad }), result()]]).summarise("m", { onPlan: (r, n) => void seen.push([r, n]) });
    expect(seen).toEqual([[[], { unparsed: 1 }]]);
  });

  it("does not call onPlan without windows or without an event", async () => {
    let n = 0;
    const onPlan = () => void (n += 1);
    await run([[init("none"), result()]]).summarise("m", { onPlan });
    await run([[init("none"), rateEvent({ unifiedWindows: undefined, rateLimitType: "seven_day_opus" }), result()]]).summarise("m", { onPlan });
    expect(n).toBe(0);
  });

  it("a throwing onPlan leaves the outcome untouched, also on a failure path", async () => {
    const onPlan = () => {
      throw new Error("SQLITE_BUSY");
    };
    const ok = await run([[init("none"), rateEvent(), result()]]).summarise("m", { onPlan });
    expect(ok).toMatchObject({ ok: true, attempts: 1 });
    const limit = await run([[init("none"), rateEvent(), { type: "assistant", error: "rate_limit" }, result({ subtype: "error_during_execution", is_error: true })]]).summarise("m", { onPlan });
    expect(limit).toMatchObject({ ok: false, limit: true, attempts: 1 });
  });
});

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
    expect(typeof o.stderr).toBe("function");
    expect(Object.keys(o).sort()).toEqual(
      ["maxTurns", "model", "outputFormat", "persistSession", "settingSources", "settings", "stderr", "strictMcpConfig", "systemPrompt", "title", "tools"],
    );
  });

  it("uses the injected model for the option and as the init fallback; the default stays SUMMARY_MODEL", async () => {
    const fake = fakeQuery([[result()]]);
    const summarise = createAgentSummariser({ query: fake.fake, prompt: PROMPT, model: "claude-opus-5-5" });
    expect(((await summarise("m")) as { model: string }).model).toBe("claude-opus-5-5");
    expect(fake.calls[0].options.model).toBe("claude-opus-5-5");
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

  describe("is_error results and assistant errors", () => {
    const assistant = (error: string): Msg => ({ type: "assistant", error, message: { content: [] } });
    const failing = (over: Msg = {}): Msg => ({
      ...result({ structured_output: undefined }),
      is_error: true,
      result: "Invalid authentication credentials",
      ...over,
    });

    it("an authentication_failed assistant error with a 401 result is auth, no retry", async () => {
      const { summarise, calls } = run([[init("none"), assistant("authentication_failed"), failing({ api_error_status: 401 })]]);
      expect(await summarise("m")).toMatchObject({ ok: false, auth: true, limit: false, attempts: 1 });
      expect(calls).toHaveLength(1);
    });

    it("a 403 result without an assistant error is auth", async () => {
      const { summarise } = run([[init("none"), failing({ api_error_status: 403, result: "Forbidden" })]]);
      expect(await summarise("m")).toMatchObject({ ok: false, auth: true, attempts: 1 });
    });

    it("rate_limit (429) is a limit, no retry", async () => {
      const { summarise, calls } = run([[init("none"), assistant("rate_limit"), failing({ api_error_status: 429, result: "limit reached" })]]);
      expect(await summarise("m")).toMatchObject({ ok: false, auth: false, limit: true, attempts: 1 });
      expect(calls).toHaveLength(1);
    });

    it("overloaded (529) is retried once and the reason names 529", async () => {
      const { summarise, calls } = run([[init("none"), assistant("overloaded"), failing({ api_error_status: 529, result: "Overloaded" })]]);
      const out = await summarise("m");
      expect(calls).toHaveLength(2);
      expect(out).toMatchObject({ ok: false, auth: false, limit: false, attempts: 2 });
      expect((out as { reason: string }).reason).toContain("529");
    });

    it("a 500 is_error reports the status, the terminal reason and the scrubbed result text", async () => {
      const { summarise } = run([
        [init("none"), failing({ api_error_status: 500, terminal_reason: "api_error", result: "upstream https://u:pw@x/y broke" })],
      ]);
      const reason = ((await summarise("m")) as { reason: string }).reason;
      expect(reason).toContain("api error status=500 api_error");
      expect(reason).toContain("upstream https://***@x/y broke");
      expect(reason).not.toContain("pw@");
      expect(reason).not.toContain("invalid structured output");
    });

    it("error_during_execution reports errors[] and the terminal reason", async () => {
      const { summarise } = run([
        [init("none"), result({ subtype: "error_during_execution", structured_output: undefined, errors: ["boom detail"], terminal_reason: "api_error" })],
      ]);
      const reason = ((await summarise("m")) as { reason: string }).reason;
      expect(reason).toContain("boom detail");
      expect(reason).toContain("terminal=api_error");
    });

    it("a throw after stderr output adds the scrubbed, bounded tail of stderr", async () => {
      const stderr = `HEAD-MARKER ${"x".repeat(2000)} fatal: token at https://u:pw@x/home TAIL-MARKER`;
      const boom = { stderr, error: new Error("Claude Code process exited with code 1") };
      const out = await run([boom, boom]).summarise("m");
      const reason = (out as { reason: string }).reason;
      expect(reason).toContain("TAIL-MARKER");
      expect(reason).not.toContain("HEAD-MARKER");
      expect(reason).not.toContain("pw@");
      expect(reason).not.toContain("\n");
      expect(reason.length).toBeLessThanOrEqual(300 + 500 + 60);
    });
  });
});

describe("failure class (environment vs item)", () => {
  const assistant = (error: string): Msg => ({ type: "assistant", error, message: { content: [] } });
  const failing = (over: Msg = {}): Msg => ({ ...result({ structured_output: undefined }), is_error: true, result: "x", ...over });
  const classOf = async (script: Script) => {
    const out = await run([script]).summarise("m");
    return out.ok ? "ok" : out.environment;
  };

  it("environment: 529, 500, is_error without status, error_during_execution, error_max_budget_usd, no result, a throw", async () => {
    expect(await classOf([init("none"), assistant("overloaded"), failing({ api_error_status: 529 })])).toBe(true);
    expect(await classOf([init("none"), failing({ api_error_status: 500 })])).toBe(true);
    expect(await classOf([init("none"), failing()])).toBe(true);
    expect(await classOf([init("none"), result({ subtype: "error_during_execution", structured_output: undefined })])).toBe(true);
    expect(await classOf([init("none"), result({ subtype: "error_max_budget_usd", structured_output: undefined })])).toBe(true);
    expect(await classOf([init("none")])).toBe(true);
    expect(await classOf(new Error("boom"))).toBe(true);
  });

  it("item: invalid output, error_max_turns, error_max_structured_output_retries, item terminal reasons even with a 500", async () => {
    expect(await classOf([init("none"), result({ structured_output: { tldr: "x" } })])).toBe(false);
    expect(await classOf([init("none"), result({ subtype: "error_max_turns", structured_output: undefined })])).toBe(false);
    expect(await classOf([init("none"), result({ subtype: "error_max_structured_output_retries", structured_output: undefined })])).toBe(false);
    expect(await classOf([init("none"), failing({ api_error_status: 400 })])).toBe(true); // OB-324: a bare status is no item evidence
    expect(await classOf([init("none"), failing({ api_error_status: 500, terminal_reason: "prompt_too_long" })])).toBe(false);
    expect(await classOf([init("none"), failing({ api_error_status: 500, terminal_reason: "structured_output_retry_exhausted" })])).toBe(false);
  });

  it("the bundled CLI sets is_error on error subtypes: the subtype still decides the class", async () => {
    const sub = (subtype: string) => failing({ subtype, result: undefined, errors: ["x"] });
    expect(await classOf([init("none"), sub("error_max_turns")])).toBe(false);
    expect(await classOf([init("none"), sub("error_max_structured_output_retries")])).toBe(false);
    expect(await classOf([init("none"), sub("error_during_execution")])).toBe(true);
    expect(await classOf([init("none"), sub("error_max_budget_usd")])).toBe(true);
  });

  it("the last in-call attempt decides the class", async () => {
    const env = [init("none"), failing({ api_error_status: 529 })];
    const item = [init("none"), result({ structured_output: { tldr: "x" } })];
    expect(((await run([env, item]).summarise("m")) as { environment: boolean }).environment).toBe(false);
    expect(((await run([item, env]).summarise("m")) as { environment: boolean }).environment).toBe(true);
  });

  it("auth and limit outcomes are not environment", async () => {
    expect(await classOf([init("none"), assistant("authentication_failed"), failing({ api_error_status: 401 })])).toBe(false);
    expect(await classOf([init("none"), assistant("rate_limit"), failing({ api_error_status: 429 })])).toBe(false);
    expect(await classOf([init("ANTHROPIC_API_KEY"), result()])).toBe(false);
  });
});

describe("SDK error words (OB-324)", () => {
  const assistant = (error: string): Msg => ({ type: "assistant", error, message: { content: [] } });
  const failing = (over: Msg = {}): Msg => ({ ...result({ structured_output: undefined }), is_error: true, result: "x", ...over });
  type Out = Awaited<ReturnType<ReturnType<typeof run>["summarise"]>>;
  const classify = (out: Out) => {
    if (out.ok) return "ok";
    if (out.auth) return "auth";
    if (out.limit) return "limit";
    return out.environment ? "environment" : "item";
  };
  const classOf = async (script: Script) => classify(await run([script]).summarise("m"));

  const WORDS: Record<string, string> = {
    authentication_failed: "auth",
    oauth_org_not_allowed: "auth",
    account_on_hold: "auth",
    billing_error: "auth",
    verification_required: "auth",
    cloud_credential_error: "auth",
    rate_limit: "limit",
    overloaded: "environment",
    server_error: "environment",
    model_not_found: "environment",
    invalid_request: "environment",
    unknown: "environment",
    max_output_tokens: "item",
  };

  it("maps each of the 13 SDK words to its class", async () => {
    for (const [word, klass] of Object.entries(WORDS)) {
      expect([word, await classOf([init("none"), assistant(word), failing()])]).toEqual([word, klass]);
    }
  });

  it("carries the allow-listed word, the status or api_key on the outcome, never free text", async () => {
    const word = await run([[init("none"), assistant("verification_required"), failing({ api_error_status: 403 })]]).summarise("m");
    expect(word).toMatchObject({ ok: false, auth: true, error: "verification_required" });
    const status = await run([[init("none"), failing({ api_error_status: 401 })]]).summarise("m");
    expect(status).toMatchObject({ ok: false, auth: true, error: "status_401" });
    const key = await run([[init("ANTHROPIC_API_KEY"), result()]]).summarise("m");
    expect(key).toMatchObject({ ok: false, auth: true, error: "api_key" });
  });

  it("model_not_found with 404 and invalid_request with 400 are environment", async () => {
    expect(await classOf([init("none"), assistant("model_not_found"), failing({ api_error_status: 404 })])).toBe("environment");
    expect(await classOf([init("none"), assistant("invalid_request"), failing({ api_error_status: 400 })])).toBe("environment");
  });

  it("without a word the status decides: 401/403 auth, 429 limit, any other status or none environment", async () => {
    expect(await classOf([init("none"), failing({ api_error_status: 401 })])).toBe("auth");
    expect(await classOf([init("none"), failing({ api_error_status: 403 })])).toBe("auth");
    expect(await classOf([init("none"), failing({ api_error_status: 429 })])).toBe("limit");
    expect(await classOf([init("none"), failing({ api_error_status: 404 })])).toBe("environment");
    expect(await classOf([init("none"), failing({ api_error_status: 400 })])).toBe("environment");
    expect(await classOf([init("none"), failing()])).toBe("environment");
  });

  it("precedence: positive item evidence beats an environment word, an auth word beats an error subtype, an unknown subtype is environment", async () => {
    expect(await classOf([init("none"), assistant("server_error"), result({ subtype: "error_max_turns", structured_output: undefined })])).toBe("item");
    expect(await classOf([init("none"), assistant("verification_required"), result({ subtype: "error_during_execution", structured_output: undefined })])).toBe("auth");
    expect(await classOf([init("none"), result({ subtype: "error_something_new", structured_output: undefined })])).toBe("environment");
  });
});

describe("reasons stay one clean line (OB-317, OB-331, OB-334)", () => {
  const failing = (over: Msg = {}): Msg => ({ ...result({ structured_output: undefined }), is_error: true, result: "x", ...over });
  const reasonOf = async (scripts: Script[]) => ((await run(scripts).summarise("m")) as { reason: string }).reason;

  it("invalid output names the path and the issue count", async () => {
    const reason = await reasonOf([[init("none"), result({ structured_output: { ...SUMMARY, verdict: "maybe" } })]]);
    expect(reason).toMatch(/^invalid structured output at verdict: .+ issues=1$/);
  });

  it("an invalid enum issue keeps no quotes: zod's message quotes the options (review)", async () => {
    const reason = await reasonOf([[init("none"), result({ structured_output: { ...SUMMARY, verdict: "maybe" } })]]);
    expect(reason).toContain("watch");
    expect(reason).not.toContain('"');
  });

  it("a thrown error keeps its name and code", async () => {
    const err = Object.assign(new TypeError("fetch failed"), { code: "ECONNRESET" });
    const reason = await reasonOf([err, err]);
    expect(reason).toContain("query failed: TypeError: fetch failed");
    expect(reason).toContain("ECONNRESET");
  });

  it("an error result carries the CLI stderr tail", async () => {
    const script = { stderr: "CLI-TAIL-MARKER", error: new Error("x") };
    const withTail = fakeQuery([
      [init("none"), failing({ api_error_status: 500 })],
    ]);
    const out = await createAgentSummariser({
      query: ((p: Call) => {
        (p.options.stderr as (d: string) => void)(script.stderr);
        return withTail.fake(p as never);
      }) as unknown as typeof query,
      prompt: PROMPT,
    })("m");
    expect((out as { reason: string }).reason).toContain("(stderr: CLI-TAIL-MARKER)");
  });

  it("a reason has no double quotes and no control characters; the caps hold", async () => {
    const reason = await reasonOf([[init("none"), failing({ api_error_status: 500, result: `a "quoted"\nline\u0007 ${"y".repeat(400)}` })]]);
    expect(reason).not.toContain('"');
    expect(reason).not.toMatch(/[\u0000-\u001f\u007f]/);
    expect(reason.length).toBeLessThanOrEqual(300 + 60);
  });
});
