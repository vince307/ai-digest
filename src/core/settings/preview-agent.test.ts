import type { query } from "@anthropic-ai/claude-agent-sdk";
import { describe, expect, it } from "vitest";
import { cliJsonSchema } from "../summarise/agent";
import { createPreviewAgent } from "./preview-agent";

type Msg = Record<string, unknown>;
interface Call {
  prompt: unknown;
  options: Record<string, unknown> & { abortController: AbortController };
}
type Script = Msg[] | Error | ((o: Call["options"]) => AsyncGenerator<Msg>);

function fakeQuery(scripts: Script[]) {
  const calls: Call[] = [];
  const fake = ((params: Call) => {
    calls.push(params);
    const script = scripts[calls.length - 1] ?? scripts[scripts.length - 1];
    if (typeof script === "function") return script(params.options);
    return (async function* () {
      if (script instanceof Error) throw script;
      for (const m of script) yield m;
    })();
  }) as unknown as typeof query;
  return { fake, calls };
}

const NOW = new Date("2026-11-17T10:00:00.000Z");
const ENV = { CLAUDE_CODE_OAUTH_TOKEN: "tok", HOME: "/tmp/home", CLAUDE_CONFIG_DIR: "/tmp/home/.claude", PATH: "/usr/bin", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
const SUMMARY = { tldr: "Krótko.", whats_new: ["a"], for_whom: "Dla każdego", verdict: "watch", verdict_reason: "Warto", highlights: [{ t: "01:00", note: "n" }], tags: ["x"] };
const init = (apiKeySource = "none", model = "claude-opus-5-5"): Msg => ({ type: "system", subtype: "init", apiKeySource, model });
const ok = (structured: unknown = SUMMARY): Msg => ({ type: "result", subtype: "success", is_error: false, result: "", structured_output: structured });
const limitEvent = (over: Msg = {}): Msg => ({ type: "rate_limit_event", rate_limit_info: { status: "rejected", ...over } });
const failed = (over: Msg = {}): Msg => ({ type: "result", subtype: "success", is_error: true, result: "boom", ...over });

function setup(scripts: Script[], signal: AbortSignal = new AbortController().signal) {
  const q = fakeQuery(scripts);
  const agent = createPreviewAgent({ query: q.fake, claudeExecutable: "/bin/claude", env: ENV, now: () => NOW });
  const run = () => agent({ systemPrompt: "SYS", message: "MSG", model: "claude-opus-5-5", signal });
  return { ...q, run };
}

describe("createPreviewAgent", () => {
  it("returns the schema-valid structured output with the model of the init message", async () => {
    const { run, calls } = setup([[init(), ok()]]);
    expect(await run()).toEqual({ kind: "complete", summary: SUMMARY, model: "claude-opus-5-5" });
    expect(calls).toHaveLength(1);
  });

  it("passes the candidate prompt and model, the JSON schema and the pinned options", async () => {
    const { run, calls } = setup([[init(), ok()]]);
    await run();
    expect(calls[0].prompt).toBe("MSG");
    expect(calls[0].options).toMatchObject({
      systemPrompt: "SYS",
      model: "claude-opus-5-5",
      tools: [],
      settingSources: [],
      persistSession: false,
      maxTurns: 5,
      pathToClaudeCodeExecutable: "/bin/claude",
      outputFormat: { type: "json_schema", schema: cliJsonSchema() },
    });
    expect(Object.keys(calls[0].options.env as object).sort()).toEqual(Object.keys(ENV).sort());
  });

  it("an output that fails the summary schema is an invalid_output error, never retried", async () => {
    const { run, calls } = setup([[init(), ok({ tldr: "" })]]);
    expect(await run()).toMatchObject({ kind: "error", cause: "invalid_output" });
    expect(calls).toHaveLength(1);
  });

  it("a rejected limit event ends the call at once with the limit type and the reset instant", async () => {
    const { run, calls } = setup([[init(), limitEvent({ rateLimitType: "five_hour", resetsAt: Math.floor(NOW.getTime() / 1000) + 3600 }), ok()]]);
    expect(await run()).toMatchObject({ kind: "limit", limitType: "five_hour", resetsAt: new Date(NOW.getTime() + 3600_000), cause: "rejected" });
    expect(calls).toHaveLength(1);
  });

  it("a warning is remembered and the call still completes", async () => {
    const { run } = setup([[init(), limitEvent({ status: "allowed_warning", rateLimitType: "seven_day" }), ok()]]);
    expect(await run()).toMatchObject({ kind: "complete", limitWarning: "seven_day" });
  });

  it("refuses a call that would use an API key", async () => {
    const { run } = setup([[init("ANTHROPIC_API_KEY"), ok()]]);
    expect(await run()).toMatchObject({ kind: "auth", cause: "api_key_source" });
  });

  it("classifies a 401 as auth, a 429 as limit, a 500 and a thrown error as error, each after one call", async () => {
    for (const [script, kind] of [
      [[init(), failed({ api_error_status: 401 })], "auth"],
      [[init(), failed({ api_error_status: 429 })], "limit"],
      [[init(), failed({ api_error_status: 500 })], "error"],
      [new TypeError("x"), "error"],
    ] as [Script, string][]) {
      const { run, calls } = setup([script]);
      expect((await run()).kind).toBe(kind);
      expect(calls).toHaveLength(1);
    }
  });

  it("an aborted signal ends as stopped", async () => {
    const c = new AbortController();
    const { run } = setup(
      [
        async function* (o) {
          yield init();
          await new Promise((_, reject) => o.abortController.signal.addEventListener("abort", () => reject(new Error("aborted"))));
        },
      ],
      c.signal,
    );
    const p = run();
    setTimeout(() => c.abort(), 5);
    expect(await p).toMatchObject({ kind: "stopped" });
  });

  it("a stream with no result is an error, not a complete", async () => {
    const { run } = setup([[init()]]);
    expect(await run()).toMatchObject({ kind: "error", cause: "no_result" });
  });
});

describe("createPreviewAgent onPlan", () => {
  const windows = (status: string): Msg =>
    limitEvent({ status, rateLimitType: "five_hour", resetsAt: 1_800_000_000, unifiedWindows: { five_hour: { utilization: 0.4, resetsAt: 1_800_000_000, status }, seven_day: { utilization: 0.2, resetsAt: 1_800_500_000, status } } });
  const withPlan = (scripts: Script[], onPlan: (r: unknown[]) => void) => {
    const q = fakeQuery(scripts);
    const agent = createPreviewAgent({ query: q.fake, claudeExecutable: "/bin/claude", env: ENV, now: () => NOW });
    return () => agent({ systemPrompt: "SYS", message: "MSG", model: "claude-opus-5-5", signal: new AbortController().signal, onPlan } as never);
  };

  it.each(["allowed", "allowed_warning", "rejected"])("hands both windows to onPlan on a %s event and keeps the outcome", async (status) => {
    const seen: unknown[][] = [];
    const out = await withPlan([[init(), windows(status), ok()]], (r) => void seen.push(r))();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject([{ window: "five_hour", utilization: 0.4 }, { window: "seven_day", utilization: 0.2 }]);
    if (status === "rejected") expect(out).toMatchObject({ kind: "limit", limitType: "five_hour" });
    else expect(out).toMatchObject({ kind: "complete" });
  });

  it("a throwing onPlan leaves the outcome untouched", async () => {
    const out = await withPlan([[init(), windows("allowed"), ok()]], () => {
      throw new Error("SQLITE_BUSY");
    })();
    expect(out).toEqual({ kind: "complete", summary: SUMMARY, model: "claude-opus-5-5" });
  });
});

describe("createPreviewAgent end of a successful result", () => {
  const assistant = (over: Msg = {}): Msg => ({ type: "assistant", ...over });
  const done = (over: Msg = {}): Msg => ({ ...ok(), stop_reason: "end_turn", ...over });

  it.each(["max_tokens", "model_context_window_exceeded", "refusal"])("a success with stop_reason %s is an error even with a valid structured output", async (reason) => {
    const { run } = setup([[init(), done({ stop_reason: reason })]]);
    expect(await run()).toMatchObject({ kind: "error", cause: `stop_${reason}` });
  });

  it("a success after an assistant max_output_tokens error is an error with that cause", async () => {
    const { run } = setup([[init(), assistant({ error: "max_output_tokens" }), done()]]);
    expect(await run()).toMatchObject({ kind: "error", cause: "max_output_tokens" });
  });

  it("an end_turn stays complete; an assistant error cleared by a later error-free message stays complete", async () => {
    expect(await setup([[init(), assistant(), done()]]).run()).toMatchObject({ kind: "complete" });
    expect(await setup([[init(), assistant({ error: "overloaded" }), assistant(), done()]]).run()).toMatchObject({ kind: "complete" });
  });

  it("a success after an assistant rate_limit is a limit", async () => {
    expect(await setup([[init(), assistant({ error: "rate_limit" }), done()]]).run()).toMatchObject({ kind: "limit", cause: "rate_limit" });
  });

  it.each(["verification_required", "cloud_credential_error"])("a success after an assistant %s is auth", async (word) => {
    expect(await setup([[init(), assistant({ error: word }), done()]]).run()).toMatchObject({ kind: "auth", cause: word });
  });
});
